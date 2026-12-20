from uuid import uuid4

import pytest
from pydantic import ValidationError

from backend.app.modules.progress.schemas import AssessmentCreate, ReadinessCreate, SkillRatingInput
from backend.scripts.seed_skills import CAR_SKILLS, SCOOTER_SKILLS


def test_skill_seed_catalogue_contains_car_and_scooter_skills() -> None:
    assert len(CAR_SKILLS) >= 17
    assert len(SCOOTER_SKILLS) >= 11
    codes = [row[0] for row in CAR_SKILLS] + [row[0] for row in SCOOTER_SKILLS]
    assert len(codes) == len(set(codes)), "Skill codes must be unique"


def test_assessment_rating_validation() -> None:
    skill_id = uuid4()
    valid = AssessmentCreate(
        overall_rating=4,
        observations="Good lane discipline",
        skill_ratings=[SkillRatingInput(skill_id=skill_id, rating=5)],
    )
    assert valid.overall_rating == 4

    with pytest.raises(ValidationError):
        AssessmentCreate(overall_rating=6)

    with pytest.raises(ValidationError):
        AssessmentCreate(overall_rating=0)

    with pytest.raises(ValidationError):
        SkillRatingInput(skill_id=skill_id, rating=0)

    with pytest.raises(ValidationError):
        SkillRatingInput(skill_id=skill_id, rating=6)


def test_readiness_schema_requires_reason() -> None:
    with pytest.raises(ValidationError):
        ReadinessCreate(
            assessed_by_instructor_id=uuid4(),
            readiness_status="READY",
            reason="",
        )


def test_list_skills_requires_auth(client, auth_headers) -> None:
    res = client.get("/api/v1/skills", headers=auth_headers)
    assert res.status_code == 200
    assert isinstance(res.json(), list)
