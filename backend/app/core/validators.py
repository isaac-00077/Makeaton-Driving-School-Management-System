import re
from datetime import date

PHONE_REGEX = re.compile(r"^\+?[0-9]{10,14}$")


def clean_optional_str(value: str | None) -> str | None:
    """Trim whitespace and convert empty strings to None."""
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned if cleaned else None


def validate_nonempty_name(value: str) -> str:
    """Trim and validate a nonempty full name."""
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Full name cannot be empty.")
    if len(cleaned) < 2:
        raise ValueError("Full name must be at least 2 characters.")
    if len(cleaned) > 100:
        raise ValueError("Full name must be at most 100 characters.")
    return cleaned


def validate_phone_number(value: str) -> str:
    """Normalize common formatting (spaces/hyphens) and validate phone format."""
    cleaned = re.sub(r"[\s\-()]+", "", value.strip())
    if not PHONE_REGEX.fullmatch(cleaned) or len(cleaned) > 15:
        raise ValueError(
            "Phone number must contain 10 to 14 digits (optional leading '+' allowed)."
        )
    return cleaned


def validate_birth_date(value: date | None) -> date | None:
    """Ensure date of birth is not in the future."""
    if value is not None and value > date.today():
        raise ValueError("Date of birth cannot be in the future.")
    return value
