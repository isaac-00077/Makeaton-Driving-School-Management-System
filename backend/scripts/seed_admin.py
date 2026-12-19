"""
Idempotent administrator seed script for FirstGear.

Usage (from repository root):
    .venv/bin/python -m backend.scripts.seed_admin

Behavior:
- Ensures JWT_SECRET_KEY exists in root .env without overwriting database credentials.
- Reads ADMIN_NAME and ADMIN_EMAIL from environment configuration (.env or shell).
- Reads ADMIN_PASSWORD from environment or secure interactive prompt.
- Creates the administrator account only if an account with that email does not exist.
- Never prints passwords or password hashes.
- Never resets an existing administrator's password.
"""

from getpass import getpass
from pathlib import Path
import secrets
import sys

from dotenv import dotenv_values
from email_validator import EmailNotValidError, validate_email
from sqlalchemy import select

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app.config import ENV_FILE, settings
from backend.app.core.constants import UserRole
from backend.app.core.security import hash_password, normalize_email
from backend.app.database import SessionLocal
from backend.app.modules.auth.models import User


def ensure_jwt_secret() -> bool:
    """
    Generate and save a secure JWT_SECRET_KEY in root .env if missing or blank.
    Preserves all existing lines and credentials in .env.
    """
    current_values = dotenv_values(ENV_FILE) if ENV_FILE.exists() else {}
    existing_secret = (current_values.get("JWT_SECRET_KEY") or "").strip()

    if existing_secret:
        return False

    new_secret = secrets.token_urlsafe(48)
    lines: list[str] = []
    if ENV_FILE.exists():
        lines = ENV_FILE.read_text(encoding="utf-8").splitlines()

    replaced = False
    updated_lines: list[str] = []
    for line in lines:
        stripped = line.strip()
        if stripped.startswith("JWT_SECRET_KEY="):
            updated_lines.append(f"JWT_SECRET_KEY={new_secret}")
            replaced = True
        else:
            updated_lines.append(line)

    if not replaced:
        if updated_lines and updated_lines[-1].strip() != "":
            updated_lines.append("")
        updated_lines.append(f"JWT_SECRET_KEY={new_secret}")

    ENV_FILE.write_text("\n".join(updated_lines) + "\n", encoding="utf-8")
    try:
        ENV_FILE.chmod(0o600)
    except OSError:
        pass

    return True


def _get_required_admin_inputs() -> tuple[str, str, str]:
    name = (settings.admin_name or "").strip()
    email_raw = (settings.admin_email or "").strip()
    password = settings.admin_password or ""

    if not name:
        if not sys.stdin.isatty():
            raise SystemExit("ADMIN_NAME is not set in environment or .env.")
        name = input("Enter administrator full name: ").strip()

    if not email_raw:
        if not sys.stdin.isatty():
            raise SystemExit("ADMIN_EMAIL is not set in environment or .env.")
        email_raw = input("Enter administrator email: ").strip()

    if not name:
        raise SystemExit("Administrator full name cannot be empty.")

    try:
        validated = validate_email(email_raw, check_deliverability=False)
        email = normalize_email(validated.normalized)
    except EmailNotValidError as exc:
        raise SystemExit(f"Invalid ADMIN_EMAIL: {exc}") from exc

    if not password:
        if not sys.stdin.isatty():
            raise SystemExit(
                "ADMIN_PASSWORD is not set in environment/.env and no interactive terminal is available."
            )
        password = getpass("Enter administrator password (min 8 chars): ")
        confirm = getpass("Confirm administrator password: ")
        if password != confirm:
            raise SystemExit("Passwords do not match.")

    if len(password) < 8:
        raise SystemExit("Administrator password must be at least 8 characters long.")

    return name, email, password


def seed_admin() -> None:
    secret_generated = ensure_jwt_secret()
    if secret_generated:
        print("Generated and stored a new JWT_SECRET_KEY in .env (existing DB credentials preserved).")
    else:
        print("JWT_SECRET_KEY is already configured.")

    full_name, email, password = _get_required_admin_inputs()

    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == email))
        if existing is not None:
            print(
                f"Administrator account for '{email}' already exists (id={existing.id}). "
                "No changes made; existing password was not modified."
            )
            return

        admin = User(
            full_name=full_name,
            email=email,
            password_hash=hash_password(password),
            role=UserRole.ADMIN.value,
            is_active=True,
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)
        print(f"Created administrator account for '{email}' (id={admin.id}, role={admin.role}).")


if __name__ == "__main__":
    seed_admin()
