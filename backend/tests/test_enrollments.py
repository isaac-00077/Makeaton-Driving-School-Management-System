from concurrent.futures import ThreadPoolExecutor
from uuid import UUID, uuid4

from fastapi.testclient import TestClient

from backend.app.modules.enrollments.credit_service import (
    DuplicateCreditTransactionError,
    InsufficientCreditsError,
    InvalidReservationStateError,
    consume_reserved_credit,
    consume_unreserved_credit,
    release_credit,
    reserve_credit,
)


def _create_learner(client: TestClient, auth_headers: dict[str, str], **overrides) -> dict:
    payload = {
        "full_name": "Test Learner",
        "phone": "9876543210",
        "preferred_vehicle": "CAR",
        "has_learner_licence": True,
    }
    payload.update(overrides)
    res = client.post("/api/v1/learners", json=payload, headers=auth_headers)
    assert res.status_code == 201
    return res.json()


def _create_course(client: TestClient, auth_headers: dict[str, str], **overrides) -> dict:
    payload = {
        "code": "CAR_LEARNER",
        "name": "Car Learner Course",
        "vehicle_type": "CAR",
        "pricing_type": "PACKAGE",
        "price": "7500.00",
        "total_lessons": 2,
        "duration_minutes": 45,
        "extra_lesson_price": "450.00",
    }
    payload.update(overrides)
    res = client.post("/api/v1/courses", json=payload, headers=auth_headers)
    assert res.status_code == 201
    return res.json()


def test_package_enrollment_snapshot_and_duplicate_prevention(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    learner = _create_learner(client, auth_headers)
    course = _create_course(client, auth_headers)

    enr_res = client.post(
        "/api/v1/enrollments",
        json={"learner_id": learner["id"], "course_id": course["id"]},
        headers=auth_headers,
    )
    assert enr_res.status_code == 201
    enr = enr_res.json()
    assert float(enr["agreed_price"]) == 7500.0
    assert enr["total_lessons"] == 2
    assert enr["remaining_lessons"] == 2
    assert enr["reserved_lessons"] == 0
    assert enr["available_lessons"] == 2
    assert enr["consumed_lessons"] == 0

    # Duplicate active enrollment rejected with 409
    dup = client.post(
        "/api/v1/enrollments",
        json={"learner_id": learner["id"], "course_id": course["id"]},
        headers=auth_headers,
    )
    assert dup.status_code == 409

    # Editing course later must NOT alter existing enrollment snapshot
    client.patch(
        f"/api/v1/courses/{course['id']}",
        json={"price": "9999.00", "duration_minutes": 60},
        headers=auth_headers,
    )
    enr_after = client.get(
        f"/api/v1/enrollments/{enr['id']}", headers=auth_headers
    ).json()
    assert float(enr_after["agreed_price"]) == 7500.0
    assert enr_after["duration_minutes"] == 45

    # INITIAL_ALLOCATION transaction recorded
    txns = client.get(
        f"/api/v1/enrollments/{enr['id']}/credit-transactions", headers=auth_headers
    ).json()
    assert len(txns) == 1
    assert txns[0]["transaction_type"] == "INITIAL_ALLOCATION"
    assert txns[0]["quantity"] == 2


def test_refresher_requires_permanent_driving_licence_declaration(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    # has_learner_licence=True must NOT satisfy requires_driving_licence
    learner = _create_learner(client, auth_headers, has_learner_licence=True)
    refresher = _create_course(
        client,
        auth_headers,
        code="REFRESHER",
        name="Refresher Course",
        pricing_type="PER_LESSON",
        price="700.00",
        total_lessons=None,
        duration_minutes=60,
        requires_driving_licence=True,
        extra_lesson_price="700.00",
    )

    blocked = client.post(
        "/api/v1/enrollments",
        json={
            "learner_id": learner["id"],
            "course_id": refresher["id"],
            "lesson_quantity": 3,
            "holds_driving_licence": False,
        },
        headers=auth_headers,
    )
    assert blocked.status_code == 409

    ok = client.post(
        "/api/v1/enrollments",
        json={
            "learner_id": learner["id"],
            "course_id": refresher["id"],
            "lesson_quantity": 3,
            "holds_driving_licence": True,
        },
        headers=auth_headers,
    )
    assert ok.status_code == 201
    assert float(ok.json()["agreed_price"]) == 2100.0
    assert ok.json()["total_lessons"] == 3


def test_extra_lessons_credit_lifecycle_and_cancellation_rules(
    db_session, client: TestClient, auth_headers: dict[str, str]
) -> None:
    learner = _create_learner(client, auth_headers)
    course = _create_course(client, auth_headers, total_lessons=1)
    enr = client.post(
        "/api/v1/enrollments",
        json={"learner_id": learner["id"], "course_id": course["id"]},
        headers=auth_headers,
    ).json()
    enr_id = UUID(enr["id"])
    lesson_1 = uuid4()
    lesson_2 = uuid4()

    # Reserve credit -> cannot cancel while reserved
    reserve_credit(db_session, enr_id, lesson_1, f"l:{lesson_1}:res")
    db_session.commit()
    assert (
        client.patch(f"/api/v1/enrollments/{enr_id}/cancel", headers=auth_headers).status_code
        == 409
    )

    # Duplicate idempotency key rejected
    try:
        reserve_credit(db_session, enr_id, uuid4(), f"l:{lesson_1}:res")
        assert False, "Expected DuplicateCreditTransactionError"
    except DuplicateCreditTransactionError:
        db_session.rollback()

    # Insufficient credits when available=0
    try:
        reserve_credit(db_session, enr_id, lesson_2, f"l:{lesson_2}:res")
        assert False, "Expected InsufficientCreditsError"
    except InsufficientCreditsError:
        db_session.rollback()

    # Release and re-reserve, then consume reserved
    release_credit(db_session, enr_id, lesson_1, f"l:{lesson_1}:rel")
    db_session.commit()
    reserve_credit(db_session, enr_id, lesson_1, f"l:{lesson_1}:res2")
    db_session.commit()
    consume_reserved_credit(db_session, enr_id, lesson_1, f"l:{lesson_1}:cons")
    db_session.commit()

    # Cannot release an already consumed reservation
    try:
        release_credit(db_session, enr_id, lesson_1, f"l:{lesson_1}:rel-bad")
        assert False, "Expected InvalidReservationStateError"
    except InvalidReservationStateError:
        db_session.rollback()

    # Mark completed when remaining=0 and reserved=0
    comp = client.patch(f"/api/v1/enrollments/{enr_id}/complete", headers=auth_headers)
    assert comp.status_code == 200 and comp.json()["status"] == "COMPLETED"

    # Extra lessons on completed enrollment requires explicit reactivate flag
    assert (
        client.post(
            f"/api/v1/enrollments/{enr_id}/extra-lessons",
            json={"quantity": 1},
            headers=auth_headers,
        ).status_code
        == 409
    )

    react = client.post(
        f"/api/v1/enrollments/{enr_id}/extra-lessons",
        json={"quantity": 1, "reactivate_if_completed": True},
        headers=auth_headers,
    )
    assert react.status_code == 201
    assert react.json()["status"] == "ACTIVE"
    assert react.json()["total_lessons"] == 2
    assert react.json()["remaining_lessons"] == 1
    assert float(react.json()["agreed_price"]) == 7500.0  # original preserved!

    # Consume unreserved credit
    consume_unreserved_credit(db_session, enr_id, lesson_2, f"l:{lesson_2}:unres")
    db_session.commit()


def test_concurrent_credit_reservation_prevents_overbooking(
    TestSessionLocal, client: TestClient, auth_headers: dict[str, str]
) -> None:
    learner = _create_learner(client, auth_headers)
    course = _create_course(client, auth_headers, total_lessons=1)
    enr_id = UUID(
        client.post(
            "/api/v1/enrollments",
            json={"learner_id": learner["id"], "course_id": course["id"]},
            headers=auth_headers,
        ).json()["id"]
    )

    def worker(idx: int) -> str:
        with TestSessionLocal() as session:
            try:
                lesson_id = uuid4()
                reserve_credit(session, enr_id, lesson_id, f"concurrent:{enr_id}:{idx}")
                session.commit()
                return "reserved"
            except InsufficientCreditsError:
                session.rollback()
                return "insufficient"

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(worker, [1, 2]))

    assert sorted(results) == ["insufficient", "reserved"]
