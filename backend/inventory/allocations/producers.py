"""The reserved supplies section now projects the courier's actual current custody."""

from datetime import date, timedelta
from typing import Any, cast
from uuid import UUID
from zoneinfo import ZoneInfo

from django.db.models import Q

from field_sync.producers import BundleProducer, ProducerContext, register
from inventory.allocations.models import (
    OriginReleaseProof,
    SupplyAssignment,
    SupplyAssignmentVersion,
    SupplyEvent,
)
from inventory.allocations.permissions import RECEIVE_OWN, RECONCILE_OWN
from inventory.allocations.scope import scoped_assignments
from inventory.allocations.selectors import (
    assignment_projection,
    prepared_projection,
    projection_assignments,
    reconciliation_projection,
)
from inventory.models import LotVersion, SupplyTypeVersion
from uploads.access import UploadActor


def supply_projection(assignment: SupplyAssignment) -> dict[str, Any]:
    assignment = prepared_projection(assignment)
    base = assignment_projection(assignment)
    for line in base["lines"]:
        del line["piece_code"]  # a web-only label; the phone bundle contract is unchanged
    _describe_lines(base, assignment.organization_id)
    releases = []
    versions = cast(list[SupplyAssignmentVersion], assignment._supply_plan_versions)  # type: ignore[attr-defined]
    for release in reversed(versions):
        proofs = cast(list[OriginReleaseProof], release._supply_release_proofs)  # type: ignore[attr-defined]
        for proof in proofs:
            if proof.cancellations.all():
                # A cancelled release backs no quantity: the phone must not offer it to receive.
                continue
            releases.append(
                {
                    "id": str(proof.pk),
                    "plan_revision": release.revision,
                    "manifest_hash": proof.manifest_hash,
                    "warehouse_signed": bool((proof.proof or {}).get("signature")),
                    "lines": [
                        {
                            "id": str(line.pk),
                            "assignment_line_id": str(line.line_id),
                            "quantity": str(line.quantity),
                            "transit_policy_id": None
                            if line.transit_policy_id is None
                            else str(line.transit_policy_id),
                        }
                        for line in proof.lines.all()
                    ],
                }
            )
    receipts = []
    events = cast(list[SupplyEvent], assignment._supply_receipt_events)  # type: ignore[attr-defined]
    for event in events:
        receipt = event.receipt
        receipts.append(
            {
                "id": str(receipt.pk),
                "event_id": str(event.pk),
                "source_event_id": str(event.source_link.source_event_id),
                "release_id": str(receipt.release_id),
                "signature_upload_id": None
                if receipt.signature is None
                else str(receipt.signature.public_id),
                "voided": hasattr(event, "void_audit"),
                "lines": [
                    {
                        "id": str(line.pk),
                        "release_line_id": str(line.release_line_id),
                        "quantity": str(line.quantity),
                    }
                    for line in receipt.lines.all()
                ],
            }
        )
    return {
        **base,
        "organization_id": str(assignment.organization_id),
        "center_id": str(assignment.origin.center_id),
        "quadrant_id": None
        if assignment.origin.quadrant_id is None
        else str(assignment.origin.quadrant_id),
        "reconciliation": reconciliation_projection(assignment.reconciliation),
        "releases": releases,
        "receipts": receipts,
    }


def _describe_lines(base: dict[str, Any], organization_id: UUID) -> None:
    """Additive supplies2 metadata from each line's real lot and declared unit version.

    The current LotVersion owns the code, supply label and expiry. A missing expiry is `unknown`;
    only an explicitly non-expiring, non-biological supply version is `not_applicable`.
    """
    lines = base["lines"]
    units = {
        str(pk): label
        for pk, label in SupplyTypeVersion.objects.filter(
            organization_id=organization_id, pk__in={line["unit_version_id"] for line in lines}
        ).values_list("pk", "label")
    }
    lots = {
        str(version.lot_id): version
        for version in LotVersion.objects.filter(
            organization_id=organization_id, lot_id__in={line["lot_id"] for line in lines}
        )
        .select_related("lot", "supply_version")
        .order_by("lot_id", "-revision")
        .distinct("lot_id")
    }
    for line in lines:
        label = units.get(str(line["unit_version_id"]))
        if label:
            line["name"] = label
        version = lots.get(str(line["lot_id"]))
        expiry_date, expiry_state = _expiry(version)
        line.update(
            lot_code=None if version is None else version.lot.code,
            supply_name=None if version is None else version.supply_version.label,
            unit_version_label=label,
            expiry_date=None if expiry_date is None else expiry_date.isoformat(),
            expiry_state=expiry_state,
        )


def _expiry(version: LotVersion | None) -> tuple[date | None, str]:
    if version is None:
        return None, "unknown"
    if version.expiry_date is not None:
        return version.expiry_date, "known"
    if version.expires_at is not None:
        # An instant expiry ends its last valid local day; the lot's captured zone names that day.
        last = version.expires_at - timedelta(microseconds=1)
        return last.astimezone(ZoneInfo(version.timezone)).date(), "known"
    supply = version.supply_version
    if supply.expiry_required is False and not supply.is_biological:
        return None, "not_applicable"
    return None, "unknown"


def build_supplies(ctx: ProducerContext) -> list[dict[str, Any]]:
    return [supply_projection(row) for row in current_supply_assignments(ctx)]


def current_supply_assignments(ctx: ProducerContext) -> Any:  # noqa: ANN401 -- concrete scoped QuerySet[SupplyAssignment]
    actor = UploadActor(ctx.user, ctx.organization)
    allowed = Q(pk__in=scoped_assignments(actor, RECEIVE_OWN, ctx.scope).values("pk")) | Q(
        pk__in=scoped_assignments(actor, RECONCILE_OWN, ctx.scope).values("pk")
    )
    return projection_assignments(
        SupplyAssignment.objects.filter(organization=ctx.organization, courier=ctx.user)
        .filter(allowed, pk__in=scoped_assignments(actor, ctx.permission, ctx.scope).values("pk"))
        .select_related("origin")
        .order_by("date", "pk")
    )


def register_supply_producer() -> None:
    from inventory.allocations.serializers import SupplyBundleSerializer

    register(BundleProducer("supplies", 2, build_supplies, SupplyBundleSerializer))
