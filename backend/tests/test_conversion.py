from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.exceptions import ConflictError
from backend.app.modules.enquiries.models import Enquiry, EnquiryStatus
from backend.app.modules.enquiries.service import convert_enquiry_to_learner
from backend.app.modules.learners.models import Learner


def _create_enquiry(client: TestClient, auth_headers: dict[str, str], **overrides) -> dict:
    payload = {
        "full_name": "Priya Patil",
        "phone": "9822113344",
        "email": "priya.patil@example.com",
        "source": "PHONE",
        "interested_vehicle": "SCOOTER",
        "has_learner_licence": True,
        "preferred_time": "09:15:00",
        "pickup_address": "Aundh, Pune",
        "trial_required": False,
        "preferred_instructor_gender": "FEMALE",
        "notes": "Asked for female instructor",
    }
    payload.update(overrides)
    res = client.post("/api/v1/enquiries", json=payload, headers=auth_headers)
    assert res.status_code == 201
    return res.json()


def test_convert_valid_enquiry_and_dashboard_summary(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    enquiry = _create_enquiry(client, auth_headers)

    # Convert enquiry to learner
    conv_res = client.post(
        f"/api/v1/enquiries/{enquiry['id']}/convert", headers=auth_headers
    )
    assert conv_res.status_code == 201
    learner = conv_res.json()

    assert learner["enquiry_id"] == enquiry["id"]
    assert learner["full_name"] == enquiry["full_name"]
    assert learner["phone"] == enquiry["phone"]
    assert learner["email"] == enquiry["email"]
    assert learner["preferred_vehicle"] == enquiry["interested_vehicle"]
    assert learner["has_learner_licence"] == enquiry["has_learner_licence"]
    assert learner["preferred_time"] == enquiry["preferred_time"]
    assert learner["pickup_address"] == enquiry["pickup_address"]
    assert learner["preferred_instructor_gender"] == enquiry["preferred_instructor_gender"]
    assert learner["notes"] == enquiry["notes"]
    assert learner["status"] == "ACTIVE"
    assert learner["enquiry"]["id"] == enquiry["id"]

    # Enquiry status must now be CONVERTED and cannot be changed back
    enq_after = client.get(
        f"/api/v1/enquiries/{enquiry['id']}", headers=auth_headers
    ).json()
    assert enq_after["status"] == "CONVERTED"
    assert enq_after["learner_id"] == learner["id"]

    revert_res = client.patch(
        f"/api/v1/enquiries/{enquiry['id']}",
        json={"status": "CONTACTED"},
        headers=auth_headers,
    )
    assert revert_res.status_code == 409

    # Duplicate conversion rejected with 409
    dup_res = client.post(
        f"/api/v1/enquiries/{enquiry['id']}/convert", headers=auth_headers
    )
    assert dup_res.status_code == 409

    # Dashboard reflects live counts
    summary_res = client.get("/api/v1/dashboard/summary", headers=auth_headers)
    assert summary_res.status_code == 200
    summary = summary_res.json()
    assert summary["total_enquiries"] == 1
    assert summary["converted_enquiries"] == 1
    assert summary["total_learners"] == 1
    assert summary["active_learners"] == 1
    assert summary["conversion_rate"] == 100.0


def test_convert_nonexistent_and_lost_enquiry(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    missing_res = client.post(
        f"/api/v1/enquiries/{uuid4()}/convert", headers=auth_headers
    )
    assert missing_res.status_code == 404

    enquiry = _create_enquiry(client, auth_headers)
    lost_res = client.patch(
        f"/api/v1/enquiries/{enquiry['id']}",
        json={"status": "LOST"},
        headers=auth_headers,
    )
    assert lost_res.status_code == 200

    blocked = client.post(
        f"/api/v1/enquiries/{enquiry['id']}/convert", headers=auth_headers
    )
    assert blocked.status_code == 409

    # Reopen explicitly then convert
    reopen = client.patch(
        f"/api/v1/enquiries/{enquiry['id']}",
        json={"status": "CONTACTED"},
        headers=auth_headers,
    )
    assert reopen.status_code == 200
    ok = client.post(
        f"/api/v1/enquiries/{enquiry['id']}/convert", headers=auth_headers
    )
    assert ok.status_code == 201


def test_atomic_rollback_on_conversion_failure(
    db_session: Session, client: TestClient, auth_headers: dict[str, str]
) -> None:
    enquiry_data = _create_enquiry(client, auth_headers)
    enquiry_id = UUID(enquiry_data["id"])

    with patch.object(db_session, "flush", side_effect=RuntimeError("Simulated DB error")):
        with pytest.raises(RuntimeError, match="Simulated DB error"):
            convert_enquiry_to_learner(db_session, enquiry_id)

    db_session.expire_all()
    enquiry = db_session.get(Enquiry, enquiry_id)
    assert enquiry is not None
    assert enquiry.status == EnquiryStatus.NEW.value

    learner_count = db_session.scalar(
        select(func.count(Learner.id)).where(Learner.enquiry_id == enquiry_id)
    )
    assert learner_count == 0


def test_concurrent_conversion_creates_single_learner(
    TestSessionLocal, client: TestClient, auth_headers: dict[str, str]
) -> None:
    enquiry_data = _create_enquiry(client, auth_headers)
    enquiry_id = UUID(enquiry_data["id"])

    def worker() -> str:
        with TestSessionLocal() as session:
            try:
                convert_enquiry_to_learner(session, enquiry_id)
                return "created"
            except ConflictError:
                return "conflict"

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: worker(), range(2)))

    assert sorted(results) == ["conflict", "created"]

    with TestSessionLocal() as session:
        count = session.scalar(
            select(func.count(Learner.id)).where(Learner.enquiry_id == enquiry_id)
        )
        assert count == 1
