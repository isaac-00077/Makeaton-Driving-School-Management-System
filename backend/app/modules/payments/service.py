from datetime import date
from decimal import Decimal, ROUND_HALF_UP
import hashlib
import hmac
import json
import uuid
from uuid import UUID

import razorpay
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from backend.app.config import settings
from backend.app.core.constants import UserRole
from backend.app.core.dependencies import assert_can_access_enrollment
from backend.app.core.exceptions import (
    BadRequestError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
)
from backend.app.database import utc_now
from backend.app.modules.auth.models import User
from backend.app.modules.courses.models import Course
from backend.app.modules.enrollments.models import (
    CreditTransactionType,
    Enrollment,
    EnrollmentStatus,
    LessonCreditTransaction,
)
from backend.app.modules.learners.models import Learner
from backend.app.modules.licences.models import GovernmentFeeRecord, LicenceApplication
from backend.app.modules.payments.models import (
    BillingSetting,
    Invoice,
    InvoiceItem,
    InvoiceStatus,
    Payment,
    PaymentMethod,
    PaymentOrder,
    PaymentOrderStatus,
    PaymentSource,
    PaymentStatus,
    PaymentWebhookEvent,
    Receipt,
    Refund,
    RefundStatus,
    TaxMode,
)
from backend.app.modules.payments.schemas import (
    BillingSettingUpdate,
    CreateInvoiceRequest,
    CreatePaymentOrderRequest,
    EnrollmentBillingSummary,
    InvoiceResponse,
    ManualPaymentCreate,
    PaymentOrderCheckoutResponse,
    PaymentResponse,
    RefundRequest,
    VerifyRazorpayPaymentRequest,
)

TWO_PLACES = Decimal("0.01")


def q2(value: Decimal) -> Decimal:
    return value.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def rupees_to_paise(amount: Decimal) -> int:
    quantized = q2(amount)
    if quantized <= Decimal("0.00"):
        raise BadRequestError("Payment amount must be greater than zero.")
    return int(quantized * 100)


def get_razorpay_client() -> razorpay.Client:
    key_id = (settings.razorpay_key_id or "").strip()
    key_secret = (settings.razorpay_key_secret or "").strip()
    if not key_id or not key_secret:
        raise ConflictError("Razorpay Test Mode credentials are not configured in .env.")
    if settings.payment_mode.lower() == "test" and not key_id.startswith("rzp_test_"):
        raise ConflictError("Refusing non-test Razorpay key while PAYMENT_MODE=test.")
    return razorpay.Client(auth=(key_id, key_secret))


def get_or_create_billing_settings(db: Session) -> BillingSetting:
    row = db.scalar(select(BillingSetting).limit(1))
    if row is None:
        row = BillingSetting()
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def update_billing_settings(db: Session, payload: BillingSettingUpdate) -> BillingSetting:
    row = get_or_create_billing_settings(db)
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(row, field, val.value if hasattr(val, "value") else val)
    db.commit()
    db.refresh(row)
    return row


def _next_code(prefix: str) -> str:
    return f"{prefix}-{date.today().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"


def _calc_tax(subtotal: Decimal, discount: Decimal, gst_rate: Decimal, tax_mode: str) -> tuple[Decimal, Decimal, Decimal]:
    after_discount = max(Decimal("0.00"), q2(subtotal - discount))
    if gst_rate <= Decimal("0.00"):
        return after_discount, Decimal("0.00"), after_discount
    if tax_mode == TaxMode.INCLUSIVE.value:
        divisor = Decimal("1.00") + (gst_rate / Decimal("100"))
        taxable = q2(after_discount / divisor)
        gst_amount = q2(after_discount - taxable)
        total = after_discount
    else:
        taxable = after_discount
        gst_amount = q2(taxable * gst_rate / Decimal("100"))
        total = q2(taxable + gst_amount)
    return taxable, gst_amount, total


def _serialize_invoice(db: Session, inv: Invoice) -> InvoiceResponse:
    learner = db.get(Learner, inv.learner_id)
    enr = db.get(Enrollment, inv.enrollment_id)
    course = db.get(Course, enr.course_id) if enr else None
    resp = InvoiceResponse.model_validate(inv)
    resp.learner_name = learner.full_name if learner else None
    resp.course_name = course.name if course else None
    return resp


def _serialize_payment(db: Session, pay: Payment) -> PaymentResponse:
    learner = db.get(Learner, pay.learner_id)
    enr = db.get(Enrollment, pay.enrollment_id)
    course = db.get(Course, enr.course_id) if enr else None
    resp = PaymentResponse.model_validate(pay)
    resp.learner_name = learner.full_name if learner else None
    resp.course_name = course.name if course else None
    return resp


def _allocate_extra_credits_once(db: Session, payment: Payment, qty: int) -> None:
    if payment.extra_credits_allocated or qty <= 0:
        return
    enr = db.scalar(select(Enrollment).where(Enrollment.id == payment.enrollment_id).with_for_update())
    if enr is None:
        return
    enr.total_lessons += qty
    enr.remaining_lessons += qty
    if enr.status == EnrollmentStatus.COMPLETED.value:
        enr.status = EnrollmentStatus.ACTIVE.value
    idem_key = f"payment-extra-{payment.id}"
    existing_txn = db.scalar(
        select(LessonCreditTransaction.id).where(LessonCreditTransaction.idempotency_key == idem_key)
    )
    if existing_txn is None:
        db.add(
            LessonCreditTransaction(
                enrollment_id=enr.id,
                transaction_type=CreditTransactionType.EXTRA_ALLOCATION.value,
                quantity=qty,
                amount=payment.amount,
                idempotency_key=idem_key,
                notes=f"Allocated from verified payment {payment.payment_ref}",
            )
        )
    payment.extra_credits_allocated = True


def _ensure_receipt(db: Session, payment: Payment) -> Receipt:
    existing = db.scalar(select(Receipt).where(Receipt.payment_id == payment.id))
    if existing is not None:
        return existing
    setting = get_or_create_billing_settings(db)
    rec = Receipt(
        receipt_number=_next_code(setting.receipt_prefix),
        payment_id=payment.id,
        amount=payment.amount,
        is_demo_document=setting.is_demo_mode or payment.is_test_mode,
    )
    db.add(rec)
    db.flush()
    return rec


def _enrollment_amounts(db: Session, enr: Enrollment) -> dict[str, Decimal]:
    invoices = list(
        db.scalars(
            select(Invoice).where(
                Invoice.enrollment_id == enr.id,
                Invoice.status != InvoiceStatus.CANCELLED.value,
            )
        ).all()
    )
    extra_charges = Decimal("0.00")
    for inv in invoices:
        for item in inv.items:
            if item.item_type == "EXTRA_LESSONS":
                extra_charges += item.line_total
    if invoices:
        total_payable = q2(sum((i.total_amount for i in invoices), Decimal("0.00")))
    else:
        total_payable = q2(enr.agreed_price)

    payments = list(
        db.scalars(
            select(Payment)
            .options(selectinload(Payment.refunds))
            .where(
                Payment.enrollment_id == enr.id,
                Payment.status.in_(
                    [
                        PaymentStatus.CAPTURED.value,
                        PaymentStatus.PARTIALLY_REFUNDED.value,
                        PaymentStatus.REFUNDED.value,
                    ]
                ),
            )
        ).all()
    )
    amount_paid = q2(sum((p.amount for p in payments), Decimal("0.00")))
    test_mode_paid = q2(sum((p.amount for p in payments if p.is_test_mode), Decimal("0.00")))
    manual_paid = q2(sum((p.amount for p in payments if not p.is_test_mode), Decimal("0.00")))
    amount_refunded = q2(
        sum(
            (r.amount for p in payments for r in p.refunds if r.status == RefundStatus.PROCESSED.value),
            Decimal("0.00"),
        )
    )
    net_paid = q2(amount_paid - amount_refunded)
    outstanding = max(Decimal("0.00"), q2(total_payable - net_paid))

    govt_fees = db.scalar(
        select(func.coalesce(func.sum(GovernmentFeeRecord.amount), 0))
        .join(LicenceApplication, GovernmentFeeRecord.application_id == LicenceApplication.id)
        .where(LicenceApplication.enrollment_id == enr.id)
    ) or Decimal("0.00")

    return {
        "agreed_course_fee": q2(enr.agreed_price),
        "additional_charges": q2(extra_charges),
        "total_payable": total_payable,
        "amount_paid": amount_paid,
        "amount_refunded": amount_refunded,
        "net_paid": net_paid,
        "outstanding": outstanding,
        "govt_fees": q2(Decimal(govt_fees)),
        "test_mode_paid": test_mode_paid,
        "manual_paid": manual_paid,
    }


def _derive_payment_status(amounts: dict[str, Decimal]) -> str:
    if amounts["amount_paid"] <= Decimal("0.00"):
        return "UNPAID"
    if amounts["amount_refunded"] >= amounts["amount_paid"]:
        return "REFUNDED"
    if amounts["amount_refunded"] > Decimal("0.00"):
        return "PARTIALLY_REFUNDED"
    if amounts["outstanding"] <= Decimal("0.00"):
        return "PAID"
    return "PARTIALLY_PAID"


def _sync_invoice_statuses(db: Session, enrollment_id: UUID) -> None:
    enr = db.get(Enrollment, enrollment_id)
    if enr is None:
        return
    status_str = _derive_payment_status(_enrollment_amounts(db, enr))
    invoices = db.scalars(
        select(Invoice).where(
            Invoice.enrollment_id == enrollment_id,
            Invoice.status != InvoiceStatus.CANCELLED.value,
        )
    ).all()
    mapped = "ISSUED" if status_str == "UNPAID" else status_str
    for inv in invoices:
        inv.status = mapped


def get_enrollment_billing_summary(db: Session, enrollment_id: UUID, actor: User) -> EnrollmentBillingSummary:
    enr = db.get(Enrollment, enrollment_id)
    if enr is None:
        raise NotFoundError("Enrollment not found.")
    assert_can_access_enrollment(db, actor, enr.learner_id, allow_parent=True)

    learner = db.get(Learner, enr.learner_id)
    course = db.get(Course, enr.course_id)
    amounts = _enrollment_amounts(db, enr)
    invoices = list(
        db.scalars(
            select(Invoice)
            .options(selectinload(Invoice.items))
            .where(Invoice.enrollment_id == enrollment_id)
            .order_by(Invoice.created_at.desc())
        ).all()
    )
    return EnrollmentBillingSummary(
        enrollment_id=enr.id,
        learner_id=enr.learner_id,
        learner_name=learner.full_name if learner else "",
        course_name=course.name if course else "",
        agreed_course_fee=amounts["agreed_course_fee"],
        additional_charges=amounts["additional_charges"],
        total_payable=amounts["total_payable"],
        amount_paid=amounts["amount_paid"],
        amount_refunded=amounts["amount_refunded"],
        net_paid=amounts["net_paid"],
        outstanding_balance=amounts["outstanding"],
        half_installment_suggested=q2(amounts["agreed_course_fee"] / Decimal("2")),
        payment_status=_derive_payment_status(amounts),
        government_fees_separate=amounts["govt_fees"],
        test_mode_paid=amounts["test_mode_paid"],
        manual_paid=amounts["manual_paid"],
        invoices=[_serialize_invoice(db, inv) for inv in invoices],
    )


def create_invoice(db: Session, payload: CreateInvoiceRequest) -> InvoiceResponse:
    enr = db.get(Enrollment, payload.enrollment_id)
    if enr is None:
        raise NotFoundError("Enrollment not found.")
    course = db.get(Course, enr.course_id)
    setting = get_or_create_billing_settings(db)

    items: list[InvoiceItem] = []
    if payload.extra_lesson_qty:
        if course is None or course.extra_lesson_price is None:
            raise ConflictError("Course does not have an extra lesson price configured.")
        unit_price = q2(course.extra_lesson_price)
        line_total = q2(unit_price * payload.extra_lesson_qty)
        items.append(
            InvoiceItem(
                item_type="EXTRA_LESSONS",
                description=f"Extra practical lessons ({course.name})",
                quantity=payload.extra_lesson_qty,
                unit_price=unit_price,
                line_total=line_total,
                extra_lesson_quantity=payload.extra_lesson_qty,
            )
        )
    else:
        existing_course_inv = db.scalar(
            select(Invoice.id)
            .join(InvoiceItem, InvoiceItem.invoice_id == Invoice.id)
            .where(
                Invoice.enrollment_id == enr.id,
                Invoice.status != InvoiceStatus.CANCELLED.value,
                InvoiceItem.item_type == "COURSE_FEE",
            )
        )
        if existing_course_inv is not None:
            raise ConflictError("A course fee invoice already exists for this enrollment.")
        items.append(
            InvoiceItem(
                item_type="COURSE_FEE",
                description=f"{course.name if course else 'Driving Course'} ({enr.total_lessons} lessons)",
                quantity=1,
                unit_price=q2(enr.agreed_price),
                line_total=q2(enr.agreed_price),
            )
        )

    subtotal = q2(sum((i.line_total for i in items), Decimal("0.00")))
    if payload.discount_amount > subtotal:
        raise BadRequestError("Discount cannot exceed invoice subtotal.")
    taxable, gst_amount, total = _calc_tax(
        subtotal, payload.discount_amount, setting.default_gst_rate, setting.tax_mode
    )

    inv = Invoice(
        invoice_number=_next_code(setting.invoice_prefix),
        learner_id=enr.learner_id,
        enrollment_id=enr.id,
        issue_date=date.today(),
        due_date=payload.due_date,
        tax_mode=setting.tax_mode,
        subtotal_amount=subtotal,
        discount_amount=q2(payload.discount_amount),
        taxable_amount=taxable,
        gst_rate=setting.default_gst_rate,
        gst_amount=gst_amount,
        total_amount=total,
        status=InvoiceStatus.ISSUED.value,
        is_demo_document=setting.is_demo_mode,
        notes=payload.notes,
        items=items,
    )
    db.add(inv)
    db.commit()
    db.refresh(inv)
    _sync_invoice_statuses(db, enr.id)
    db.commit()
    return _serialize_invoice(db, inv)


def list_invoices(db: Session, actor: User, learner_id: UUID | None = None) -> list[InvoiceResponse]:
    stmt = select(Invoice).options(selectinload(Invoice.items)).order_by(Invoice.created_at.desc())
    if actor.role == UserRole.LEARNER.value:
        stmt = stmt.where(Invoice.learner_id == actor.learner_id)
    elif actor.role == UserRole.PARENT.value:
        from backend.app.core.dependencies import get_linked_learner_ids
        lids = get_linked_learner_ids(db, actor)
        if not lids:
            return []
        stmt = stmt.where(Invoice.learner_id.in_(lids))
    elif actor.role != UserRole.ADMIN.value:
        raise ForbiddenError("Not authorized to view invoices.")
    if learner_id is not None:
        if actor.role != UserRole.ADMIN.value:
            assert_can_access_enrollment(db, actor, learner_id, allow_parent=True)
        stmt = stmt.where(Invoice.learner_id == learner_id)
    return [_serialize_invoice(db, i) for i in db.scalars(stmt).all()]


def create_payment_order(
    db: Session,
    payload: CreatePaymentOrderRequest,
    actor: User,
    razorpay_client=None,
) -> PaymentOrderCheckoutResponse:
    """Create an internal payment order + Razorpay Test Mode order from authoritative balance."""
    enr = db.scalar(select(Enrollment).where(Enrollment.id == payload.enrollment_id).with_for_update())
    if enr is None:
        raise NotFoundError("Enrollment not found.")
    assert_can_access_enrollment(db, actor, enr.learner_id, allow_parent=False)

    learner = db.get(Learner, enr.learner_id)
    course = db.get(Course, enr.course_id)
    requested_inr = q2(payload.amount)
    paise = rupees_to_paise(requested_inr)

    # Idempotency check
    idem_key = (payload.idempotency_key or f"{actor.id}-{enr.id}-{uuid.uuid4().hex}").strip()
    existing = db.scalar(select(PaymentOrder).where(PaymentOrder.idempotency_key == idem_key))
    if existing is not None:
        return PaymentOrderCheckoutResponse(
            payment_order_id=existing.id,
            order_ref=existing.order_ref,
            razorpay_order_id=existing.razorpay_order_id,
            razorpay_key_id=settings.razorpay_key_id,
            amount_inr=existing.amount_inr,
            amount_paise=existing.amount_paise,
            currency=existing.currency,
            payment_mode=existing.payment_mode,
            enrollment_id=existing.enrollment_id,
            learner_name=learner.full_name if learner else "",
            learner_email=learner.email if learner else None,
            learner_phone=learner.phone if learner else None,
            description=f"{course.name if course else 'Course'} ({existing.installment_label or 'Installment'})",
        )

    # Validate against authoritative balance (unless extra lessons purchase)
    if payload.extra_lesson_qty:
        if course is None or course.extra_lesson_price is None:
            raise ConflictError("Course does not have an extra lesson price configured.")
        expected = q2(course.extra_lesson_price * payload.extra_lesson_qty)
        if requested_inr != expected:
            raise BadRequestError(f"Exact extra lesson fee must be INR {expected:.2f}.")
    else:
        amounts = _enrollment_amounts(db, enr)
        if amounts["outstanding"] <= Decimal("0.00"):
            raise ConflictError("This enrollment has no outstanding balance.")
        if requested_inr > amounts["outstanding"]:
            raise ConflictError(
                f"Amount INR {requested_inr:.2f} exceeds outstanding balance INR {amounts['outstanding']:.2f}."
            )

    client = razorpay_client or get_razorpay_client()
    order_ref = _next_code("FG-ORD")
    rzp_order = client.order.create(
        {
            "amount": paise,
            "currency": settings.payment_currency,
            "receipt": order_ref,
            "notes": {
                "enrollment_id": str(enr.id),
                "learner_id": str(enr.learner_id),
                "payment_mode": settings.payment_mode,
            },
        }
    )

    po = PaymentOrder(
        order_ref=order_ref,
        idempotency_key=idem_key,
        learner_id=enr.learner_id,
        enrollment_id=enr.id,
        gateway="razorpay",
        payment_mode=settings.payment_mode.lower(),
        razorpay_order_id=rzp_order["id"],
        currency=settings.payment_currency,
        amount_inr=requested_inr,
        amount_paise=paise,
        installment_label=payload.installment_label,
        extra_lesson_qty=payload.extra_lesson_qty,
        status=PaymentOrderStatus.CREATED.value,
        created_by_user_id=actor.id,
    )
    db.add(po)
    db.commit()
    db.refresh(po)

    return PaymentOrderCheckoutResponse(
        payment_order_id=po.id,
        order_ref=po.order_ref,
        razorpay_order_id=po.razorpay_order_id,
        razorpay_key_id=settings.razorpay_key_id,
        amount_inr=po.amount_inr,
        amount_paise=po.amount_paise,
        currency=po.currency,
        payment_mode=po.payment_mode,
        enrollment_id=po.enrollment_id,
        learner_name=learner.full_name if learner else "",
        learner_email=learner.email if learner else None,
        learner_phone=learner.phone if learner else None,
        description=f"{course.name if course else 'Course'} ({po.installment_label or 'Installment'})",
    )


def _record_verified_gateway_payment(
    db: Session,
    *,
    po: PaymentOrder,
    razorpay_payment_id: str,
    rzp_payment: dict,
    actor_id: UUID | None,
) -> Payment:
    # Idempotency: return existing payment if already recorded
    existing = db.scalar(
        select(Payment).options(selectinload(Payment.receipt), selectinload(Payment.refunds)).where(
            Payment.razorpay_payment_id == razorpay_payment_id
        )
    )
    if existing is not None:
        return existing

    if rzp_payment.get("order_id") != po.razorpay_order_id:
        raise ConflictError("Payment order ID does not match the expected order.")
    if rzp_payment.get("currency") != po.currency:
        raise ConflictError("Payment currency mismatch.")
    if int(rzp_payment.get("amount", -1)) != po.amount_paise:
        raise ConflictError("Payment amount mismatch.")

    rzp_status = (rzp_payment.get("status") or "").lower()
    if rzp_status == "captured":
        internal_status = PaymentStatus.CAPTURED.value
    elif rzp_status == "authorized":
        internal_status = PaymentStatus.AUTHORIZED.value
    elif rzp_status == "failed":
        internal_status = PaymentStatus.FAILED.value
    else:
        raise ConflictError(f"Unsupported payment status from gateway: {rzp_status}")

    enr = db.scalar(select(Enrollment).where(Enrollment.id == po.enrollment_id).with_for_update())
    amounts = _enrollment_amounts(db, enr) if enr else {"outstanding": po.amount_inr}
    discrepancy = False
    discrepancy_note = None
    if internal_status == PaymentStatus.CAPTURED.value and not po.extra_lesson_qty and po.amount_inr > amounts["outstanding"]:
        discrepancy = True
        discrepancy_note = (
            f"Captured amount INR {po.amount_inr:.2f} exceeded current outstanding balance INR {amounts['outstanding']:.2f}. "
            "Flagged for reconciliation."
        )

    is_test = po.payment_mode == "test"
    payment = Payment(
        payment_ref=_next_code("FG-PAY"),
        learner_id=po.learner_id,
        enrollment_id=po.enrollment_id,
        invoice_id=po.invoice_id,
        payment_order_id=po.id,
        razorpay_order_id=po.razorpay_order_id,
        razorpay_payment_id=razorpay_payment_id,
        amount=po.amount_inr,
        currency=po.currency,
        method=PaymentMethod.RAZORPAY.value,
        source=PaymentSource.GATEWAY_TEST.value if is_test else PaymentSource.GATEWAY_LIVE.value,
        status=internal_status,
        is_test_mode=is_test,
        discrepancy_flagged=discrepancy,
        discrepancy_note=discrepancy_note,
        external_reference=razorpay_payment_id,
        payment_date=date.today(),
        notes=f"Razorpay {po.payment_mode} verification ({rzp_status})",
        recorded_by_user_id=actor_id,
    )
    db.add(payment)
    db.flush()

    if internal_status == PaymentStatus.CAPTURED.value:
        po.status = PaymentOrderStatus.PAID.value
        _ensure_receipt(db, payment)
        if po.extra_lesson_qty:
            _allocate_extra_credits_once(db, payment, po.extra_lesson_qty)
        _sync_invoice_statuses(db, po.enrollment_id)
    elif internal_status == PaymentStatus.FAILED.value:
        po.status = PaymentOrderStatus.FAILED.value

    db.commit()
    db.refresh(payment)
    return payment


def verify_razorpay_payment(
    db: Session,
    payload: VerifyRazorpayPaymentRequest,
    actor: User,
    razorpay_client=None,
) -> PaymentResponse:
    """Verify Razorpay HMAC signature + fetch authoritative payment status from Razorpay."""
    po = db.scalar(
        select(PaymentOrder).where(PaymentOrder.razorpay_order_id == payload.razorpay_order_id).with_for_update()
    )
    if po is None:
        raise NotFoundError("Payment order not found.")
    assert_can_access_enrollment(db, actor, po.learner_id, allow_parent=False)

    # Constant-time HMAC-SHA256 verification using server-stored order_id
    secret = (settings.razorpay_key_secret or "").encode("utf-8")
    message = f"{po.razorpay_order_id}|{payload.razorpay_payment_id}".encode("utf-8")
    expected_sig = hmac.new(secret, message, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected_sig, payload.razorpay_signature):
        raise BadRequestError("Invalid Razorpay payment signature.")

    client = razorpay_client or get_razorpay_client()
    rzp_payment = client.payment.fetch(payload.razorpay_payment_id)
    payment = _record_verified_gateway_payment(
        db,
        po=po,
        razorpay_payment_id=payload.razorpay_payment_id,
        rzp_payment=rzp_payment,
        actor_id=actor.id,
    )
    return _serialize_payment(db, payment)


def reconcile_payment(db: Session, payment_id: UUID, razorpay_client=None) -> PaymentResponse:
    payment = db.get(Payment, payment_id)
    if payment is None:
        raise NotFoundError("Payment not found.")
    if not payment.razorpay_payment_id:
        raise ConflictError("Only gateway payments can be reconciled with Razorpay.")
    po = db.get(PaymentOrder, payment.payment_order_id) if payment.payment_order_id else None
    client = razorpay_client or get_razorpay_client()
    rzp_payment = client.payment.fetch(payment.razorpay_payment_id)
    rzp_status = (rzp_payment.get("status") or "").lower()

    if rzp_status == "captured" and payment.status != PaymentStatus.CAPTURED.value:
        payment.status = PaymentStatus.CAPTURED.value
        if po:
            po.status = PaymentOrderStatus.PAID.value
            if po.extra_lesson_qty:
                _allocate_extra_credits_once(db, payment, po.extra_lesson_qty)
        _ensure_receipt(db, payment)
        _sync_invoice_statuses(db, payment.enrollment_id)
        db.commit()
        db.refresh(payment)
    elif rzp_status == "failed" and payment.status == PaymentStatus.AUTHORIZED.value:
        payment.status = PaymentStatus.FAILED.value
        if po:
            po.status = PaymentOrderStatus.FAILED.value
        db.commit()
        db.refresh(payment)
    return _serialize_payment(db, payment)


def record_manual_payment(db: Session, payload: ManualPaymentCreate, admin: User) -> PaymentResponse:
    if payload.method == PaymentMethod.RAZORPAY:
        raise BadRequestError("Use the Razorpay checkout flow for online gateway payments.")
    enr = db.scalar(select(Enrollment).where(Enrollment.id == payload.enrollment_id).with_for_update())
    if enr is None:
        raise NotFoundError("Enrollment not found.")
    amount = q2(payload.amount)
    if not payload.extra_lesson_qty:
        amounts = _enrollment_amounts(db, enr)
        if amounts["outstanding"] <= Decimal("0.00"):
            raise ConflictError("Enrollment is already fully paid.")
        if amount > amounts["outstanding"]:
            raise ConflictError(
                f"Amount INR {amount:.2f} exceeds outstanding balance INR {amounts['outstanding']:.2f}."
            )

    payment = Payment(
        payment_ref=_next_code("FG-MAN"),
        learner_id=enr.learner_id,
        enrollment_id=enr.id,
        amount=amount,
        currency=settings.payment_currency,
        method=payload.method.value,
        source=PaymentSource.MANUAL_OFFLINE.value,
        status=PaymentStatus.CAPTURED.value,
        is_test_mode=False,
        external_reference=payload.external_reference,
        payment_date=payload.payment_date or date.today(),
        notes=payload.notes,
        recorded_by_user_id=admin.id,
    )
    db.add(payment)
    db.flush()
    _ensure_receipt(db, payment)
    if payload.extra_lesson_qty:
        _allocate_extra_credits_once(db, payment, payload.extra_lesson_qty)
    _sync_invoice_statuses(db, enr.id)
    db.commit()
    db.refresh(payment)
    return _serialize_payment(db, payment)


def refund_payment(
    db: Session,
    payment_id: UUID,
    payload: RefundRequest,
    admin: User,
    razorpay_client=None,
) -> PaymentResponse:
    payment = db.scalar(
        select(Payment).options(selectinload(Payment.refunds)).where(Payment.id == payment_id).with_for_update()
    )
    if payment is None:
        raise NotFoundError("Payment not found.")
    if payment.status not in (PaymentStatus.CAPTURED.value, PaymentStatus.PARTIALLY_REFUNDED.value):
        raise ConflictError("Only captured payments can be refunded.")

    already_refunded = q2(
        sum((r.amount for r in payment.refunds if r.status != RefundStatus.FAILED.value), Decimal("0.00"))
    )
    refund_amount = q2(payload.amount)
    max_refundable = q2(payment.amount - already_refunded)
    if refund_amount > max_refundable:
        raise ConflictError(f"Refund INR {refund_amount:.2f} exceeds refundable balance INR {max_refundable:.2f}.")

    rzp_refund_id = None
    ref_status = RefundStatus.PROCESSED.value
    if payment.razorpay_payment_id:
        client = razorpay_client or get_razorpay_client()
        rzp_res = client.payment.refund(
            payment.razorpay_payment_id,
            {"amount": rupees_to_paise(refund_amount), "notes": {"reason": payload.reason}},
        )
        rzp_refund_id = rzp_res.get("id")
        ref_status = RefundStatus.PROCESSED.value if rzp_res.get("status") == "processed" else RefundStatus.REQUESTED.value

    ref = Refund(
        payment_id=payment.id,
        razorpay_refund_id=rzp_refund_id,
        amount=refund_amount,
        reason=payload.reason,
        status=ref_status,
        processed_at=utc_now() if ref_status == RefundStatus.PROCESSED.value else None,
        recorded_by_user_id=admin.id,
    )
    db.add(ref)
    db.flush()

    total_processed = q2(already_refunded + (refund_amount if ref_status == RefundStatus.PROCESSED.value else Decimal("0.00")))
    if total_processed >= payment.amount:
        payment.status = PaymentStatus.REFUNDED.value
    elif total_processed > Decimal("0.00"):
        payment.status = PaymentStatus.PARTIALLY_REFUNDED.value

    _sync_invoice_statuses(db, payment.enrollment_id)
    db.commit()
    db.refresh(payment)
    return _serialize_payment(db, payment)


def handle_razorpay_webhook(db: Session, raw_body: bytes, signature: str, event_id: str | None) -> dict:
    secret = (settings.razorpay_webhook_secret or "").strip()
    if not secret:
        raise ConflictError("Razorpay webhook secret is not configured.")
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    if not signature or not hmac.compare_digest(expected, signature):
        raise BadRequestError("Invalid webhook signature.")

    data = json.loads(raw_body.decode("utf-8"))
    event_type = data.get("event", "")
    eid = event_id or hashlib.sha256(raw_body).hexdigest()
    if db.scalar(select(PaymentWebhookEvent.id).where(PaymentWebhookEvent.event_id == eid)) is not None:
        return {"status": "duplicate_ignored", "event_id": eid}

    db.add(PaymentWebhookEvent(event_id=eid, event_type=event_type, payload_json=raw_body.decode("utf-8")))
    pay_entity = data.get("payload", {}).get("payment", {}).get("entity")
    if pay_entity and event_type in ("payment.captured", "payment.failed"):
        order_id = pay_entity.get("order_id")
        if order_id:
            po = db.scalar(select(PaymentOrder).where(PaymentOrder.razorpay_order_id == order_id).with_for_update())
            if po is not None:
                _record_verified_gateway_payment(
                    db, po=po, razorpay_payment_id=pay_entity["id"], rzp_payment=pay_entity, actor_id=None
                )
                return {"status": "processed", "event_id": eid, "event_type": event_type}

    db.commit()
    return {"status": "acknowledged", "event_id": eid, "event_type": event_type}


def list_payments(
    db: Session,
    actor: User,
    *,
    enrollment_id: UUID | None = None,
    learner_id: UUID | None = None,
    status_filter: str | None = None,
    method: str | None = None,
) -> list[PaymentResponse]:
    stmt = (
        select(Payment)
        .options(selectinload(Payment.receipt), selectinload(Payment.refunds))
        .order_by(Payment.created_at.desc())
    )
    if actor.role == UserRole.LEARNER.value:
        stmt = stmt.where(Payment.learner_id == actor.learner_id)
    elif actor.role == UserRole.PARENT.value:
        from backend.app.core.dependencies import get_linked_learner_ids
        lids = get_linked_learner_ids(db, actor)
        if not lids:
            return []
        stmt = stmt.where(Payment.learner_id.in_(lids))
    elif actor.role != UserRole.ADMIN.value:
        raise ForbiddenError("Not authorized to view payments.")

    if enrollment_id:
        stmt = stmt.where(Payment.enrollment_id == enrollment_id)
    if learner_id:
        if actor.role != UserRole.ADMIN.value:
            assert_can_access_enrollment(db, actor, learner_id, allow_parent=True)
        stmt = stmt.where(Payment.learner_id == learner_id)
    if status_filter:
        stmt = stmt.where(Payment.status == status_filter)
    if method:
        stmt = stmt.where(Payment.method == method)

    return [_serialize_payment(db, p) for p in db.scalars(stmt).all()]
