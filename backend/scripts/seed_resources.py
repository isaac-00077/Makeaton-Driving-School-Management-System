"""
Idempotent sample data seed script for Instructors and Vehicles.

Matches FirstGear's Pune driving school profile:
- 10 instructors (including AVAILABLE MALE CAR/BOTH evening-shift instructors
  covering 16:00 for existing learner Isaac Babu)
- 12 dual-control cars and 6 scooters (MH12 registration plates)

Usage (from repository root):
    .venv/bin/python -m backend.scripts.seed_resources
"""

from datetime import time
from decimal import Decimal
from pathlib import Path
import sys

from sqlalchemy import select

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app.database import SessionLocal
from backend.app.modules.instructors.models import Instructor
from backend.app.modules.vehicles.models import Vehicle

SAMPLE_INSTRUCTORS = [
    # Evening MALE instructors qualified for CAR/BOTH (direct match for 16:00 CAR MALE learner)
    {
        "full_name": "Rajesh Kulkarni",
        "phone": "9822011101",
        "gender": "MALE",
        "vehicle_qualification": "CAR",
        "shift_start": time(14, 0),
        "shift_end": time(20, 0),
        "hourly_rate": Decimal("350.00"),
        "status": "AVAILABLE",
    },
    {
        "full_name": "Vikram Deshmukh",
        "phone": "9822011102",
        "gender": "MALE",
        "vehicle_qualification": "BOTH",
        "shift_start": time(15, 0),
        "shift_end": time(21, 0),
        "hourly_rate": Decimal("400.00"),
        "status": "AVAILABLE",
    },
    {
        "full_name": "Arjun Nair",
        "phone": "9822011103",
        "gender": "MALE",
        "vehicle_qualification": "CAR",
        "shift_start": time(13, 0),
        "shift_end": time(19, 0),
        "hourly_rate": Decimal("325.00"),
        "status": "AVAILABLE",
    },
    # Morning MALE instructors
    {
        "full_name": "Suresh Patil",
        "phone": "9822011104",
        "gender": "MALE",
        "vehicle_qualification": "BOTH",
        "shift_start": time(6, 0),
        "shift_end": time(12, 0),
        "hourly_rate": Decimal("375.00"),
        "status": "AVAILABLE",
    },
    {
        "full_name": "Manoj Jadhav",
        "phone": "9822011105",
        "gender": "MALE",
        "vehicle_qualification": "CAR",
        "shift_start": time(6, 30),
        "shift_end": time(12, 30),
        "hourly_rate": Decimal("320.00"),
        "status": "AVAILABLE",
    },
    # Female instructors across morning & evening shifts
    {
        "full_name": "Priya Joshi",
        "phone": "9822011106",
        "gender": "FEMALE",
        "vehicle_qualification": "BOTH",
        "shift_start": time(7, 0),
        "shift_end": time(13, 0),
        "hourly_rate": Decimal("380.00"),
        "status": "AVAILABLE",
    },
    {
        "full_name": "Sneha More",
        "phone": "9822011107",
        "gender": "FEMALE",
        "vehicle_qualification": "SCOOTER",
        "shift_start": time(14, 0),
        "shift_end": time(19, 0),
        "hourly_rate": Decimal("280.00"),
        "status": "AVAILABLE",
    },
    {
        "full_name": "Kavita Pawar",
        "phone": "9822011108",
        "gender": "FEMALE",
        "vehicle_qualification": "CAR",
        "shift_start": time(15, 0),
        "shift_end": time(20, 0),
        "hourly_rate": Decimal("360.00"),
        "status": "AVAILABLE",
    },
    # Status variety
    {
        "full_name": "Amit Gokhale",
        "phone": "9822011109",
        "gender": "MALE",
        "vehicle_qualification": "SCOOTER",
        "shift_start": time(8, 0),
        "shift_end": time(14, 0),
        "hourly_rate": Decimal("270.00"),
        "status": "ON_LEAVE",
    },
    {
        "full_name": "Nitin Bhosale",
        "phone": "9822011110",
        "gender": "MALE",
        "vehicle_qualification": "CAR",
        "shift_start": time(7, 0),
        "shift_end": time(13, 0),
        "hourly_rate": Decimal("300.00"),
        "status": "INACTIVE",
    },
]

SAMPLE_VEHICLES = [
    # 12 Dual-Control Cars
    ("MH12DE1001", "Swift Dzire #1", "CAR", "Maruti Swift Dzire 2024", True, "AVAILABLE", 14250),
    ("MH12DE1002", "Swift Dzire #2", "CAR", "Maruti Swift Dzire 2024", True, "AVAILABLE", 11800),
    ("MH12DE1003", "Swift #3", "CAR", "Maruti Swift VXi 2023", True, "AVAILABLE", 22410),
    ("MH12DE1004", "Swift #4", "CAR", "Maruti Swift VXi 2023", True, "AVAILABLE", 19840),
    ("MH12DE1005", "i10 Nios #5", "CAR", "Hyundai Grand i10 Nios 2024", True, "AVAILABLE", 9650),
    ("MH12DE1006", "i10 Nios #6", "CAR", "Hyundai Grand i10 Nios 2024", True, "AVAILABLE", 10320),
    ("MH12DE1007", "i20 #7", "CAR", "Hyundai i20 Sportz 2023", True, "AVAILABLE", 16700),
    ("MH12DE1008", "Baleno #8", "CAR", "Maruti Baleno Delta 2023", True, "AVAILABLE", 18150),
    ("MH12DE1009", "WagonR #9", "CAR", "Maruti WagonR VXi 2022", True, "AVAILABLE", 34900),
    ("MH12DE1010", "Alto K10 #10", "CAR", "Maruti Alto K10 2023", True, "MAINTENANCE", 27400),
    ("MH12DE1011", "WagonR #11", "CAR", "Maruti WagonR LXi 2021", True, "BREAKDOWN", 48200),
    ("MH12DE1012", "Alto 800 #12", "CAR", "Maruti Alto 800 2020", True, "INACTIVE", 61500),
    # 6 Scooters
    ("MH12SC2001", "Activa #1", "SCOOTER", "Honda Activa 6G 2024", False, "AVAILABLE", 4200),
    ("MH12SC2002", "Activa #2", "SCOOTER", "Honda Activa 6G 2024", False, "AVAILABLE", 5150),
    ("MH12SC2003", "Jupiter #3", "SCOOTER", "TVS Jupiter 125 2023", False, "AVAILABLE", 8900),
    ("MH12SC2004", "Access #4", "SCOOTER", "Suzuki Access 125 2023", False, "AVAILABLE", 7640),
    ("MH12SC2005", "Activa #5", "SCOOTER", "Honda Activa 5G 2022", False, "MAINTENANCE", 15300),
    ("MH12SC2006", "Dio #6", "SCOOTER", "Honda Dio 2021", False, "INACTIVE", 23100),
]


def seed_resources() -> None:
    ins_created = 0
    veh_created = 0

    with SessionLocal() as db:
        for item in SAMPLE_INSTRUCTORS:
            exists = db.scalar(select(Instructor.id).where(Instructor.phone == item["phone"]))
            if exists is None:
                db.add(Instructor(**item))
                ins_created += 1

        for reg, name, vtype, model, dual, status, odo in SAMPLE_VEHICLES:
            exists = db.scalar(select(Vehicle.id).where(Vehicle.registration_number == reg))
            if exists is None:
                db.add(
                    Vehicle(
                        registration_number=reg,
                        name=name,
                        vehicle_type=vtype,
                        model=model,
                        is_dual_control=dual,
                        status=status,
                        odometer=odo,
                    )
                )
                veh_created += 1

        db.commit()

    print(f"Seeded {ins_created} new instructors and {veh_created} new vehicles.")


if __name__ == "__main__":
    seed_resources()
