"""Atomic motorcycle-use transitions under courier -> sorted motorcycles -> Shift locks."""

from typing import Any

from catalogs.models import CatalogItem
from field_sync.codes import INVALID_PAYLOAD
from field_sync.exceptions import EventNeedsReview, EventRejected, SyncInProgressError
from field_sync.registry import EventContext
from shifts.codes import (
    MOTORCYCLE_CHANGE_REASON_CATALOG_SLUG,
    MOTORCYCLE_UNKNOWN,
    ODOMETER_DECREASED,
    SEVERE_CHECK,
    SHIFT_NOT_OPEN,
)
from shifts.models import (
    CheckResult,
    Motorcycle,
    MotorcycleCheck,
    Shift,
    ShiftMotorcycleUse,
    ShiftStatus,
)
from shifts.selectors import highest_recorded_km, shift_motorcycle_use_ids, shift_motorcycles
from shifts.services import (
    _block_motorcycle,
    _ensure_center_is_active,
    _ensure_motorcycle_is_usable,
    _ensure_odometer_in_range,
    _has_motorcycle_scope,
    _require_shift_id,
    _resolve_check_items,
)


def lock_change_boundary(ctx: EventContext, data: dict[str, Any]) -> tuple[Shift, Motorcycle]:
    """Retain the complete history and replacement before Shift; recheck fresh use identity."""
    shift = (
        Shift.objects.for_org(ctx.organization)
        .filter(pk=_require_shift_id(ctx), courier=ctx.user)
        .first()
    )
    if shift is None:
        raise EventRejected(SHIFT_NOT_OPEN)
    use_ids = shift_motorcycle_use_ids(shift)
    codes = {data["from_motorcycle_code"], data["to_motorcycle_code"]}
    supplied = list(
        Motorcycle.objects.for_org(ctx.organization).not_voided().filter(code__in=codes)
    )
    if len(supplied) != len(codes) or not all(_has_motorcycle_scope(ctx, row) for row in supplied):
        raise EventRejected(MOTORCYCLE_UNKNOWN)
    candidates = {row.pk: row for row in [*shift_motorcycles(shift), *supplied]}
    if not all(_has_motorcycle_scope(ctx, row) for row in candidates.values()):
        raise EventRejected(MOTORCYCLE_UNKNOWN)
    motorcycles = list(
        Motorcycle.objects.for_org(ctx.organization)
        .filter(pk__in=candidates)
        .order_by("pk")
        .select_for_update(nowait=True)
    )
    if not all(_has_motorcycle_scope(ctx, row) for row in motorcycles):
        raise EventRejected(MOTORCYCLE_UNKNOWN)
    locked = Shift.objects.select_for_update(nowait=True).get(pk=shift.pk)
    if locked.motorcycle_id != shift.motorcycle_id or shift_motorcycle_use_ids(locked) != use_ids:
        raise SyncInProgressError
    target = next(row for row in motorcycles if row.code == data["to_motorcycle_code"])
    if target.voided_at is not None:
        raise EventRejected(MOTORCYCLE_UNKNOWN)
    return locked, target


def change_motorcycle(ctx: EventContext, data: dict[str, Any]) -> None:
    """End one use, start its successor and update the current pointer in the event savepoint."""
    shift, target = lock_change_boundary(ctx, data)
    if shift.status != ShiftStatus.OPEN:
        raise EventRejected(SHIFT_NOT_OPEN)
    current = shift.motorcycle_uses.select_related("motorcycle").get(ended_event__isnull=True)
    _validate_boundary(ctx, data, current)
    items = _resolve_check_items(ctx.organization, data["to_checks"], field="to_checks")
    _ensure_motorcycle_is_usable(target, ctx.envelope.id)
    _ensure_center_is_active(target)
    previous = {
        "from_odometer_km": highest_recorded_km(current.motorcycle),
        "to_odometer_km": highest_recorded_km(target),
    }
    successor = _insert_successor(ctx, data, (current, target))
    _insert_checks(successor, data["to_checks"], items)
    shift.motorcycle = target
    shift.save(update_fields=["motorcycle"])
    if any(line["result"] == CheckResult.SEVERE for line in data["to_checks"]):
        _block_motorcycle(target, ctx)
        raise EventNeedsReview(SEVERE_CHECK, {"motorcycle_code": target.code})
    for field, highest in previous.items():
        if highest is not None and data[field] < highest:
            raise EventNeedsReview(
                ODOMETER_DECREASED,
                {"previous_km": highest, "odometer_km": data[field], "field": field},
            )


def _validate_boundary(
    ctx: EventContext, data: dict[str, Any], current: ShiftMotorcycleUse
) -> None:
    if data["from_motorcycle_code"] == data["to_motorcycle_code"]:
        raise EventRejected(
            INVALID_PAYLOAD, {"fields": {"to_motorcycle_code": ["same_motorcycle"]}}
        )
    if current.motorcycle.code != data["from_motorcycle_code"]:
        raise EventRejected(INVALID_PAYLOAD, {"fields": {"from_motorcycle_code": ["invalid"]}})
    if ctx.envelope.device_time < current.started_at_device:
        raise EventRejected(INVALID_PAYLOAD, {"fields": {"device_time": ["invalid"]}})
    _ensure_odometer_in_range(data["from_odometer_km"])
    _ensure_odometer_in_range(data["to_odometer_km"])
    reason = CatalogItem.objects.filter(
        organization=ctx.organization,
        catalog__slug=MOTORCYCLE_CHANGE_REASON_CATALOG_SLUG,
        code=data["reason_code"],
        is_active=True,
    ).first()
    if reason is None:
        raise EventRejected(INVALID_PAYLOAD, {"fields": {"reason_code": ["invalid"]}})
    if (reason.code == "other" or reason.is_other) and not data["note"]:
        raise EventRejected(INVALID_PAYLOAD, {"fields": {"note": ["required"]}})


def _insert_successor(
    ctx: EventContext, data: dict[str, Any], boundary: tuple[ShiftMotorcycleUse, Motorcycle]
) -> ShiftMotorcycleUse:
    current, target = boundary
    current.ended_event_id = ctx.envelope.id
    current.ended_at_device = ctx.envelope.device_time
    current.end_km = data["from_odometer_km"]
    current.save(update_fields=["ended_event", "ended_at_device", "end_km"])
    return ShiftMotorcycleUse.objects.create(
        organization=ctx.organization,
        created_by=ctx.user,
        shift=current.shift,
        motorcycle=target,
        sequence=current.sequence + 1,
        started_event_id=ctx.envelope.id,
        started_at_device=ctx.envelope.device_time,
        start_km=data["to_odometer_km"],
        reason_code=data["reason_code"],
        note=data["note"],
    )


def _insert_checks(
    use: ShiftMotorcycleUse, checks: list[dict[str, Any]], items: dict[str, CatalogItem]
) -> None:
    MotorcycleCheck.objects.bulk_create(
        [
            MotorcycleCheck(
                organization_id=use.organization_id,
                created_by_id=use.created_by_id,
                shift=use.shift,
                use=use,
                item=items[line["item"]],
                result=line["result"],
                note=line["note"],
            )
            for line in checks
        ]
    )
