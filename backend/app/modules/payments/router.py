from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Request, status
from fastapi.responses import Response
from sqlalchemy.orm import Session, selectinload
from sqlalchemy import select

from backend.app.core.dependencies import (
    assert_can_access_enrollment,
    get_current_user,
    require_admin,
)
from backend.app.core.exceptions import NotFoundError
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.courses.models import Course
from backend.app.modules.enrollments.models import Enrollment
from backend.app.modules.learners.models import Learner
from backend.app.modules.payments import pdf, service
from backend.app.modules.payments.models import Invoice, Payment, Receipt
from backend.app.modules.payments.schemas import (
    BillingSettingResponse,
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

router = APIRouter(tags=["Payments & Billing"])
DB = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]
Admin = Annotated[User, Depends(require_admin)]


@router.get("/billing/settings", response_model=BillingSettingResponse)
def get_settings(db: DB, _: Admin) -> BillingSettingResponse:
    return BillingSettingResponse.model_validate(service.get_or_create_billing_settings(db))


@router.patch("/billing/settings", response_model=BillingSettingResponse)
def update_settings(payload: BillingSettingUpdate, db: DB, _: Admin) -> BillingSettingResponse:
    return BillingSettingResponse.model_validate(service.update_billing_settings(db, payload))


@router.get("/billing/enrollments/{enrollment_id}/summary", response_model=EnrollmentBillingSummary)
def get_enrollment_summary(enrollment_id: UUID, db: DB, user: CurrentUser) -> EnrollmentBillingSummary:
    return service.get_enrollment_billing_summary(db, enrollment_id, user)


@router.get("/billing/enrollments/{enrollment_id}/payments", response_model=list[PaymentResponse])
def get_enrollment_payments(enrollment_id: UUID, db: DB, user: CurrentUser) -> list[PaymentResponse]:
    enr = db.get(Enrollment, enrollment_id)
    if enr is None:
        raise NotFoundError("Enrollment not found.")
    assert_can_access_enrollment(db, user, enr.learner_id, allow_parent=True)
    return service.list_payments(db, user, enrollment_id=enrollment_id)


@router.get("/payments", response_model=list[PaymentResponse])
def list_payments(
    db: DB,
    user: CurrentUser,
    learner_id: UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    method: str | None = Query(default=None),
) -> list[PaymentResponse]:
    return service.list_payments(db, user, learner_id=learner_id, status_filter=status_filter, method=method)


@router.post("/payments/orders", response_model=PaymentOrderCheckoutResponse, status_code=status.HTTP_201_CREATED)
def create_order(payload: CreatePaymentOrderRequest, db: DB, user: CurrentUser) -> PaymentOrderCheckoutResponse:
    return service.create_payment_order(db, payload, user)


@router.post("/payments/verify", response_model=PaymentResponse)
def verify_payment(payload: VerifyRazorpayPaymentRequest, db: DB, user: CurrentUser) -> PaymentResponse:
    return service.verify_razorpay_payment(db, payload, user)


@router.post("/payments/manual", response_model=PaymentResponse, status_code=status.HTTP_201_CREATED)
def record_manual(payload: ManualPaymentCreate, db: DB, admin: Admin) -> PaymentResponse:
    return service.record_manual_payment(db, payload, admin)


@router.get("/payments/{payment_id}", response_model=PaymentResponse)
def get_payment(payment_id: UUID, db: DB, user: CurrentUser) -> PaymentResponse:
    pay = db.scalar(
        select(Payment).options(selectinload(Payment.receipt), selectinload(Payment.refunds)).where(Payment.id == payment_id)
    )
    if pay is None:
        raise NotFoundError("Payment not found.")
    assert_can_access_enrollment(db, user, pay.learner_id, allow_parent=True)
    return service._serialize_payment(db, pay)


@router.post("/payments/{payment_id}/reconcile", response_model=PaymentResponse)
def reconcile(payment_id: UUID, db: DB, _: Admin) -> PaymentResponse:
    return service.reconcile_payment(db, payment_id)


@router.post("/payments/{payment_id}/refund", response_model=PaymentResponse)
def refund(payment_id: UUID, payload: RefundRequest, db: DB, admin: Admin) -> PaymentResponse:
    return service.refund_payment(db, payment_id, payload, admin)


@router.post("/payments/webhooks/razorpay")
async def razorpay_webhook(
    request: Request,
    db: DB,
    x_razorpay_signature: str = Header(default=""),
    x_razorpay_event_id: str | None = Header(default=None),
) -> dict:
    raw = await request.body()
    return service.handle_razorpay_webhook(db, raw, x_razorpay_signature, x_razorpay_event_id)


@router.get("/invoices", response_model=list[InvoiceResponse])
def list_invoices(
    db: DB,
    user: CurrentUser,
    learner_id: UUID | None = Query(default=None),
) -> list[InvoiceResponse]:
    return service.list_invoices(db, user, learner_id=learner_id)


@router.post("/invoices", response_model=InvoiceResponse, status_code=status.HTTP_201_CREATED)
def create_invoice(payload: CreateInvoiceRequest, db: DB, _: Admin) -> InvoiceResponse:
    return service.create_invoice(db, payload)


@router.get("/invoices/{invoice_id}", response_model=InvoiceResponse)
def get_invoice(invoice_id: UUID, db: DB, user: CurrentUser) -> InvoiceResponse:
    inv = db.scalar(select(Invoice).options(selectinload(Invoice.items)).where(Invoice.id == invoice_id))
    if inv is None:
        raise NotFoundError("Invoice not found.")
    assert_can_access_enrollment(db, user, inv.learner_id, allow_parent=True)
    return service._serialize_invoice(db, inv)


@router.get("/invoices/{invoice_id}/pdf")
def download_invoice_pdf(invoice_id: UUID, db: DB, user: CurrentUser) -> Response:
    inv = db.scalar(select(Invoice).options(selectinload(Invoice.items)).where(Invoice.id == invoice_id))
    if inv is None:
        raise NotFoundError("Invoice not found.")
    assert_can_access_enrollment(db, user, inv.learner_id, allow_parent=True)
    learner = db.get(Learner, inv.learner_id)
    enr = db.get(Enrollment, inv.enrollment_id)
    course = db.get(Course, enr.course_id) if enr else None
    setting = service.get_or_create_billing_settings(db)
    content = pdf.build_invoice_pdf(
        invoice=inv,
        learner_name=learner.full_name if learner else "",
        course_name=course.name if course else "",
        setting=setting,
    )
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{inv.invoice_number}.pdf"'},
    )


@router.get("/receipts/{receipt_id}/pdf")
def download_receipt_pdf(receipt_id: UUID, db: DB, user: CurrentUser) -> Response:
    rec = db.get(Receipt, receipt_id)
    if rec is None:
        raise NotFoundError("Receipt not found.")
    pay = db.get(Payment, rec.payment_id)
    if pay is None:
        raise NotFoundError("Payment not found.")
    assert_can_access_enrollment(db, user, pay.learner_id, allow_parent=True)
    learner = db.get(Learner, pay.learner_id)
    enr = db.get(Enrollment, pay.enrollment_id)
    course = db.get(Course, enr.course_id) if enr else None
    setting = service.get_or_create_billing_settings(db)
    content = pdf.build_receipt_pdf(
        receipt=rec,
        payment=pay,
        learner_name=learner.full_name if learner else "",
        course_name=course.name if course else "",
        setting=setting,
    )
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{rec.receipt_number}.pdf"'},
    )
