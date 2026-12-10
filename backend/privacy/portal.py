"""One organization-wide disclosure mask, followed by optional institutional scope.

Every figure follows the organization's `PortalPolicy` (#459): its period window, its small-cell
threshold (or none) and its open-QA rule. The mask is computed over the cells of the window the
figure publishes, before any institutional scope.
"""

from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID
from zoneinfo import ZoneInfo

from django.db.models import Count, Exists, F, Max, OuterRef, QuerySet, Sum
from django.db.models.functions import TruncWeek

from analytics.entomology_selectors import aggregates, with_current_lab_result
from field_sync.models import FieldEvent
from geography.models import QuadrantVersion
from lab.independent_qa.selectors import matching_cause_rows
from lab.models import EggCountAttempt, RecountRequest, RecountResolution
from organizations.models import Organization
from ovitraps.models import OvitrapReading
from privacy.portal_config import PORTAL_INDICATORS, Period, PortalPolicy, published_policy
from privacy.suppression import Cell, suppressed_cells
from releases.models import Release
from reviews.effect_receipts import effective_effects

__all__ = ["PORTAL_INDICATORS", "SUMMARY_INDICATORS", "PortalScope", "published_policy"]

# [ASSUMPTION] Quadrants are the geographic unit; premises are not modeled.
SUMMARY_INDICATORS = ("releases_total", "quadrants_covered", "readings_total", "egg_positivity")
RELEASE_AREA = "permit_version__permit__quadrant"
READING_AREA = "ovitrap__sampling_point__block__quadrant"
Window = tuple[datetime | None, datetime | None]


@dataclass(frozen=True)
class PortalScope:
    center_id: UUID | None = None
    quadrant_id: UUID | None = None

    def contains(self, row: dict[str, Any]) -> bool:
        return (self.center_id is None or row["center_id"] == self.center_id) and (
            self.quadrant_id is None or row["area_id"] == self.quadrant_id
        )


def _within(rows: QuerySet[Any], lookup: str, window: Window) -> QuerySet[Any]:
    start, end = window
    if start is not None:
        rows = rows.filter(**{f"{lookup}__gte": start})
    if end is not None:
        rows = rows.filter(**{f"{lookup}__lt": end})
    return rows


def _release_cells(organization: Organization, window: Window) -> list[dict[str, Any]]:
    sources = effective_effects(FieldEvent.objects.filter(organization=organization))
    releases = Release.objects.filter(
        organization=organization, declared_event_id__in=sources.values("pk")
    )
    rows = (
        _within(releases, "device_time", window)
        .annotate(week=TruncWeek("device_time", tzinfo=ZoneInfo(organization.timezone)))
        .values(
            "week",
            area_id=F(f"{RELEASE_AREA}_id"),
            area_code=F(f"{RELEASE_AREA}__code"),
            center_id=F(f"{RELEASE_AREA}__center_id"),
        )
        .annotate(
            releases=Count("pk"),
            contributors=Count("schedule_task_id", distinct=True),
            quantity=Sum("quantity"),
            latest=Max("device_time"),
        )
        .order_by("week", "area_code")
    )
    return [{**row, "period": row["week"].date().isoformat()} for row in rows]


def _mask(rows: list[dict[str, Any]], policy: PortalPolicy) -> set[tuple[str, str]]:
    return suppressed_cells(
        [Cell(row["period"], row["area_code"], row["contributors"]) for row in rows],
        policy.threshold,
    )


def _is_hidden(row: dict[str, Any], hidden: set[tuple[str, str]]) -> bool:
    return (row["period"], row["area_code"]) in hidden


def _scope_rows(rows: list[dict[str, Any]], scope: PortalScope | None) -> list[dict[str, Any]]:
    return rows if scope is None else [row for row in rows if scope.contains(row)]


def _cutoff(rows: list[dict[str, Any]], hidden: set[tuple[str, str]]) -> str | None:
    if any(_is_hidden(row, hidden) for row in rows):
        return None
    latest = max((row["latest"] for row in rows), default=None)
    return latest.isoformat() if latest else None


def _released(
    organization: Organization, policy: PortalPolicy, period: Period
) -> tuple[list[dict[str, Any]], set[tuple[str, str]]]:
    """Release cells of the period window and their mask, before any institutional scope."""
    cells = _release_cells(organization, period.window(organization))
    return cells, _mask(cells, policy)


def releases_by_week(
    organization: Organization, policy: PortalPolicy, scope: PortalScope | None = None
) -> dict[str, Any]:
    cells, hidden = _released(organization, policy, policy.trends)
    scoped = _scope_rows(cells, scope)
    return {
        "cutoff": _cutoff(scoped, hidden),
        "unit": "quadrant",
        "period": policy.trends.payload(organization),
        "suppression_policy_version": policy.version(),
        "rows": [
            {
                "week_start": row["period"],
                "area_code": row["area_code"],
                "releases": None if _is_hidden(row, hidden) else row["releases"],
                "quantity": None if _is_hidden(row, hidden) else int(row["quantity"] or 0),
                "suppressed": _is_hidden(row, hidden),
            }
            for row in scoped
        ],
    }


def coverage(
    organization: Organization, policy: PortalPolicy, scope: PortalScope | None = None
) -> dict[str, Any]:
    cells, hidden = _released(organization, policy, policy.coverage)
    scoped = _scope_rows(cells, scope)
    versions = (
        QuadrantVersion.objects.filter(organization=organization)
        .select_related("quadrant")
        .order_by("revision")
    )
    latest = {version.quadrant_id: version for version in versions}
    areas = []
    for area_id, version in sorted(latest.items(), key=lambda item: item[1].quadrant.code):
        if scope is not None and not scope.contains(
            {"area_id": area_id, "center_id": version.quadrant.center_id}
        ):
            continue
        children = [row for row in scoped if row["area_id"] == area_id]
        is_hidden = any(_is_hidden(row, hidden) for row in children)
        areas.append(
            {
                "area_code": version.quadrant.code,
                "geometry": version.geometry,
                "releases": None if is_hidden else sum(row["releases"] for row in children),
                "suppressed": is_hidden,
            }
        )
    return {
        "cutoff": _cutoff(scoped, hidden),
        "period": policy.coverage.payload(organization),
        "areas": areas,
        "suppression_policy_version": policy.version(),
    }


def _public_counts(organization: Organization, policy: PortalPolicy) -> QuerySet[EggCountAttempt]:
    counts = EggCountAttempt.objects.filter(organization=organization, void_fact__isnull=True)
    if not policy.exclude_open_blind_counts:
        return counts
    resolutions = matching_cause_rows(
        RecountResolution.objects.filter(
            request_id=OuterRef("pk"), first_result__count_id=OuterRef("count_id")
        ),
        "comparison_proof",
    )
    pending = (
        RecountRequest.objects.filter(organization=organization, supersession__isnull=True)
        .alias(has_current_resolution=Exists(resolutions))
        .filter(has_current_resolution=False)
    )
    return counts.exclude(pk__in=pending.values("count_id"))


def _reading_cells(
    organization: Organization, policy: PortalPolicy, *, positivity: bool
) -> list[dict[str, Any]]:
    readings = effective_effects(OvitrapReading.objects.filter(organization=organization), "event")
    readings = _within(readings, "event__device_time", policy.totals.window(organization))
    if positivity:
        readings = with_current_lab_result(
            readings.filter(paddle_present=True), organization
        ).filter(
            selected_count__in=_public_counts(organization, policy).values("pk"),
            is_index_excluded=False,
        )
    rows = readings.values(
        "epi_week",
        area_id=F(f"{READING_AREA}_id"),
        area_code=F(f"{READING_AREA}__code"),
        center_id=F(f"{READING_AREA}__center_id"),
    ).annotate(contributors=Count("ovitrap_id", distinct=True), readings=Count("pk"))
    if positivity:
        rows = rows.annotate(**aggregates())
    return [{**row, "period": row["epi_week"]} for row in rows.order_by("epi_week", "area_code")]


def _reading_summary(  # noqa: PLR0913 -- policy, scope and figure are independent inputs
    organization: Organization,
    policy: PortalPolicy,
    scope: PortalScope | None,
    *,
    positivity: bool,
) -> tuple[int | float | None, bool]:
    cells = _reading_cells(organization, policy, positivity=positivity)
    hidden = _mask(cells, policy)
    scoped = _scope_rows(cells, scope)
    if any(_is_hidden(row, hidden) for row in scoped):
        return None, True
    if not positivity:
        return sum(row["readings"] for row in scoped), False
    counted = sum(row["counted"] for row in scoped)
    return (
        round(100 * sum(row["positive"] for row in scoped) / counted, 1) if counted else None
    ), False


def indicators(  # noqa: PLR0913 -- the institution asks one figure, the home several
    organization: Organization,
    policy: PortalPolicy,
    enabled: list[str],
    scope: PortalScope | None = None,
) -> dict[str, Any]:
    """Home totals over the configured totals window (a small cell outside it no longer counts)."""
    cells, hidden = _released(organization, policy, policy.totals)
    scoped = _scope_rows(cells, scope)
    is_hidden = any(_is_hidden(row, hidden) for row in scoped)
    values: dict[str, int | float | None] = {}
    suppressed: dict[str, bool] = {}
    for code in enabled:
        if code in {"readings_total", "egg_positivity"}:
            values[code], suppressed[code] = _reading_summary(
                organization, policy, scope, positivity=code == "egg_positivity"
            )
        elif code in {"releases_total", "quadrants_covered"}:
            total = (
                sum(row["releases"] for row in scoped)
                if code == "releases_total"
                else len({row["area_id"] for row in scoped})
            )
            values[code], suppressed[code] = (None if is_hidden else total), is_hidden
    return {
        "cutoff": _cutoff(scoped, hidden),
        "period": policy.totals.payload(organization),
        "values": values,
        "suppressed": suppressed,
        "suppression_policy_version": policy.version(),
    }
