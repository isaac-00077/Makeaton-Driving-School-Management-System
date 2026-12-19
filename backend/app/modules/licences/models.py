from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum
import uuid

from sqlalchemy import (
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


class LicenceApplicationStatus(StrEnum):
    DOCUMENTS_PENDING = "DOCUMENTS_PENDING"
    DOCUMENTS_VERIFIED = "DOCUMENTS_VERIFIED"
    LL_APPLICATION_SUBMITTED = "LL_APPLICATION_SUBMITTED"
    LL_ISSUED = "LL_ISSUED"
    TRAINING_IN_PROGRESS = "TRAINING_IN_PROGRESS"
    READY_FOR_TEST = "READY_FOR_TEST"
    TEST_BOOKED = "TEST_BOOKED"
    TEST_FAILED = "TEST_FAILED"
    TEST_PASSED = "TEST_PASSED"
    DL_APPLICATION_SUBMITTED = "DL_APPLICATION_SUBMITTED"
    DL_ISSUED = "DL_ISSUED"
    CLOSED = "CLOSED"


class DrivingTestStatus(StrEnum):
    SCHEDULED = "SCHEDULED"
    PASSED = "PASSED"
    FAILED = "FAILED"
    ABSENT = "ABSENT"
    CANCELLED = "CANCELLED"


class ServiceMode(StrEnum):
    ASSISTED = "ASSISTED"
    TRACKING_ONLY = "TRACKING_ONLY"


class GovernmentFeeStatus(StrEnum):
    PENDING = "PENDING"
    PAID = "PAID"
    WAIVED = "WAIVED"
    REFUNDED = "REFUNDED"


class LicenceApplication(Base, TimestampMixin):
    """Internal licence workflow tracker (no direct Parivahan/RTO API integration)."""

    __tablename__ = "licence_applications"
    __table_args__ = (
        CheckConstraint("licence_category IN ('CAR', 'SCOOTER')", name="category_valid"),
        CheckConstraint("service_mode IN ('ASSISTED', 'TRACKING_ONLY')", name="service_mode_valid"),
        CheckConstraint(
            "status IN ('DOCUMENTS_PENDING', 'DOCUMENTS_VERIFIED', 'LL_APPLICATION_SUBMITTED', "
            "'LL_ISSUED', 'TRAINING_IN_PROGRESS', 'READY_FOR_TEST', 'TEST_BOOKED', 'TEST_FAILED', "
            "'TEST_PASSED', 'DL_APPLICATION_SUBMITTED', 'DL_ISSUED', 'CLOSED')",
            name="status_valid",
        ),
        Index(
            "uq_active_licence_app_learner_category",
            "learner_id",
            "licence_category",
            unique=True,
            postgresql_where=text("status NOT IN ('DL_ISSUED', 'CLOSED')"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    enrollment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("enrollments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    licence_category: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    service_mode: Mapped[str] = mapped_column(String(20), nullable=False, default="TRACKING_ONLY")
    status: Mapped[str] = mapped_column(
        String(30), nullable=False, default=LicenceApplicationStatus.DOCUMENTS_PENDING.value, index=True
    )
    external_reference: Mapped[str | None] = mapped_column(String(100), nullable=True)
    existing_ll_holder: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default=text("false")
    )
    readiness_override_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    learner_licence: Mapped["LearnerLicence | None"] = relationship(
        "LearnerLicence", back_populates="application", uselist=False
    )
    permanent_licence: Mapped["PermanentLicence | None"] = relationship(
        "PermanentLicence", back_populates="application", uselist=False
    )
    driving_tests: Mapped[list["DrivingTestAttempt"]] = relationship(
        "DrivingTestAttempt",
        back_populates="application",
        order_by="DrivingTestAttempt.attempt_number.desc()",
    )
    history: Mapped[list["LicenceStatusHistory"]] = relationship(
        "LicenceStatusHistory",
        back_populates="application",
        order_by="LicenceStatusHistory.changed_at.desc()",
    )
    government_fees: Mapped[list["GovernmentFeeRecord"]] = relationship(
        "GovernmentFeeRecord",
        back_populates="application",
        order_by="GovernmentFeeRecord.created_at.desc()",
    )


class LearnerLicence(Base, TimestampMixin):
    __tablename__ = "learner_licences"
    __table_args__ = (
        CheckConstraint("licence_category IN ('CAR', 'SCOOTER')", name="category_valid"),
        CheckConstraint("expiry_date >= issue_date", name="expiry_after_issue"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("licence_applications.id", ondelete="RESTRICT"), unique=True, nullable=False
    )
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    licence_category: Mapped[str] = mapped_column(String(20), nullable=False)
    application_reference: Mapped[str | None] = mapped_column(String(100), nullable=True)
    application_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    licence_number: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    issue_date: Mapped[date] = mapped_column(Date, nullable=False)
    suggested_expiry_date: Mapped[date] = mapped_column(Date, nullable=False)
    expiry_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    earliest_test_date: Mapped[date] = mapped_column(Date, nullable=False)
    issuing_authority: Mapped[str | None] = mapped_column(String(120), nullable=True)
    document_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learner_documents.id", ondelete="SET NULL"), nullable=True
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    application: Mapped["LicenceApplication"] = relationship("LicenceApplication", back_populates="learner_licence")


class DrivingTestAttempt(Base, TimestampMixin):
    """Confirmed RTO driving test appointment & official result (does NOT consume practical credits)."""

    __tablename__ = "driving_test_attempts"
    __table_args__ = (
        CheckConstraint("attempt_number > 0", name="attempt_number_positive"),
        CheckConstraint("end_time > appointment_time", name="positive_interval"),
        CheckConstraint(
            "status IN ('SCHEDULED', 'PASSED', 'FAILED', 'ABSENT', 'CANCELLED')",
            name="status_valid",
        ),
        CheckConstraint("recommended_extra_lessons >= 0", name="extra_lessons_nonnegative"),
        Index("ix_driving_test_attempts_vehicle_time", "vehicle_id", "appointment_time"),
        Index("ix_driving_test_attempts_instructor_time", "instructor_id", "appointment_time"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("licence_applications.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    enrollment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("enrollments.id", ondelete="SET NULL"), nullable=True
    )
    external_reference: Mapped[str | None] = mapped_column(String(100), nullable=True)
    rto_centre: Mapped[str] = mapped_column(String(150), nullable=False)
    appointment_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    instructor_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("instructors.id", ondelete="SET NULL"), nullable=True, index=True
    )
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("vehicles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    vehicle_override_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    attempt_number: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=DrivingTestStatus.SCHEDULED.value, index=True
    )
    result_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    examiner_feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    recommended_extra_lessons: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    application: Mapped["LicenceApplication"] = relationship("LicenceApplication", back_populates="driving_tests")


class PermanentLicence(Base, TimestampMixin):
    __tablename__ = "permanent_licences"
    __table_args__ = (
        CheckConstraint("licence_category IN ('CAR', 'SCOOTER')", name="category_valid"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("licence_applications.id", ondelete="RESTRICT"), unique=True, nullable=False
    )
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    licence_number: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    licence_category: Mapped[str] = mapped_column(String(20), nullable=False)
    issue_date: Mapped[date] = mapped_column(Date, nullable=False)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    issuing_authority: Mapped[str | None] = mapped_column(String(120), nullable=True)
    document_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learner_documents.id", ondelete="SET NULL"), nullable=True
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    application: Mapped["LicenceApplication"] = relationship("LicenceApplication", back_populates="permanent_licence")


class LicenceStatusHistory(Base):
    __tablename__ = "licence_status_history"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("licence_applications.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    previous_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    new_status: Mapped[str] = mapped_column(String(30), nullable=False)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    changed_by_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=text("TIMEZONE('utc', CURRENT_TIMESTAMP)"), nullable=False
    )

    application: Mapped["LicenceApplication"] = relationship("LicenceApplication", back_populates="history")


class GovernmentFeeRecord(Base, TimestampMixin):
    """Government / RTO fees tracked strictly SEPARATELY from driving school course revenue."""

    __tablename__ = "government_fee_records"
    __table_args__ = (
        CheckConstraint("amount >= 0", name="amount_nonnegative"),
        CheckConstraint(
            "payment_status IN ('PENDING', 'PAID', 'WAIVED', 'REFUNDED')",
            name="payment_status_valid",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("licence_applications.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    fee_type: Mapped[str] = mapped_column(String(80), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    payment_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    receipt_reference: Mapped[str | None] = mapped_column(String(100), nullable=True)
    payment_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=GovernmentFeeStatus.PENDING.value
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    recorded_by_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )

    application: Mapped["LicenceApplication"] = relationship("LicenceApplication", back_populates="government_fees")
