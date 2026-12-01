"""Recognize only complete source-owned motorcycle-change materialization."""

from typing import Any

from field_sync.envelope import EventEnvelope
from field_sync.models import FieldEvent
from reviews.inspection import ExistingEffect, validated_original_payload
from shifts.models import MotorcycleBlockEvent, ShiftMotorcycleUse


def inspect_motorcycle_change(source: FieldEvent, envelope: EventEnvelope) -> ExistingEffect:
    """A later change can move the pointer without rewriting this change's original facts."""
    current = (
        ShiftMotorcycleUse.objects.filter(started_event=source)
        .select_related("shift", "motorcycle")
        .first()
    )
    previous = (
        ShiftMotorcycleUse.objects.filter(ended_event=source).select_related("motorcycle").first()
    )
    if current is None and previous is None:
        if MotorcycleBlockEvent.objects.filter(field_event=source).exists():
            return ExistingEffect("partial", blockers=("legacy_materialization_inconsistent",))
        return ExistingEffect()
    payload = validated_original_payload(source)
    valid = (
        current is not None
        and previous is not None
        and _matches_change(current, previous, source, envelope, payload)
    )
    return ExistingEffect(
        "complete_owned" if valid else "partial",
        {} if current is None else {"shift_id": str(current.shift_id), "use_id": str(current.pk)},
        () if valid else ("legacy_materialization_inconsistent",),
    )


def _matches_change(  # noqa: PLR0913 -- exact source, envelope, payload and two retained uses
    current: ShiftMotorcycleUse,
    previous: ShiftMotorcycleUse,
    source: FieldEvent,
    envelope: EventEnvelope,
    payload: dict[str, Any],
) -> bool:
    shift = current.shift
    latest = (
        shift.motorcycle_uses.order_by("-sequence").values_list("motorcycle_id", flat=True).first()
    )
    # Ending a use must preserve its different or missing legacy start author.
    return (
        current.shift_id == previous.shift_id == envelope.shift_id
        and current.organization_id == previous.organization_id == source.organization_id
        and shift.courier_id == current.created_by_id == source.created_by_id
        and current.sequence == previous.sequence + 1
        and current.started_at_device == previous.ended_at_device == source.device_time
        and current.motorcycle.code == payload["to_motorcycle_code"]
        and previous.motorcycle.code == payload["from_motorcycle_code"]
        and current.start_km == payload["to_odometer_km"]
        and previous.end_km == payload["from_odometer_km"]
        and current.reason_code == payload["reason_code"]
        and current.note == payload.get("note", "")
        and shift.motorcycle_id == latest
        and _matches_checks(current, source, payload["to_checks"])
    )


def _matches_checks(
    current: ShiftMotorcycleUse, source: FieldEvent, checks: list[dict[str, Any]]
) -> bool:
    expected = sorted((line["item"], line["result"], line.get("note", "")) for line in checks)
    actual = sorted(current.checks.values_list("item__code", "result", "note"))
    blocks = MotorcycleBlockEvent.objects.filter(field_event=source)
    severe = any(line["result"] == "severe" for line in checks)
    expected_blocks = blocks.filter(
        motorcycle_id=current.motorcycle_id, action="block", blocked_reason="severe_check"
    ).count()
    return actual == expected and (
        blocks.count() == expected_blocks == 1 if severe else not blocks.exists()
    )
