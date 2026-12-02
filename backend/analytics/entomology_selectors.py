"""Weekly laboratory observations inside one exact analytics grant and blind-QA boundary."""

from dataclasses import dataclass, replace
from datetime import date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from django.db.models import Count, F, OuterRef, Q, QuerySet, Subquery, Sum

from analytics.filters import DashboardFilters, apply_area, validate_scope_filters
from analytics.permissions import ENTOMOLOGY_READ
from core.exceptions import FieldValidationError
from core.time import epi_week_label, epi_week_start, local_today
from lab.access import scoped_readings
from lab.independent_qa.selectors import blind_visible_counts
from lab.models import EggCountAttempt, LabResultRevision
from organizations.models import Membership, Organization
from organizations.services import effective_scope
from reviews.effect_receipts import effective_effects
from rules.band_selectors import band_versions_in_force
from rules.models import BandVersion
from uploads.access import UploadActor

DAYS_PER_WEEK = 7
BLOCK = "ovitrap__sampling_point__block"
QUADRANT = f"{BLOCK}__quadrant"


@dataclass(frozen=True)
class W53Filters:
    week: str
    area: DashboardFilters
    partial_week: bool
    convention: str

    def links(self) -> dict[str, str]:
        links = {"week": self.week}
        for key in ("center", "quadrant"):
            if identifier := getattr(self.area, key):
                links[key] = str(identifier)
        return links


def parse_w53_filters(
    values: dict[str, Any], organization: Organization, now: datetime
) -> W53Filters:
    today = local_today(organization.timezone, now)
    week = values.get("week") or epi_week_label(today, organization.epi_week)
    start, convention = _week_start(week, organization.epi_week)
    last = start + timedelta(days=DAYS_PER_WEEK - 1)
    return W53Filters(
        week=week,
        area=DashboardFilters(start, last, "week", values.get("center"), values.get("quadrant")),
        partial_week=today <= last,
        convention=convention,
    )


def _week_start(week: str, convention: str) -> tuple[date, str]:
    alternate = "mmwr" if convention == "iso" else "iso"
    for candidate in (convention, alternate):
        try:
            year, number = int(week[:4]), int(week[6:])
            start = epi_week_start(date(year, 1, 4), candidate) + timedelta(weeks=number - 1)
            last = start + timedelta(days=DAYS_PER_WEEK - 1)
            if epi_week_label(start, candidate) == week == epi_week_label(last, candidate):
                return start, candidate
        except (ValueError, OverflowError):
            continue
    raise FieldValidationError("week", "invalid_epi_week")


def _previous_filters(filters: W53Filters) -> W53Filters:
    start = filters.area.date_from - timedelta(weeks=1)
    return replace(
        filters,
        week=epi_week_label(start, filters.convention),
        area=replace(
            filters.area, date_from=start, date_to=filters.area.date_from - timedelta(days=1)
        ),
        partial_week=False,
    )


def _visible_readings(actor: UploadActor, filters: W53Filters) -> QuerySet[Any]:
    # Source lists use the retained capture week; current calendar settings cannot rebucket it.
    readings = effective_effects(
        apply_area(
            scoped_readings(actor, ENTOMOLOGY_READ),
            filters.area,
            f"{QUADRANT}__center_id",
            f"{QUADRANT}_id",
        ).filter(paddle_present=True, epi_week=filters.week),
        "event",
    )
    visible = blind_visible_counts(
        actor, EggCountAttempt.objects.filter(organization=actor.organization)
    )
    return with_current_lab_result(readings, actor.organization).filter(
        Q(selected_count__isnull=True) | Q(selected_count__in=visible.values("pk"))
    )


def with_current_lab_result(readings: QuerySet[Any], organization: Organization) -> QuerySet[Any]:
    """Annotate the same latest first-pass result for private and public aggregates."""
    current = LabResultRevision.objects.filter(
        organization=organization, bag__reading=OuterRef("pk")
    ).order_by("-revision")
    return readings.annotate(
        selected_count=Subquery(current.values("count_id")[:1]),
        lab_eggs=Subquery(current.values("count__value")[:1]),
    )


def _aggregates() -> dict[str, Any]:
    eligible = Q(is_index_excluded=False)
    counted = eligible & Q(selected_count__isnull=False)
    return {
        "counted": Count("pk", filter=counted),
        "positive": Count("pk", filter=counted & Q(lab_eggs__gt=0)),
        "eggs": Sum("lab_eggs", filter=counted, default=0),
        "excluded": Count("pk", filter=Q(is_index_excluded=True)),
        "missing_count": Count("pk", filter=eligible & Q(selected_count__isnull=True)),
    }


def metrics(row: dict[str, Any]) -> dict[str, Any]:
    """The existing laboratory average: current eggs divided by counted paddles, rounded once."""
    eggs, counted = row["eggs"], row["counted"]
    return {
        **row,
        "eggs_per_counted": {
            "value": None if counted == 0 else round(eggs / counted, 1),
            "numerator": eggs,
            "denominator": counted,
            "reason": "zero_denominator" if counted == 0 else None,
        },
    }


@dataclass(frozen=True)
class W53ReadModel:
    totals: dict[str, Any]
    previous_totals: dict[str, Any] | None
    blocks: QuerySet[Any]
    counts: QuerySet[EggCountAttempt]


def weekly_bands(member: Membership, filters: W53Filters, cutoff: datetime) -> list[BandVersion]:
    """Use the figure's local closing instant, never a future or retroactive policy."""
    period_end = datetime.combine(
        filters.area.date_to, time.max, tzinfo=ZoneInfo(member.organization.timezone)
    )
    versions = band_versions_in_force(member.organization, min(cutoff, period_end))
    return [version for version in versions if version.bounds]


def weekly_entomology(member: Membership, filters: W53Filters) -> W53ReadModel:
    validate_scope_filters(member, effective_scope(member), ENTOMOLOGY_READ, filters.area)
    actor = UploadActor(member.user, member.organization)
    readings = _visible_readings(actor, filters)
    previous_filters = _previous_filters(filters)
    previous = _visible_readings(actor, previous_filters)
    counts = EggCountAttempt.objects.filter(
        organization=member.organization,
    ).filter(
        Q(pk__in=readings.filter(is_index_excluded=False).values("selected_count"))
        | Q(pk__in=previous.filter(is_index_excluded=False).values("selected_count"))
    )
    return W53ReadModel(
        totals={**metrics(readings.aggregate(**_aggregates())), "link_filters": filters.links()},
        previous_totals=_previous_totals(previous, previous_filters),
        blocks=_block_rows(readings),
        counts=counts,
    )


def _block_rows(readings: QuerySet[Any]) -> QuerySet[Any]:
    return (
        readings.order_by()
        .values(
            block_id=F(f"{BLOCK}_id"),
            block_code=F(f"{BLOCK}__code"),
            quadrant_id=F(f"{QUADRANT}_id"),
            quadrant_code=F(f"{QUADRANT}__code"),
        )
        .annotate(**_aggregates())
        .order_by("block_code", "block_id")
    )


def _previous_totals(readings: QuerySet[Any], filters: W53Filters) -> dict[str, Any] | None:
    row = readings.aggregate(source_count=Count("pk"), **_aggregates())
    if row.pop("source_count") == 0:
        return None
    return {**metrics(row), "link_filters": filters.links()}


def block_projection(row: dict[str, Any], filters: W53Filters) -> dict[str, Any]:
    return {**metrics(row), "link_filters": filters.links()}
