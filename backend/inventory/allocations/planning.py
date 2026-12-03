"""Batch plan identity validation; the caller holds the Organization stock arbiter."""

from typing import Any

from django.http import Http404

from inventory.allocations.models import SupplyAssignmentLine, SupplyAssignmentVersion
from inventory.allocations.piece_availability import spendable_pieces
from inventory.exceptions import InventoryConflictError
from inventory.models import Lot, Piece, SupplyTypeVersion
from inventory.transfers.policy import stock_quantity


def append_plan_lines(
    version: SupplyAssignmentVersion, values: list[dict[str, Any]]
) -> list[SupplyAssignmentLine]:
    lots = Lot.objects.filter(
        organization=version.organization, pk__in={row["lot_id"] for row in values}
    ).in_bulk()
    units = SupplyTypeVersion.objects.filter(
        organization=version.organization, pk__in={row["unit_version_id"] for row in values}
    ).in_bulk()
    pieces = Piece.objects.filter(
        organization=version.organization,
        pk__in={row["piece_id"] for row in values if row.get("piece_id") is not None},
    ).in_bulk()
    available = (
        spendable_pieces(version.assignment.origin, set(pieces), version.assignment_id)
        if pieces
        else {}
    )
    rows = []
    for row in values:
        lot, unit, piece = (
            lots.get(row["lot_id"]),
            units.get(row["unit_version_id"]),
            pieces.get(row.get("piece_id")),
        )
        if lot is None or unit is None or lot.supply_id != unit.supply_type_id:
            raise Http404
        if row.get("piece_id") is not None and (piece is None or piece.lot_id != lot.pk):
            raise Http404
        quantity = stock_quantity(row["quantity"])
        if (unit.identity_kind == "piece") != (piece is not None) or (
            piece is not None and quantity != 1
        ):
            raise InventoryConflictError("supply_identity_conflict")
        if piece is not None and available.get((piece.pk, unit.pk), 0) < quantity:
            raise InventoryConflictError(
                "supply_insufficient_stock",
                params={
                    "line_id": str(row["id"]),
                    "lot_id": str(lot.pk),
                    "piece_id": str(piece.pk),
                    "piece_code": piece.code,
                },
            )
        rows.append(
            SupplyAssignmentLine(
                id=row["id"],
                organization=version.organization,
                created_by=version.created_by,
                version=version,
                lot=lot,
                piece=piece,
                unit_version=unit,
                quantity=quantity,
            )
        )
    return SupplyAssignmentLine.objects.bulk_create(rows)
