from fastapi.testclient import TestClient


def _sample_course(**overrides):
    data = {
        "code": "CAR_WEEKEND",
        "name": "Weekend Car Batch",
        "description": "Weekend-only intensive car training",
        "vehicle_type": "CAR",
        "pricing_type": "PACKAGE",
        "price": "8000.00",
        "total_lessons": 16,
        "duration_minutes": 45,
        "includes_pickup": True,
        "includes_theory": True,
        "simulator_sessions": 2,
        "includes_licence_service": False,
        "includes_rto_booking": False,
        "includes_test_vehicle": False,
        "requires_driving_licence": False,
        "extra_lesson_price": "450.00",
    }
    data.update(overrides)
    return data


def test_course_crud_activate_deactivate_and_duplicate_code(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    res = client.post("/api/v1/courses", json=_sample_course(), headers=auth_headers)
    assert res.status_code == 201
    course = res.json()
    assert course["code"] == "CAR_WEEKEND"
    assert course["is_active"] is True
    course_id = course["id"]

    # Duplicate code rejected
    assert (
        client.post("/api/v1/courses", json=_sample_course(), headers=auth_headers).status_code
        == 409
    )

    # Search & filter
    list_res = client.get(
        "/api/v1/courses?vehicle_type=CAR&pricing_type=PACKAGE&search=Weekend",
        headers=auth_headers,
    )
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 1

    # Deactivate and reactivate
    deact = client.patch(f"/api/v1/courses/{course_id}/deactivate", headers=auth_headers)
    assert deact.status_code == 200 and deact.json()["is_active"] is False

    act = client.patch(f"/api/v1/courses/{course_id}/activate", headers=auth_headers)
    assert act.status_code == 200 and act.json()["is_active"] is True


def test_course_validation_errors(client: TestClient, auth_headers: dict[str, str]) -> None:
    # Negative price
    assert (
        client.post(
            "/api/v1/courses", json=_sample_course(price="-10.00"), headers=auth_headers
        ).status_code
        == 422
    )
    # Zero duration
    assert (
        client.post(
            "/api/v1/courses", json=_sample_course(duration_minutes=0), headers=auth_headers
        ).status_code
        == 422
    )
    # PACKAGE requires total_lessons
    assert (
        client.post(
            "/api/v1/courses", json=_sample_course(total_lessons=None), headers=auth_headers
        ).status_code
        == 422
    )
    # PER_LESSON allows total_lessons=None
    ok = client.post(
        "/api/v1/courses",
        json=_sample_course(
            code="REFRESHER_TEST",
            pricing_type="PER_LESSON",
            total_lessons=None,
            price="700.00",
            duration_minutes=60,
        ),
        headers=auth_headers,
    )
    assert ok.status_code == 201
