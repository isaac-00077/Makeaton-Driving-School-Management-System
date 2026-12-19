from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from backend.app.core.validators import clean_optional_str
from backend.app.modules.documents.models import DocumentType, DocumentVerificationStatus


class DocumentVerificationHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    previous_status: str | None = None
    new_status: str
    notes: str | None = None
    changed_by_user_id: UUID
    changed_at: datetime


class LearnerDocumentResponse(BaseModel):
    """Document metadata response — NEVER exposes internal storage_key or disk paths."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    learner_id: UUID
    document_type: DocumentType
    original_filename: str
    mime_type: str
    file_size: int
    expiry_date: date | None = None
    verification_status: DocumentVerificationStatus
    verification_notes: str | None = None
    replaces_document_id: UUID | None = None
    is_current: bool
    uploaded_by_user_id: UUID
    verified_by_user_id: UUID | None = None
    uploaded_at: datetime
    verified_at: datetime | None = None
    history: list[DocumentVerificationHistoryResponse] = Field(default_factory=list)


class DocumentVerificationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    verification_status: DocumentVerificationStatus
    verification_notes: str | None = Field(default=None, max_length=1000)

    @field_validator("verification_notes", mode="before")
    @classmethod
    def strip_notes(cls, value: object) -> object:
        return clean_optional_str(value) if isinstance(value, str) else value


class SignatureCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    enrollment_id: UUID | None = None
    signature_data_url: str = Field(min_length=20, max_length=2_000_000)
    agreement_version: str = Field(default="v1.0", min_length=1, max_length=40)
    agreement_text: str = Field(min_length=10, max_length=10_000)
    consent_confirmed: bool


class SignatureResponse(BaseModel):
    """Electronic signature metadata — never exposes internal storage_key or disk paths."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    learner_id: UUID
    enrollment_id: UUID | None = None
    agreement_version: str
    agreement_text: str
    agreement_hash: str
    consent_confirmed: bool
    signed_at: datetime
    recorded_by_user_id: UUID
