from uuid import uuid4

from fastapi.testclient import TestClient


def _sample_instructor(**overrides):
    data = {
        "full_name": "Suresh Patil",
        "phone": "9876501234",
        "gender": "MALE",
        "vehicle_qualification": "BOTH",
        "shift_start": "06:00:00",
        "shift_end": "12:00:00",
        "hourly_rate": "350.00",
        "status": "AVAILABLE",
    }
    data.update(overrides)
    return data


def test_instructor_crud_filters_availability_and_dashboard(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    create_res = client.post(
        "/api/v1/instructors", json=_sample_instructor(), headers=auth_headers
    )
    assert create_res.status_code == 201
    instructor = create_res.json()
    assert instructor["full_name"] == "Suresh Patil"
    assert instructor["status"] == "AVAILABLE"
    assert "created_at" in instructor and "updated_at" in instructor
    instructor_id = instructor["id"]

    # Second instructor qualified for SCOOTER only
    client.post(
        "/api/v1/instructors",
        json=_sample_instructor(
            full_name="Anjali Deshmukh",
            phone="9822001122",
            gender="FEMALE",
            vehicle_qualification="SCOOTER",
            status="ON_LEAVE",
        ),
        headers=auth_headers,
    )

    # Filtering for SCOOTER includes BOTH and SCOOTER
    scooter_res = client.get(
        "/api/v1/instructors?vehicle_qualification=SCOOTER", headers=auth_headers
    )
    assert scooter_res.status_code == 200
    assert len(scooter_res.json()) == 2

    # Filtering for BOTH only returns Suresh
    both_res = client.get(
        "/api/v1/instructors?vehicle_qualification=BOTH", headers=auth_headers
    )
    assert len(both_res.json()) == 1
    assert both_res.json()[0]["id"] == instructor_id

    # Update availability and hourly rate
    patch_res = client.patch(
        f"/api/v1/instructors/{instructor_id}",
        json={"status": "INACTIVE", "hourly_rate": "400.00"},
        headers=auth_headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "INACTIVE"
    assert float(patch_res.json()["hourly_rate"]) == 400.0

    # Dashboard summary reflects real instructor counts
    summary = client.get("/api/v1/dashboard/summary", headers=auth_headers).json()
    assert summary["total_instructors"] == 2
    assert summary["available_instructors"] == 0
    assert summary["on_leave_instructors"] == 1
    assert summary["inactive_instructors"] == 1


def test_instructor_validation_and_404(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    # shift_end must be after shift_start
    bad_shift = client.post(
        "/api/v1/instructors",
        json=_sample_instructor(shift_start="14:00:00", shift_end="12:00:00"),
        headers=auth_headers,
    )
    assert bad_shift.status_code == 422

    # Negative hourly rate
    bad_rate = client.post(
        "/api/v1/instructors",
        json=_sample_instructor(hourly_rate="-50.00"),
        headers=auth_headers,
    )
    assert bad_rate.status_code == 422

    # Nonexistent ID
    assert (
        client.get(f"/api/v1/instructors/{uuid4()}", headers=auth_headers).status_code == 404
    )
