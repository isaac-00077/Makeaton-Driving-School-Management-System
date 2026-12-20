from datetime import date, datetime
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
    String,
    Text,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.database import Base, TimestampMixin, utc_now


class DocumentType(StrEnum):
    IDENTITY_PROOF = "IDENTITY_PROOF"
    ADDRESS_PROOF = "ADDRESS_PROOF"
    PHOTOGRAPH = "PHOTOGRAPH"
    LEARNER_LICENCE = "LEARNER_LICENCE"
    PERMANENT_LICENCE = "PERMANENT_LICENCE"
    ENROLLMENT_AGREEMENT = "ENROLLMENT_AGREEMENT"
    OTHER = "OTHER"


class DocumentVerificationStatus(StrEnum):
    PENDING = "PENDING"
    VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"
    EXPIRED = "EXPIRED"


class LearnerDocument(Base, TimestampMixin):
    """Learner-level reusable document metadata pointing at private local file storage."""

    __tablename__ = "learner_documents"
    __table_args__ = (
        CheckConstraint(
            "document_type IN ('IDENTITY_PROOF', 'ADDRESS_PROOF', 'PHOTOGRAPH', "
            "'LEARNER_LICENCE', 'PERMANENT_LICENCE', 'ENROLLMENT_AGREEMENT', 'OTHER')",
            name="document_type_valid",
        ),
        CheckConstraint(
            "verification_status IN ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED')",
            name="verification_status_valid",
        ),
        CheckConstraint("file_size > 0", name="file_size_positive"),
        Index("ix_learner_documents_learner_type", "learner_id", "document_type"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    document_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=DocumentVerificationStatus.PENDING.value, server_default=text("'PENDING'"), index=True
    )
    verification_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    replaces_document_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learner_documents.id", ondelete="SET NULL"), nullable=True
    )
    is_current: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true"), index=True
    )
    uploaded_by_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    verified_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )
    uploaded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=text("TIMEZONE('utc', CURRENT_TIMESTAMP)"), nullable=False
    )
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    history: Mapped[list["DocumentVerificationHistory"]] = relationship(
        "DocumentVerificationHistory",
        back_populates="document",
        order_by="DocumentVerificationHistory.changed_at.desc()",
    )


class DocumentVerificationHistory(Base):
    """Append-only audit trail of document verification and replacement events."""

    __tablename__ = "document_verification_history"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learner_documents.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    previous_status: Mapped[str | None] = mapped_column(String(20), nullable=True)
    new_status: Mapped[str] = mapped_column(String(20), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    changed_by_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=text("TIMEZONE('utc', CURRENT_TIMESTAMP)"), nullable=False
    )

    document: Mapped["LearnerDocument"] = relationship("LearnerDocument", back_populates="history")


class LearnerSignature(Base):
    """Immutable electronic signature capture for enrollment/consent agreements (prototype only)."""

    __tablename__ = "learner_signatures"
    __table_args__ = (
        CheckConstraint("consent_confirmed = true", name="consent_must_be_true"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    enrollment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("enrollments.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    storage_key: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    agreement_version: Mapped[str] = mapped_column(String(40), nullable=False)
    agreement_text: Mapped[str] = mapped_column(Text, nullable=False)
    agreement_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    consent_confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False)
    signed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=text("TIMEZONE('utc', CURRENT_TIMESTAMP)"), nullable=False
    )
    recorded_by_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
