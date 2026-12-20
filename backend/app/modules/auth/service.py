from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.constants import UserRole
from backend.app.core.exceptions import BadRequestError, ConflictError, NotFoundError, UnauthorizedError
from backend.app.core.security import create_access_token, hash_password, normalize_email, verify_password
from backend.app.modules.auth.models import ParentLearnerLink, User
from backend.app.modules.auth.schemas import (
    AdminCreateUserRequest,
    ParentLinkCreate,
    ParentLinkResponse,
    UserResponse,
)
from backend.app.modules.instructors.models import Instructor
from backend.app.modules.learners.models import Learner


def serialize_user(db: Session, user: User) -> UserResponse:
    linked: list[UUID] = []
    if user.role == UserRole.PARENT.value:
        linked = list(
            db.scalars(
                select(ParentLearnerLink.learner_id).where(
                    ParentLearnerLink.parent_user_id == user.id,
                    ParentLearnerLink.is_active == True,
                )
            ).all()
        )
    return UserResponse(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        role=UserRole(user.role),
        is_active=user.is_active,
        must_change_password=user.must_change_password,
        learner_id=user.learner_id,
        instructor_id=user.instructor_id,
        linked_learner_ids=linked,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


def authenticate_user(db: Session, email: str, password: str) -> tuple[User, str, int]:
    """Authenticate an active user and issue a JWT access token."""
    normalized = normalize_email(email)
    user = db.scalar(select(User).where(User.email == normalized))

    # Generic error message to avoid leaking whether the account exists
    if user is None or not verify_password(password, user.password_hash):
        raise UnauthorizedError("Invalid email or password.")

    if not user.is_active:
        raise UnauthorizedError("Invalid email or password.")

    token, expires_in = create_access_token(user_id=user.id, role=user.role)
    return user, token, expires_in


def change_own_password(db: Session, user: User, current_password: str, new_password: str) -> User:
    if not verify_password(current_password, user.password_hash):
        raise UnauthorizedError("Current password is incorrect.")
    if current_password == new_password:
        raise BadRequestError("New password must differ from current password.")
    user.password_hash = hash_password(new_password)
    user.must_change_password = False
    db.commit()
    db.refresh(user)
    return user


def list_users(db: Session, role: str | None = None) -> list[UserResponse]:
    stmt = select(User).order_by(User.created_at.desc())
    if role:
        stmt = stmt.where(User.role == role)
    users = db.scalars(stmt).all()
    return [serialize_user(db, u) for u in users]


def create_user_account(db: Session, payload: AdminCreateUserRequest) -> UserResponse:
    if payload.role == UserRole.ADMIN:
        raise BadRequestError("Use the CLI seed script to provision administrator accounts.")

    normalized = normalize_email(payload.email)
    if db.scalar(select(User.id).where(User.email == normalized)) is not None:
        raise ConflictError("An account with this email already exists.")

    learner_id = None
    instructor_id = None

    if payload.role == UserRole.LEARNER:
        if payload.learner_id is None:
            raise BadRequestError("learner_id is required for LEARNER accounts.")
        if db.get(Learner, payload.learner_id) is None:
            raise NotFoundError("Learner not found.")
        if db.scalar(select(User.id).where(User.learner_id == payload.learner_id)) is not None:
            raise ConflictError("This learner already has a login account.")
        learner_id = payload.learner_id

    elif payload.role == UserRole.INSTRUCTOR:
        if payload.instructor_id is None:
            raise BadRequestError("instructor_id is required for INSTRUCTOR accounts.")
        if db.get(Instructor, payload.instructor_id) is None:
            raise NotFoundError("Instructor not found.")
        if db.scalar(select(User.id).where(User.instructor_id == payload.instructor_id)) is not None:
            raise ConflictError("This instructor already has a login account.")
        instructor_id = payload.instructor_id

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized,
        password_hash=hash_password(payload.password),
        role=payload.role.value,
        is_active=True,
        must_change_password=payload.must_change_password,
        learner_id=learner_id,
        instructor_id=instructor_id,
    )
    db.add(user)
    db.flush()

    if payload.role == UserRole.PARENT and payload.parent_learner_ids:
        for lid in set(payload.parent_learner_ids):
            if db.get(Learner, lid) is None:
                raise NotFoundError(f"Learner {lid} not found.")
            db.add(ParentLearnerLink(parent_user_id=user.id, learner_id=lid, is_active=True))

    db.commit()
    db.refresh(user)
    return serialize_user(db, user)


def set_user_active_status(db: Session, user_id: UUID, is_active: bool, acting_admin_id: UUID) -> UserResponse:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User account not found.")
    if user.id == acting_admin_id and not is_active:
        raise ConflictError("You cannot deactivate your own administrator account.")
    user.is_active = is_active
    db.commit()
    db.refresh(user)
    return serialize_user(db, user)


def reset_user_password(
    db: Session, user_id: UUID, temporary_password: str, must_change_password: bool
) -> UserResponse:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User account not found.")
    user.password_hash = hash_password(temporary_password)
    user.must_change_password = must_change_password
    db.commit()
    db.refresh(user)
    return serialize_user(db, user)


def list_parent_links(db: Session) -> list[ParentLinkResponse]:
    links = db.scalars(select(ParentLearnerLink).order_by(ParentLearnerLink.created_at.desc())).all()
    out: list[ParentLinkResponse] = []
    for link in links:
        parent = db.get(User, link.parent_user_id)
        learner = db.get(Learner, link.learner_id)
        out.append(
            ParentLinkResponse(
                id=link.id,
                parent_user_id=link.parent_user_id,
                parent_name=parent.full_name if parent else None,
                learner_id=link.learner_id,
                learner_name=learner.full_name if learner else None,
                relationship_label=link.relationship_label,
                is_active=link.is_active,
                created_at=link.created_at,
            )
        )
    return out


def create_parent_link(db: Session, payload: ParentLinkCreate) -> ParentLinkResponse:
    parent = db.get(User, payload.parent_user_id)
    if parent is None or parent.role != UserRole.PARENT.value:
        raise NotFoundError("Parent user account not found.")
    learner = db.get(Learner, payload.learner_id)
    if learner is None:
        raise NotFoundError("Learner not found.")
    existing = db.scalar(
        select(ParentLearnerLink).where(
            ParentLearnerLink.parent_user_id == payload.parent_user_id,
            ParentLearnerLink.learner_id == payload.learner_id,
        )
    )
    if existing is not None:
        existing.is_active = True
        existing.relationship_label = payload.relationship_label.strip().upper()
        link = existing
    else:
        link = ParentLearnerLink(
            parent_user_id=payload.parent_user_id,
            learner_id=payload.learner_id,
            relationship_label=payload.relationship_label.strip().upper(),
            is_active=True,
        )
        db.add(link)
    db.commit()
    db.refresh(link)
    return ParentLinkResponse(
        id=link.id,
        parent_user_id=link.parent_user_id,
        parent_name=parent.full_name,
        learner_id=link.learner_id,
        learner_name=learner.full_name,
        relationship_label=link.relationship_label,
        is_active=link.is_active,
        created_at=link.created_at,
    )


def revoke_parent_link(db: Session, link_id: UUID) -> ParentLinkResponse:
    link = db.get(ParentLearnerLink, link_id)
    if link is None:
        raise NotFoundError("Parent-learner link not found.")
    link.is_active = False
    db.commit()
    db.refresh(link)
    parent = db.get(User, link.parent_user_id)
    learner = db.get(Learner, link.learner_id)
    return ParentLinkResponse(
        id=link.id,
        parent_user_id=link.parent_user_id,
        parent_name=parent.full_name if parent else None,
        learner_id=link.learner_id,
        learner_name=learner.full_name if learner else None,
        relationship_label=link.relationship_label,
        is_active=link.is_active,
        created_at=link.created_at,
    )
