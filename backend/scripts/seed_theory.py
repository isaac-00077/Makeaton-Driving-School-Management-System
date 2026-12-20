"""
Idempotent seed script for FirstGear's internal practice theory question bank
(32 original practice MCQs) and default mock test configuration (15 Q, 15 min, 60%).

Note: This is an internal practice bank for learning, NOT an official government RTO database.

Usage (from repository root):
    .venv/bin/python -m backend.scripts.seed_theory
"""

from decimal import Decimal
from pathlib import Path
import sys

from sqlalchemy import select

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app.database import SessionLocal
from backend.app.modules.theory.models import MockTest, TheoryQuestion, TheoryQuestionOption

# (code, text, category, vehicle, difficulty, svg_key, explanation, options[(text, is_correct)])
QUESTIONS = [
    ("Q01", "What does an octagonal red STOP sign require you to do?", "ROAD_SIGNS", "BOTH", "EASY", "stop",
     "You must bring your vehicle to a complete stop before the stop line and yield to crossing traffic and pedestrians.",
     [("Slow down and proceed if clear", False), ("Come to a complete stop and give way", True), ("Honk and cross carefully", False), ("Only stop at night", False)]),
    ("Q02", "What does an inverted red-bordered triangular GIVE WAY sign indicate?", "ROAD_SIGNS", "BOTH", "EASY", "give_way",
     "Give Way warns you to slow down and yield right of way to traffic on the intersecting main road.",
     [("Priority road ahead", False), ("Slow down and yield to main road traffic", True), ("No parking allowed", False), ("One-way traffic ahead", False)]),
    ("Q03", "What is the shape of a typical regulatory/mandatory road sign in India?", "ROAD_SIGNS", "BOTH", "EASY", "no_entry",
     "Mandatory/prohibitory signs are generally circular (STOP and GIVE WAY are notable exceptions).",
     [("Circular", True), ("Diamond", False), ("Pentagon", False), ("Star", False)]),
    ("Q04", "What does a circular red-bordered sign with a diagonal slash over a horn mean?", "ROAD_SIGNS", "BOTH", "EASY", "no_horn",
     "Horn Prohibited signs appear near hospitals, schools, and silent zones.",
     [("Horn mandatory", False), ("Sound horn twice", False), ("Horn prohibited", True), ("Use horn at turns only", False)]),
    ("Q05", "A triangular red-bordered sign with a curved arrow pointing right warns of what?", "ROAD_SIGNS", "BOTH", "EASY", "turn_right",
     "Triangular red-bordered signs are cautionary signs warning of hazards such as a sharp right curve ahead.",
     [("Compulsory right turn", False), ("Right hand curve ahead", True), ("Right U-turn allowed", False), ("One-way right", False)]),
    ("Q06", "What does a circular blue sign with a straight white arrow signify?", "ROAD_SIGNS", "BOTH", "MEDIUM", "straight_only",
     "Blue circular signs indicate compulsory actions; a straight arrow means you must proceed straight ahead only.",
     [("Parking straight ahead", False), ("No entry", False), ("Compulsory ahead only", True), ("Highway exit ahead", False)]),
    ("Q07", "What does a circular red sign with a red slash over a left-pointing U-arrow indicate?", "ROAD_SIGNS", "BOTH", "EASY", "no_uturn",
     "This prohibitory sign forbids making a U-turn at that location.",
     [("U-turn compulsory", False), ("No U-turn", True), ("Sharp bend ahead", False), ("Roundabout ahead", False)]),
    ("Q08", "What does a circular red-bordered sign reading '40' indicate?", "ROAD_SIGNS", "BOTH", "EASY", "speed_40",
     "A speed limit sign specifies the maximum legally permitted speed in km/h on that stretch.",
     [("Minimum speed 40 km/h", False), ("Maximum speed limit 40 km/h", True), ("Distance 40 km", False), ("40-minute parking limit", False)]),
    ("Q09", "What does a solid steady amber (yellow) traffic light instruct approaching drivers to do?", "TRAFFIC_SIGNALS", "BOTH", "EASY", "amber_light",
     "Amber warns that the light is about to turn red; stop before the stop line if safe to do so.",
     [("Speed up to beat the red", False), ("Stop safely before the line if possible", True), ("Turn left only", False), ("Ignore if no police present", False)]),
    ("Q10", "What does a flashing amber traffic light at a junction mean?", "TRAFFIC_SIGNALS", "BOTH", "MEDIUM", None,
     "Flashing amber signals caution: slow down, check for cross traffic and pedestrians, and proceed carefully.",
     [("Full stop for 30 seconds", False), ("Slow down and proceed with caution", True), ("Signal broken, maintain top speed", False), ("Closed to two-wheelers", False)]),
    ("Q11", "When a traffic police officer raises one hand straight up palm facing you, what should you do?", "TRAFFIC_SIGNALS", "BOTH", "EASY", None,
     "Hand signals by traffic police override signal lights. A raised open palm signals approaching traffic to stop.",
     [("Stop before the junction", True), ("Proceed faster", False), ("Turn left immediately", False), ("Flash headlights", False)]),
    ("Q12", "When approaching a green light at a busy junction, what is the safest habit?", "TRAFFIC_SIGNALS", "BOTH", "EASY", None,
     "Green means you may proceed if the way is clear — still scan for late crossers and pedestrians.",
     [("Close mirrors and accelerate", False), ("Scan for pedestrians and cross traffic before proceeding", True), ("Honk continuously", False), ("Stop in the middle of the junction", False)]),
    ("Q13", "On a two-lane two-way road, on which side should you normally overtake another moving vehicle?", "TRAFFIC_RULES", "BOTH", "EASY", None,
     "In left-hand traffic (India), overtake on the right side after checking mirrors, blind spots, and oncoming traffic.",
     [("From the left shoulder", False), ("From the right side when clear and safe", True), ("From whichever side is wider", False), ("Never overtake on any road", False)]),
    ("Q14", "Who has priority at an unmarked pedestrian zebra crossing when pedestrians are already crossing?", "TRAFFIC_RULES", "BOTH", "EASY", None,
     "Pedestrians actively crossing at a zebra crossing have right of way; slow down and stop completely.",
     [("Cars and trucks", False), ("Two-wheelers", False), ("Pedestrians", True), ("Fastest vehicle", False)]),
    ("Q15", "What should you do when an ambulance with flashing lights and siren approaches from behind?", "EMERGENCY_SITUATIONS", "BOTH", "EASY", None,
     "Safely pull toward the left edge and yield clear passage to emergency vehicles.",
     [("Match its speed ahead of it", False), ("Move safely to the left and give way", True), ("Stop immediately in the middle lane", False), ("Follow closely behind it", False)]),
    ("Q16", "What is the purpose of a solid white or yellow centre line separating opposing traffic?", "ROAD_MARKINGS", "BOTH", "MEDIUM", None,
     "A continuous solid centre line indicates you must stay in your lane and not cross it to overtake.",
     [("Overtake freely", False), ("Do not cross or overtake across the solid line", True), ("Park along the line", False), ("Only scooters may cross", False)]),
    ("Q17", "What does a broken (dashed) white line between lanes travelling the same direction indicate?", "ROAD_MARKINGS", "BOTH", "EASY", None,
     "Broken lane dividers allow lane changes when safe, after signaling and checking mirrors and blind spots.",
     [("No lane changing allowed", False), ("Lane change permitted when safe and signalled", True), ("Pedestrian zone", False), ("Stop line", False)]),
    ("Q18", "Where should you stop when facing a red traffic light at a junction with a zebra crossing?", "ROAD_MARKINGS", "BOTH", "EASY", None,
     "Always stop behind the solid white stop line before the pedestrian crossing so pedestrians can cross safely.",
     [("On top of the zebra crossing", False), ("Before the white stop line", True), ("Past the stop line in the middle", False), ("Wherever convenient", False)]),
    ("Q19", "What is a recommended minimum safe following distance behind the vehicle ahead in good weather?", "SAFE_DRIVING", "BOTH", "EASY", None,
     "Maintaining at least a 2–3 second gap gives enough reaction and braking time if the lead vehicle stops suddenly.",
     [("Half a metre", False), ("At least 2 to 3 seconds gap", True), ("Zero gap in traffic", False), ("One car width sideways", False)]),
    ("Q20", "When driving on wet roads during heavy rain, what should you do?", "SAFE_DRIVING", "BOTH", "EASY", None,
     "Reduced tyre grip increases stopping distance and aquaplaning risk; slow down and increase following distance.",
     [("Drive faster to finish sooner", False), ("Reduce speed, increase following distance, avoid sudden braking", True), ("Switch off headlights", False), ("Brake sharply into puddles", False)]),
    ("Q21", "Why should you check mirrors and perform a brief shoulder check before changing lanes?", "SAFE_DRIVING", "BOTH", "MEDIUM", None,
     "Mirrors do not show blind spots alongside and slightly behind your vehicle.",
     [("Only to check passengers", False), ("To spot vehicles hidden in blind spots", True), ("Mirrors replace shoulder checks completely", False), ("Not needed below 40 km/h", False)]),
    ("Q22", "What is the safest response when oncoming headlights dazzle you at night?", "SAFE_DRIVING", "BOTH", "MEDIUM", None,
     "Never stare directly at oncoming high beams; slow down and keep your eyes angled toward the left road edge.",
     [("Stare into the light", False), ("Slow down and glance toward the left edge of the road", True), ("Close both eyes momentarily", False), ("Turn off all lights", False)]),
    ("Q23", "Which of the following is NOT a safe place to park?", "PARKING_RULES", "BOTH", "EASY", None,
     "Parking near corners, junctions, or zebra crossings obstructs sightlines and endangers pedestrians.",
     [("Marked public parking bay", False), ("Blocking a zebra crossing or junction corner", True), ("Designated roadside parking zone", False), ("Inside a private driveway with permission", False)]),
    ("Q24", "When parking facing downhill on a sloped road in a manual car, what is safest?", "PARKING_RULES", "CAR", "MEDIUM", None,
     "Apply the handbrake firmly, engage reverse gear (or Park for automatic), and turn front wheels toward the kerb.",
     [("Leave in neutral with no handbrake", False), ("Engage handbrake, select reverse gear, turn wheels toward kerb", True), ("Keep engine running", False), ("Block with loose stones only", False)]),
    ("Q25", "What should you do if your car or scooter suffers a breakdown on a busy road?", "EMERGENCY_SITUATIONS", "BOTH", "EASY", None,
     "Switch on hazard lights immediately, move to the safest left shoulder if possible, and warn approaching traffic.",
     [("Leave it unlit in the fast lane", False), ("Turn on hazard lights, move safely off the road if possible", True), ("Sit on the bumper in traffic", False), ("Wave randomly from the centre lane", False)]),
    ("Q26", "If a tyre bursts suddenly while driving at speed, what is the safest immediate action?", "EMERGENCY_SITUATIONS", "CAR", "HARD", None,
     "Grip the steering wheel firmly, ease off the accelerator, avoid slamming the brakes, and guide the car safely to a stop.",
     [("Slam the brakes hard immediately", False), ("Hold steering firmly, ease off throttle, slow down gradually", True), ("Swerve sharply right", False), ("Turn off ignition instantly", False)]),
    ("Q27", "What is the most important personal protective gear a scooter rider must wear every ride?", "TWO_WHEELER_SAFETY", "SCOOTER", "EASY", None,
     "A properly fastened, certified helmet dramatically reduces head injury risk in a crash.",
     [("Sunglasses only", False), ("Properly fastened certified helmet", True), ("Cap", False), ("Earphones", False)]),
    ("Q28", "On a scooter, how should you apply brakes during a firm controlled stop on a dry road?", "TWO_WHEELER_SAFETY", "SCOOTER", "MEDIUM", None,
     "Smoothly applying both brakes progressively gives better stability and shorter stopping distance than locking one wheel.",
     [("Yank only the front brake abruptly", False), ("Apply both brakes smoothly and progressively", True), ("Drag feet instead of braking", False), ("Turn handlebars fully while braking hard", False)]),
    ("Q29", "Why should scooter riders avoid riding in a large truck or bus blind spot?", "TWO_WHEELER_SAFETY", "SCOOTER", "EASY", None,
     "Heavy vehicles have large blind zones where riders are completely invisible to the driver.",
     [("To save fuel", False), ("Because the driver may not see the rider when turning or changing lanes", True), ("Trucks always move slower", False), ("Blind spots are safest for shade", False)]),
    ("Q30", "Who must wear a seat belt in a moving car equipped with seat belts?", "CAR_DRIVING_SAFETY", "CAR", "EASY", None,
     "Seat belts significantly reduce serious injuries for drivers and occupants in collisions.",
     [("Only the driver on highways", False), ("Driver and passengers where belts are fitted", True), ("Only learners", False), ("Only during rain", False)]),
    ("Q31", "Why should a manual car driver avoid 'riding the clutch' (resting a foot on the clutch pedal while cruising)?", "CAR_DRIVING_SAFETY", "CAR", "MEDIUM", None,
     "Partial clutch pressure causes premature wear, overheating, and reduces power control.",
     [("It cools the engine", False), ("It causes premature clutch wear and reduces control", True), ("It doubles fuel efficiency", False), ("It charges the battery", False)]),
    ("Q32", "What should you do if a car's engine stalls at a busy junction?", "CAR_DRIVING_SAFETY", "CAR", "EASY", None,
     "Stay calm, apply brakes/handbrake, shift to neutral or depress clutch fully, restart cleanly, and move off safely.",
     [("Panic and jump out", False), ("Brake/neutral, restart calmly, check traffic, then move off", True), ("Keep honking while turning the key in 3rd gear", False), ("Leave hazards off", False)]),
]

MOCK_TESTS = [
    {
        "code": "PRACTICE_15",
        "name": "Standard Practice Mock Test",
        "description": "Default internal practice test: 15 random questions, 15 minutes, 60% practice pass mark (not an official RTO test).",
        "vehicle_applicability": "BOTH",
        "question_count": 15,
        "duration_minutes": 15,
        "pass_percentage": Decimal("60.00"),
        "is_active": True,
    },
    {
        "code": "SCOOTER_QUICK_10",
        "name": "Two-Wheeler Quick Practice",
        "description": "Quick 10-question practice test focused on general rules and two-wheeler safety.",
        "vehicle_applicability": "SCOOTER",
        "question_count": 10,
        "duration_minutes": 10,
        "pass_percentage": Decimal("60.00"),
        "is_active": True,
    },
]


def seed_theory() -> tuple[int, int]:
    q_created = 0
    t_created = 0
    with SessionLocal() as db:
        for code, text, category, veh, diff, svg_key, expl, opts in QUESTIONS:
            if db.scalar(select(TheoryQuestion.id).where(TheoryQuestion.question_code == code)) is not None:
                continue
            q = TheoryQuestion(
                question_code=code,
                question_text=text,
                category=category,
                vehicle_applicability=veh,
                difficulty=diff,
                explanation=expl,
                sign_svg_key=svg_key,
                is_active=True,
            )
            db.add(q)
            db.flush()
            for idx, (opt_text, is_corr) in enumerate(opts):
                db.add(TheoryQuestionOption(question_id=q.id, option_text=opt_text, is_correct=is_corr, sort_order=idx))
            q_created += 1

        for mt in MOCK_TESTS:
            if db.scalar(select(MockTest.id).where(MockTest.code == mt["code"])) is None:
                db.add(MockTest(**mt))
                t_created += 1

        db.commit()
    print(f"Seeded {q_created} new theory question(s) and {t_created} new mock test(s).")
    return q_created, t_created


if __name__ == "__main__":
    seed_theory()
