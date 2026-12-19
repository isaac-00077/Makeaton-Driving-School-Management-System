from uuid import uuid4

from fastapi.testclient import TestClient


def _sample_vehicle(**overrides):
    data = {
        "registration_number": "mh 12-de 0001",
        "name": "Swift Dzire #1",
        "vehicle_type": "CAR",
        "model": "Maruti Swift Dzire 2024",
        "is_dual_control": True,
        "status": "AVAILABLE",
        "odometer": 12450,
    }
    data.update(overrides)
    return data


def test_vehicle_crud_normalization_availability_and_dashboard(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    create_res = client.post(
        "/api/v1/vehicles", json=_sample_vehicle(), headers=auth_headers
    )
    assert create_res.status_code == 201
    vehicle = create_res.json()
    assert vehicle["registration_number"] == "MH12DE0001"
    assert vehicle["vehicle_type"] == "CAR"
    assert vehicle["is_dual_control"] is True
    assert "created_at" in vehicle and "updated_at" in vehicle
    vehicle_id = vehicle["id"]

    # Duplicate normalized registration number returns 409
    dup_res = client.post(
        "/api/v1/vehicles",
        json=_sample_vehicle(registration_number="MH12DE0001", name="Duplicate"),
        headers=auth_headers,
    )
    assert dup_res.status_code == 409

    # Add scooter
    client.post(
        "/api/v1/vehicles",
        json=_sample_vehicle(
            registration_number="MH12AB9999",
            name="Activa #1",
            vehicle_type="SCOOTER",
            model="Honda Activa 6G",
            is_dual_control=False,
            status="MAINTENANCE",
            odometer=3200,
        ),
        headers=auth_headers,
    )

    # Search by registration number
    search_res = client.get("/api/v1/vehicles?search=MH12AB", headers=auth_headers)
    assert search_res.status_code == 200
    assert len(search_res.json()) == 1
    assert search_res.json()[0]["name"] == "Activa #1"

    # Update status and odometer
    patch_res = client.patch(
        f"/api/v1/vehicles/{vehicle_id}",
        json={"status": "BREAKDOWN", "odometer": 13000},
        headers=auth_headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "BREAKDOWN"
    assert patch_res.json()["odometer"] == 13000

    # Dashboard summary reflects real vehicle counts
    summary = client.get("/api/v1/dashboard/summary", headers=auth_headers).json()
    assert summary["total_vehicles"] == 2
    assert summary["available_vehicles"] == 0
    assert summary["maintenance_vehicles"] == 1
    assert summary["breakdown_vehicles"] == 1
    assert summary["car_count"] == 1
    assert summary["scooter_count"] == 1


def test_vehicle_validation_and_404(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    bad_odo = client.post(
        "/api/v1/vehicles",
        json=_sample_vehicle(odometer=-1),
        headers=auth_headers,
    )
    assert bad_odo.status_code == 422

    bad_type = client.post(
        "/api/v1/vehicles",
        json=_sample_vehicle(vehicle_type="BUS"),
        headers=auth_headers,
    )
    assert bad_type.status_code == 422

    assert (
        client.get(f"/api/v1/vehicles/{uuid4()}", headers=auth_headers).status_code == 404
    )
