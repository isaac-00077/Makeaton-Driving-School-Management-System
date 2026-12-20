from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.database import Base, TimestampMixin, utc_now


class TaxMode(StrEnum):
    EXCLUSIVE = "EXCLUSIVE"
    INCLUSIVE = "INCLUSIVE"


class InvoiceStatus(StrEnum):
    ISSUED = "ISSUED"
    PARTIALLY_PAID = "PARTIALLY_PAID"
    PAID = "PAID"
    CANCELLED = "CANCELLED"
    REFUNDED = "REFUNDED"
    PARTIALLY_REFUNDED = "PARTIALLY_REFUNDED"


class PaymentOrderStatus(StrEnum):
    CREATED = "CREATED"
    PAID = "PAID"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"
    EXPIRED = "EXPIRED"


class PaymentStatus(StrEnum):
    AUTHORIZED = "AUTHORIZED"
    CAPTURED = "CAPTURED"
    FAILED = "FAILED"
    REFUNDED = "REFUNDED"
    PARTIALLY_REFUNDED = "PARTIALLY_REFUNDED"


class PaymentMethod(StrEnum):
    RAZORPAY = "RAZORPAY"
    CASH = "CASH"
    UPI = "UPI"
    CARD = "CARD"
    BANK_TRANSFER = "BANK_TRANSFER"


class PaymentSource(StrEnum):
    GATEWAY_TEST = "GATEWAY_TEST"
    GATEWAY_LIVE = "GATEWAY_LIVE"
    MANUAL_OFFLINE = "MANUAL_OFFLINE"


class RefundStatus(StrEnum):
    REQUESTED = "REQUESTED"
    PROCESSED = "PROCESSED"
    FAILED = "FAILED"


class BillingSetting(Base, TimestampMixin):
    """Singleton configurable billing, tax, and demonstration metadata."""

    __tablename__ = "billing_settings"
    __table_args__ = (
        CheckConstraint("default_gst_rate >= 0 AND default_gst_rate <= 100", name="gst_rate_valid"),
        CheckConstraint("tax_mode IN ('EXCLUSIVE', 'INCLUSIVE')", name="tax_mode_valid"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    business_name: Mapped[str] = mapped_column(String(150), nullable=False, default="FirstGear Driving School (Demo)")
    business_address: Mapped[str] = mapped_column(Text, nullable=False, default="Pune, Maharashtra, India (Demo Address)")
    gstin_placeholder: Mapped[str] = mapped_column(String(40), nullable=False, default="DEMO-GSTIN-NOT-REGISTERED")
    default_gst_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("0.00"))
    tax_mode: Mapped[str] = mapped_column(String(20), nullable=False, default=TaxMode.EXCLUSIVE.value)
    invoice_prefix: Mapped[str] = mapped_column(String(20), nullable=False, default="FG-INV")
    receipt_prefix: Mapped[str] = mapped_column(String(20), nullable=False, default="FG-RCP")
    is_demo_mode: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))


class Invoice(Base, TimestampMixin):
    """Immutable billing snapshot for an enrollment or extra-lesson charge (excludes govt fees)."""

    __tablename__ = "invoices"
    __table_args__ = (
        CheckConstraint("subtotal_amount >= 0", name="subtotal_nonneg"),
        CheckConstraint("discount_amount >= 0", name="discount_nonneg"),
        CheckConstraint("taxable_amount >= 0", name="taxable_nonneg"),
        CheckConstraint("gst_rate >= 0 AND gst_rate <= 100", name="gst_rate_valid"),
        CheckConstraint("gst_amount >= 0", name="gst_nonneg"),
        CheckConstraint("total_amount >= 0", name="total_nonneg"),
        CheckConstraint(
            "status IN ('ISSUED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED')",
            name="status_valid",
        ),
        Index("ix_invoices_learner_created", "learner_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    invoice_number: Mapped[str] = mapped_column(String(50), nullable=False, unique=True, index=True)
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("enrollments.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    issue_date: Mapped[date] = mapped_column(Date, nullable=False, default=date.today)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    tax_mode: Mapped[str] = mapped_column(String(20), nullable=False, default=TaxMode.EXCLUSIVE.value)
    subtotal_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    discount_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    taxable_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    gst_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("0.00"))
    gst_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    total_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default=InvoiceStatus.ISSUED.value, index=True)
    is_demo_document: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    items: Mapped[list["InvoiceItem"]] = relationship(
        "InvoiceItem", back_populates="invoice", cascade="all, delete-orphan", order_by="InvoiceItem.created_at"
    )


class InvoiceItem(Base):
    """Immutable line-item snapshot attached to an invoice."""

    __tablename__ = "invoice_items"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="qty_positive"),
        CheckConstraint("unit_price >= 0", name="unit_price_nonneg"),
        CheckConstraint("line_total >= 0", name="line_total_nonneg"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    invoice_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False, index=True
    )
    item_type: Mapped[str] = mapped_column(String(40), nullable=False)  # COURSE_FEE | EXTRA_LESSONS | LICENCE_ASSISTANCE | OTHER
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    line_total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    extra_lesson_quantity: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    invoice: Mapped[Invoice] = relationship("Invoice", back_populates="items")


class PaymentOrder(Base, TimestampMixin):
    """Internal payment order linked 1:1 to a Razorpay order."""

    __tablename__ = "payment_orders"
    __table_args__ = (
        CheckConstraint("amount_inr > 0", name="amount_inr_positive"),
        CheckConstraint("amount_paise > 0", name="amount_paise_positive"),
        CheckConstraint(
            "status IN ('CREATED', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED')",
            name="status_valid",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    order_ref: Mapped[str] = mapped_column(String(60), nullable=False, unique=True, index=True)
    idempotency_key: Mapped[str] = mapped_column(String(120), nullable=False, unique=True, index=True)
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("enrollments.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    invoice_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("invoices.id", ondelete="SET NULL"), nullable=True, index=True
    )
    gateway: Mapped[str] = mapped_column(String(30), nullable=False, default="razorpay")
    payment_mode: Mapped[str] = mapped_column(String(20), nullable=False, default="test")
    razorpay_order_id: Mapped[str] = mapped_column(String(80), nullable=False, unique=True, index=True)
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="INR")
    amount_inr: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    amount_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    installment_label: Mapped[str | None] = mapped_column(String(60), nullable=True)
    extra_lesson_qty: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default=PaymentOrderStatus.CREATED.value, index=True)
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class Payment(Base, TimestampMixin):
    """Authoritative ledger entry for gateway-verified or manually recorded payments."""

    __tablename__ = "payments"
    __table_args__ = (
        CheckConstraint("amount > 0", name="amount_positive"),
        CheckConstraint(
            "method IN ('RAZORPAY', 'CASH', 'UPI', 'CARD', 'BANK_TRANSFER')",
            name="method_valid",
        ),
        CheckConstraint(
            "source IN ('GATEWAY_TEST', 'GATEWAY_LIVE', 'MANUAL_OFFLINE')",
            name="source_valid",
        ),
        CheckConstraint(
            "status IN ('AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED')",
            name="status_valid",
        ),
        Index("ix_payments_enrollment_status", "enrollment_id", "status"),
        Index("ix_payments_date", "payment_date"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    payment_ref: Mapped[str] = mapped_column(String(60), nullable=False, unique=True, index=True)
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("enrollments.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    invoice_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("invoices.id", ondelete="SET NULL"), nullable=True, index=True
    )
    payment_order_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("payment_orders.id", ondelete="SET NULL"), nullable=True, index=True
    )
    razorpay_order_id: Mapped[str | None] = mapped_column(String(80), nullable=True, index=True)
    razorpay_payment_id: Mapped[str | None] = mapped_column(String(80), nullable=True, unique=True, index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="INR")
    method: Mapped[str] = mapped_column(String(30), nullable=False)
    source: Mapped[str] = mapped_column(String(30), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    is_test_mode: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    discrepancy_flagged: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    discrepancy_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    external_reference: Mapped[str | None] = mapped_column(String(120), nullable=True)
    payment_date: Mapped[date] = mapped_column(Date, nullable=False, default=date.today)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    recorded_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    extra_credits_allocated: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )

    refunds: Mapped[list["Refund"]] = relationship("Refund", back_populates="payment")
    receipt: Mapped["Receipt | None"] = relationship("Receipt", back_populates="payment", uselist=False)


class Refund(Base, TimestampMixin):
    """Partial or full refund tied to a captured payment."""

    __tablename__ = "refunds"
    __table_args__ = (
        CheckConstraint("amount > 0", name="amount_positive"),
        CheckConstraint("status IN ('REQUESTED', 'PROCESSED', 'FAILED')", name="status_valid"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    payment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("payments.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    razorpay_refund_id: Mapped[str | None] = mapped_column(String(80), nullable=True, unique=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default=RefundStatus.REQUESTED.value)
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    recorded_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    payment: Mapped[Payment] = relationship("Payment", back_populates="refunds")


class Receipt(Base):
    """Immutable receipt generated once per captured payment."""

    __tablename__ = "receipts"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    receipt_number: Mapped[str] = mapped_column(String(50), nullable=False, unique=True, index=True)
    payment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("payments.id", ondelete="RESTRICT"), nullable=False, unique=True, index=True
    )
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    is_demo_document: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))

    payment: Mapped[Payment] = relationship("Payment", back_populates="receipt")


class PaymentWebhookEvent(Base):
    """Deduplicated Razorpay webhook event store."""

    __tablename__ = "payment_webhook_events"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    event_id: Mapped[str] = mapped_column(String(120), nullable=False, unique=True, index=True)
    event_type: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    processed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
