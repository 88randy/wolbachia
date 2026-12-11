"""Business-day arithmetic of an organization: Saturdays, Sundays and holidays are skipped.

`add(organization, day, n)` is the service #120 (ARCO deadline) consumes. A year without a
country calendar fails closed with `holiday_calendar_missing`: a deadline is never guessed.
"""

from datetime import date, timedelta
from http import HTTPStatus
from typing import Any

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


def _latest_dates(year: int, **scope: object) -> list[dict[str, Any]] | None:
    return (
        HolidayCalendarVersion.objects.filter(year=year, **scope)
        .order_by("-revision")
        .values_list("dates", flat=True)
        .first()
    )


def _starts_empty(organization: Organization, local: list[dict[str, Any]] | None) -> bool:
    """A country with no national set at all (outside Mexico) starts empty: the organization's own
    revision of a year is then enough. A country that has sets but not this year stays missing."""
    return (
        local is not None
        and not HolidayCalendarVersion.objects.filter(
            organization__isnull=True, country=organization.country
        ).exists()
    )


def holidays_of(organization: Organization, year: int) -> frozenset[date]:
    """The holidays of `year` in force for the organization.

    Its country set (the LFT art. 74 default in Mexico) is the base; the organization's own
    revision of the year adds days and, with `removed: true` entries, takes base days off. An
    organization whose country has no set starts empty: it must save its own revision of the year
    (even with no dates) before a deadline can cross it. A year with neither raises
    `HolidayCalendarMissingError`.
    """
    national = _latest_dates(year, organization__isnull=True, country=organization.country)
    local = _latest_dates(year, organization=organization)
    if national is None and not _starts_empty(organization, local):
        raise HolidayCalendarMissingError(year)
    days = {date.fromisoformat(entry["date"]) for entry in national or []}
    for entry in local or []:
        day = date.fromisoformat(entry["date"])
        if entry.get("removed"):
            days.discard(day)
        else:
            days.add(day)
    return frozenset(days)


class BusinessCalendar:
    """The business days of one organization; holiday years are read once per instance."""

    def __init__(self, organization: Organization) -> None:
        self.organization = organization
        self._years: dict[int, frozenset[date]] = {}

    def is_business_day(self, day: date) -> bool:
        if day.weekday() >= SATURDAY:
            return False
        if day.year not in self._years:
            self._years[day.year] = holidays_of(self.organization, day.year)
        return day not in self._years[day.year]

    def add(self, day: date, days: int) -> date:
        """The date `days` business days after `day` (`day` itself is never counted)."""
        if not 0 <= days <= MAX_DAYS:
            raise ValueError(days)
        current = day
        remaining = days
        while remaining:
            current += timedelta(days=1)
            if self.is_business_day(current):
                remaining -= 1
        return current

    def between(self, start: date, end: date) -> int:
        """Business days after `start` up to and including `end`; negative when `end` is earlier."""
        if end < start:
            return -self.between(end, start)
        return sum(
            self.is_business_day(start + timedelta(days=offset))
            for offset in range(1, (end - start).days + 1)
        )


def add(organization: Organization, day: date, days: int) -> date:
    return BusinessCalendar(organization).add(day, days)


def between(organization: Organization, start: date, end: date) -> int:
    return BusinessCalendar(organization).between(start, end)
