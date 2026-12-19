from datetime import date, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient


def _sample_learner(**overrides):
    data = {
        "full_name": "Rohan Kulkarni",
        "phone": "9988776655",
        "email": "rohan@example.com",
        "date_of_birth": "2002-05-14",
        "address": "Baner, Pune",
        "preferred_vehicle": "CAR",
        "preferred_time": "08:00:00",
        "pickup_address": "Baner Road, Pune",
        "has_learner_licence": False,
        "preferred_instructor_gender": "ANY",
        "notes": "Weekend practice preferred",
    }
    data.update(overrides)
    return data


def test_direct_learner_registration_crud_and_status(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    create_res = client.post(
        "/api/v1/learners", json=_sample_learner(), headers=auth_headers
    )
    assert create_res.status_code == 201
    learner = create_res.json()
    assert learner["enquiry_id"] is None
    assert learner["status"] == "ACTIVE"
    learner_id = learner["id"]

    # Family member can share phone number
    sibling_res = client.post(
        "/api/v1/learners",
        json=_sample_learner(full_name="Sneha Kulkarni", preferred_vehicle="SCOOTER"),
        headers=auth_headers,
    )
    assert sibling_res.status_code == 201

    list_res = client.get("/api/v1/learners?search=Kulkarni", headers=auth_headers)
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 2

    vehicle_res = client.get(
        "/api/v1/learners?vehicle_type=SCOOTER", headers=auth_headers
    )
    assert vehicle_res.json()["total"] == 1
    assert vehicle_res.json()["items"][0]["full_name"] == "Sneha Kulkarni"

    patch_res = client.patch(
        f"/api/v1/learners/{learner_id}",
        json={"has_learner_licence": True, "address": "Wakad, Pune"},
        headers=auth_headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["has_learner_licence"] is True
    assert patch_res.json()["address"] == "Wakad, Pune"

    deact_res = client.patch(
        f"/api/v1/learners/{learner_id}/deactivate", headers=auth_headers
    )
    assert deact_res.status_code == 200
    assert deact_res.json()["status"] == "INACTIVE"

    react_res = client.patch(
        f"/api/v1/learners/{learner_id}/reactivate", headers=auth_headers
    )
    assert react_res.status_code == 200
    assert react_res.json()["status"] == "ACTIVE"


def test_learner_validation_and_forbid_enquiry_id(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    future_dob = (date.today() + timedelta(days=5)).isoformat()
    assert (
        client.post(
            "/api/v1/learners",
            json=_sample_learner(date_of_birth=future_dob),
            headers=auth_headers,
        ).status_code
        == 422
    )
    # Must not allow supplying arbitrary enquiry_id directly
    assert (
        client.post(
            "/api/v1/learners",
            json=_sample_learner(enquiry_id=str(uuid4())),
            headers=auth_headers,
        ).status_code
        == 422
    )
    # Nonexistent learner
    assert (
        client.get(f"/api/v1/learners/{uuid4()}", headers=auth_headers).status_code == 404
    )
