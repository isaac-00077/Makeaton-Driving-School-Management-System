from uuid import uuid4

from fastapi.testclient import TestClient


def _sample_enquiry(**overrides):
    data = {
        "full_name": "Aarav Deshmukh",
        "phone": "9876543210",
        "email": "aarav@example.com",
        "source": "WHATSAPP",
        "interested_vehicle": "CAR",
        "has_learner_licence": True,
        "preferred_time": "07:30:00",
        "pickup_address": "Kothrud, Pune",
        "trial_required": True,
        "preferred_instructor_gender": "MALE",
        "notes": "Prefers morning batch",
    }
    data.update(overrides)
    return data


def test_create_list_search_filter_and_update_enquiry(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    create_res = client.post(
        "/api/v1/enquiries", json=_sample_enquiry(), headers=auth_headers
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["status"] == "NEW"
    assert created["interested_vehicle"] == "CAR"
    assert created["source"] == "WHATSAPP"
    assert created["preferred_time"] == "07:30:00"
    enquiry_id = created["id"]

    # Create second enquiry for search/filtering
    client.post(
        "/api/v1/enquiries",
        json=_sample_enquiry(
            full_name="Meera Joshi",
            phone="9123456780",
            email=None,
            source="WALK_IN",
            interested_vehicle="SCOOTER",
            has_learner_licence=False,
        ),
        headers=auth_headers,
    )

    list_res = client.get("/api/v1/enquiries?page=1&page_size=10", headers=auth_headers)
    assert list_res.status_code == 200
    body = list_res.json()
    assert body["total"] == 2
    assert len(body["items"]) == 2
    assert body["page"] == 1
    assert body["page_size"] == 10

    search_res = client.get("/api/v1/enquiries?search=Meera", headers=auth_headers)
    assert search_res.json()["total"] == 1
    assert search_res.json()["items"][0]["full_name"] == "Meera Joshi"

    filter_res = client.get(
        "/api/v1/enquiries?vehicle_type=SCOOTER&source=WALK_IN", headers=auth_headers
    )
    assert filter_res.json()["total"] == 1
    assert filter_res.json()["items"][0]["phone"] == "9123456780"

    # Update enquiry details and status
    patch_res = client.patch(
        f"/api/v1/enquiries/{enquiry_id}",
        json={"status": "CONTACTED", "notes": "Called and confirmed morning interest"},
        headers=auth_headers,
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()
    assert updated["status"] == "CONTACTED"
    assert updated["notes"] == "Called and confirmed morning interest"


def test_enquiry_validation_errors(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    # Missing required fields
    assert (
        client.post("/api/v1/enquiries", json={}, headers=auth_headers).status_code == 422
    )
    # Invalid email
    assert (
        client.post(
            "/api/v1/enquiries",
            json=_sample_enquiry(email="not-an-email"),
            headers=auth_headers,
        ).status_code
        == 422
    )
    # Invalid vehicle type
    assert (
        client.post(
            "/api/v1/enquiries",
            json=_sample_enquiry(interested_vehicle="TRUCK"),
            headers=auth_headers,
        ).status_code
        == 422
    )
    # Attempting to supply status=CONVERTED on create is rejected
    assert (
        client.post(
            "/api/v1/enquiries",
            json=_sample_enquiry(status="CONVERTED"),
            headers=auth_headers,
        ).status_code
        == 422
    )


def test_prevent_manual_converted_status_and_nonexistent_id(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    created = client.post(
        "/api/v1/enquiries", json=_sample_enquiry(), headers=auth_headers
    ).json()

    conflict_res = client.patch(
        f"/api/v1/enquiries/{created['id']}",
        json={"status": "CONVERTED"},
        headers=auth_headers,
    )
    assert conflict_res.status_code == 409

    missing_res = client.get(f"/api/v1/enquiries/{uuid4()}", headers=auth_headers)
    assert missing_res.status_code == 404
