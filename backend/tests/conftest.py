import os
from collections.abc import Generator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

from backend.app.config import settings
from backend.app.core.constants import UserRole
from backend.app.core.security import create_access_token, hash_password
from backend.app.database import get_db
from backend.app.main import app
from backend.app.modules.auth.models import User

ROOT_DIR = Path(__file__).resolve().parents[2]
ALEMBIC_INI = ROOT_DIR / "backend" / "alembic.ini"


def _resolve_test_database_url() -> str:
    """Return validated TEST_DATABASE_URL or skip tests safely."""
    raw_url = (os.getenv("TEST_DATABASE_URL") or settings.test_database_url or "").strip()
    if not raw_url:
        pytest.skip(
            "TEST_DATABASE_URL is not configured. Create a dedicated test database "
            "(e.g. `sudo -u postgres createdb -O firstgear_user firstgear_test_db`) "
            "and set TEST_DATABASE_URL before running database-dependent tests."
        )

    parsed_test = make_url(raw_url)
    parsed_dev = settings.sqlalchemy_url

    if (
        parsed_test.database == parsed_dev.database
        and (parsed_test.host or "localhost") == (parsed_dev.host or "localhost")
        and (parsed_test.port or 5432) == (parsed_dev.port or 5432)
    ):
        pytest.fail(
            "Refusing to run automated tests against the development database "
            f"'{parsed_dev.database}'. Configure TEST_DATABASE_URL to a separate database."
        )

    return raw_url


@pytest.fixture(scope="session")
def test_database_url() -> str:
    url = _resolve_test_database_url()
    # Verify connectivity before running migrations
    probe_engine = create_engine(url, pool_pre_ping=True, future=True)
    try:
        with probe_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        probe_engine.dispose()
        pytest.skip(
            f"Dedicated PostgreSQL test database is unreachable ({exc.__class__.__name__}). "
            "Ensure it exists and TEST_DATABASE_URL is valid."
        )
    finally:
        probe_engine.dispose()

    # Apply Alembic migrations against the test database by temporarily overriding DB settings
    parsed = make_url(url)
    orig_host, orig_port = settings.db_host, settings.db_port
    orig_name, orig_user, orig_pass = settings.db_name, settings.db_user, settings.db_password
    try:
        settings.db_host = parsed.host or "localhost"
        settings.db_port = parsed.port or 5432
        settings.db_name = parsed.database or ""
        settings.db_user = parsed.username or ""
        settings.db_password = parsed.password or ""

        alembic_cfg = Config(str(ALEMBIC_INI))
        command.upgrade(alembic_cfg, "head")
    finally:
        settings.db_host, settings.db_port = orig_host, orig_port
        settings.db_name, settings.db_user, settings.db_password = orig_name, orig_user, orig_pass

    return url


@pytest.fixture(scope="session")
def test_engine(test_database_url: str):
    engine = create_engine(test_database_url, pool_pre_ping=True, future=True)
    yield engine
    engine.dispose()


@pytest.fixture(scope="session")
def TestSessionLocal(test_engine):
    return sessionmaker(
        bind=test_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
        class_=Session,
    )


@pytest.fixture(autouse=False)
def clean_tables(test_engine) -> Generator[None, None, None]:
    """Reset application tables around each DB test on the dedicated test database."""
    with test_engine.begin() as conn:
        conn.execute(
            text(
                "TRUNCATE TABLE government_fee_records, licence_status_history, permanent_licences, "
                "driving_test_attempts, learner_licences, licence_applications, "
                "mock_test_answers, mock_test_attempt_questions, mock_test_attempts, mock_tests, "
                "theory_question_options, theory_questions, "
                "learner_signatures, document_verification_history, learner_documents, "
                "training_sessions, learner_readiness, lesson_skill_ratings, lesson_assessments, skills, "
                "lessons, lesson_credit_transactions, enrollments, courses, "
                "learners, enquiries, instructors, vehicles, users RESTART IDENTITY CASCADE"
            )
        )
    yield
    with test_engine.begin() as conn:
        conn.execute(
            text(
                "TRUNCATE TABLE government_fee_records, licence_status_history, permanent_licences, "
                "driving_test_attempts, learner_licences, licence_applications, "
                "mock_test_answers, mock_test_attempt_questions, mock_test_attempts, mock_tests, "
                "theory_question_options, theory_questions, "
                "learner_signatures, document_verification_history, learner_documents, "
                "training_sessions, learner_readiness, lesson_skill_ratings, lesson_assessments, skills, "
                "lessons, lesson_credit_transactions, enrollments, courses, "
                "learners, enquiries, instructors, vehicles, users RESTART IDENTITY CASCADE"
            )
        )


@pytest.fixture
def db_session(TestSessionLocal, clean_tables) -> Generator[Session, None, None]:
    session = TestSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(TestSessionLocal, clean_tables) -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        db = TestSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def admin_password() -> str:
    return "StrongAdminPass123!"


@pytest.fixture
def admin_user(db_session: Session, admin_password: str) -> User:
    user = User(
        full_name="Test Admin",
        email="admin@firstgear.test",
        password_hash=hash_password(admin_password),
        role=UserRole.ADMIN.value,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def inactive_admin_user(db_session: Session, admin_password: str) -> User:
    user = User(
        full_name="Inactive Admin",
        email="inactive@firstgear.test",
        password_hash=hash_password(admin_password),
        role=UserRole.ADMIN.value,
        is_active=False,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def admin_token(admin_user: User) -> str:
    token, _ = create_access_token(user_id=admin_user.id, role=admin_user.role)
    return token


@pytest.fixture
def auth_headers(admin_token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {admin_token}"}
