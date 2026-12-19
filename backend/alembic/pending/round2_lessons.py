"""Move into versions only after setting the actual enrollment predecessor."""
from alembic import context, op
import sqlalchemy as sa

revision = "round2_lessons"
down_revision = "SET_ENROLLMENT_REVISION"
branch_labels = None
depends_on = None


def upgrade():
    if down_revision == "SET_ENROLLMENT_REVISION":
        raise RuntimeError("Set the enrollment migration predecessor before enabling lessons")
    create_lessons(context.get_x_argument(as_dictionary=True).get("lessons_lock_only") == "true")


def create_lessons(lock_only=False):
    if not lock_only:
        op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
    op.create_table(
        "lessons",
        sa.Column("id", sa.Uuid, primary_key=True),
        *(sa.Column(key + "_id", sa.Uuid, sa.ForeignKey(key + "s.id"), nullable=False)
          for key in ("enrollment", "learner", "instructor", "vehicle")),
        sa.Column("start_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(30), nullable=False),
        sa.Column("attendance_status", sa.String(20), nullable=False),
        sa.Column("pickup_address", sa.Text),
        sa.Column("notes", sa.Text),
        sa.Column("cancellation_reason", sa.Text),
        sa.Column("cancelled_by", sa.String(20)),
        sa.Column("cancelled_at", sa.DateTime(timezone=True)),
        sa.Column("completed_at", sa.DateTime(timezone=True)),
        sa.Column("actual_duration_minutes", sa.Integer),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("end_time > start_time", name="positive_interval"),
        sa.CheckConstraint("status IN ('SCHEDULED','IN_PROGRESS','COMPLETED','CANCELLED','CANCELLED_LATE','NO_SHOW')", name="valid_status"),
        sa.CheckConstraint("attendance_status IN ('PENDING','PRESENT','ABSENT')", name="valid_attendance"),
        sa.CheckConstraint("cancelled_by IN ('LEARNER','SCHOOL')", name="valid_origin"),
        sa.CheckConstraint("actual_duration_minutes > 0", name="positive_duration"),
    )
    for field in ("enrollment_id","learner_id","instructor_id","vehicle_id","start_time","status"):
        op.create_index("ix_lessons_" + field, "lessons", [field])
    if lock_only:
        return
    for field in ("learner_id", "instructor_id", "vehicle_id"):
        op.execute(f"""ALTER TABLE lessons ADD CONSTRAINT lessons_{field}_overlap
            EXCLUDE USING gist ({field} WITH =, tstzrange(start_time, end_time, '[)') WITH &&)
            WHERE (status IN ('SCHEDULED','IN_PROGRESS','COMPLETED'))""")


def downgrade():
    raise RuntimeError("Lessons retain attendance history. Use a coordinated forward migration.")
