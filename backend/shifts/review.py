"""Shift-owned preparation, exact legacy inspection and supported reviewed execution."""

from typing import Any

from field_sync.exceptions import EventNeedsReview, EventRejected, SyncInProgressError
from field_sync.models import FieldEvent
from field_sync.registry import EventContext
from reviews.contracts import ReviewAdapter
from reviews.inspection import ExistingEffect, inspect_shift
from shifts.codes import MOTORCYCLE_UNKNOWN, SHIFT_NOT_OPEN
from shifts.models import Motorcycle, Shift, ShiftStatus
from shifts.selectors import shift_motorcycle_use_ids, shift_motorcycles


class ShiftReviewAdapter(ReviewAdapter):
    reviewable_codes = frozenset(
        {
            "clock_skew",
            "final_upload_after_revoke",
            "severe_check",
            "odometer_decreased",
            "causal_parent_pending",
        }
    )

    def prepare_boundary(self, ctx: EventContext, data: dict[str, Any]) -> None:
        boundaries = {
            "shift.open": self._prepare_open,
            "shift.close": self._prepare_close,
            "shift.motorcycle_change": self._prepare_change,
        }
        boundary = boundaries.get(ctx.envelope.type)
        if boundary is None:
            raise ValueError(f"Unsupported shift review event type: {ctx.envelope.type}")
        boundary(ctx, data)

    def _prepare_change(self, ctx: EventContext, data: dict[str, Any]) -> None:
        from shifts.motorcycle_change import lock_change_boundary

        lock_change_boundary(ctx, data)

    def _prepare_open(self, ctx: EventContext, data: dict[str, Any]) -> None:
        from shifts.services import (
            _ensure_odometer_in_range,
            _lock_motorcycle,
            _require_shift_id,
        )

        _require_shift_id(ctx)
        _lock_motorcycle(ctx, data["motorcycle_code"])
        _ensure_odometer_in_range(data["odometer_km"])

    def _prepare_close(self, ctx: EventContext, data: dict[str, Any]) -> None:
        from shifts.services import (
            _ensure_odometer_in_range,
            _has_motorcycle_scope,
            _require_shift_id,
        )

        _require_shift_id(ctx)
        if ctx.envelope.shift_id is None:
            raise EventRejected(SHIFT_NOT_OPEN)
        candidate = (
            Shift.objects.filter(
                organization=ctx.organization, pk=ctx.envelope.shift_id, courier=ctx.user
            )
            .select_related("motorcycle")
            .first()
        )
        if candidate is None:
            raise EventRejected(SHIFT_NOT_OPEN)
        use_ids = shift_motorcycle_use_ids(candidate)
        candidates = shift_motorcycles(candidate)
        if not _has_motorcycle_scope(ctx, candidate.motorcycle):
            raise EventRejected(MOTORCYCLE_UNKNOWN)
        identifiers = {row.pk for row in candidates}
        motorcycles = list(
            Motorcycle.objects.filter(organization=ctx.organization, pk__in=identifiers)
            .order_by("pk")
            .select_for_update(nowait=True)
        )
        current = next(row for row in motorcycles if row.pk == candidate.motorcycle_id)
        if not _has_motorcycle_scope(ctx, current):
            raise EventRejected(MOTORCYCLE_UNKNOWN)
        locked = Shift.objects.select_for_update(nowait=True).get(pk=candidate.pk)
        if locked.courier_id != ctx.user.pk or locked.motorcycle_id != candidate.motorcycle_id:
            raise EventRejected(SHIFT_NOT_OPEN)
        if shift_motorcycle_use_ids(locked) != use_ids:
            raise SyncInProgressError
        _ensure_odometer_in_range(data["odometer_km"])

    def inspect_existing(self, source: FieldEvent, ctx: EventContext) -> ExistingEffect:
        existing = inspect_shift(source, ctx.envelope)
        if (
            source.type in {"shift.close", "shift.motorcycle_change"}
            and existing.state == "none"
            and Shift.objects.for_org(ctx.organization)
            .filter(pk=ctx.envelope.shift_id, courier=ctx.user, status=ShiftStatus.CLOSED)
            .exclude(closed_event=source)
            .exists()
        ):
            return ExistingEffect(blockers=(SHIFT_NOT_OPEN,))
        return existing

    def execute_review(self, ctx: EventContext, data: dict[str, Any]) -> dict[str, Any]:
        from shifts.motorcycle_change import change_motorcycle
        from shifts.services import close_shift, open_shift

        apply = {
            "shift.open": open_shift,
            "shift.close": close_shift,
            "shift.motorcycle_change": change_motorcycle,
        }.get(ctx.envelope.type)
        if apply is None:
            raise ValueError(f"Unsupported shift review event type: {ctx.envelope.type}")
        try:
            apply(ctx, data)
        except EventNeedsReview as observation:
            if not ctx.acknowledges(observation.code):
                raise
        return inspect_shift(
            FieldEvent.objects.get(pk=ctx.envelope.id), ctx.envelope
        ).materialization
