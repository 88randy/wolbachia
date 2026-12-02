"""One organization-wide disclosure mask, followed by optional institutional scope."""

from dataclasses import dataclass
from typing import Any
from uuid import UUID
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db.models import Count, Exists, F, Max, OuterRef, QuerySet, Sum
from django.db.models.functions import TruncWeek

from analytics.entomology_selectors import _aggregates, with_current_lab_result
from field_sync.models import FieldEvent
from geography.models import QuadrantVersion
from lab.independent_qa.selectors import matching_cause_rows
from lab.models import EggCountAttempt, RecountRequest, RecountResolution
from organizations.models import Organization
from ovitraps.models import OvitrapReading
from privacy.models import PortalSettings
from privacy.suppression import Cell, policy_version, suppressed_cells
from releases.models import Release
from reviews.effect_receipts import effective_effects

# [ASSUMPTION] Quadrants are the geographic unit; premises are not modeled.
PORTAL_INDICATORS = (
    "releases_total",
    "quadrants_covered",
    "readings_total",
    "egg_positivity",
    "releases_by_week",
    "coverage",
)
SUMMARY_INDICATORS = ("releases_total", "quadrants_covered", "readings_total", "egg_positivity")
RELEASE_AREA = "permit_version__permit__quadrant"
READING_AREA = "ovitrap__sampling_point__block__quadrant"


@dataclass(frozen=True)
class PortalScope:
    center_id: UUID | None = None
    quadrant_id: UUID | None = None

    def contains(self, row: dict[str, Any]) -> bool:
        return (self.center_id is None or row["center_id"] == self.center_id) and (
            self.quadrant_id is None or row["area_id"] == self.quadrant_id
        )


def portal_settings(organization: Organization) -> PortalSettings | None:
    row = PortalSettings.objects.filter(organization=organization).first()
    return row if row is not None and row.enabled and organization.is_active else None


def _release_cells(organization: Organization) -> list[dict[str, Any]]:
    sources = effective_effects(FieldEvent.objects.filter(organization=organization))
    rows = (
        Release.objects.filter(
            organization=organization, declared_event_id__in=sources.values("pk")
        )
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


def _mask(rows: list[dict[str, Any]]) -> set[tuple[str, str]]:
    return suppressed_cells(
        [Cell(row["period"], row["area_code"], row["contributors"]) for row in rows]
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


def releases_by_week(
    organization: Organization, scope: PortalScope | None = None
) -> dict[str, Any]:
    cells = _release_cells(organization)
    hidden = _mask(cells)
    scoped = _scope_rows(cells, scope)
    return {
        "cutoff": _cutoff(scoped, hidden),
        "unit": "quadrant",
        "suppression_policy_version": policy_version(),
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


def coverage(organization: Organization, scope: PortalScope | None = None) -> dict[str, Any]:
    cells = _release_cells(organization)
    hidden = _mask(cells)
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
        "areas": areas,
        "suppression_policy_version": policy_version(),
    }


def _public_counts(organization: Organization) -> QuerySet[EggCountAttempt]:
    counts = EggCountAttempt.objects.filter(organization=organization, void_fact__isnull=True)
    if not settings.PORTAL_EXCLUDE_OPEN_BLIND_COUNTS:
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


def _reading_cells(organization: Organization, *, positivity: bool) -> list[dict[str, Any]]:
    readings = effective_effects(OvitrapReading.objects.filter(organization=organization), "event")
    if positivity:
        readings = with_current_lab_result(
            readings.filter(paddle_present=True), organization
        ).filter(
            selected_count__in=_public_counts(organization).values("pk"), is_index_excluded=False
        )
    rows = readings.values(
        "epi_week",
        area_id=F(f"{READING_AREA}_id"),
        area_code=F(f"{READING_AREA}__code"),
        center_id=F(f"{READING_AREA}__center_id"),
    ).annotate(contributors=Count("ovitrap_id", distinct=True), readings=Count("pk"))
    if positivity:
        rows = rows.annotate(**_aggregates())
    return [{**row, "period": row["epi_week"]} for row in rows.order_by("epi_week", "area_code")]


def _reading_summary(
    organization: Organization, scope: PortalScope | None, *, positivity: bool
) -> tuple[int | float | None, bool]:
    cells = _reading_cells(organization, positivity=positivity)
    hidden = _mask(cells)
    scoped = _scope_rows(cells, scope)
    if any(_is_hidden(row, hidden) for row in scoped):
        return None, True
    if not positivity:
        return sum(row["readings"] for row in scoped), False
    counted = sum(row["counted"] for row in scoped)
    return (
        round(100 * sum(row["positive"] for row in scoped) / counted, 1) if counted else None
    ), False


def indicators(
    organization: Organization, enabled: list[str], scope: PortalScope | None = None
) -> dict[str, Any]:
    releases = _release_cells(organization)
    hidden = _mask(releases)
    scoped = _scope_rows(releases, scope)
    is_hidden = any(_is_hidden(row, hidden) for row in scoped)
    values: dict[str, int | float | None] = {}
    suppressed: dict[str, bool] = {}
    for code in enabled:
        if code in {"readings_total", "egg_positivity"}:
            values[code], suppressed[code] = _reading_summary(
                organization, scope, positivity=code == "egg_positivity"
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
        "values": values,
        "suppressed": suppressed,
        "suppression_policy_version": policy_version(),
    }
