"""Label state is derived from receipts and confirming scans, never stored (#454).

`unlabeled`: no receipt. `printed`: one receipt, not confirmed. `reprinted`: the latest of
several receipts, not confirmed. `applied`: the latest receipt has its confirming scan.
"""

from typing import Any
from uuid import UUID

from django.db.models import (
    Case,
    CharField,
    Count,
    Exists,
    OuterRef,
    QuerySet,
    Subquery,
    Value,
    When,
)
from django.db.models.functions import Coalesce

from reporting.models import LabelApplication, LabelPrintReceipt

LABEL_STATES = ("unlabeled", "printed", "reprinted", "applied")
# [ASSUMPTION] "to label" is every state that has no confirmed label on the item right now.
TO_LABEL_STATES = ("unlabeled", "printed", "reprinted")


def with_label_state(query: QuerySet[Any], kind: str, identity: str) -> QuerySet[Any]:
    """Annotate `label_state`; `identity` is the path of the record's label identity (a UUID)."""
    receipts = LabelPrintReceipt.objects.filter(
        organization_id=OuterRef("organization_id"),
        resource_type=kind,
        resource_id=OuterRef(identity),
    )
    newer = LabelPrintReceipt.objects.filter(
        organization_id=OuterRef("organization_id"),
        resource_type=OuterRef("resource_type"),
        resource_id=OuterRef("resource_id"),
        created_at__gt=OuterRef("receipt__created_at"),
    )
    confirmed = LabelApplication.objects.filter(
        organization_id=OuterRef("organization_id"),
        resource_type=kind,
        resource_id=OuterRef(identity),
    ).filter(~Exists(newer))
    count = receipts.order_by().values("resource_id").annotate(total=Count("id")).values("total")
    annotated: QuerySet[Any] = query.annotate(
        _label_receipts=Coalesce(Subquery(count), Value(0)),
        _label_applied=Exists(confirmed),
    ).annotate(
        label_state=Case(
            When(_label_receipts=0, then=Value("unlabeled")),
            When(_label_applied=True, then=Value("applied")),
            When(_label_receipts__gt=1, then=Value("reprinted")),
            default=Value("printed"),
            output_field=CharField(),
        )
    )
    return annotated


def parse_label_states(value: str) -> list[str]:
    """A comma list such as `unlabeled,printed`; an unknown state is a validation error."""
    states = [state.strip() for state in value.split(",")]
    if not value or any(state not in LABEL_STATES for state in states):
        raise ValueError("Invalid label state.")
    return states


def latest_receipt(organization_id: UUID, kind: str, identity: UUID) -> LabelPrintReceipt | None:
    return (
        LabelPrintReceipt.objects.filter(
            organization_id=organization_id, resource_type=kind, resource_id=identity
        )
        .order_by("-created_at", "-id")
        .first()
    )


def has_receipt(organization_id: UUID, kind: str, identity: UUID) -> bool:
    return LabelPrintReceipt.objects.filter(
        organization_id=organization_id, resource_type=kind, resource_id=identity
    ).exists()
