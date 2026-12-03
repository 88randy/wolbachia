"""Reviewed `track.segment`: the observation is stored on acceptance, never re-authorized."""

from typing import Any

from field_sync.models import FieldEvent
from field_sync.registry import EventContext
from reviews.contracts import ReviewAdapter
from reviews.inspection import ExistingEffect
from shifts.models import Shift
from tracks.models import TrackSegment


class TrackReviewAdapter(ReviewAdapter):
    reviewable_codes = frozenset(
        {"clock_skew", "final_upload_after_revoke", "causal_parent_pending"}
    )

    def prepare_boundary(self, ctx: EventContext, data: dict[str, Any]) -> dict[str, Any]:
        if ctx.envelope.shift_id is None:
            return {}
        list(
            Shift.objects.filter(
                organization=ctx.organization, pk=ctx.envelope.shift_id, courier=ctx.user
            ).select_for_update(nowait=True)
        )
        return {}

    def inspect_existing(self, source: FieldEvent, ctx: EventContext) -> ExistingEffect:
        row = TrackSegment.objects.filter(
            organization=source.organization, field_event=source
        ).first()
        if row is None:
            return ExistingEffect()
        valid = row.created_by_id == source.created_by_id and row.shift_id == source.shift_id
        return ExistingEffect(
            "complete_owned" if valid else "partial",
            {"track_segment_id": str(row.pk)},
            () if valid else ("legacy_materialization_inconsistent",),
        )

    def execute_review(self, ctx: EventContext, data: dict[str, Any]) -> dict[str, Any]:
        from tracks.handlers import apply_track_segment

        segment = apply_track_segment(ctx, data)
        # A segment trimmed to nothing is still a complete, accepted outcome without a row.
        return {"track_segment_id": None if segment is None else str(segment.pk)}
