from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from backend.app.modules.fleet.models import (
    ExpenseCategory,
    FinePaymentStatus,
    MaintenanceStatus,
    MaintenanceType,
    VehicleDocType,
)


class MaintenanceCreate(BaseModel):
    vehicle_id: UUID
    maintenance_type: MaintenanceType
    status: MaintenanceStatus = MaintenanceStatus.SCHEDULED
    service_date: date
    odometer_reading: int | None = Field(default=None, ge=0)
    cost: Decimal = Field(default=Decimal("0.00"), ge=0, max_digits=12, decimal_places=2)
    service_provider: str | None = Field(default=None, max_length=120)
    next_service_date: date | None = None
    next_service_odometer: int | None = Field(default=None, ge=0)
    description: str | None = Field(default=None, max_length=2000)
    mark_vehicle_unavailable: bool = False


class MaintenanceUpdate(BaseModel):
    status: MaintenanceStatus | None = None
    odometer_reading: int | None = Field(default=None, ge=0)
    cost: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    service_provider: str | None = Field(default=None, max_length=120)
    next_service_date: date | None = None
    next_service_odometer: int | None = Field(default=None, ge=0)
    description: str | None = Field(default=None, max_length=2000)


class MaintenanceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    vehicle_id: UUID
    vehicle_label: str | None = None
    maintenance_type: MaintenanceType
    status: MaintenanceStatus
    service_date: date
    odometer_reading: int | None = None
    cost: Decimal
    service_provider: str | None = None
    next_service_date: date | None = None
    next_service_odometer: int | None = None
    description: str | None = None
    created_at: datetime


class VehicleDocCreate(BaseModel):
    vehicle_id: UUID
    document_type: VehicleDocType
    document_number: str = Field(min_length=2, max_length=80)
    issue_date: date | None = None
    expiry_date: date | None = None
    verification_status: str = "VERIFIED"
    notes: str | None = Field(default=None, max_length=1000)


class VehicleDocResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    vehicle_id: UUID
    vehicle_label: str | None = None
    document_type: VehicleDocType
    document_number: str
    issue_date: date | None = None
    expiry_date: date | None = None
    verification_status: str
    notes: str | None = None


class ExpenseCreate(BaseModel):
    vehicle_id: UUID | None = None
    category: ExpenseCategory
    expense_date: date
    amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    fuel_type: str | None = Field(default=None, max_length=20)
    quantity: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    unit_price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    odometer_reading: int | None = Field(default=None, ge=0)
    receipt_reference: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=1000)


class ExpenseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    vehicle_id: UUID | None = None
    vehicle_label: str | None = None
    maintenance_id: UUID | None = None
    category: ExpenseCategory
    expense_date: date
    amount: Decimal
    fuel_type: str | None = None
    quantity: Decimal | None = None
    unit_price: Decimal | None = None
    odometer_reading: int | None = None
    receipt_reference: str | None = None
    notes: str | None = None
    created_at: datetime


class TrafficFineCreate(BaseModel):
    vehicle_id: UUID
    violation_time: AwareDatetime
    fine_reference: str = Field(min_length=2, max_length=80)
    amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    description: str = Field(min_length=3, max_length=1000)
    payment_status: FinePaymentStatus = FinePaymentStatus.UNPAID
    notes: str | None = Field(default=None, max_length=1000)


class TrafficFineResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    vehicle_id: UUID
    vehicle_label: str | None = None
    violation_time: datetime
    fine_reference: str
    amount: Decimal
    description: str
    payment_status: FinePaymentStatus
    confirmed_learner_id: UUID | None = None
    confirmed_instructor_id: UUID | None = None
    candidate_lessons: list[dict] = Field(default_factory=list)
    notes: str | None = None
