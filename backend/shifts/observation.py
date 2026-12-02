"""`shift.observation_reply`: the courier answers a supervisor's observation of a closed shift.

The reply is an observation, not an operational effect: like `track.segment` it is not a work
source of the shift (`shifts.validation.shift_sources` excludes it) and has no review adapter.
It is accepted only for the sender's own shift and only while the decision it names is the
shift's latest one and an `observe`.
"""

from typing import Any

from django.db.models import Max

from field_sync.codes import INVALID_PAYLOAD
from field_sync.exceptions import EventRejected
from field_sync.registry import EventContext
from reviews.models import ShiftDecision, ShiftObservationReply
from shifts.codes import OBSERVATION_SUPERSEDED, SHIFT_NOT_OBSERVED
from shifts.models import Shift


def apply_observation_reply(ctx: EventContext, data: dict[str, Any]) -> None:
    """Writes one `ShiftObservationReply` and notifies the observing supervisor.

    Rejected: `shift_not_observed` (shift missing, foreign, or the decision is not an observation
    of it), `observation_superseded` (a later decision exists), `invalid_payload` (no shift id).
    """
    shift_id = ctx.envelope.shift_id
    if shift_id is None:
        raise EventRejected(INVALID_PAYLOAD, {"fields": {"shift_id": ["required"]}})
    params = {"shift_id": str(shift_id), "decision_id": str(data["decision_id"])}
    # The lock orders this reply against `decide_shift`, which locks the same row.
    shift = (
        Shift.objects.for_org(ctx.organization)
        .select_for_update(of=("self",))
        .select_related("motorcycle")
        .filter(pk=shift_id, courier=ctx.user)
        .first()
    )
    decision = (
        None
        if shift is None
        else ShiftDecision.objects.filter(
            organization=ctx.organization, shift=shift, pk=data["decision_id"], kind="observe"
        ).first()
    )
    if shift is None or decision is None:
        raise EventRejected(SHIFT_NOT_OBSERVED, params)
    if decision.revision != shift.decisions.aggregate(latest=Max("revision"))["latest"]:
        raise EventRejected(OBSERVATION_SUPERSEDED, params)
    reply = ShiftObservationReply.objects.create(
        organization=ctx.organization,
        created_by=ctx.user,
        shift=shift,
        decision=decision,
        event_id=ctx.envelope.id,
        note=data["note"],
        evidence_ids=[str(identifier) for identifier in data["evidence_ids"]],
        device_time=ctx.envelope.device_time,
        server_received_at=ctx.server_received_at,
    )
    from notifications.operations import notify_reply_received

    notify_reply_received(reply)
