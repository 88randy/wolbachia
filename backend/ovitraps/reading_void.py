"""A supervisor voids an accepted reading from the web (#431, G-PILOT-5).

The phone keeps its own author-only `record.void` (ADR row 65); this is a separate supervisor
action on the same lifecycle: the reading's source event gets its void fields set, an
`OvitrapVoid` records the correction (no void event: it was not sent by a phone) and the same
tombstone and task-completion changes are fanned out, so the author's phone sees the void on its
next sync. Nothing is deleted.
"""

from http import HTTPStatus
from typing import Any

from django.db import transaction

from core.exceptions import AlreadyVoidedError, DomainError
from core.services import void_locked_record
from core.void_reason import resolve_void_reason
from field_sync.models import FieldEvent
from field_sync.services import fanout_courier_changes
from organizations.models import Organization
from ovitraps import codes
from ovitraps.models import OvitrapReading, OvitrapVoid
from ovitraps.selectors import projected_ovitraps
from ovitraps.services import emit_ovitrap, point_fanout_scope
from scheduling.courier_feed import emit_task_completion
from uploads.access import UploadActor


class ReadingVoidBlockedError(DomainError):
    """`409`: a laboratory fact still depends on this reading, so it cannot be voided yet."""

    code = codes.VOID_BLOCKED
    status_code = HTTPStatus.CONFLICT
    default_detail = "A dependent record blocks this void."

    def __init__(self, blocked_by: list[dict[str, Any]]) -> None:
        super().__init__()
        self.blocked_by = blocked_by


def void_reading(
    actor: UploadActor, reading: OvitrapReading, values: dict[str, Any]
) -> OvitrapVoid:
    """Void `reading` (already proven in the actor's `reading.void` scope) with a reason code."""
    from lab.dependencies import check_source_void_completion, source_lab_blockers

    choice = resolve_void_reason(actor.organization.pk, values["reason"], values["reason_code"])
    with transaction.atomic():
        # Same arbiter as the phone's void and the capture handlers.
        Organization.objects.select_for_update(no_key=True).get(pk=actor.organization.pk)
        target = FieldEvent.objects.select_for_update(no_key=True).get(
            organization=actor.organization, pk=reading.event_id
        )
        if target.voided_at is not None:
            raise AlreadyVoidedError
        if blockers := source_lab_blockers(target):
            raise ReadingVoidBlockedError(blockers)
        if not check_source_void_completion(target.pk):
            raise ReadingVoidBlockedError(
                [{"reason": "lab_result_active", "unblocked_by_role": "supervisor", "link": ""}]
            )
        void_locked_record(target, actor.user, choice)
        point = reading.ovitrap.sampling_point
        with fanout_courier_changes(point_fanout_scope(point)) as emit:
            record = OvitrapVoid.objects.create(
                organization=actor.organization,
                created_by=actor.user,
                event=None,
                target_event=target,
                reason=choice.reason,
                reason_code=choice.code,
            )
            emit_ovitrap(projected_ovitraps(actor.organization).get(pk=reading.ovitrap_id), emit)
            emit_task_completion(point, target, emit)
    return record
