"""B-26 comparison reuses the exact source dashboard figures, grouped in SQL."""

from collections import defaultdict
from dataclasses import replace
from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from django.db.models import Count, QuerySet
from rest_framework.exceptions import PermissionDenied

from analytics.filters import DashboardFilters, validate_scope_filters
from analytics.operations_selectors import (
    FLEET_METRICS,
    METRIC_PERMISSION,
    METRICS,
    figure,
    operations_grouped,
)
from analytics.permissions import OPERATIONS_READ, WOLBACHIA_READ
from analytics.prevalence_selectors import _metric
from core.exceptions import FieldValidationError
from geography.models import Quadrant
from lab.samples.prevalence import prevalence_samples, validate_prevalence_range
from organizations.models import Center, Membership
from organizations.selectors import filter_by_scope
from organizations.services import effective_scope
from uploads.access import UploadActor

COMPARISON_METRICS = ("prevalence", *METRICS)


def metric_permission(metric: str) -> str:
    return WOLBACHIA_READ if metric == "prevalence" else OPERATIONS_READ


def previous_filters(filters: DashboardFilters) -> DashboardFilters:
    """Equal-length preceding local dates; reject unrepresentable calendar edges."""
    validate_prevalence_range({"date_from": filters.date_from, "date_to": filters.date_to})
    length = (filters.date_to - filters.date_from).days + 1
    if filters.date_from.toordinal() - length < date.min.toordinal() + 7:
        raise FieldValidationError("date_from", "out_of_range")
    return replace(
        filters,
        date_from=filters.date_from - timedelta(days=length),
        date_to=filters.date_from - timedelta(days=1),
    )


def comparison_groups(
    member: Membership, filters: DashboardFilters, selection: tuple[str, str]
) -> QuerySet[Any]:
    """Page real authorized groups, including groups with no measured source rows."""
    metric, group_by = selection
    scope = effective_scope(member)
    permission = metric_permission(metric)
    validate_scope_filters(member, scope, permission, filters)
    source_permissions = _group_permissions(member, filters, selection)
    if metric == "prevalence" and not scope.allows("sample.read"):
        raise PermissionDenied
    for source_permission in source_permissions:
        validate_scope_filters(member, scope, source_permission, filters)
    rows: QuerySet[Any]
    if group_by == "center":
        rows = Center.objects.filter(organization=member.organization)
    else:
        rows = Quadrant.objects.filter(organization=member.organization).select_related("center")
    rows = filter_by_scope(rows, scope, permission)
    for source_permission in source_permissions:
        rows = filter_by_scope(rows, scope, source_permission)
    if filters.center:
        rows = rows.filter(**{"pk" if group_by == "center" else "center_id": filters.center})
    if filters.quadrant:
        rows = rows.filter(**{"quadrants__pk" if group_by == "center" else "pk": filters.quadrant})
    return rows.order_by("code", "pk")


def _group_permissions(
    member: Membership, filters: DashboardFilters, selection: tuple[str, str]
) -> tuple[str, ...]:
    metric, group_by = selection
    if metric == "prevalence":
        return ("sample.read",)
    if metric in FLEET_METRICS and (filters.quadrant is not None or group_by == "quadrant"):
        return ()
    codes = METRIC_PERMISSION[metric]
    return codes if all(effective_scope(member).allows(code) for code in codes) else ()


def _prevalence_groups(
    member: Membership, filters: DashboardFilters, group_by: str
) -> dict[str, dict[str, Any]]:
    samples = prevalence_samples(
        UploadActor(member.user, member.organization),
        {
            "date_from": filters.date_from,
            "date_to": filters.date_to,
            "center": filters.center,
            "quadrant": filters.quadrant,
        },
    )
    path = f"{group_by}_id"
    rows = samples.order_by().values(path, "cohort_status").annotate(total=Count("pk"))
    counts: dict[str, dict[str, int]] = defaultdict(dict)
    for row in rows:
        if row[path] is not None:
            counts[str(row[path])][row["cohort_status"]] = row["total"]
    return dict(counts)


def grouped_figures(
    member: Membership, filters: DashboardFilters, selection: tuple[str, str, datetime]
) -> dict[str, dict[str, Any]]:
    metric, group_by, now = selection
    if metric == "prevalence":
        return _prevalence_groups(member, filters, group_by)
    return {
        key: row["figures"][metric]
        for key, row in operations_grouped(member, filters, now, group_by, metric=metric).items()
    }


def group_figure(
    member: Membership,
    context: tuple[DashboardFilters, str, str, datetime],
    counts: dict[str, Any] | None,
) -> dict[str, Any]:
    filters, metric, group_by, now = context
    if metric == "prevalence":
        return {
            **_metric(
                counts or {}, filters, now.astimezone(ZoneInfo(member.organization.timezone))
            ),
            "source_endpoint": "/api/v1/wolbachia-samples/",
        }
    return counts if counts is not None else figure(metric, (member, filters, now, group_by), {})


def comparison_row(
    group: Center | Quadrant,
    context: tuple[Membership, DashboardFilters, str, datetime],
    populations: tuple[dict[str, Any], dict[str, Any]],
) -> dict[str, Any]:
    member, filters, metric, now = context
    by_quadrant = isinstance(group, Quadrant)
    group_by = "quadrant" if by_quadrant else "center"
    selected = replace(
        filters,
        center=group.center_id if isinstance(group, Quadrant) else group.pk,
        quadrant=group.pk if isinstance(group, Quadrant) else filters.quadrant,
    )
    current, previous = populations
    current_figure = group_figure(
        member, (selected, metric, group_by, now), current.get(str(group.pk))
    )
    before_figure = group_figure(
        member, (previous_filters(selected), metric, group_by, now), previous.get(str(group.pk))
    )
    if before_figure.get("temporal_basis") == "current":
        before_figure = {
            **before_figure,
            "value": None,
            "numerator": None,
            "denominator": None,
            "reason": "historical_snapshot_unavailable",
            "link_filters": {},
            "source_endpoint": None,
        }
    value, old = current_figure["value"], before_figure["value"]
    return {
        "id": str(group.pk),
        "center_id": str(group.center_id if isinstance(group, Quadrant) else group.pk),
        "center_name": group.center.name if isinstance(group, Quadrant) else group.name,
        "quadrant_id": str(group.pk) if by_quadrant else None,
        "quadrant_code": group.code if by_quadrant else None,
        "figure": current_figure,
        "previous_figure": before_figure,
        "previous_value": old,
        "delta": None if value is None or old is None else round(value - old, 4),
    }
