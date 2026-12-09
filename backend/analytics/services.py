"""Freeze a weekly figure: the live dashboard selector computes it, a new revision stores it."""

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

from django.core.exceptions import PermissionDenied
from django.db.models import Max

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
from organizations.services import effective_scope, lock_organization_configuration

PREVALENCE = "prevalence"
SNAPSHOT_METRICS = (PREVALENCE, *METRIC_CODES)
# Permissions of the source dashboard; the selectors intersect each one with the area.
SOURCE_PERMISSIONS = {PREVALENCE: (WOLBACHIA_READ, SAMPLE_READ)}


@dataclass(frozen=True)
class Figure:
    numerator: int
    denominator: int
    value: float | None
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
        {"voided": body["voided"]},
        found["protocol"],
        found["partial"],
    )


def freeze_metric(  # noqa: PLR0913 -- the snapshot key: metric, week and the two area dimensions
    membership: Membership,
    metric: str,
    epi_year: int,
    epi_week: int,
    center: UUID | None = None,
    quadrant: UUID | None = None,
) -> MetricSnapshot:
    """Append revision + 1 of the figure at the current instant; earlier revisions stay."""
    organization = membership.organization
    if metric not in SNAPSHOT_METRICS:
        raise FieldValidationError("metric", "unknown_metric")
    start = epi_week_start_of(epi_year, epi_week, organization.epi_week)
    if start is None:
        raise FieldValidationError("epi_week", "invalid_epi_week")
    filters = DashboardFilters(start, start + timedelta(days=6), "week", center, quadrant)
    permissions = SOURCE_PERMISSIONS.get(metric, (LARVAL_SURVEY_READ,))
    effective = effective_scope(membership)
    if not set(permissions) <= effective.permissions:
        raise PermissionDenied
    validate_scope_filters(membership, effective, permissions[0], filters)
    if center and quadrant and not Quadrant.objects.filter(pk=quadrant, center_id=center).exists():
        raise FieldValidationError("quadrant", "center_mismatch")
    if not all(_may_read(effective, code, center, quadrant) for code in permissions):
        raise PermissionDenied
    with lock_organization_configuration(organization.pk) as locked:
        # Computed under the lock so a higher revision never holds older data.
        now = server_now()
        figure = _figure(membership, metric, filters, now)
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
            exclusions=figure.exclusions,
            value=figure.value,
            protocol_version=figure.protocol_version,
            partial=figure.partial,
            cutoff=now,
            revision=(latest["revision__max"] or 0) + 1,
            **key,
        )
