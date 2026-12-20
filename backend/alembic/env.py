from logging.config import fileConfig
from pathlib import Path
import sys

from alembic import context
from sqlalchemy import create_engine, pool

# Ensure repository root is importable whether Alembic runs from root or backend/
ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app.config import settings
from backend.app.database import Base

# Import all ORM models so Alembic autogenerate discovers every table
from backend.app.modules.auth import models as auth_models  # noqa: F401
from backend.app.modules.enquiries import models as enquiries_models  # noqa: F401
from backend.app.modules.learners import models as learners_models  # noqa: F401
from backend.app.modules.instructors import models as instructors_models  # noqa: F401
from backend.app.modules.vehicles import models as vehicles_models  # noqa: F401
from backend.app.modules.courses import models as courses_models  # noqa: F401
from backend.app.modules.enrollments import models as enrollments_models  # noqa: F401
from backend.app.modules.scheduling import models as scheduling_models  # noqa: F401
from backend.app.modules.progress import models as progress_models  # noqa: F401
from backend.app.modules.documents import models as documents_models  # noqa: F401
from backend.app.modules.theory import models as theory_models  # noqa: F401
from backend.app.modules.licences import models as licences_models  # noqa: F401
from backend.app.modules.payments import models as payments_models  # noqa: F401
from backend.app.modules.fleet import models as fleet_models  # noqa: F401
from backend.app.modules.payroll import models as payroll_models  # noqa: F401
from backend.app.modules.notifications import models as notifications_models  # noqa: F401

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    context.configure(
        url=settings.sqlalchemy_url.render_as_string(hide_password=False),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
        compare_server_default=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode using the safe SQLAlchemy URL object."""
    connectable = create_engine(
        settings.sqlalchemy_url,
        poolclass=pool.NullPool,
        future=True,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
            compare_server_default=True,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
