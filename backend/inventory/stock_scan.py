"""Scanned codes and the stock they stand for, shared by put-away and counts (#454).

A scanned code is a lot QR payload (`wbf:1:lot:<uuid>`) or a piece code. Resolution is limited
to the actor's organization and `lot.read` scope: a foreign or invisible code is simply unknown.
"""

import hashlib
import json
from collections.abc import Sequence
from dataclasses import dataclass
from decimal import Decimal
from typing import Any
from uuid import UUID

from django.db.models import Sum
from django.http import Http404

from inventory.access import scoped_inventory
from inventory.models import Location, Lot, Piece
from inventory.transfers.custody import scoped_legs
from ovitraps.qr import parse_qr
from uploads.access import UploadActor

MAX_SCANNED_CODES = 200
CODE_MAX_LENGTH = 80


@dataclass(frozen=True)
class StockLine:
    """One identity with positive stock at one location; also the ledger-line shape the shared
    balance helpers read (`organization`, `organization_id`, lot, piece and unit)."""

    organization: Any
    lot_id: UUID
    piece_id: UUID | None
    unit_version_id: UUID
    location_id: UUID
    quantity: Decimal

    @property
    def organization_id(self) -> UUID:
        return UUID(str(self.organization.pk))


@dataclass(frozen=True)
class ScannedUnit:
    code: str
    lot_id: UUID
    piece_id: UUID | None


def input_digest(*parts: object) -> str:
    return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()


def location_by_code(actor: UploadActor, code: str) -> Location:
    location = Location.objects.filter(organization=actor.organization, code=code).first()
    if location is None:
        raise Http404
    return location


def resolve_scan(actor: UploadActor, code: str) -> ScannedUnit | None:
    """The lot or piece a code names, or None when unknown, foreign or out of scope."""
    try:
        kind, identity = parse_qr(code)
    except ValueError:
        piece = Piece.objects.filter(organization=actor.organization, code=code).first()
        if piece is None:
            return None
        lot_id, piece_id = piece.lot_id, piece.pk
    else:
        if kind != "lot":
            return None
        lot_id, piece_id = identity, None
    visible = scoped_inventory(Lot.objects.filter(pk=lot_id), actor, "lot.read")
    return ScannedUnit(code, lot_id, piece_id) if visible.exists() else None


def stock_lines(
    actor: UploadActor, *, location: Location | None = None, unit: ScannedUnit | None = None
) -> list[StockLine]:
    """Positive per-identity stock, visible to the actor (`location.read` + `lot.read`)."""
    query = scoped_legs(actor)
    if location is not None:
        query = query.filter(location=location)
    if unit is not None:
        query = query.filter(lot_id=unit.lot_id)
        if unit.piece_id is not None:
            query = query.filter(piece_id=unit.piece_id)
    rows = (
        query.order_by()
        .values("lot_id", "piece_id", "unit_version_id", "location_id")
        .annotate(total=Sum("quantity"))
        .filter(total__gt=0)
        .order_by("lot_id", "piece_id", "unit_version_id", "location_id")
    )
    return [
        StockLine(
            actor.organization,
            row["lot_id"],
            row["piece_id"],
            row["unit_version_id"],
            row["location_id"],
            row["total"],
        )
        for row in rows
    ]


def distinct_codes(codes: Sequence[str]) -> list[str]:
    return list(dict.fromkeys(codes))
