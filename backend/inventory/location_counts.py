"""Count by location (#454): scanned units against the expected stock of one location.

Expected stock is the positive ledger balance at the location visible to the actor. Each unit
is `found` (expected and scanned), `missing` (expected, not scanned), `unexpected` (a real
visible lot or piece with no stock here) or `unrecognized` (a code that names nothing the actor
can see). Closing the count records one `LocationCountDifference` per missing, unexpected and
unrecognized unit; no stock changes (a correction is a later, authored decision).
A lot QR of a piece-identity lot is not a piece scan, so it is `ignored`, never `unexpected`.
"""

import uuid
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from rest_framework.exceptions import PermissionDenied

from core.exceptions import ClientUuidConflictError
from inventory.exceptions import InventoryConflictError
from inventory.models import (
    Location,
    LocationCount,
    LocationCountDifference,
    Lot,
    Piece,
    SupplyTypeVersion,
)
from inventory.permissions import STOCK_COUNT
from inventory.stock_scan import (
    CODE_MAX_LENGTH,
    MAX_SCANNED_CODES,
    ScannedUnit,
    StockLine,
    distinct_codes,
    input_digest,
    location_by_code,
    resolve_scan,
    stock_lines,
)
from inventory.transactions import inventory_transaction
from uploads.access import UploadActor, current_scope

UnitKey = tuple[Any, Any]


@dataclass(frozen=True)
class CountCommand:
    client_uuid: uuid.UUID
    location_code: str
    scanned_codes: tuple[str, ...]
    is_preview: bool = False


@dataclass(frozen=True)
class CountOutcome:
    result: dict[str, Any]
    is_replay: bool
    is_closed: bool


def _may_count(actor: UploadActor, location: Location) -> bool:
    return current_scope(actor).allows(
        STOCK_COUNT,
        str(location.center_id),
        str(location.quadrant_id) if location.quadrant_id else None,
    )


def _describe(line_key: UnitKey, lines: list[StockLine]) -> dict[str, Any]:
    lot_id, piece_id = line_key
    lot = Lot.objects.get(pk=lot_id)
    piece = Piece.objects.get(pk=piece_id) if piece_id else None
    unit = SupplyTypeVersion.objects.get(pk=lines[0].unit_version_id)
    return {
        "lot_id": str(lot_id),
        "lot_code": lot.code,
        "piece_id": str(piece_id) if piece_id else None,
        "piece_code": piece.code if piece else None,
        "quantity": str(sum((line.quantity for line in lines), Decimal(0)).normalize()),
        "unit": unit.unit,
    }


def _expected_units(actor: UploadActor, location: Location) -> dict[UnitKey, list[StockLine]]:
    expected: dict[UnitKey, list[StockLine]] = {}
    for line in stock_lines(actor, location=location):
        expected.setdefault((line.lot_id, line.piece_id), []).append(line)
    return expected


@dataclass
class _Partition:
    found: set[UnitKey]
    unexpected: dict[UnitKey, ScannedUnit]
    unrecognized: list[str]
    ignored: list[str]


def _partition(
    actor: UploadActor, expected: dict[UnitKey, list[StockLine]], codes: list[str]
) -> _Partition:
    part = _Partition(set(), {}, [], [])
    expected_lots = {lot_id for lot_id, _ in expected}
    for code in codes:
        unit = resolve_scan(actor, code) if len(code) <= CODE_MAX_LENGTH else None
        if unit is None:
            part.unrecognized.append(code[:CODE_MAX_LENGTH])
            continue
        key = (unit.lot_id, unit.piece_id)
        if key in expected:
            part.found.add(key)
        elif unit.piece_id is None and unit.lot_id in expected_lots:
            part.ignored.append(code)
        else:
            part.unexpected[key] = unit
    return part


def _build_result(expected: dict[UnitKey, list[StockLine]], part: _Partition) -> dict[str, Any]:
    def described(keys: list[UnitKey]) -> list[dict[str, Any]]:
        return [_describe(key, expected[key]) for key in keys]

    keys = sorted(expected, key=lambda key: (str(key[0]), str(key[1])))
    return {
        "expected": described(keys),
        "found": described([key for key in keys if key in part.found]),
        "missing": described([key for key in keys if key not in part.found]),
        "unexpected": [
            {"lot_id": str(lot), "piece_id": str(piece) if piece else None, "code": unit.code}
            for (lot, piece), unit in part.unexpected.items()
        ],
        "unrecognized": part.unrecognized,
        "ignored": part.ignored,
    }


def _record_count(
    actor: UploadActor,
    inputs: tuple[CountCommand, Location, str],
    counted: tuple[dict[UnitKey, list[StockLine]], _Partition],
) -> dict[str, Any]:
    command, location, digest = inputs
    expected, part = counted
    result = _build_result(expected, part)
    count = LocationCount.objects.create(
        organization=actor.organization,
        created_by=actor.user,
        client_uuid=command.client_uuid,
        location=location,
        input_hash=digest,
        result=result,
    )
    rows = [
        LocationCountDifference(
            organization=actor.organization,
            created_by=actor.user,
            count=count,
            kind="missing",
            lot_id=line.lot_id,
            piece_id=line.piece_id,
            unit_version_id=line.unit_version_id,
            quantity=line.quantity,
        )
        for key, lines in expected.items()
        if key not in part.found
        for line in lines
    ]
    rows += [
        LocationCountDifference(
            organization=actor.organization,
            created_by=actor.user,
            count=count,
            kind="unexpected",
            lot_id=unit.lot_id,
            piece_id=unit.piece_id,
        )
        for unit in part.unexpected.values()
    ]
    rows += [
        LocationCountDifference(
            organization=actor.organization,
            created_by=actor.user,
            count=count,
            kind="unrecognized",
            scanned_code=code,
        )
        for code in part.unrecognized
    ]
    LocationCountDifference.objects.bulk_create(rows)
    return {**result, "id": str(count.pk), "difference_count": len(rows)}


def count_location(actor: UploadActor, command: CountCommand) -> CountOutcome:
    """Close (or preview) a count; the same `client_uuid` replays the stored closed result."""
    if len(command.scanned_codes) > MAX_SCANNED_CODES:
        raise InventoryConflictError("count_too_many_codes")
    digest = input_digest(command.location_code, command.scanned_codes)
    with inventory_transaction(actor):
        location = location_by_code(actor, command.location_code)
        if not _may_count(actor, location):
            raise PermissionDenied
        if not command.is_preview:
            row = LocationCount.objects.filter(
                organization=actor.organization, client_uuid=command.client_uuid
            ).first()
            if row is not None:
                if row.input_hash != digest:
                    raise ClientUuidConflictError
                return CountOutcome(
                    {**row.result, "id": str(row.pk), "difference_count": row.differences.count()},
                    True,
                    True,
                )
        expected = _expected_units(actor, location)
        part = _partition(actor, expected, distinct_codes(command.scanned_codes))
        if command.is_preview:
            return CountOutcome(_build_result(expected, part), False, False)
        return CountOutcome(
            _record_count(actor, (command, location, digest), (expected, part)), False, True
        )
