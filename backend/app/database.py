"""Shared SQLAlchemy database connection and Base model.

Both teammates inherit their SQLAlchemy models from `Base` so all 7 tables
share one metadata registry and one Alembic migration history.
"""
from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import DATABASE_URL

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    """Base class for every database table model in FirstGear."""


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency that yields a DB session per request and closes it."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
