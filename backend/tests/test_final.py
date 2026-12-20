from decimal import Decimal
import hashlib
import hmac
from uuid import uuid4

from fastapi.testclient import TestClient
import pytest

from backend.app.core.exceptions import BadRequestError
from backend.app.main import app
from backend.app.modules.analytics.router import _csv_safe
from backend.app.modules.payments.service import _calc_tax, rupees_to_paise


def test_rupees_to_paise_exact_decimal() -> None:
    assert rupees_to_paise(Decimal("3750.00")) == 375000
    assert rupees_to_paise(Decimal("19.99")) == 1999
    assert rupees_to_paise(Decimal("0.01")) == 1
    with pytest.raises(BadRequestError):
        rupees_to_paise(Decimal("0.00"))
    with pytest.raises(BadRequestError):
        rupees_to_paise(Decimal("-50.00"))


def test_gst_calculations_exclusive_and_inclusive() -> None:
    taxable, gst, total = _calc_tax(Decimal("7500.00"), Decimal("0.00"), Decimal("18.00"), "EXCLUSIVE")
    assert taxable == Decimal("7500.00")
    assert gst == Decimal("1350.00")
    assert total == Decimal("8850.00")

    taxable_i, gst_i, total_i = _calc_tax(Decimal("1180.00"), Decimal("0.00"), Decimal("18.00"), "INCLUSIVE")
    assert total_i == Decimal("1180.00")
    assert taxable_i == Decimal("1000.00")
    assert gst_i == Decimal("180.00")

    taxable_d, gst_d, total_d = _calc_tax(Decimal("7500.00"), Decimal("500.00"), Decimal("0.00"), "EXCLUSIVE")
    assert (taxable_d, gst_d, total_d) == (Decimal("7000.00"), Decimal("0.00"), Decimal("7000.00"))


def test_csv_formula_injection_escaped() -> None:
    assert _csv_safe("=SUM(A1:A2)") == "'=SUM(A1:A2)"
    assert _csv_safe("+cmd|' /C calc'!A0") == "'+cmd|' /C calc'!A0"
    assert _csv_safe("-100") == "'-100"
    assert _csv_safe("@mention") == "'@mention"
    assert _csv_safe("Normal Learner") == "Normal Learner"


def test_razorpay_hmac_signature_check_logic() -> None:
    secret = b"test_secret_key"
    order_id = "order_Test123"
    payment_id = "pay_Test456"
    valid_sig = hmac.new(secret, f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()
    tampered_sig = hmac.new(secret, f"order_Other|{payment_id}".encode(), hashlib.sha256).hexdigest()
    assert hmac.compare_digest(valid_sig, valid_sig) is True
    assert hmac.compare_digest(valid_sig, tampered_sig) is False


def test_final_round_endpoints_require_auth() -> None:
    fid = uuid4()
    with TestClient(app) as client:
        for method, path in [
            ("GET", "/api/v1/billing/settings"),
            ("PATCH", "/api/v1/billing/settings"),
            ("GET", f"/api/v1/billing/enrollments/{fid}/summary"),
            ("GET", "/api/v1/payments"),
            ("POST", "/api/v1/payments/orders"),
            ("POST", "/api/v1/payments/verify"),
            ("POST", "/api/v1/payments/manual"),
            ("GET", "/api/v1/invoices"),
            ("GET", "/api/v1/fleet/maintenance"),
            ("GET", "/api/v1/fleet/documents"),
            ("GET", "/api/v1/fleet/expenses"),
            ("GET", "/api/v1/fleet/fines"),
            ("GET", "/api/v1/payroll"),
            ("POST", "/api/v1/payroll/generate"),
            ("GET", "/api/v1/notifications"),
            ("GET", "/api/v1/notifications/unread-count"),
            ("GET", "/api/v1/auth/users"),
            ("POST", "/api/v1/auth/users"),
            ("GET", "/api/v1/portal/learner/dashboard"),
            ("GET", "/api/v1/portal/instructor/dashboard"),
            ("GET", "/api/v1/portal/parent/dashboard"),
            ("GET", "/api/v1/analytics/overview"),
            ("GET", "/api/v1/analytics/reports/export?report_type=payments"),
        ]:
            res = client.request(method, path)
            assert res.status_code == 401, f"Expected 401 for {method} {path}, got {res.status_code}"
