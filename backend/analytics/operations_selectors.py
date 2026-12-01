"""Auditable operation figures from exactly the paged source-list cohorts."""

from collections import defaultdict
from dataclasses import replace
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from django.db.models import Count, F, Q, QuerySet, Sum

from analytics.charts import percent
from analytics.filters import DashboardFilters, validate_scope_filters
from analytics.operations_sources import (
    fleet_shift_sources,
    fleet_uses,
    fuel_sources,
    incident_sources,
    source_filters,
    source_scope_allows,
    task_sources,
)
from analytics.permissions import OPERATIONS_READ
from organizations.models import Membership
from organizations.services import effective_scope
from reviews.effect_receipts import effective_effects

METRICS = (
    "tasks_planned",
    "tasks_done",
    "coverage",
    "couriers_in_field",
    "incidents_open",
    "incidents_closed",
    "fuel_litres_per_km",
    "supply",
    "sync",
)
METRIC_SOURCE = {
    "tasks_planned": "/api/v1/schedule/",
    "tasks_done": "/api/v1/schedule/",
    "coverage": "/api/v1/schedule/",
    "couriers_in_field": "/api/v1/shifts/",
    "incidents_open": "/api/v1/incidents/",
    "incidents_closed": "/api/v1/incidents/",
    "fuel_litres_per_km": "/api/v1/fuel-loads/",
}
METRIC_PERMISSION = {
    "tasks_planned": ("schedule.read",),
    "tasks_done": ("schedule.read",),
    "coverage": ("schedule.read",),
    "couriers_in_field": ("shift.read",),
    "incidents_open": ("incident.read",),
    "incidents_closed": ("incident.read",),
    "fuel_litres_per_km": ("shift.read", "motorcycle.read"),
    "supply": (),
    "sync": (),
}
METRIC_COHORT = {
    "tasks_planned": "planned",
    "tasks_done": "done",
    "coverage": "planned",
    "couriers_in_field": "open",
    "incidents_open": "open",
    "incidents_closed": "closed",
    "fuel_litres_per_km": "fuel",
}
FLEET_METRICS = frozenset({"couriers_in_field", "fuel_litres_per_km"})


def _group(
    rows: QuerySet[Any], paths: tuple[str, str | None], group_by: str | None
) -> QuerySet[Any]:
    if group_by is None:
        return rows.order_by().values()
    center, quadrant = paths
    fields = {"source_center": F(f"{center}_id"), "source_center_name": F(f"{center}__name")}
    if group_by == "quadrant" and quadrant is not None:
        fields.update(
            source_quadrant=F(f"{quadrant}_id"), source_quadrant_code=F(f"{quadrant}__code")
        )
    return rows.order_by().values(**fields)


def _aggregate(
    rows: QuerySet[Any], spec: tuple[tuple[str, str | None], str | None], aggregates: dict[str, Any]
) -> list[dict[str, Any]]:
    paths, group_by = spec
    return (
        [rows.aggregate(**aggregates)]
        if group_by is None
        else list(_group(rows, paths, group_by).annotate(**aggregates))
    )


def _stats(
    member: Membership, filters: DashboardFilters, options: tuple[str | None, str | None]
) -> dict[str, dict[str, Any]]:
    group_by, metric = options
    groups: dict[str, dict[str, Any]] = defaultdict(dict)
    if group_by is None:
        groups[""] = {}
    batches = []
    if source_scope_allows(member, filters, "schedule.read") and metric in (
        None,
        "tasks_planned",
        "tasks_done",
        "coverage",
    ):
        batches.append(
            _aggregate(
                task_sources(member, filters),
                (("point__block__quadrant__center", "point__block__quadrant"), group_by),
                {
                    "planned": Count("pk"),
                    "done": Count("pk", filter=Q(is_completed=True)),
                },
            )
        )
    if source_scope_allows(member, filters, "incident.read") and metric in (
        None,
        "incidents_open",
        "incidents_closed",
    ):
        incidents = incident_sources(member, filters)
        start, end = filters.bounds(member.organization)
        batches.append(
            _aggregate(
                incidents,
                (("center", "quadrant"), group_by),
                {
                    "open": Count("pk", filter=Q(state="open")),
                    "closed": Count(
                        "pk",
                        filter=Q(
                            state="closed",
                            server_received_at__gte=start,
                            server_received_at__lt=end,
                        ),
                    ),
                },
            )
        )
    if (
        group_by != "quadrant"
        and filters.quadrant is None
        and metric in (None, "couriers_in_field", "fuel_litres_per_km")
    ):
        batches.extend(_fleet_stats(member, filters, (group_by, metric)))
    for batch in batches:
        for row in batch:
            identifier = (
                row.get("source_quadrant") if group_by == "quadrant" else row.get("source_center")
            )
            if group_by == "quadrant" and identifier is None:
                continue
            groups[str(identifier) if group_by else ""].update(row)
    return dict(groups)


def _fleet_stats(
    member: Membership, filters: DashboardFilters, options: tuple[str | None, str | None]
) -> list[list[dict[str, Any]]]:
    group_by, metric = options
    batches = []
    if source_scope_allows(member, filters, "shift.read"):
        uses = fleet_uses(member, filters)
        start, end = filters.bounds(member.organization)
        batches.append(
            _aggregate(
                uses,
                (("motorcycle__center", None), group_by),
                {
                    "in_field": Count(
                        "shift_id",
                        distinct=True,
                        filter=Q(shift__status="open", ended_event__isnull=True),
                    ),
                    "km": Sum(
                        F("end_km") - F("start_km"),
                        filter=Q(
                            ended_event__isnull=False,
                            shift__in=fleet_shift_sources(member, "motorcycle.read"),
                            shift__opened_at_device__gte=start,
                            shift__opened_at_device__lt=end,
                        ),
                        default=0,
                    ),
                },
            )
        )
    if (
        source_scope_allows(member, filters, "motorcycle.read")
        and source_scope_allows(member, filters, "shift.read")
        and metric in (None, "fuel_litres_per_km")
    ):
        fuel = fuel_sources(member, filters)
        effective = effective_effects(fuel, "event").values("pk")
        batches.append(
            _aggregate(
                fuel,
                (("motorcycle__center", None), group_by),
                {
                    "litres": Sum(
                        "litres", filter=Q(pk__in=effective, provisional=False), default=0
                    ),
                    "provisional": Count("pk", filter=Q(pk__in=effective, provisional=True)),
                    "voided": Count("pk", filter=Q(event__voided_at__isnull=False)),
                    "unapplied": Count(
                        "pk", filter=Q(event__voided_at__isnull=True) & ~Q(pk__in=effective)
                    ),
                },
            )
        )
    return batches


def _links(key: str, filters: DashboardFilters) -> dict[str, str]:
    return {
        "dashboard": "operations",
        "date_from": filters.date_from.isoformat(),
        "date_to": filters.date_to.isoformat(),
        "cohort": METRIC_COHORT[key],
        **({"kind": "reported"} if key.startswith("incidents_") else {}),
        **({"center": str(filters.center)} if filters.center else {}),
        **({"quadrant": str(filters.quadrant)} if filters.quadrant else {}),
    }


def _reason(key: str, context: tuple[Membership, DashboardFilters, str | None]) -> str | None:
    member, filters, group_by = context
    if key in {"supply", "sync"}:
        return "missing_source_endpoint"
    if key in FLEET_METRICS and (filters.quadrant is not None or group_by == "quadrant"):
        return "quadrant_not_applicable"
    if any(not source_scope_allows(member, filters, code) for code in METRIC_PERMISSION[key]):
        return "source_permission_denied"
    return None


def figure(
    key: str,
    context: tuple[Membership, DashboardFilters, datetime, str | None],
    totals: dict[str, Any],
) -> dict[str, Any]:
    """Counts retain measured zero; ratios with no denominator are unknown."""
    member, filters, now, group_by = context
    numerator = {
        "tasks_planned": totals.get("planned", 0),
        "tasks_done": totals.get("done", 0),
        "coverage": totals.get("done", 0),
        "couriers_in_field": totals.get("in_field", 0),
        "incidents_open": totals.get("open", 0),
        "incidents_closed": totals.get("closed", 0),
        "fuel_litres_per_km": float(totals.get("litres", 0)),
    }.get(key, 0)
    denominator = (
        totals.get("km", 0)
        if key == "fuel_litres_per_km"
        else totals.get("planned", 0)
        if key == "coverage"
        else None
    )
    unavailable = _reason(key, (member, filters, group_by))
    reason = unavailable
    value = numerator
    if key in {"coverage", "fuel_litres_per_km"}:
        value = (
            percent(numerator, int(denominator or 0))
            if key == "coverage"
            else None
            if denominator == 0
            else round(numerator / denominator, 4)
        )
        reason = reason or ("zero_denominator" if denominator == 0 else None)
    links = {} if unavailable else _links(key, filters)
    result: dict[str, Any] = {
        "value": None if unavailable else value,
        "unit": "percent"
        if key == "coverage"
        else "litres_per_km"
        if key == "fuel_litres_per_km"
        else "count",
        "numerator": None if unavailable else numerator,
        "denominator": None if unavailable else denominator,
        "reason": reason,
        "exclusions": {
            "voided": totals.get("voided", 0),
            "unapplied": totals.get("unapplied", 0),
            "provisional": totals.get("provisional", 0),
        }
        if key == "fuel_litres_per_km" and links
        else {},
        "bands": [],
        "partial": filters.date_to >= now.astimezone(ZoneInfo(member.organization.timezone)).date(),
        "cutoff": now,
        "link_filters": links,
        "source_endpoint": METRIC_SOURCE.get(key) if links else None,
        "temporal_basis": "current"
        if key in {"couriers_in_field", "incidents_open"}
        else "shift_opened"
        if key == "fuel_litres_per_km"
        else "received"
        if key == "incidents_closed"
        else "due_date",
    }
    if key == "coverage" and links:
        result["numerator_link_filters"] = {**links, "cohort": "done"}
    if key == "fuel_litres_per_km" and links:
        result["denominator_source_endpoint"] = "/api/v1/shifts/"
        result["denominator_link_filters"] = {**links, "cohort": "kilometres"}
    if key in {"supply", "sync"}:
        result.pop("temporal_basis")
    return result


def operations_dashboard(
    member: Membership, filters: DashboardFilters, now: datetime
) -> dict[str, Any]:
    _validate_range(filters)
    validate_scope_filters(member, effective_scope(member), OPERATIONS_READ, filters)
    totals = _stats(member, filters, (None, None))[""]
    return {
        "cutoff": now,
        "filters": filters.echo(),
        "figures": {key: figure(key, (member, filters, now, None), totals) for key in METRICS},
    }


def operations_grouped(  # noqa: PLR0913 -- grouped counterpart keeps the dashboard call signature
    member: Membership,
    filters: DashboardFilters,
    now: datetime,
    group_by: str,
    metric: str | None = None,
) -> dict[str, dict[str, Any]]:
    _validate_range(filters)
    validate_scope_filters(member, effective_scope(member), OPERATIONS_READ, filters)
    groups = {}
    for identifier, totals in _stats(member, filters, (group_by, metric)).items():
        selected = replace(
            filters,
            center=totals.get("source_center"),
            quadrant=totals.get("source_quadrant", filters.quadrant),
        )
        groups[identifier] = {
            "center_id": str(totals["source_center"]) if totals.get("source_center") else None,
            "center_name": totals.get("source_center_name"),
            "quadrant_id": str(totals["source_quadrant"])
            if totals.get("source_quadrant")
            else None,
            "quadrant_code": totals.get("source_quadrant_code"),
            "figures": {
                key: figure(key, (member, selected, now, group_by), totals) for key in METRICS
            },
        }
    return groups


def _validate_range(filters: DashboardFilters) -> None:
    source_filters({"date_from": filters.date_from, "date_to": filters.date_to})
