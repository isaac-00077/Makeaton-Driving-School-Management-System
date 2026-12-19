"""Alembic migration environment.

Every SQLAlchemy model module must be imported below so Alembic knows about
all tables when running autogenerate or upgrades.
"""
from alembic import context

from app.database import Base, engine
from app.modules.instructors.models import Instructor  # noqa: F401
from app.modules.vehicles.models import Vehicle  # noqa: F401

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    context.configure(
        url=engine.url,
        target_metadata=target_metadata,
        literal_binds=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
