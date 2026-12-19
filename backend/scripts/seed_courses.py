"""
Idempotent seed script for FirstGear's four original courses.

Courses seeded:
- TWO_WHEELER  (INR 3500, SCOOTER, 10 x 30 min, theory)
- CAR_LEARNER  (INR 7500, CAR, 20 x 45 min, pickup, theory, 4 simulator sessions)
- CAR_LICENCE  (INR 10500, CAR, 20 x 45 min, pickup, theory, 4 simulator, licence/RTO/test car)
- REFRESHER    (INR 700/lesson, CAR default, 60 min, requires existing driving licence)

Usage (from repository root):
    .venv/bin/python -m backend.scripts.seed_courses
"""

from decimal import Decimal
from pathlib import Path
import sys

from sqlalchemy import select

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app.database import SessionLocal
from backend.app.modules.courses.models import Course

SEED_COURSES = [
    {
        "code": "TWO_WHEELER",
        "name": "Two-Wheeler Course",
        "description": (
            "Beginner scooter training with 10 practical lessons (30 minutes each) "
            "and a road signs theory class."
        ),
        "vehicle_type": "SCOOTER",
        "pricing_type": "PACKAGE",
        "price": Decimal("3500.00"),
        "total_lessons": 10,
        "duration_minutes": 30,
        "includes_pickup": False,
        "includes_theory": True,
        "simulator_sessions": 0,
        "includes_licence_service": False,
        "includes_rto_booking": False,
        "includes_test_vehicle": False,
        "requires_driving_licence": False,
        "extra_lesson_price": Decimal("350.00"),
        "is_active": True,
    },
    {
        "code": "CAR_LEARNER",
        "name": "Car Learner Course",
        "description": (
            "Comprehensive car driving package with 20 practical lessons (45 minutes each), "
            "home pickup, theory classes, and four simulator sessions."
        ),
        "vehicle_type": "CAR",
        "pricing_type": "PACKAGE",
        "price": Decimal("7500.00"),
        "total_lessons": 20,
        "duration_minutes": 45,
        "includes_pickup": True,
        "includes_theory": True,
        "simulator_sessions": 4,
        "includes_licence_service": False,
        "includes_rto_booking": False,
        "includes_test_vehicle": False,
        "requires_driving_licence": False,
        "extra_lesson_price": Decimal("450.00"),
        "is_active": True,
    },
    {
        "code": "CAR_LICENCE",
        "name": "Car + Licence Course",
        "description": (
            "Complete car driving package including 20 practical lessons (45 minutes each), "
            "home pickup, theory classes, four simulator sessions, licence application assistance, "
            "RTO test booking assistance, and a school car for the driving test."
        ),
        "vehicle_type": "CAR",
        "pricing_type": "PACKAGE",
        "price": Decimal("10500.00"),
        "total_lessons": 20,
        "duration_minutes": 45,
        "includes_pickup": True,
        "includes_theory": True,
        "simulator_sessions": 4,
        "includes_licence_service": True,
        "includes_rto_booking": True,
        "includes_test_vehicle": True,
        "requires_driving_licence": False,
        "extra_lesson_price": Decimal("450.00"),
        "is_active": True,
    },
    {
        "code": "REFRESHER",
        "name": "Refresher Course",
        "description": (
            "Flexible pay-per-lesson 60-minute confidence course designed for existing "
            "permanent driving licence holders."
        ),
        "vehicle_type": "CAR",
        "pricing_type": "PER_LESSON",
        "price": Decimal("700.00"),
        "total_lessons": None,
        "duration_minutes": 60,
        "includes_pickup": False,
        "includes_theory": False,
        "simulator_sessions": 0,
        "includes_licence_service": False,
        "includes_rto_booking": False,
        "includes_test_vehicle": False,
        "requires_driving_licence": True,
        "extra_lesson_price": Decimal("700.00"),
        "is_active": True,
    },
]


def seed_courses() -> int:
    created = 0
    with SessionLocal() as db:
        for data in SEED_COURSES:
            existing = db.scalar(select(Course.id).where(Course.code == data["code"]))
            if existing is None:
                db.add(Course(**data))
                created += 1
        db.commit()
    print(f"Seeded {created} new course(s).")
    return created


if __name__ == "__main__":
    seed_courses()
