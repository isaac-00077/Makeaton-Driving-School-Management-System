"""Create instructors and vehicles tables (Module 2).

Revision ID: 001_instructors_vehicles
Revises: None
"""
from alembic import op
import sqlalchemy as sa

revision = "001_instructors_vehicles"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "instructors",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("full_name", sa.String(length=100), nullable=False),
        sa.Column("phone", sa.String(length=20), nullable=False),
        sa.Column(
            "gender",
            sa.Enum("FEMALE", "MALE", "OTHER", name="gender"),
            nullable=False,
        ),
        sa.Column(
            "vehicle_qualification",
            sa.Enum("CAR", "SCOOTER", "BOTH", name="vehicle_qualification"),
            nullable=False,
        ),
        sa.Column("shift_start", sa.Time(), nullable=False),
        sa.Column("shift_end", sa.Time(), nullable=False),
        sa.Column("hourly_rate", sa.Numeric(10, 2), nullable=False),
        sa.Column(
            "status",
            sa.Enum("AVAILABLE", "ON_LEAVE", "INACTIVE", name="instructor_status"),
            nullable=False,
        ),
        sa.CheckConstraint("shift_start < shift_end", name="ck_instructors_valid_shift"),
        sa.CheckConstraint("hourly_rate >= 0", name="ck_instructors_valid_rate"),
    )

    op.create_table(
        "vehicles",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("registration_number", sa.String(length=20), nullable=False, unique=True),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column(
            "vehicle_type",
            sa.Enum("CAR", "SCOOTER", name="vehicle_type"),
            nullable=False,
        ),
        sa.Column("model", sa.String(length=100), nullable=False),
        sa.Column("is_dual_control", sa.Boolean(), nullable=False),
        sa.Column(
            "status",
            sa.Enum("AVAILABLE", "MAINTENANCE", "BREAKDOWN", "INACTIVE", name="vehicle_status"),
            nullable=False,
        ),
        sa.Column("odometer", sa.Integer(), nullable=False),
        sa.CheckConstraint("odometer >= 0", name="ck_vehicles_valid_odometer"),
    )


def downgrade() -> None:
    op.drop_table("vehicles")
    op.drop_table("instructors")
    if op.get_bind().dialect.name == "postgresql":
        for enum_name in (
            "vehicle_status",
            "vehicle_type",
            "instructor_status",
            "vehicle_qualification",
            "gender",
        ):
            sa.Enum(name=enum_name).drop(op.get_bind())
