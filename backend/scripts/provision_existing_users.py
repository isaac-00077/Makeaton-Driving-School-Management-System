"""
Safe CLI script to provision login accounts for EXISTING learners and instructors
in PostgreSQL without duplicating records or overwriting existing passwords.

Usage (from repo root):
    # Dry run (inspect only, makes zero changes):
    .venv/bin/python -m backend.scripts.provision_existing_users --dry-run

    # Provision specific learners/instructors (prints generated one-time passwords ONCE to stdout):
    .venv/bin/python -m backend.scripts.provision_existing_users --apply --limit 2

    # Provision only learners or only instructors:
    .venv/bin/python -m backend.scripts.provision_existing_users --apply --scope learners
"""
import argparse
import re
import secrets
from pathlib import Path
import sys

from sqlalchemy import select

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import backend.app.main  # noqa: F401 - register all ORM mappers
from backend.app.core.constants import UserRole
from backend.app.core.security import hash_password, normalize_email
from backend.app.database import SessionLocal
from backend.app.modules.auth.models import User
from backend.app.modules.instructors.models import Instructor
from backend.app.modules.learners.models import Learner


def _slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", ".", name.lower()).strip(".") or "user"


def _gen_temp_password() -> str:
    return f"FG-{secrets.token_urlsafe(9)}"


def main() -> None:
    parser = argparse.ArgumentParser(description="Safely link login accounts to existing learner/instructor profiles.")
    parser.add_argument("--dry-run", action="store_true", help="Report unlinked profiles without writing to DB.")
    parser.add_argument("--apply", action="store_true", help="Explicitly create login accounts.")
    parser.add_argument("--scope", choices=["all", "learners", "instructors"], default="all")
    parser.add_argument("--limit", type=int, default=0, help="Optional max accounts per role (0 = unlimited).")
    parser.add_argument("--email-domain", default="firstgear.in", help="Domain for generated instructor login identifiers.")
    args = parser.parse_args()

    if not args.dry_run and not args.apply:
        print("Specify --dry-run (safe inspect) or --apply (create accounts).")
        raise SystemExit(1)

    created: list[tuple[str, str, str, str]] = []
    skipped: list[str] = []

    with SessionLocal() as db:
        existing_emails = {e.lower() for e in db.scalars(select(User.email)).all()}
        linked_learners = {x for x in db.scalars(select(User.learner_id).where(User.learner_id.is_not(None))).all()}
        linked_instructors = {x for x in db.scalars(select(User.instructor_id).where(User.instructor_id.is_not(None))).all()}

        if args.scope in ("all", "learners"):
            count = 0
            for learner in db.scalars(select(Learner).order_by(Learner.full_name)).all():
                if learner.id in linked_learners:
                    skipped.append(f"LEARNER {learner.full_name}: already linked")
                    continue
                if args.limit and count >= args.limit:
                    break
                if not learner.email:
                    skipped.append(f"LEARNER {learner.full_name}: missing email (link via Admin UI)")
                    continue
                email = normalize_email(learner.email)
                if email in existing_emails:
                    skipped.append(f"LEARNER {learner.full_name}: email conflict ({email})")
                    continue
                if args.dry_run:
                    print(f"[DRY-RUN] Would link LEARNER '{learner.full_name}' -> {email}")
                else:
                    pw = _gen_temp_password()
                    db.add(
                        User(
                            full_name=learner.full_name,
                            email=email,
                            password_hash=hash_password(pw),
                            role=UserRole.LEARNER.value,
                            is_active=True,
                            must_change_password=True,
                            learner_id=learner.id,
                        )
                    )
                    existing_emails.add(email)
                    created.append(("LEARNER", learner.full_name, email, pw))
                count += 1

        if args.scope in ("all", "instructors"):
            count = 0
            for inst in db.scalars(select(Instructor).order_by(Instructor.full_name)).all():
                if inst.id in linked_instructors:
                    skipped.append(f"INSTRUCTOR {inst.full_name}: already linked")
                    continue
                if args.limit and count >= args.limit:
                    break
                candidate = normalize_email(f"{_slug(inst.full_name)}@{args.email_domain}")
                if candidate in existing_emails:
                    skipped.append(f"INSTRUCTOR {inst.full_name}: login conflict ({candidate})")
                    continue
                if args.dry_run:
                    print(f"[DRY-RUN] Would link INSTRUCTOR '{inst.full_name}' -> {candidate}")
                else:
                    pw = _gen_temp_password()
                    db.add(
                        User(
                            full_name=inst.full_name,
                            email=candidate,
                            password_hash=hash_password(pw),
                            role=UserRole.INSTRUCTOR.value,
                            is_active=True,
                            must_change_password=True,
                            instructor_id=inst.id,
                        )
                    )
                    existing_emails.add(candidate)
                    created.append(("INSTRUCTOR", inst.full_name, candidate, pw))
                count += 1

        if args.apply and created:
            db.commit()

    if args.apply:
        print(f"\nCreated {len(created)} login account(s). Save these one-time temporary passwords securely:")
        for role, name, email, pw in created:
            print(f"  [{role:10s}] {name:20s} | {email:30s} | temp_password={pw}")
    if skipped:
        print(f"\nSkipped ({len(skipped)}):")
        for msg in skipped:
            print(f"  - {msg}")


if __name__ == "__main__":
    main()
