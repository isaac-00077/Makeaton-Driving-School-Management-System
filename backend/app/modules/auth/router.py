from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.core.constants import UserRole
from backend.app.core.dependencies import get_current_user, require_admin
from backend.app.database import get_db
from backend.app.modules.auth import service
from backend.app.modules.auth.models import User
from backend.app.modules.auth.schemas import (
    AdminCreateUserRequest,
    AdminResetPasswordRequest,
    AdminUserStatusUpdate,
    ChangePasswordRequest,
    LoginRequest,
    ParentLinkCreate,
    ParentLinkResponse,
    TokenResponse,
    UserResponse,
)

router = APIRouter(prefix="/auth", tags=["Authentication & Accounts"])
DB = Annotated[Session, Depends(get_db)]
Admin = Annotated[User, Depends(require_admin)]


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: DB) -> TokenResponse:
    """Authenticate any active FirstGear user (ADMIN, LEARNER, INSTRUCTOR, PARENT)."""
    user, token, expires_in = service.authenticate_user(db, payload.email, payload.password)
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=expires_in,
        user=service.serialize_user(db, user),
    )


@router.get("/me", response_model=UserResponse)
def get_me(current_user: Annotated[User, Depends(get_current_user)], db: DB) -> UserResponse:
    """Return the currently authenticated user's profile and role links."""
    return service.serialize_user(db, current_user)


@router.post("/change-password", response_model=UserResponse)
def change_password(
    payload: ChangePasswordRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: DB,
) -> UserResponse:
    user = service.change_own_password(db, current_user, payload.current_password, payload.new_password)
    return service.serialize_user(db, user)


@router.get("/users", response_model=list[UserResponse])
def list_users(
    db: DB,
    _: Admin,
    role: UserRole | None = Query(default=None),
) -> list[UserResponse]:
    return service.list_users(db, role=role.value if role else None)


@router.get("/unlinked-profiles")
def get_unlinked_profiles(db: DB, _: Admin) -> dict:
    """List existing learner and instructor profiles that do not yet have login accounts."""
    from sqlalchemy import select
    from backend.app.modules.instructors.models import Instructor
    from backend.app.modules.learners.models import Learner

    linked_learner_ids = {
        uid for uid in db.scalars(select(User.learner_id).where(User.learner_id.is_not(None))).all()
    }
    linked_instructor_ids = {
        uid for uid in db.scalars(select(User.instructor_id).where(User.instructor_id.is_not(None))).all()
    }
    unlinked_learners = [
        {
            "id": str(l.id),
            "full_name": l.full_name,
            "email": l.email,
            "phone": l.phone,
            "preferred_vehicle": l.preferred_vehicle,
            "status": l.status,
        }
        for l in db.scalars(select(Learner).order_by(Learner.full_name)).all()
        if l.id not in linked_learner_ids
    ]
    unlinked_instructors = [
        {
            "id": str(i.id),
            "full_name": i.full_name,
            "phone": i.phone,
            "vehicle_qualification": i.vehicle_qualification,
            "status": i.status,
        }
        for i in db.scalars(select(Instructor).order_by(Instructor.full_name)).all()
        if i.id not in linked_instructor_ids
    ]
    return {"learners": unlinked_learners, "instructors": unlinked_instructors}


@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(payload: AdminCreateUserRequest, db: DB, _: Admin) -> UserResponse:
    return service.create_user_account(db, payload)


@router.patch("/users/{user_id}/status", response_model=UserResponse)
def update_user_status(
    user_id: UUID,
    payload: AdminUserStatusUpdate,
    db: DB,
    admin: Admin,
) -> UserResponse:
    return service.set_user_active_status(db, user_id, payload.is_active, admin.id)


@router.post("/users/{user_id}/reset-password", response_model=UserResponse)
def reset_password(
    user_id: UUID,
    payload: AdminResetPasswordRequest,
    db: DB,
    _: Admin,
) -> UserResponse:
    return service.reset_user_password(db, user_id, payload.temporary_password, payload.must_change_password)


@router.get("/parent-links", response_model=list[ParentLinkResponse])
def list_parent_links(db: DB, _: Admin) -> list[ParentLinkResponse]:
    return service.list_parent_links(db)


@router.post("/parent-links", response_model=ParentLinkResponse, status_code=status.HTTP_201_CREATED)
def create_parent_link(payload: ParentLinkCreate, db: DB, _: Admin) -> ParentLinkResponse:
    return service.create_parent_link(db, payload)


@router.delete("/parent-links/{link_id}", response_model=ParentLinkResponse)
def revoke_parent_link(link_id: UUID, db: DB, _: Admin) -> ParentLinkResponse:
    return service.revoke_parent_link(db, link_id)
