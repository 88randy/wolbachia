"""Human-code reads of genuine courier reconciliation discrepancies."""

from __future__ import annotations

from datetime import datetime
from typing import Any, TypedDict, cast
from uuid import UUID

from django.db.models import Case, CharField, Exists, OuterRef, Subquery, Value, When
from django.db.models.query import QuerySet
from django_stubs_ext import WithAnnotations

from inventory.allocations.models import (
    ReconciliationVersion,
    SupplyDiscrepancy,
    SupplyDiscrepancyDecision,
)
from inventory.allocations.permissions import RECONCILE
from inventory.allocations.scope import scoped_assignments
from uploads.access import UploadActor


class DiscrepancyProjection(TypedDict):
    status: str
    closed_at: datetime | None


def supply_discrepancy_rows(
    actor: UploadActor, values: dict[str, Any]
) -> QuerySet[WithAnnotations[SupplyDiscrepancy, DiscrepancyProjection]]:
    latest = ReconciliationVersion.objects.filter(
        reconciliation_id=OuterRef("reconciliation_id")
    ).order_by("-revision")
    rows = SupplyDiscrepancy.objects.filter(
        organization=actor.organization,
        reconciliation__assignment__in=scoped_assignments(actor, RECONCILE),
    ).annotate(current_frame_id=Subquery(latest.values("pk")[:1]))
    decisions = SupplyDiscrepancyDecision.objects.filter(
        discrepancy_id=OuterRef("pk"), frame_id=OuterRef("current_frame_id")
    )
    rows = rows.annotate(
        is_closed=Exists(decisions),
        closed_at=Subquery(decisions.order_by("created_at", "pk").values("created_at")[:1]),
    ).annotate(
        status=Case(
            When(is_closed=True, then=Value("closed")),
            default=Value("open"),
            output_field=CharField(),
        )
    )
    if "code" in values:
        code = values["code"]
        try:
            identifier = UUID(hex=code.removeprefix("SD-"))
        except ValueError:
            return cast(
                "QuerySet[WithAnnotations[SupplyDiscrepancy, DiscrepancyProjection]]", rows.none()
            )
        if code != f"SD-{identifier.hex}":
            return cast(
                "QuerySet[WithAnnotations[SupplyDiscrepancy, DiscrepancyProjection]]", rows.none()
            )
        rows = rows.filter(pk=identifier)
    facets = {
        "status": "status",
        "assignment": "reconciliation__assignment_id",
        "date": "reconciliation__assignment__date",
        "courier": "reconciliation__assignment__courier_id",
        "center": "reconciliation__assignment__origin__center_id",
        "created_at_from": "created_at__gte",
        "created_at_before": "created_at__lt",
    }
    return cast(
        "QuerySet[WithAnnotations[SupplyDiscrepancy, DiscrepancyProjection]]",
        (
            rows.filter(**{lookup: values[key] for key, lookup in facets.items() if key in values})
            .select_related("reconciliation")
            .order_by(values.get("ordering", "-created_at"), "pk")
        ),
    )


def supply_discrepancy_projection(
    discrepancy: WithAnnotations[SupplyDiscrepancy, DiscrepancyProjection],
) -> dict[str, Any]:
    closed_at = discrepancy.closed_at
    return {
        "id": str(discrepancy.pk),
        "code": discrepancy.code,
        "status": discrepancy.status,
        "reconciliation_id": str(discrepancy.reconciliation_id),
        "assignment_id": str(discrepancy.reconciliation.assignment_id),
        "frame_id": str(discrepancy.frame_id),
        "reasons": discrepancy.reasons,
        "created_at": discrepancy.created_at.isoformat(),
        "closed_at": None if closed_at is None else closed_at.isoformat(),
    }
