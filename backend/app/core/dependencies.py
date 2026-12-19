from typing import Annotated
from uuid import UUID

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from backend.app.core.constants import UserRole
from backend.app.core.exceptions import ForbiddenError, UnauthorizedError
from backend.app.core.security import decode_access_token
from backend.app.database import get_db
from backend.app.modules.auth.models import User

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
