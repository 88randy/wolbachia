"""Freeze a weekly figure: the live dashboard selector computes it, a new revision stores it.

The freeze holds the organization configuration lock while it aggregates, so other
configuration edits of that organization answer a retryable 429 meanwhile (decision 223).
"""

from copy import copy
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

from django.core.exceptions import PermissionDenied
from django.db.models import Max, QuerySet

from analytics.filters import DashboardFilters, validate_scope_filters
from analytics.larval_selectors import larval_dashboard
from analytics.models import MetricSnapshot
from analytics.permissions import WOLBACHIA_READ
from analytics.prevalence_selectors import TARGET_POLICY_VERSION, prevalence_dashboard
from core.exceptions import FieldValidationError
from core.time import epi_week_start_of, server_now
from geography.models import Quadrant
from lab.larval.permissions import LARVAL_SURVEY_READ
from lab.larval.protocols import METRIC_CODES
from lab.permissions import SAMPLE_READ
from organizations.models import Membership
from organizations.scope import Dimension, EffectiveScope
from organizations.selectors import filter_by_scope
from organizations.services import effective_scope, lock_organization_configuration

PREVALENCE = "prevalence"
SNAPSHOT_METRICS = (PREVALENCE, *METRIC_CODES)
# Permissions of the source dashboard; the selectors intersect each one with the area.
SOURCE_PERMISSIONS = {PREVALENCE: (WOLBACHIA_READ, SAMPLE_READ)}


def source_permissions(metric: str) -> tuple[str, ...]:
    return SOURCE_PERMISSIONS.get(metric, (LARVAL_SURVEY_READ,))


def readable_snapshots(
    rows: QuerySet[MetricSnapshot], effective: EffectiveScope
) -> QuerySet[MetricSnapshot]:
    """Rows whose own source dashboard the caller may read over the row's area."""
    groups: dict[tuple[str, ...], list[str]] = {}
    for metric in SNAPSHOT_METRICS:
        groups.setdefault(source_permissions(metric), []).append(metric)
    allowed = rows.none()
    for permissions, metrics in groups.items():
        part = rows.filter(metric__in=metrics)
        for permission in permissions:
            part = filter_by_scope(part, effective, permission)
        allowed = allowed | part
    return allowed


@dataclass(frozen=True)
class Figure:
    numerator: int
    denominator: int
    value: float | None
    reason: str | None
    exclusions: dict[str, int]
    protocol_version: str
    partial: bool


def _covers(dimension: Dimension, identifier: UUID | None) -> bool:
    """An unspecified dimension (whole organization) needs the grant to cover all of it."""
    if dimension["mode"] == "all":
        return True
    return identifier is not None and str(identifier) in dimension["ids"]


def _may_read(  # noqa: PLR0913 -- the grant, the action and the two area dimensions
    effective: EffectiveScope, permission: str, center: UUID | None, quadrant: UUID | None
) -> bool:
    return any(
        permission in codes
        and _covers(scope["centers"], center)
        and _covers(scope["quadrants"], quadrant)
        for codes, scope in effective.grants
    )


def _figure(  # noqa: PLR0913 -- the same four inputs the dashboard selectors take
    member: Membership, metric: str, filters: DashboardFilters, now: datetime
) -> Figure:
    if metric == PREVALENCE:
        found: dict[str, Any] = prevalence_dashboard(member, filters, now)["metric"]
        return Figure(
            found["numerator"],
            found["denominator"],
            found["value"],
            found["reason"],
            dict(found["exclusions"]),
            TARGET_POLICY_VERSION,
            found["partial"],
        )
    body = larval_dashboard(member, filters, now)
    found = body["figures"][metric]
    return Figure(
        found["numerator"],
        found["denominator"],
        found["value"],
        found["reason"],
        {"voided": body["voided"]},
        found["protocol"],
        found["partial"],
    )


def _area(  # noqa: PLR0913 -- the member, its scope, the requested area and the source grants
    member: Membership,
    effective: EffectiveScope,
    filters: DashboardFilters,
    permissions: tuple[str, ...],
) -> tuple[UUID | None, UUID | None]:
    """Validate the requested area and normalize a lone quadrant to its own center."""
    validate_scope_filters(member, effective, permissions[0], filters)
    center, quadrant = filters.center, filters.quadrant
    if quadrant is not None:
        owner = Quadrant.objects.for_org(member.organization).get(pk=quadrant).center_id
        if center is not None and center != owner:
            raise FieldValidationError("quadrant", "center_mismatch")
        center = owner
    if not all(_may_read(effective, code, center, quadrant) for code in permissions):
        raise PermissionDenied
    return center, quadrant


def freeze_metric(  # noqa: PLR0913 -- the snapshot key: metric, week and the two area dimensions
    membership: Membership,
    metric: str,
    epi_year: int,
    epi_week: int,
    center: UUID | None = None,
    quadrant: UUID | None = None,
) -> MetricSnapshot:
    """Append revision + 1 of the figure at the current instant; earlier revisions stay."""
    if metric not in SNAPSHOT_METRICS:
        raise FieldValidationError("metric", "unknown_metric")
    permissions = source_permissions(metric)
    with lock_organization_configuration(membership.organization_id) as locked:
        # Everything below reads the locked organization (epi convention, zone) and a fresh scope.
        member = copy(membership)
        member.organization = locked
        effective = effective_scope(member)
        if not set(permissions) <= effective.permissions:
            raise PermissionDenied
        start = epi_week_start_of(epi_year, epi_week, locked.epi_week)
        if start is None:
            raise FieldValidationError("epi_week", "invalid_epi_week")
        window = DashboardFilters(start, start + timedelta(days=6), "week", center, quadrant)
        center, quadrant = _area(member, effective, window, permissions)
        filters = DashboardFilters(start, window.date_to, "week", center, quadrant)
        now = server_now()
        figure = _figure(member, metric, filters, now)
        key = {
            "metric": metric,
            "center_id": center,
            "quadrant_id": quadrant,
            "epi_year": epi_year,
            "epi_week": epi_week,
        }
        latest = MetricSnapshot.objects.for_org(locked).filter(**key).aggregate(Max("revision"))
        return MetricSnapshot.objects.create(
            organization=locked,
            created_by=membership.user,
            epi_convention=locked.epi_week,
            numerator=figure.numerator,
            denominator=figure.denominator,
            value=figure.value,
            reason=figure.reason or "",
            exclusions=figure.exclusions,
            protocol_version=figure.protocol_version,
            partial=figure.partial,
            cutoff=now,
            revision=(latest["revision__max"] or 0) + 1,
            **key,
        )
