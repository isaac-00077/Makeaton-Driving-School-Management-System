from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt
from fastapi.testclient import TestClient

from backend.app.config import settings
from backend.app.core.security import create_access_token, hash_password, verify_password
from backend.app.main import app


def test_root_and_health_endpoints_public() -> None:
    """System metadata and health endpoints are accessible without authentication."""
    with TestClient(app) as public_client:
        root_res = public_client.get("/")
        assert root_res.status_code == 200
        assert "FirstGear" in root_res.json()["application"]

        health_res = public_client.get("/health")
        assert health_res.status_code == 200
        assert health_res.json()["status"] == "ok"


def test_protected_routes_require_auth() -> None:
    """All business API routes reject unauthenticated requests with 401."""
    fake_id = uuid4()
    with TestClient(app) as public_client:
        endpoints = [
            ("GET", "/api/v1/auth/me"),
            ("GET", "/api/v1/dashboard/summary"),
            ("GET", "/api/v1/enquiries"),
            ("POST", "/api/v1/enquiries"),
            ("GET", f"/api/v1/enquiries/{fake_id}"),
            ("PATCH", f"/api/v1/enquiries/{fake_id}"),
            ("POST", f"/api/v1/enquiries/{fake_id}/convert"),
            ("GET", "/api/v1/learners"),
            ("POST", "/api/v1/learners"),
            ("GET", f"/api/v1/learners/{fake_id}"),
            ("GET", f"/api/v1/learners/{fake_id}/recommendations"),
            ("PATCH", f"/api/v1/learners/{fake_id}"),
            ("PATCH", f"/api/v1/learners/{fake_id}/deactivate"),
            ("PATCH", f"/api/v1/learners/{fake_id}/reactivate"),
            ("GET", "/api/v1/instructors"),
            ("POST", "/api/v1/instructors"),
            ("GET", f"/api/v1/instructors/{fake_id}"),
            ("PATCH", f"/api/v1/instructors/{fake_id}"),
            ("GET", "/api/v1/vehicles"),
            ("POST", "/api/v1/vehicles"),
            ("GET", f"/api/v1/vehicles/{fake_id}"),
            ("PATCH", f"/api/v1/vehicles/{fake_id}"),
            ("GET", "/api/v1/courses"),
            ("POST", "/api/v1/courses"),
            ("GET", f"/api/v1/courses/{fake_id}"),
            ("PATCH", f"/api/v1/courses/{fake_id}"),
            ("PATCH", f"/api/v1/courses/{fake_id}/activate"),
            ("PATCH", f"/api/v1/courses/{fake_id}/deactivate"),
            ("GET", "/api/v1/enrollments"),
            ("POST", "/api/v1/enrollments"),
            ("GET", f"/api/v1/enrollments/{fake_id}"),
            ("GET", f"/api/v1/learners/{fake_id}/enrollments"),
            ("GET", f"/api/v1/enrollments/{fake_id}/credits"),
            ("GET", f"/api/v1/enrollments/{fake_id}/credit-transactions"),
            ("POST", f"/api/v1/enrollments/{fake_id}/extra-lessons"),
            ("PATCH", f"/api/v1/enrollments/{fake_id}/cancel"),
            ("PATCH", f"/api/v1/enrollments/{fake_id}/complete"),
            # Round 3 — Progress & Skills
            ("GET", "/api/v1/skills"),
            ("GET", f"/api/v1/lessons/{fake_id}/assessment"),
            ("POST", f"/api/v1/lessons/{fake_id}/assessment"),
            ("PATCH", f"/api/v1/lessons/{fake_id}/assessment"),
            ("GET", f"/api/v1/enrollments/{fake_id}/progress"),
            ("GET", f"/api/v1/enrollments/{fake_id}/assessments"),
            ("GET", f"/api/v1/enrollments/{fake_id}/readiness"),
            ("POST", f"/api/v1/enrollments/{fake_id}/readiness"),
            ("GET", f"/api/v1/enrollments/{fake_id}/training-sessions"),
            ("POST", f"/api/v1/enrollments/{fake_id}/training-sessions"),
            ("PATCH", f"/api/v1/training-sessions/{fake_id}"),
            # Round 3 — Documents & Signatures
            ("GET", f"/api/v1/learners/{fake_id}/documents"),
            ("POST", f"/api/v1/learners/{fake_id}/documents"),
            ("GET", f"/api/v1/documents/{fake_id}/download"),
            ("GET", f"/api/v1/documents/{fake_id}/preview"),
            ("PATCH", f"/api/v1/documents/{fake_id}/verification"),
            ("POST", f"/api/v1/documents/{fake_id}/replace"),
            ("GET", f"/api/v1/learners/{fake_id}/signatures"),
            ("POST", f"/api/v1/learners/{fake_id}/signatures"),
            ("GET", f"/api/v1/signatures/{fake_id}/image"),
            # Round 3 — Theory & Mock Tests
            ("GET", "/api/v1/theory/questions"),
            ("POST", "/api/v1/theory/questions"),
            ("PATCH", f"/api/v1/theory/questions/{fake_id}"),
            ("GET", "/api/v1/theory/tests"),
            ("POST", "/api/v1/theory/tests"),
            ("POST", "/api/v1/theory/attempts/start"),
            ("GET", f"/api/v1/theory/attempts/{fake_id}"),
            ("PUT", f"/api/v1/theory/attempts/{fake_id}/answers"),
            ("POST", f"/api/v1/theory/attempts/{fake_id}/submit"),
            ("GET", f"/api/v1/theory/attempts/{fake_id}/results"),
            ("GET", f"/api/v1/learners/{fake_id}/theory-attempts"),
            # Round 3 — Licence & RTO
            ("GET", "/api/v1/licence-applications"),
            ("POST", "/api/v1/licence-applications"),
            ("GET", f"/api/v1/licence-applications/{fake_id}"),
            ("PATCH", f"/api/v1/licence-applications/{fake_id}"),
            ("GET", f"/api/v1/licence-applications/{fake_id}/eligibility"),
            ("POST", f"/api/v1/licence-applications/{fake_id}/learner-licence"),
            ("GET", f"/api/v1/licence-applications/{fake_id}/history"),
            ("POST", f"/api/v1/licence-applications/{fake_id}/driving-tests"),
            ("GET", f"/api/v1/licence-applications/{fake_id}/driving-tests"),
            ("PATCH", f"/api/v1/driving-tests/{fake_id}/reschedule"),
            ("POST", f"/api/v1/driving-tests/{fake_id}/cancel"),
            ("POST", f"/api/v1/driving-tests/{fake_id}/result"),
            ("POST", f"/api/v1/licence-applications/{fake_id}/permanent-licence"),
            ("POST", f"/api/v1/licence-applications/{fake_id}/government-fees"),
            ("GET", f"/api/v1/licence-applications/{fake_id}/government-fees"),
        ]
        for method, path in endpoints:
            res = public_client.request(method, path)
            assert res.status_code == 401, f"Expected 401 for {method} {path}, got {res.status_code}"


def test_argon2_hashing_and_verification() -> None:
    hashed = hash_password("SecurePass#99")
    assert hashed.startswith("$argon2")
    assert "SecurePass#99" not in hashed
    assert verify_password("SecurePass#99", hashed) is True
    assert verify_password("WrongPassword", hashed) is False


def test_invalid_and_expired_tokens_rejected(client: TestClient, admin_user) -> None:
    # Malformed token
    bad_res = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert bad_res.status_code == 401

    # Expired token
    now = datetime.now(timezone.utc)
    expired_payload = {
        "sub": str(admin_user.id),
        "role": admin_user.role,
        "type": "access",
        "iat": int((now - timedelta(minutes=120)).timestamp()),
        "nbf": int((now - timedelta(minutes=120)).timestamp()),
        "exp": int((now - timedelta(minutes=60)).timestamp()),
    }
    expired_token = jwt.encode(
        expired_payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm
    )
    exp_res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
    assert exp_res.status_code == 401


def test_valid_admin_login_and_me(
    client: TestClient, admin_user, admin_password: str
) -> None:
    res = client.post(
        "/api/v1/auth/login",
        json={"email": "  ADMIN@FIRSTGEAR.TEST  ", "password": admin_password},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer"
    assert isinstance(body["access_token"], str) and body["access_token"]
    assert body["expires_in"] == settings.access_token_expire_minutes * 60
    assert body["user"]["email"] == "admin@firstgear.test"
    assert "password_hash" not in body["user"]
    assert "password_hash" not in res.text

    me_res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {body['access_token']}"},
    )
    assert me_res.status_code == 200
    me_body = me_res.json()
    assert me_body["id"] == str(admin_user.id)
    assert "password_hash" not in me_body


def test_login_incorrect_password_and_nonexistent_user(
    client: TestClient, admin_user
) -> None:
    wrong_pw = client.post(
        "/api/v1/auth/login",
        json={"email": admin_user.email, "password": "IncorrectPassword!"},
    )
    assert wrong_pw.status_code == 401
    assert wrong_pw.json()["detail"] == "Invalid email or password."

    missing_user = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@firstgear.test", "password": "SomePassword123!"},
    )
    assert missing_user.status_code == 401
    assert missing_user.json()["detail"] == "Invalid email or password."


def test_inactive_admin_cannot_login_or_access_routes(
    client: TestClient, inactive_admin_user, admin_password: str
) -> None:
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": inactive_admin_user.email, "password": admin_password},
    )
    assert login_res.status_code == 401

    token, _ = create_access_token(
        user_id=inactive_admin_user.id, role=inactive_admin_user.role
    )
    me_res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 401
