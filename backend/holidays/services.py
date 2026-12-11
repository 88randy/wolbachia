"""Writes of holiday calendars: every save is a new revision, guarded by `expected_revision`."""

from http import HTTPStatus
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import QuerySet

from accounts.models import User
from core.exceptions import DomainError
from holidays.models import HolidayCalendarVersion
from organizations.models import Organization


class HolidayCalendarConflictError(DomainError):
    code = "holiday_calendar_conflict"
    status_code = HTTPStatus.CONFLICT
    default_detail = "The holiday calendar changed since it was read."


def current_versions(rows: QuerySet[HolidayCalendarVersion]) -> QuerySet[HolidayCalendarVersion]:
    """The in-force revision per country (or organization) and year."""
    return rows.order_by("country", "organization_id", "year", "-revision").distinct(
        "country", "organization_id", "year"
    )


def save_version(
    author: User, values: dict[str, Any], organization: Organization | None = None
) -> HolidayCalendarVersion:
    """Insert revision `expected_revision + 1`; a stale revision or a concurrent save is a 409.

    `values` is a validated write payload: `year`, `expected_revision`, `dates` (each `date` a
    `datetime.date`) and, for a country set (no `organization`), `country`.

    The partial unique constraints on `(scope, year, revision)` decide a race: one writer wins.
    """
    year, expected_revision = values["year"], values["expected_revision"]
    country = "" if organization else values["country"]
    scope: dict[str, Any] = (
        {"organization": organization}
        if organization
        else {"organization__isnull": True, "country": country}
    )
    latest = (
        HolidayCalendarVersion.objects.filter(year=year, **scope)
        .order_by("-revision")
        .values_list("revision", flat=True)
        .first()
    )
    if (latest or 0) != expected_revision:
        raise HolidayCalendarConflictError
    entries = sorted(
        (
            {
                "date": entry["date"].isoformat(),
                "name_key": entry.get("name_key", ""),
                "name": entry.get("name", ""),
                "removed": bool(entry.get("removed", False)),
            }
            for entry in values["dates"]
        ),
        key=lambda entry: entry["date"],
    )
    try:
        with transaction.atomic():
            return HolidayCalendarVersion.objects.create(
                country=country,
                organization=organization,
                year=year,
                revision=expected_revision + 1,
                dates=entries,
                created_by=author,
            )
    except IntegrityError as error:
        raise HolidayCalendarConflictError from error
