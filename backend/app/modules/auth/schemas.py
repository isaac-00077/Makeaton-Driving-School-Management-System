from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from backend.app.core.constants import UserRole
from backend.app.core.security import normalize_email


class LoginRequest(BaseModel):
    """JSON login payload."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=256)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email_field(cls, value: object) -> object:
        if isinstance(value, str):
            return normalize_email(value)
        return value


class UserResponse(BaseModel):
    """Public user representation (never exposes password_hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    email: EmailStr
    role: UserRole
    is_active: bool
    must_change_password: bool = False
    learner_id: UUID | None = None
    instructor_id: UUID | None = None
    linked_learner_ids: list[UUID] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class TokenResponse(BaseModel):
    """Login token response."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int = Field(description="Token lifetime in seconds.")
    user: UserResponse


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=8, max_length=256)


class AdminCreateUserRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=256)
    role: UserRole
    learner_id: UUID | None = None
    instructor_id: UUID | None = None
    must_change_password: bool = True
    parent_learner_ids: list[UUID] = Field(default_factory=list)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email_field(cls, value: object) -> object:
        if isinstance(value, str):
            return normalize_email(value)
        return value


class AdminUserStatusUpdate(BaseModel):
    is_active: bool


class AdminResetPasswordRequest(BaseModel):
    temporary_password: str = Field(min_length=8, max_length=256)
    must_change_password: bool = True


class ParentLinkCreate(BaseModel):
    parent_user_id: UUID
    learner_id: UUID
    relationship_label: str = Field(default="PARENT", min_length=2, max_length=40)


class ParentLinkResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    parent_user_id: UUID
    parent_name: str | None = None
    learner_id: UUID
    learner_name: str | None = None
    relationship_label: str
    is_active: bool
    created_at: datetime
