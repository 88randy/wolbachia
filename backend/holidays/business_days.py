"""Business-day arithmetic of an organization: Saturdays, Sundays and holidays are skipped.

`add(organization, day, n)` is the service #120 (ARCO deadline) consumes. A year without a
country calendar fails closed with `holiday_calendar_missing`: a deadline is never guessed.
"""

from datetime import date, timedelta
from http import HTTPStatus

from core.exceptions import DomainError
from holidays.models import HolidayCalendarVersion
from organizations.models import Organization

SATURDAY = 5
MAX_DAYS = 366


class HolidayCalendarMissingError(DomainError):
    code = "holiday_calendar_missing"
    status_code = HTTPStatus.CONFLICT
    default_detail = "The country holiday calendar of a needed year is not configured."

    def __init__(self, year: int) -> None:
        super().__init__()
        self.year = year
        self.blocked_by = [
            {
                "reason": self.code,
                "unblocked_by_role": "platform_admin",
                "link": "",
                "params": {"year": year},
            }
        ]


def _latest_dates(year: int, **scope: object) -> list[dict[str, str]] | None:
    return (
        HolidayCalendarVersion.objects.filter(year=year, **scope)
        .order_by("-revision")
        .values_list("dates", flat=True)
        .first()
    )


def holidays_of(organization: Organization, year: int) -> frozenset[date]:
    """The country set of `year` plus the organization's overlay; raises when the set is missing."""
    national = _latest_dates(year, organization__isnull=True, country=organization.country)
    if national is None:
        raise HolidayCalendarMissingError(year)
    local = _latest_dates(year, organization=organization) or []
    return frozenset(date.fromisoformat(entry["date"]) for entry in [*national, *local])


def add(organization: Organization, day: date, days: int) -> date:
    """The date `days` business days after `day` (`day` itself is never counted)."""
    if not 0 <= days <= MAX_DAYS:
        raise ValueError(days)
    by_year: dict[int, frozenset[date]] = {}
    current = day
    remaining = days
    while remaining:
        current += timedelta(days=1)
        if current.weekday() >= SATURDAY:
            continue
        if current.year not in by_year:
            by_year[current.year] = holidays_of(organization, current.year)
        if current not in by_year[current.year]:
            remaining -= 1
    return current
