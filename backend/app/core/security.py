from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID

import jwt
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher

from backend.app.config import settings
from backend.app.core.exceptions import UnauthorizedError

password_hasher = PasswordHash((Argon2Hasher(),))


def normalize_email(email: str) -> str:
    """Normalize email addresses consistently (trimmed lowercase)."""
    return email.strip().lower()


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2."""
    return password_hasher.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plaintext password against a stored Argon2 hash."""
    try:
        return password_hasher.verify(plain_password, hashed_password)
    except Exception:
        return False


def _get_jwt_secret() -> str:
    secret = settings.jwt_secret_key.strip()
    if not secret:
        raise RuntimeError(
            "JWT_SECRET_KEY is not configured. Set it in .env or run backend/scripts/seed_admin.py."
        )
    return secret


def create_access_token(
    *,
    user_id: UUID,
    role: str,
    expires_minutes: int | None = None,
) -> tuple[str, int]:
    """Create a signed JWT access token and return (token, expires_in_seconds)."""
    lifetime_minutes = (
        expires_minutes
        if expires_minutes is not None
        else settings.access_token_expire_minutes
    )
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=lifetime_minutes)

    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role,
        "type": "access",
        "iat": int(now.timestamp()),
        "nbf": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    token = jwt.encode(payload, _get_jwt_secret(), algorithm=settings.jwt_algorithm)
    return token, lifetime_minutes * 60


def decode_access_token(token: str) -> dict[str, Any]:
    """Validate and decode a signed JWT access token."""
    try:
        payload = jwt.decode(
            token,
            _get_jwt_secret(),
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "exp", "iat", "role", "type"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise UnauthorizedError("Authentication token has expired.") from exc
    except jwt.InvalidTokenError as exc:
        raise UnauthorizedError("Invalid authentication token.") from exc

    if payload.get("type") != "access":
        raise UnauthorizedError("Invalid token type.")

    try:
        UUID(str(payload["sub"]))
    except (ValueError, KeyError) as exc:
        raise UnauthorizedError("Invalid authentication token subject.") from exc

    return payload
