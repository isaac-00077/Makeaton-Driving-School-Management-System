"""
Idempotent seed script for FirstGear's driving skill catalogue (17 CAR + 11 SCOOTER).

Usage (from repository root):
    .venv/bin/python -m backend.scripts.seed_skills
"""

from pathlib import Path
import sys

from sqlalchemy import select

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app.database import SessionLocal
from backend.app.modules.progress.models import Skill

CAR_SKILLS = [
    ("CAR_VEHICLE_FAMILIARIZATION", "Vehicle familiarization", "Dashboard controls, pedals, indicators, wipers, and safety checks."),
    ("CAR_SEAT_MIRROR_ADJUSTMENT", "Seat and mirror adjustment", "Ergonomic seating, headrest, IRVM, and ORVM alignment."),
    ("CAR_STARTING_STOPPING", "Starting and stopping", "Safe ignition sequence, smooth takeoff, and controlled full stops."),
    ("CAR_STEERING_CONTROL", "Steering control", "Hand positioning, smooth turns, and returning wheel cleanly."),
    ("CAR_CLUTCH_CONTROL", "Clutch control", "Biting point awareness, half-clutch balance, and avoiding stalls."),
    ("CAR_ACCEL_BRAKE_CONTROL", "Accelerator and brake control", "Progressive acceleration and smooth braking."),
    ("CAR_GEAR_SHIFTING", "Gear shifting", "Timely upshifts/downshifts matching road speed without looking down."),
    ("CAR_LANE_DISCIPLINE", "Lane discipline", "Keeping centered in lane and safe lane changes with signals."),
    ("CAR_TURNING_JUNCTIONS", "Turning and junction handling", "Observation, yielding, and turn path selection at intersections."),
    ("CAR_TRAFFIC_AWARENESS", "Traffic awareness", "Scanning ahead, mirrors, blind spots, and anticipating others."),
    ("CAR_ROAD_SIGNS", "Road signs", "Recognizing and obeying mandatory, cautionary, and informatory signs."),
    ("CAR_REVERSE_DRIVING", "Reverse driving", "Straight and curved reversing using mirrors and shoulder checks."),
    ("CAR_REVERSE_PARKING", "Reverse parking", "Perpendicular bay reversing safely within markings."),
    ("CAR_PARALLEL_PARKING", "Parallel parking", "Controlled curbside parallel parking between obstacles."),
    ("CAR_HILL_STARTS", "Hill starts", "Holding and launching uphill without rolling back."),
    ("CAR_EMERGENCY_BRAKING", "Emergency braking", "Controlled rapid stopping while maintaining steering stability."),
    ("CAR_INDEPENDENT_DRIVING", "Independent driving", "Confident route following with minimal instructor intervention."),
]

SCOOTER_SKILLS = [
    ("SC_VEHICLE_FAMILIARIZATION", "Vehicle familiarization", "Brakes, throttle, stand, mirrors, lights, and helmet fit."),
    ("SC_BALANCE", "Balance", "Straight-line stability and weight distribution."),
    ("SC_STARTING_STOPPING", "Starting and stopping", "Safe takeoff and controlled stops with feet planted cleanly."),
    ("SC_THROTTLE_CONTROL", "Throttle control", "Smooth twist-grip modulation without sudden lurches."),
    ("SC_BRAKING", "Braking", "Balanced front and rear braking on dry/wet surfaces."),
    ("SC_TURNING", "Turning", "Leaning, speed control, and signaling through turns."),
    ("SC_SLOW_SPEED_CONTROL", "Slow-speed control", "Navigating tight spaces, U-turns, and stop-and-go traffic."),
    ("SC_TRAFFIC_AWARENESS", "Traffic awareness", "Mirror checks, blind spots, and safe following distance."),
    ("SC_ROAD_SIGNS", "Road signs", "Recognizing and obeying mandatory, cautionary, and informatory signs."),
    ("SC_EMERGENCY_BRAKING", "Emergency braking", "Quick controlled stop without wheel lockup."),
    ("SC_INDEPENDENT_RIDING", "Independent riding", "Safe confident urban riding with minimal guidance."),
]


def seed_skills() -> int:
    created = 0
    with SessionLocal() as db:
        for order, (code, name, desc) in enumerate(CAR_SKILLS, start=1):
            if db.scalar(select(Skill.id).where(Skill.code == code)) is None:
                db.add(Skill(code=code, name=name, description=desc, vehicle_type="CAR", sort_order=order, is_active=True))
                created += 1
        for order, (code, name, desc) in enumerate(SCOOTER_SKILLS, start=1):
            if db.scalar(select(Skill.id).where(Skill.code == code)) is None:
                db.add(Skill(code=code, name=name, description=desc, vehicle_type="SCOOTER", sort_order=order, is_active=True))
                created += 1
        db.commit()
    print(f"Seeded {created} new driving skill(s).")
    return created


if __name__ == "__main__":
    seed_skills()
