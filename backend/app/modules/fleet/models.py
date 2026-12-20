from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum
import uuid

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.database import Base, TimestampMixin


class MaintenanceType(StrEnum):
    ROUTINE = "ROUTINE"
    PREVENTIVE = "PREVENTIVE"
    REPAIR = "REPAIR"
    BREAKDOWN = "BREAKDOWN"


class MaintenanceStatus(StrEnum):
    SCHEDULED = "SCHEDULED"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class VehicleDocType(StrEnum):
    RC = "RC"
    INSURANCE = "INSURANCE"
    PUC = "PUC"
    FITNESS = "FITNESS"
    PERMIT = "PERMIT"


class ExpenseCategory(StrEnum):
    FUEL = "FUEL"
    MAINTENANCE = "MAINTENANCE"
    REPAIR = "REPAIR"
    INSURANCE = "INSURANCE"
    CLEANING = "CLEANING"
    PARKING = "PARKING"
    ADMIN = "ADMIN"
    OTHER = "OTHER"


class FinePaymentStatus(StrEnum):
    UNPAID = "UNPAID"
    PAID = "PAID"
    DISPUTED = "DISPUTED"


class VehicleMaintenance(Base, TimestampMixin):
    """Scheduled or completed maintenance/repair/breakdown record for an existing vehicle."""

    __tablename__ = "vehicle_maintenance"
    __table_args__ = (
        CheckConstraint("maintenance_type IN ('ROUTINE', 'PREVENTIVE', 'REPAIR', 'BREAKDOWN')", name="type_valid"),
        CheckConstraint("status IN ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')", name="status_valid"),
        CheckConstraint("cost >= 0", name="cost_nonneg"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("vehicles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    maintenance_type: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default=MaintenanceStatus.SCHEDULED.value, index=True)
    service_date: Mapped[date] = mapped_column(Date, nullable=False, default=date.today)
    odometer_reading: Mapped[int | None] = mapped_column(Integer, nullable=True)
    cost: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    service_provider: Mapped[str | None] = mapped_column(String(120), nullable=True)
    next_service_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    next_service_odometer: Mapped[int | None] = mapped_column(Integer, nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    recorded_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class VehicleDocument(Base, TimestampMixin):
    """Compliance documents (RC, Insurance, PUC, Fitness, Permit) per vehicle."""

    __tablename__ = "vehicle_documents"
    __table_args__ = (
        CheckConstraint("document_type IN ('RC', 'INSURANCE', 'PUC', 'FITNESS', 'PERMIT')", name="type_valid"),
        CheckConstraint("verification_status IN ('PENDING', 'VERIFIED', 'EXPIRED')", name="status_valid"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("vehicles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    document_type: Mapped[str] = mapped_column(String(20), nullable=False)
    document_number: Mapped[str] = mapped_column(String(80), nullable=False)
    issue_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    verification_status: Mapped[str] = mapped_column(String(20), nullable=False, default="VERIFIED")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class OperatingExpense(Base, TimestampMixin):
    """Unified operating expense ledger (fuel, maintenance, cleaning, parking, admin)."""

    __tablename__ = "operating_expenses"
    __table_args__ = (
        CheckConstraint(
            "category IN ('FUEL', 'MAINTENANCE', 'REPAIR', 'INSURANCE', 'CLEANING', 'PARKING', 'ADMIN', 'OTHER')",
            name="category_valid",
        ),
        CheckConstraint("amount >= 0", name="amount_nonneg"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    vehicle_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("vehicles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    maintenance_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("vehicle_maintenance.id", ondelete="SET NULL"), nullable=True, unique=True
    )
    category: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    expense_date: Mapped[date] = mapped_column(Date, nullable=False, default=date.today, index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    fuel_type: Mapped[str | None] = mapped_column(String(20), nullable=True)
    quantity: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    unit_price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    odometer_reading: Mapped[int | None] = mapped_column(Integer, nullable=True)
    receipt_reference: Mapped[str | None] = mapped_column(String(100), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    recorded_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class TrafficFine(Base, TimestampMixin):
    """Traffic violation records with candidate lesson attribution (never auto-charged)."""

    __tablename__ = "traffic_fines"
    __table_args__ = (
        CheckConstraint("amount >= 0", name="amount_nonneg"),
        CheckConstraint("payment_status IN ('UNPAID', 'PAID', 'DISPUTED')", name="status_valid"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("vehicles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    violation_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    fine_reference: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    payment_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=FinePaymentStatus.UNPAID.value, server_default=text("'UNPAID'")
    )
    confirmed_learner_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learners.id", ondelete="SET NULL"), nullable=True
    )
    confirmed_instructor_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("instructors.id", ondelete="SET NULL"), nullable=True
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
