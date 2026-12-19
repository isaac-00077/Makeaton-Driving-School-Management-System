from datetime import date

from backend.app.modules.licences.models import LicenceApplicationStatus
from backend.app.modules.licences.service import ALLOWED_TRANSITIONS, add_calendar_months


def test_add_calendar_months_handles_month_end_and_leap_years() -> None:
    # 6 calendar months from Jan 1 -> Jul 1
    assert add_calendar_months(date(2026, 1, 1), 6) == date(2026, 7, 1)
    # Month-end clamping: Aug 31 + 6 months -> Feb 28 (non-leap) or Feb 29 (leap)
    assert add_calendar_months(date(2025, 8, 31), 6) == date(2026, 2, 28)
    assert add_calendar_months(date(2023, 8, 31), 6) == date(2024, 2, 29)
    # Cross-year rollover
    assert add_calendar_months(date(2026, 10, 15), 6) == date(2027, 4, 15)


def test_licence_workflow_transitions_enforce_order() -> None:
    assert LicenceApplicationStatus.DOCUMENTS_VERIFIED in ALLOWED_TRANSITIONS[LicenceApplicationStatus.DOCUMENTS_PENDING]
    assert LicenceApplicationStatus.DL_ISSUED not in ALLOWED_TRANSITIONS[LicenceApplicationStatus.DOCUMENTS_PENDING]
    assert LicenceApplicationStatus.TEST_BOOKED not in ALLOWED_TRANSITIONS[LicenceApplicationStatus.DOCUMENTS_PENDING]
    assert LicenceApplicationStatus.DL_APPLICATION_SUBMITTED in ALLOWED_TRANSITIONS[LicenceApplicationStatus.TEST_PASSED]
    assert LicenceApplicationStatus.CLOSED in ALLOWED_TRANSITIONS[LicenceApplicationStatus.DL_ISSUED]
    assert ALLOWED_TRANSITIONS[LicenceApplicationStatus.CLOSED] == set()
