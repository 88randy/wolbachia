"""Versioned per-organization configuration of the public portal (#459).

The public routes, the W71 downloads and the institution API read one `PortalPolicy`, built
from the organization's latest `PortalConfigurationVersion`, so a figure that is off or masked
is off or masked on every surface.
"""

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any

from django.conf import settings
from django.db import IntegrityError, transaction

from accounts.models import AccessLog, User
from core.exceptions import DomainError, FieldValidationError
from core.time import local_day_start, localdate
from organizations.models import Organization
from privacy.models import PortalConfigurationVersion

PORTAL_INDICATORS = (
    "releases_total",
    "quadrants_covered",
    "readings_total",
    "egg_positivity",
    "releases_by_week",
    "coverage",
)
# Indicators that have rows, so they can be downloaded (W71).
DOWNLOADABLE_REPORTS = ("releases_by_week", "coverage")
DOWNLOAD_FORMATS = ("csv", "pdf")
DOWNLOAD_AUDIENCES = ("public", "signed_in")
MIN_CELL_FLOOR = 2
# [ASSUMPTION] A window of 1 to 520 weeks (ten years).
MAX_WEEKS = 520

ALL_TIME = PortalConfigurationVersion.PeriodKind.ALL_TIME
LAST_WEEKS = PortalConfigurationVersion.PeriodKind.LAST_WEEKS
DATE_RANGE = PortalConfigurationVersion.PeriodKind.DATE_RANGE
THRESHOLD = PortalConfigurationVersion.SuppressionMode.THRESHOLD
NONE = PortalConfigurationVersion.SuppressionMode.NONE


class PortalConfigurationConflictError(DomainError):
    code = "portal_configuration_conflict"
    status_code = 409
    default_detail = "The portal configuration changed since it was read."


@dataclass(frozen=True)
class Period:
    kind: str = ALL_TIME
    weeks: int | None = None
    start: date | None = None
    end: date | None = None

    def bounds(self, organization: Organization) -> tuple[date | None, date | None]:
        """Inclusive local dates; `None` is open. `last_weeks` ends today, in whole ISO weeks."""
        if self.kind == DATE_RANGE:
            return self.start, self.end
        if self.kind == LAST_WEEKS and self.weeks:
            today = localdate(organization)
            monday = today - timedelta(days=today.weekday())
            return monday - timedelta(weeks=self.weeks - 1), today
        return None, None

    def window(self, organization: Organization) -> tuple[datetime | None, datetime | None]:
        """Aware `[from, to)` instants of `bounds` in the organization's time zone."""
        start, end = self.bounds(organization)
        return (
            local_day_start(organization.timezone, start) if start else None,
            local_day_start(organization.timezone, end + timedelta(days=1)) if end else None,
        )

    def payload(self, organization: Organization) -> dict[str, Any]:
        start, end = self.bounds(organization)
        return {
            "kind": self.kind,
            "from": start.isoformat() if start else None,
            "to": end.isoformat() if end else None,
        }


@dataclass(frozen=True)
class PortalPolicy:
    """What one organization publishes; revision 0 is the never-configured default (off)."""

    revision: int = 0
    enabled: bool = False
    indicators: tuple[str, ...] = ()
    suppression_mode: str = THRESHOLD
    min_cell: int | None = None
    exclude_open_blind_counts: bool = True
    totals: Period = field(default_factory=Period)
    trends: Period = field(default_factory=Period)
    coverage: Period = field(default_factory=Period)
    downloads: tuple[dict[str, Any], ...] = ()

    @property
    def threshold(self) -> int | None:
        """Small-cell threshold, or None when the organization publishes everything."""
        return self.min_cell if self.suppression_mode == THRESHOLD else None

    def version(self) -> str:
        """Policy string of every payload: base, mode/k, open-QA rule and configuration revision."""
        mask = f"k{self.min_cell}" if self.suppression_mode == THRESHOLD else "none"
        return (
            f"{settings.PORTAL_SUPPRESSION_POLICY_VERSION}:{mask}"
            f":openqa{int(self.exclude_open_blind_counts)}:c{self.revision}"
        )

    def download(self, report: str, file_format: str, *, signed_in: bool) -> bool:
        """Whether this caller may download `report` in `file_format`."""
        return any(
            entry["report"] == report
            and file_format in entry["formats"]
            and (entry["audience"] == "public" or signed_in)
            and report in self.indicators
            for entry in self.downloads
        )


def default_policy() -> PortalPolicy:
    """Never configured: off, with the environment defaults (new organizations only)."""
    return PortalPolicy(
        min_cell=settings.PORTAL_MIN_CELL,
        exclude_open_blind_counts=settings.PORTAL_EXCLUDE_OPEN_BLIND_COUNTS,
    )


def latest_version(organization: Organization) -> PortalConfigurationVersion | None:
    return (
        PortalConfigurationVersion.objects.filter(organization=organization)
        .order_by("-revision")
        .first()
    )


def policy_of(row: PortalConfigurationVersion) -> PortalPolicy:
    return PortalPolicy(
        revision=row.revision,
        enabled=row.enabled,
        indicators=tuple(row.indicators),
        suppression_mode=row.suppression_mode,
        min_cell=row.min_cell,
        exclude_open_blind_counts=row.exclude_open_blind_counts,
        totals=Period(row.totals_period, row.totals_weeks, row.totals_from, row.totals_to),
        trends=Period(LAST_WEEKS, row.trends_weeks) if row.trends_weeks else Period(),
        coverage=Period(
            row.coverage_period, row.coverage_weeks, row.coverage_from, row.coverage_to
        ),
        downloads=tuple(row.downloads),
    )


def current_policy(organization: Organization) -> PortalPolicy:
    row = latest_version(organization)
    return default_policy() if row is None else policy_of(row)


def published_policy(organization: Organization) -> PortalPolicy | None:
    """The policy the public sees, or None when the portal or the organization is off."""
    policy = current_policy(organization)
    return policy if policy.enabled and organization.is_active else None


def _check_period(prefix: str, data: dict[str, Any], today: date) -> None:
    kind = data[f"{prefix}_period"]
    weeks, start, end = data[f"{prefix}_weeks"], data[f"{prefix}_from"], data[f"{prefix}_to"]
    if kind == LAST_WEEKS and not (weeks and 1 <= weeks <= MAX_WEEKS):
        raise FieldValidationError(
            f"{prefix}_weeks", "portal_period_invalid", {"min": 1, "max": MAX_WEEKS}
        )
    if kind == DATE_RANGE and (start is None or end is None or start > end or end > today):
        raise FieldValidationError(f"{prefix}_period", "portal_period_invalid")


def _normalized(data: dict[str, Any], today: date) -> dict[str, Any]:
    """Validate the cross-field rules and drop values the chosen kinds do not use."""
    if data["suppression_mode"] == NONE:
        if not data["show_everything_ack"]:
            raise FieldValidationError("show_everything_ack", "portal_show_everything_ack_required")
        data["min_cell"] = None
    elif data["min_cell"] is None or data["min_cell"] < MIN_CELL_FLOOR:
        raise FieldValidationError("min_cell", "portal_min_cell_invalid", {"min": MIN_CELL_FLOOR})
    else:
        data["show_everything_ack"] = False
    trends = data["trends_weeks"]
    if trends is not None and not 1 <= trends <= MAX_WEEKS:
        raise FieldValidationError(
            "trends_weeks", "portal_period_invalid", {"min": 1, "max": MAX_WEEKS}
        )
    for prefix in ("totals", "coverage"):
        _check_period(prefix, data, today)
        kind = data[f"{prefix}_period"]
        if kind != LAST_WEEKS:
            data[f"{prefix}_weeks"] = None
        if kind != DATE_RANGE:
            data[f"{prefix}_from"] = data[f"{prefix}_to"] = None
    indicators = sorted(set(data["indicators"]))
    downloads = []
    for entry in data["downloads"]:
        if entry["report"] not in indicators:
            raise FieldValidationError(
                "downloads", "portal_download_indicator_disabled", {"report": entry["report"]}
            )
        downloads.append({**entry, "formats": sorted(set(entry["formats"]))})
    data["indicators"] = indicators
    data["downloads"] = sorted(downloads, key=lambda entry: (entry["report"], entry["audience"]))
    return data


def save_configuration(
    organization: Organization, author: User, data: dict[str, Any]
) -> PortalConfigurationVersion:
    """Insert revision `expected_revision + 1`; a stale revision or a concurrent save is a 409.

    The unique `(organization, revision)` constraint decides the race: exactly one writer wins.
    """
    expected = data.pop("expected_revision")
    values = _normalized(dict(data), localdate(organization))
    latest = latest_version(organization)
    if (latest.revision if latest else 0) != expected:
        raise PortalConfigurationConflictError
    with transaction.atomic():
        try:
            with transaction.atomic():
                row = PortalConfigurationVersion.objects.create(
                    organization=organization, created_by=author, revision=expected + 1, **values
                )
        except IntegrityError as error:
            raise PortalConfigurationConflictError from error
        AccessLog.objects.create(
            organization=organization,
            created_by=author,
            action=AccessLog.Action.PORTAL_CONFIGURED,
            origin=AccessLog.Origin.WEB,
            revision=row.revision,
            reason=f"{row.suppression_mode}:enabled{int(row.enabled)}",
        )
    return row
