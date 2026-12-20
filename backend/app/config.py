from pathlib import Path
from typing import Optional

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL

ROOT_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = ROOT_DIR / ".env"


class Settings(BaseSettings):
    """Centralized application settings loaded from the root .env file."""

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Application
    app_name: str = "FirstGear Driving School Management System"
    app_version: str = "0.1.0"
    api_v1_prefix: str = "/api/v1"
    debug: bool = False
    lesson_slot_minutes: int = Field(default=15, ge=1, le=120)
    no_show_consumes_credit: bool = True

    # Document & signature storage (private local directory outside frontend/public)
    upload_dir: str = str(ROOT_DIR / "storage" / "uploads")
    max_upload_size_bytes: int = Field(default=5 * 1024 * 1024, gt=0)

    # Licence rules (centralized & configurable)
    ll_min_test_days: int = Field(default=30, ge=0)
    ll_validity_months: int = Field(default=6, ge=1)
    rto_retest_wait_days: int = Field(default=0, ge=0)

    # Razorpay Test Mode payments
    payment_gateway: str = "razorpay"
    payment_mode: str = "test"
    payment_currency: str = "INR"
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: Optional[str] = None

    # PostgreSQL
    db_host: str = "localhost"
    db_port: int = 5432
    db_name: str = "firstgear_db"
    db_user: str = "firstgear_user"
    db_password: str = ""

    # Authentication / JWT
    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    # Initial admin seed configuration
    admin_name: Optional[str] = None
    admin_email: Optional[str] = None
    admin_password: Optional[str] = None

    # CORS
    frontend_url: str = "http://localhost:5173"

    # Dedicated test database URL (must differ from development database)
    test_database_url: Optional[str] = None

    @field_validator("frontend_url")
    @classmethod
    def strip_trailing_slash(cls, value: str) -> str:
        return value.rstrip("/")

    @property
    def sqlalchemy_url(self) -> URL:
        """Build a safe SQLAlchemy URL handling special characters in passwords."""
        return URL.create(
            drivername="postgresql+psycopg",
            username=self.db_user,
            password=self.db_password,
            host=self.db_host,
            port=self.db_port,
            database=self.db_name,
        )

    @property
    def cors_origins(self) -> list[str]:
        origins = [self.frontend_url]
        if self.frontend_url == "http://localhost:5173":
            origins.append("http://127.0.0.1:5173")
        return origins


settings = Settings()
