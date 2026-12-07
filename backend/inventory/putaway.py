"""Scan put-away (#454): move scanned stock to a scanned location through the one ledger.

The location comes first, then the lot or piece codes. Every identity with positive stock
elsewhere is debited at its origin and credited at the location in ONE StockOperation of kind
`location_putaway`. A unit is moved whole or rejected (`code` + `params`); one already at the
location creates no movement. The request is idempotent by `client_uuid`; the whole write runs
under the shared inventory arbiter (busy: 429, retry the same request).
"""

import uuid
from dataclasses import dataclass
from typing import Any

from rest_framework.exceptions import PermissionDenied

from core.exceptions import ClientUuidConflictError
from inventory.allocations.stock import spendable_balance
from inventory.exceptions import InventoryConflictError
from inventory.models import (
    Location,
    Lot,
    StockMovement,
    StockOperation,
    StockPutaway,
)
from inventory.permissions import STOCK_PUTAWAY
from inventory.selectors import current_location, current_lot, lot_safety
from inventory.stock_scan import (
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
from inventory.transfers.stock import destination_safety_blocker
from uploads.access import UploadActor, current_scope

SOURCE_KIND = "location_putaway"


@dataclass(frozen=True)
class PutawayCommand:
    client_uuid: uuid.UUID
    location_code: str
    unit_codes: tuple[str, ...]


@dataclass(frozen=True)
class PutawayOutcome:
    results: list[dict[str, Any]]
    is_replay: bool


def _result(code: str, status: str, reason: str | None = None) -> dict[str, Any]:
    return {"code": code, "status": status, "reason": reason, "params": {}}


def _may_putaway(actor: UploadActor, location: Location) -> bool:
    return current_scope(actor).allows(
        STOCK_PUTAWAY,
        str(location.center_id),
        str(location.quadrant_id) if location.quadrant_id else None,
    )


def _origin_blocker(
    actor: UploadActor, line: StockLine, origins: dict[Any, Location]
) -> str | None:
    origin = origins[line.location_id]
    if not _may_putaway(actor, origin):
        return "putaway_action_not_granted"
    if spendable_balance(line, origin) < line.quantity:
        return "putaway_stock_reserved"
    safety = lot_safety(current_lot(Lot.objects.get(pk=line.lot_id)), location=origin)
    if safety.status != "available":
        return safety.blocked_by[0] if safety.blocked_by else "inventory_not_dispatchable"
    return None


def _destination_blocker(line: StockLine, destination: Location) -> str | None:
    if not destination.center.is_active:
        return "transfer_storage_unavailable"
    supply = current_lot(Lot.objects.get(pk=line.lot_id)).supply_version
    is_free = (
        current_location(destination).is_insecticide_free
        if supply.requires_insecticide_free
        else None
    )
    return destination_safety_blocker(supply, is_free)


def _plan_unit(
    actor: UploadActor, unit: ScannedUnit, destination: Location
) -> tuple[dict[str, Any], list[StockLine]]:
    lines = stock_lines(actor, unit=unit)
    if not lines:
        return _result(unit.code, "rejected", "putaway_no_stock"), []
    away = [line for line in lines if line.location_id != destination.pk]
    if not away:
        return _result(unit.code, "already_there"), []
    if len({(line.piece_id, line.unit_version_id) for line in away}) != len(away):
        return _result(unit.code, "rejected", "putaway_ambiguous_origin"), []
    origins = {
        row.pk: row for row in Location.objects.filter(pk__in={line.location_id for line in away})
    }
    for line in away:
        blocker = _destination_blocker(line, destination) or _origin_blocker(actor, line, origins)
        if blocker:
            return _result(unit.code, "rejected", blocker), []
    return _result(unit.code, "moved"), away


def _append_ledger(
    actor: UploadActor, command: PutawayCommand, plan: list[tuple[StockLine, Location]]
) -> tuple[uuid.UUID, StockOperation | None]:
    identifier = uuid.uuid4()
    if not plan:
        return identifier, None
    operation = StockOperation.objects.create(
        organization=actor.organization,
        created_by=actor.user,
        source_kind=SOURCE_KIND,
        source_id=identifier,
        content_hash=input_digest(command.location_code, command.unit_codes),
    )
    number = 0
    for line, destination in plan:
        for location_id, quantity in (
            (line.location_id, -line.quantity),
            (destination.pk, line.quantity),
        ):
            number += 1
            StockMovement.objects.create(
                organization=actor.organization,
                created_by=actor.user,
                operation=operation,
                line_number=number,
                lot_id=line.lot_id,
                location_id=location_id,
                piece_id=line.piece_id,
                quantity=quantity,
                unit_version_id=line.unit_version_id,
            )
    return identifier, operation


def _existing(actor: UploadActor, command: PutawayCommand, digest: str) -> PutawayOutcome | None:
    row = StockPutaway.objects.filter(
        organization=actor.organization, client_uuid=command.client_uuid
    ).first()
    if row is None:
        return None
    if row.input_hash != digest:
        raise ClientUuidConflictError
    return PutawayOutcome(row.results, True)


def put_away(actor: UploadActor, command: PutawayCommand) -> PutawayOutcome:
    """Record the scan; a replay of the same `client_uuid` returns the stored results."""
    if len(command.unit_codes) > MAX_SCANNED_CODES:
        raise InventoryConflictError("putaway_too_many_codes")
    digest = input_digest(command.location_code, command.unit_codes)
    with inventory_transaction(actor):
        if replay := _existing(actor, command, digest):
            return replay
        destination = location_by_code(actor, command.location_code)
        if not _may_putaway(actor, destination):
            raise PermissionDenied
        results: list[dict[str, Any]] = []
        plan: list[tuple[StockLine, Location]] = []
        planned: set[tuple[Any, Any, Any]] = set()
        for code in distinct_codes(command.unit_codes):
            unit = resolve_scan(actor, code)
            if unit is None:
                results.append(_result(code, "rejected", "putaway_unknown_code"))
                continue
            result, lines = _plan_unit(actor, unit, destination)
            results.append(result)
            for line in lines:
                key = (line.lot_id, line.piece_id, line.unit_version_id)
                if key not in planned:
                    planned.add(key)
                    plan.append((line, destination))
        identifier, operation = _append_ledger(actor, command, plan)
        StockPutaway.objects.create(
            id=identifier,
            organization=actor.organization,
            created_by=actor.user,
            client_uuid=command.client_uuid,
            location=destination,
            operation=operation,
            input_hash=digest,
            results=results,
        )
    return PutawayOutcome(results, False)
