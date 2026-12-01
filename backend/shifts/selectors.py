from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID

from django.db.models import Max, QuerySet

from field_sync.envelope import BatchContext
from organizations.models import Organization
from shifts.extensions import ODOMETER_READERS
from shifts.models import Motorcycle, Shift, ShiftMotorcycleUse, ShiftStatus


def _motorcycle_uses(shift: Shift) -> list[ShiftMotorcycleUse]:
    uses = shift.motorcycle_uses.all()
    if "motorcycle_uses" not in getattr(shift, "_prefetched_objects_cache", {}):
        uses = uses.select_related("motorcycle")
    return list(uses)


def motorcycle_use_at(
    shift: Shift, device_time: datetime, *, is_closing: bool = False
) -> ShiftMotorcycleUse | None:
    """Resolve capture identity; changes use [start, end), final closure includes its instant.

    A single-use shift keeps its established attribution despite an inaccurate device clock.
    A close retains the final use from its start, even after a recovery ended that use.
    """
    uses = _motorcycle_uses(shift)
    if len(uses) == 1:
        return uses[0]
    if is_closing and uses and device_time >= uses[-1].started_at_device:
        return uses[-1]
    return max(
        (
            use
            for use in uses
            if use.started_at_device <= device_time
            and (
                use.ended_at_device is None
                or device_time < use.ended_at_device
                or (
                    device_time == use.ended_at_device == shift.closed_at_device
                    and use.ended_event_id == shift.closed_event_id
                )
            )
        ),
        key=lambda use: use.sequence,
        default=None,
    )


def shift_motorcycles(shift: Shift) -> list[Motorcycle]:
    """Every historical motorcycle plus the compatibility reference, in global lock order."""
    motorcycles = {use.motorcycle_id: use.motorcycle for use in _motorcycle_uses(shift)}
    if shift.motorcycle_id not in motorcycles:
        motorcycles[shift.motorcycle_id] = shift.motorcycle
    return [motorcycles[identifier] for identifier in sorted(motorcycles)]


def shift_motorcycle_use_ids(shift: Shift) -> list[UUID]:
    """Read fresh use identities before preparing motorcycles and after retaining Shift."""
    return list(shift.motorcycle_uses.order_by("sequence", "pk").values_list("pk", flat=True))


def open_shift_snapshot(batch: BatchContext) -> dict[str, Any] | None:
    """Read only this courier's open shift while sync/bootstrap holds its courier lock."""
    current_use = (
        ShiftMotorcycleUse.objects.for_org(batch.organization)
        .filter(
            shift__courier=batch.user,
            shift__status=ShiftStatus.OPEN,
            ended_at_device__isnull=True,
        )
        .select_related("shift", "motorcycle")
        .first()
    )
    if current_use is None:
        return None
    shift = current_use.shift
    return {
        "shift_id": str(shift.pk),
        "code": shift.code,
        "motorcycle_code": current_use.motorcycle.code,
        "opened_at_device": shift.opened_at_device.isoformat(),
        "current_start_km": current_use.start_km,
    }


@dataclass(frozen=True)
class ShiftFilters:
    """Filters of `GET /shifts/`. `opened_from` is inclusive and `opened_before` exclusive, both
    compared with the phone's `opened_at_device`."""

    status: str | None = None
    courier: UUID | None = None
    opened_from: datetime | None = None
    opened_before: datetime | None = None


def list_shifts(scoped: QuerySet[Any], filters: ShiftFilters) -> QuerySet[Shift]:
    """Newest first, with checklist and motorcycle loaded, narrowed by `filters` (reads).

    `scoped` must already be limited to one organization.
    """
    shifts = scoped.select_related("motorcycle").prefetch_related("checks__item")
    if filters.status is not None:
        shifts = shifts.filter(status=filters.status)
    if filters.courier is not None:
        shifts = shifts.filter(courier_id=filters.courier)
    if filters.opened_from is not None:
        shifts = shifts.filter(opened_at_device__gte=filters.opened_from)
    if filters.opened_before is not None:
        shifts = shifts.filter(opened_at_device__lt=filters.opened_before)
    return shifts.order_by("-opened_at_device", "-id")


def highest_recorded_km(motorcycle: Motorcycle) -> int | None:
    """The highest odometer reading from any use or registered fleet reader, or `None`.

    An odometer only goes up, so the maximum is the reference. It needs no ordering of shifts:
    the events of one batch share one receipt time and the phone's clock cannot be trusted.
    """
    readings = ShiftMotorcycleUse.objects.filter(motorcycle=motorcycle).aggregate(
        highest_start=Max("start_km"), highest_end=Max("end_km")
    )
    values = [value for value in readings.values() if value is not None]
    values.extend(value for reader in ODOMETER_READERS if (value := reader(motorcycle)) is not None)
    return max(values) if values else None


def list_snapshot_motorcycles(organization: Organization) -> list[dict[str, Any]]:
    """Live fleet, including blocked motorcycles and their reason, in stable code order."""
    return [
        {
            "id": str(motorcycle.pk),
            "code": motorcycle.code,
            "plate": motorcycle.plate,
            "is_blocked": motorcycle.is_blocked,
            "blocked_reason": motorcycle.blocked_reason,
        }
        for motorcycle in Motorcycle.objects.for_org(organization)
        .not_voided()
        .order_by("code", "id")
    ]
