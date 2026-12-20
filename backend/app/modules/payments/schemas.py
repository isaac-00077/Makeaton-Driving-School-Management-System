from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from backend.app.modules.payments.models import (
    PaymentMethod,
    PaymentSource,
    PaymentStatus,
    RefundStatus,
    TaxMode,
)


class BillingSettingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    business_name: str
    business_address: str
    gstin_placeholder: str
    default_gst_rate: Decimal
    tax_mode: TaxMode
    invoice_prefix: str
    receipt_prefix: str
    is_demo_mode: bool


class BillingSettingUpdate(BaseModel):
    business_name: str | None = Field(default=None, min_length=2, max_length=150)
    business_address: str | None = Field(default=None, min_length=5, max_length=1000)
    gstin_placeholder: str | None = Field(default=None, min_length=2, max_length=40)
    default_gst_rate: Decimal | None = Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)
    tax_mode: TaxMode | None = None
    is_demo_mode: bool | None = None


class InvoiceItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    item_type: str
    description: str
    quantity: int
    unit_price: Decimal
    line_total: Decimal
    extra_lesson_quantity: int | None = None


class InvoiceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    invoice_number: str
    learner_id: UUID
    learner_name: str | None = None
    enrollment_id: UUID
    course_name: str | None = None
    issue_date: date
    due_date: date | None = None
    tax_mode: TaxMode
    subtotal_amount: Decimal
    discount_amount: Decimal
    taxable_amount: Decimal
    gst_rate: Decimal
    gst_amount: Decimal
    total_amount: Decimal
    status: str
    is_demo_document: bool
    notes: str | None = None
    created_at: datetime
    items: list[InvoiceItemResponse] = Field(default_factory=list)


class CreateInvoiceRequest(BaseModel):
    enrollment_id: UUID
    discount_amount: Decimal = Field(default=Decimal("0.00"), ge=0, max_digits=12, decimal_places=2)
    due_date: date | None = None
    extra_lesson_qty: int | None = Field(default=None, gt=0, le=100)
    notes: str | None = Field(default=None, max_length=1000)


class ReceiptResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    receipt_number: str
    payment_id: UUID
    issued_at: datetime
    amount: Decimal
    is_demo_document: bool


class RefundResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    payment_id: UUID
    razorpay_refund_id: str | None = None
    amount: Decimal
    reason: str
    status: RefundStatus
    processed_at: datetime | None = None
    created_at: datetime


class PaymentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    payment_ref: str
    learner_id: UUID
    learner_name: str | None = None
    enrollment_id: UUID
    course_name: str | None = None
    invoice_id: UUID | None = None
    razorpay_order_id: str | None = None
    razorpay_payment_id: str | None = None
    amount: Decimal
    currency: str
    method: PaymentMethod
    source: PaymentSource
    status: PaymentStatus
    is_test_mode: bool
    discrepancy_flagged: bool
    discrepancy_note: str | None = None
    external_reference: str | None = None
    payment_date: date
    notes: str | None = None
    extra_credits_allocated: bool
    created_at: datetime
    receipt: ReceiptResponse | None = None
    refunds: list[RefundResponse] = Field(default_factory=list)


class EnrollmentBillingSummary(BaseModel):
    enrollment_id: UUID
    learner_id: UUID
    learner_name: str
    course_name: str
    agreed_course_fee: Decimal
    additional_charges: Decimal
    total_payable: Decimal
    amount_paid: Decimal
    amount_refunded: Decimal
    net_paid: Decimal
    outstanding_balance: Decimal
    half_installment_suggested: Decimal
    payment_status: str  # UNPAID | PARTIALLY_PAID | PAID | PARTIALLY_REFUNDED | REFUNDED
    government_fees_separate: Decimal
    test_mode_paid: Decimal
    manual_paid: Decimal
    invoices: list[InvoiceResponse] = Field(default_factory=list)


class CreatePaymentOrderRequest(BaseModel):
    enrollment_id: UUID
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    installment_label: str | None = Field(default=None, max_length=60)
    extra_lesson_qty: int | None = Field(default=None, gt=0, le=100)
    idempotency_key: str | None = Field(default=None, max_length=120)


class PaymentOrderCheckoutResponse(BaseModel):
    payment_order_id: UUID
    order_ref: str
    razorpay_order_id: str
    razorpay_key_id: str
    amount_inr: Decimal
    amount_paise: int
    currency: str
    payment_mode: str
    enrollment_id: UUID
    learner_name: str
    learner_email: str | None = None
    learner_phone: str | None = None
    description: str


class VerifyRazorpayPaymentRequest(BaseModel):
    razorpay_order_id: str = Field(min_length=3, max_length=80)
    razorpay_payment_id: str = Field(min_length=3, max_length=80)
    razorpay_signature: str = Field(min_length=10, max_length=256)


class ManualPaymentCreate(BaseModel):
    enrollment_id: UUID
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    method: PaymentMethod
    payment_date: date | None = None
    external_reference: str | None = Field(default=None, max_length=120)
    notes: str | None = Field(default=None, max_length=1000)
    extra_lesson_qty: int | None = Field(default=None, gt=0, le=100)


class RefundRequest(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    reason: str = Field(min_length=3, max_length=1000)
