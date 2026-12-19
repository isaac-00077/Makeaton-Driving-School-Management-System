from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.exceptions import UnauthorizedError
from backend.app.core.security import create_access_token, normalize_email, verify_password
from backend.app.modules.auth.models import User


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
