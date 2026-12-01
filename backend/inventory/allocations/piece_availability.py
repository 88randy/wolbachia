"""Bounded reads of physical piece custody minus genuine outstanding reservations."""

from collections import defaultdict
from decimal import Decimal
from uuid import UUID

from django.db.models import Sum

from inventory.allocations.models import (
    OriginReleaseLine,
    ReleaseCancellationLine,
    SupplyReceiptLine,
)
from inventory.models import Location, StockMovement


def spendable_pieces(
    origin: Location, identifiers: set[UUID], assignment_id: UUID
) -> dict[tuple[UUID, UUID], Decimal]:
    """Four aggregate queries for the entire submitted plan, never one per piece."""
    quantities: dict[tuple[UUID, UUID], Decimal] = defaultdict(Decimal)
    movements = StockMovement.objects.filter(
        organization_id=origin.organization_id, location=origin, piece_id__in=identifiers
    )
    for row in movements.values("piece_id", "unit_version_id").annotate(total=Sum("quantity")):
        quantities[(row["piece_id"], row["unit_version_id"])] += row["total"]
    releases = OriginReleaseLine.objects.filter(
        organization_id=origin.organization_id,
        release__version__assignment__origin=origin,
        line__piece_id__in=identifiers,
    ).exclude(release__version__assignment_id=assignment_id)
    groups = (
        (releases, "line__", -1),
        (
            ReleaseCancellationLine.objects.filter(release_line__in=releases),
            "release_line__line__",
            1,
        ),
        (
            SupplyReceiptLine.objects.filter(
                release_line__in=releases, receipt__event__void_audit__isnull=True
            ),
            "release_line__line__",
            1,
        ),
    )
    for rows, prefix, sign in groups:
        for row in rows.values(f"{prefix}piece_id", f"{prefix}unit_version_id").annotate(
            total=Sum("quantity")
        ):
            quantities[(row[f"{prefix}piece_id"], row[f"{prefix}unit_version_id"])] += (
                sign * row["total"]
            )
    return quantities
