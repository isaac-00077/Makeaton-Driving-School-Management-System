"""
Idempotent sample seed script for Enquiries and Learners.

Adds realistic Pune driving school data covering every status, source, vehicle
type, shift preference, and both converted & direct learner profiles.

Usage (from repository root):
    .venv/bin/python -m backend.scripts.seed_enquiries_learners
"""

from datetime import date, time
from pathlib import Path
import sys

from sqlalchemy import select

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app.database import SessionLocal
from backend.app.modules.enquiries.models import Enquiry
from backend.app.modules.learners.models import Learner

SAMPLE_ENQUIRIES = [
    {
        "full_name": "Aarav Deshmukh",
        "phone": "9823012301",
        "email": "aarav.deshmukh@example.in",
        "source": "WHATSAPP",
        "interested_vehicle": "CAR",
        "has_learner_licence": False,
        "preferred_time": time(7, 0),
        "pickup_address": "Paud Road, Kothrud, Pune",
        "trial_required": True,
        "preferred_instructor_gender": "MALE",
        "notes": "College student looking for an early morning dual-control car batch before 9 AM.",
        "status": "NEW",
    },
    {
        "full_name": "Ananya Kulkarni",
        "phone": "9823012302",
        "email": "ananya.kulkarni@example.in",
        "source": "PHONE",
        "interested_vehicle": "SCOOTER",
        "has_learner_licence": True,
        "preferred_time": time(16, 0),
        "pickup_address": "ITI Road, Aundh, Pune",
        "trial_required": False,
        "preferred_instructor_gender": "FEMALE",
        "notes": "Called back and confirmed interest in evening scooter sessions with a female instructor.",
        "status": "CONTACTED",
    },
    {
        "full_name": "Siddharth Mehta",
        "phone": "9823012303",
        "email": "siddharth.mehta@example.in",
        "source": "WALK_IN",
        "interested_vehicle": "CAR",
        "has_learner_licence": False,
        "preferred_time": time(17, 30),
        "pickup_address": "Baner High Street, Pune",
        "trial_required": True,
        "preferred_instructor_gender": "ANY",
        "notes": "Visited front desk; requested a 30-min trial drive after office hours.",
        "status": "TRIAL_BOOKED",
    },
    {
        "full_name": "Neha Shinde",
        "phone": "9823012304",
        "email": "neha.shinde@example.in",
        "source": "WHATSAPP",
        "interested_vehicle": "SCOOTER",
        "has_learner_licence": False,
        "preferred_time": time(9, 0),
        "pickup_address": "Viman Nagar, Pune",
        "trial_required": False,
        "preferred_instructor_gender": "FEMALE",
        "notes": "Relocated to Mumbai for work before enrolling.",
        "status": "LOST",
    },
]

CONVERTED_PAIR = {
    "enquiry": {
        "full_name": "Rohan Joshi",
        "phone": "9823012305",
        "email": "rohan.joshi@example.in",
        "source": "PHONE",
        "interested_vehicle": "CAR",
        "has_learner_licence": True,
        "preferred_time": time(7, 30),
        "pickup_address": "Bhumkar Chowk, Wakad, Pune",
        "trial_required": False,
        "preferred_instructor_gender": "MALE",
        "notes": "Holds learner licence; wants highway confidence and parallel parking focus.",
        "status": "CONVERTED",
    },
    "learner_extra": {
        "date_of_birth": date(2000, 4, 15),
        "address": "Pink City Road, Wakad, Pune",
    },
}

DIRECT_LEARNERS = [
    {
        "full_name": "Meera Patil",
        "phone": "9823012306",
        "email": "meera.patil@example.in",
        "date_of_birth": date(2001, 8, 19),
        "address": "Cummins College Road, Karve Nagar, Pune",
        "preferred_vehicle": "SCOOTER",
        "preferred_time": time(15, 30),
        "pickup_address": "Karve Statue, Pune",
        "has_learner_licence": True,
        "preferred_instructor_gender": "FEMALE",
        "status": "ACTIVE",
        "notes": "Direct walk-in registration; prefers calm residential lanes first week.",
    },
    {
        "full_name": "Karan Verma",
        "phone": "9823012307",
        "email": "karan.verma@example.in",
        "date_of_birth": date(1997, 3, 11),
        "address": "Blue Ridge Township, Hinjewadi Phase 1, Pune",
        "preferred_vehicle": "CAR",
        "preferred_time": time(18, 0),
        "pickup_address": "Hinjewadi Phase 1 Circle, Pune",
        "has_learner_licence": False,
        "preferred_instructor_gender": "ANY",
        "status": "ACTIVE",
        "notes": "IT professional; needs evening sessions and learner licence guidance.",
    },
    {
        "full_name": "Tanvi Sawant",
        "phone": "9823012308",
        "email": "tanvi.sawant@example.in",
        "date_of_birth": date(1999, 11, 24),
        "address": "Central Avenue, Kalyani Nagar, Pune",
        "preferred_vehicle": "CAR",
        "preferred_time": time(8, 0),
        "pickup_address": "Kalyani Nagar Metro Station, Pune",
        "has_learner_licence": True,
        "preferred_instructor_gender": "FEMALE",
        "status": "ACTIVE",
        "notes": "Refresher course focusing on bumper-to-bumper traffic and hill starts.",
    },
    {
        "full_name": "Omkar Pawar",
        "phone": "9823012309",
        "email": "omkar.pawar@example.in",
        "date_of_birth": date(1995, 6, 5),
        "address": "Magarpatta City, Hadapsar, Pune",
        "preferred_vehicle": "SCOOTER",
        "preferred_time": time(10, 0),
        "pickup_address": "Hadapsar Gadital, Pune",
        "has_learner_licence": True,
        "preferred_instructor_gender": "MALE",
        "status": "INACTIVE",
        "notes": "Temporarily paused training due to outstation travel; resume next month.",
    },
]


def seed_enquiries_and_learners() -> None:
    enq_created = 0
    lrn_created = 0

    with SessionLocal() as db:
        # Standalone enquiries
        for item in SAMPLE_ENQUIRIES:
            exists = db.scalar(
                select(Enquiry.id).where(
                    Enquiry.full_name == item["full_name"],
                    Enquiry.phone == item["phone"],
                )
            )
            if exists is None:
                db.add(Enquiry(**item))
                enq_created += 1

        # Converted enquiry + linked learner pair
        conv_enq_data = CONVERTED_PAIR["enquiry"]
        conv_enq = db.scalar(
            select(Enquiry).where(
                Enquiry.full_name == conv_enq_data["full_name"],
                Enquiry.phone == conv_enq_data["phone"],
            )
        )
        if conv_enq is None:
            conv_enq = Enquiry(**conv_enq_data)
            db.add(conv_enq)
            db.flush()
            enq_created += 1

        existing_linked = db.scalar(
            select(Learner.id).where(Learner.enquiry_id == conv_enq.id)
        )
        if existing_linked is None:
            db.add(
                Learner(
                    enquiry_id=conv_enq.id,
                    full_name=conv_enq.full_name,
                    phone=conv_enq.phone,
                    email=conv_enq.email,
                    date_of_birth=CONVERTED_PAIR["learner_extra"]["date_of_birth"],
                    address=CONVERTED_PAIR["learner_extra"]["address"],
                    preferred_vehicle=conv_enq.interested_vehicle,
                    preferred_time=conv_enq.preferred_time,
                    pickup_address=conv_enq.pickup_address,
                    has_learner_licence=conv_enq.has_learner_licence,
                    preferred_instructor_gender=conv_enq.preferred_instructor_gender,
                    status="ACTIVE",
                    notes=conv_enq.notes,
                )
            )
            lrn_created += 1

        # Direct learners
        for item in DIRECT_LEARNERS:
            exists = db.scalar(
                select(Learner.id).where(
                    Learner.full_name == item["full_name"],
                    Learner.phone == item["phone"],
                )
            )
            if exists is None:
                db.add(Learner(enquiry_id=None, **item))
                lrn_created += 1

        db.commit()

    print(f"Seeded {enq_created} new enquiries and {lrn_created} new learners.")


if __name__ == "__main__":
    seed_enquiries_and_learners()
