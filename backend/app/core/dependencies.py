from typing import Annotated
from uuid import UUID

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.constants import UserRole
from backend.app.core.exceptions import ForbiddenError, UnauthorizedError
from backend.app.core.security import decode_access_token
from backend.app.database import get_db
from backend.app.modules.auth.models import ParentLearnerLink, User

bearer_scheme = HTTPBearer(auto_error=False, description="JWT Bearer access token")


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    """Validate the Bearer JWT and return the active database user."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Authentication required.")

    payload = decode_access_token(credentials.credentials)
    user_id = UUID(str(payload["sub"]))

    user = db.get(User, user_id)
    if user is None:
        raise UnauthorizedError("Authentication credentials are no longer valid.")
    if not user.is_active:
        raise UnauthorizedError("User account is inactive.")

    return user


def require_admin(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Ensure the authenticated user holds the ADMIN role."""
    if current_user.role != UserRole.ADMIN.value:
        raise ForbiddenError("Administrator privileges are required.")
    return current_user


def require_instructor(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Ensure the authenticated user holds the INSTRUCTOR role."""
    if current_user.role != UserRole.INSTRUCTOR.value or current_user.instructor_id is None:
        raise ForbiddenError("Instructor account access is required.")
    return current_user


def require_learner(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Ensure the authenticated user holds the LEARNER role."""
    if current_user.role != UserRole.LEARNER.value or current_user.learner_id is None:
        raise ForbiddenError("Learner account access is required.")
    return current_user


def require_parent(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Ensure the authenticated user holds the PARENT role."""
    if current_user.role != UserRole.PARENT.value:
        raise ForbiddenError("Parent account access is required.")
    return current_user


def get_linked_learner_ids(db: Session, user: User) -> set[UUID]:
    """Return all learner IDs accessible to the given user (for LEARNER/PARENT)."""
    if user.role == UserRole.LEARNER.value and user.learner_id is not None:
        return {user.learner_id}
    if user.role == UserRole.PARENT.value:
        rows = db.scalars(
            select(ParentLearnerLink.learner_id).where(
                ParentLearnerLink.parent_user_id == user.id,
                ParentLearnerLink.is_active == True,
            )
        ).all()
        return set(rows)
    return set()


def assert_can_access_learner(
    db: Session,
    user: User,
    learner_id: UUID,
    *,
    allow_parent: bool = False,
) -> None:
    """Enforce resource-level ownership for learner-scoped records."""
    if user.role == UserRole.ADMIN.value:
        return
    if user.role == UserRole.LEARNER.value and user.learner_id == learner_id:
        return
    if allow_parent and user.role == UserRole.PARENT.value:
        if learner_id in get_linked_learner_ids(db, user):
            return
    raise ForbiddenError("You do not have permission to access this learner's records.")


def assert_can_access_enrollment(
    db: Session,
    user: User,
    enrollment_learner_id: UUID,
    *,
    allow_parent: bool = False,
) -> None:
    """Enforce resource-level ownership for enrollment-scoped records."""
    assert_can_access_learner(db, user, enrollment_learner_id, allow_parent=allow_parent)
