"""Shared application configuration."""
import os
from pathlib import Path


def _load_dotenv() -> None:
    """Load simple KEY=VALUE lines from backend/.env if the file exists."""
    env_path = Path(__file__).resolve().parents[1] / ".env"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text().splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())

    
_load_dotenv()

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg2:///firstgear_resources",
)
TIMEZONE = os.getenv("TIMEZONE", "Asia/Kolkata")
API_PREFIX = "/api/v1"
