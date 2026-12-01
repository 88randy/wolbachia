"""Append-only corrections: exact lot compensation; physical Bag disposal stays unavailable."""

from dataclasses import dataclass
from typing import Any
from uuid import UUID

from core.exceptions import AlreadyVoidedError
from core.snapshots import snapshot_hash
from core.void_reason import resolve_void_reason
from inventory.allocations.commands import SupplyOutcome
from inventory.allocations.models import LotWriteOff, WriteOffVoid
from inventory.allocations.policy import validate_supply_note
from inventory.allocations.selectors import write_off_execution, write_off_projection
from inventory.allocations.transactions import SupplyParticipants, supply_transaction
from inventory.exceptions import InventoryConflictError
from inventory.models import StockMovement, StockOperation
from inventory.transfers.policy import json_facts
from uploads.access import UploadActor


@dataclass(frozen=True)
class WriteOffVoidCommand:
    actor: UploadActor
    identifier: UUID
    kind: str
    values: dict[str, Any]


def void_write_off(command: WriteOffVoidCommand) -> SupplyOutcome:
    """The existing Organization arbiter serializes compensation, release and write-off."""
    execution = write_off_execution(command.actor, (command.identifier, command.kind))
    participants = SupplyParticipants(
        users=tuple(
            identifier for identifier in (execution.created_by_id,) if identifier is not None
        )
    )
    with supply_transaction(command.actor, participants):
        execution = write_off_execution(command.actor, (command.identifier, command.kind))
        digest = snapshot_hash(json_facts({"execution": execution.pk, "values": command.values}))
        old = WriteOffVoid.objects.filter(
            organization=command.actor.organization, command_id=command.values["command_id"]
        ).first()
        if old is not None:
            if (
                old.execution_id != execution.pk
                or old.created_by_id != command.actor.user.pk
                or old.input_hash != digest
            ):
                raise InventoryConflictError("supply_command_conflict")
            return SupplyOutcome(201, {"write_off": write_off_projection(execution)}, True)
        if hasattr(execution, "write_off_void"):
            raise AlreadyVoidedError
        reason = resolve_void_reason(
            command.actor.organization.pk, command.values["reason"], command.values["reason_code"]
        )
        audit = WriteOffVoid.objects.create(
            organization=command.actor.organization,
            created_by=command.actor.user,
            execution=execution,
            command_id=command.values["command_id"],
            input_hash=digest,
            reason_code=reason.code,
            reason=validate_supply_note(reason.reason),
        )
        if command.kind == "lot":
            _compensate_lot(audit)
        return SupplyOutcome(201, {"write_off": write_off_projection(execution)})


def _compensate_lot(audit: WriteOffVoid) -> None:
    loss = LotWriteOff.objects.get(execution=audit.execution)
    operation = StockOperation.objects.create(
        organization=audit.organization,
        created_by=audit.created_by,
        write_off_void=audit,
        source_kind="write_off_void",
        source_id=audit.pk,
        content_hash=audit.input_hash,
    )
    StockMovement.objects.create(
        organization=audit.organization,
        created_by=audit.created_by,
        operation=operation,
        line_number=1,
        lot_id=loss.lot_id,
        location_id=loss.location_id,
        piece_id=loss.piece_id,
        unit_version_id=loss.unit_version_id,
        quantity=loss.quantity,
    )
