"""Read readiness observationally; append one epoch closure under the shared arbiter."""

from dataclasses import dataclass
from typing import Any
from uuid import UUID

from django.utils import timezone

from accounts.models import User
from core.void_reason import validate_void_reason
from field_sync.services import FanoutScope, fanout_courier_changes
from geography.decisions.exceptions import GeographyDecisionConflictError
from geography.decisions.models import QuadrantClosure, QuadrantClosureVoid
from geography.decisions.readiness import closure_blockers
from geography.decisions.retirements import closure_physical
from geography.decisions.scope import quadrant_for, require_contexts
from geography.decisions.services import current_epoch
from geography.decisions.transactions import WriteScope, geography_transaction
from geography.models import Quadrant, QuadrantVersion
from geography.permissions import QUADRANT_CLOSE
from geography.services import emit_geography_reference
from uploads.access import UploadActor


def readiness(actor: UploadActor, quadrant: Quadrant) -> dict[str, Any]:
    return _readiness(actor, quadrant)[0]


def _readiness(
    actor: UploadActor, quadrant: Quadrant
) -> tuple[dict[str, Any], list[dict[str, str]]]:
    require_contexts(actor, QUADRANT_CLOSE, (quadrant,))
    epoch = current_epoch(quadrant)
    closure = QuadrantClosure.live().filter(quadrant_version=epoch).first()
    active, proof = closure_physical(quadrant)
    blockers = closure_blockers(actor, quadrant, active)
    return {
        "quadrant_id": quadrant.pk,
        "quadrant_version_id": epoch.pk,
        "revision": epoch.revision,
        "is_closed": closure is not None,
        "can_close": closure is None and not blockers,
        "blockers": blockers,
        "closure": closure,
    }, proof


def close_quadrant(actor: UploadActor, identifier: UUID, expected_revision: int) -> QuadrantClosure:
    quadrant = quadrant_for(actor, identifier, QUADRANT_CLOSE)
    with (
        geography_transaction(actor, WriteScope(QUADRANT_CLOSE, (quadrant,), publish=True)),
        fanout_courier_changes(
            FanoutScope(actor.organization, quadrant.center_id, quadrant.pk)
        ) as emit,
    ):
        quadrant = Quadrant.objects.select_for_update(nowait=True, no_key=True).get(pk=quadrant.pk)
        state, proof = _readiness(actor, quadrant)
        if (
            isinstance(expected_revision, bool)
            or state["revision"] != expected_revision
            or not state["can_close"]
        ):
            raise GeographyDecisionConflictError(
                state["blockers"]
                or [
                    {
                        "reason": "quadrant_revision_conflict",
                        "permission": QUADRANT_CLOSE,
                        "link": "",
                    }
                ]
            )
        closure = QuadrantClosure.objects.create(
            organization=actor.organization,
            created_by=actor.user,
            quadrant_version_id=state["quadrant_version_id"],
            closed_at=timezone.now(),
            readiness_snapshot={
                "version": 1,
                "revision": state["revision"],
                "blockers": [],
                "retirements": proof,
            },
        )
        emit_geography_reference(closure.quadrant_version, emit)
        return closure


@dataclass(frozen=True)
class ReopenRequest:
    expected_revision: int
    reason: str


def reopen_quadrant(
    actor: UploadActor, identifier: UUID, request: ReopenRequest
) -> QuadrantClosureVoid:
    """Void the live closure of the current epoch with its author and reason (ADR 295).

    Reopening is only ever this explicit action: publishing a version or a point never does it.
    """
    reason = validate_void_reason(request.reason, "reason")
    quadrant = quadrant_for(actor, identifier, QUADRANT_CLOSE)
    with (
        geography_transaction(actor, WriteScope(QUADRANT_CLOSE, (quadrant,), publish=True)),
        fanout_courier_changes(
            FanoutScope(actor.organization, quadrant.center_id, quadrant.pk)
        ) as emit,
    ):
        quadrant = Quadrant.objects.select_for_update(nowait=True, no_key=True).get(pk=quadrant.pk)
        epoch = current_epoch(quadrant)
        closure = QuadrantClosure.live().filter(quadrant_version=epoch).first()
        if closure is None or epoch.revision != request.expected_revision:
            code = "quadrant_not_closed" if closure is None else "quadrant_revision_conflict"
            raise GeographyDecisionConflictError(
                [{"reason": code, "permission": QUADRANT_CLOSE, "link": ""}]
            )
        reopening = QuadrantClosureVoid.objects.create(
            organization=actor.organization, created_by=actor.user, closure=closure, reason=reason
        )
        emit_geography_reference(epoch, emit)
        return reopening


def inherit_closure(
    version: QuadrantVersion, previous: QuadrantVersion | None, author: User
) -> None:
    """A new version of a closed quadrant stays closed: it carries the closure forward.

    Called by the publishing service under the quadrant lock, before the version is emitted to
    the phones. Refuses (409) if a trap is still active, which a valid closure never allowed.
    """
    closure = (
        None
        if previous is None
        else QuadrantClosure.live().filter(quadrant_version=previous).first()
    )
    if closure is None:
        return
    active, proof = closure_physical(version.quadrant)
    if active:
        raise GeographyDecisionConflictError(
            [{"reason": "quadrant_closed", "permission": QUADRANT_CLOSE, "link": ""}]
        )
    QuadrantClosure.objects.create(
        organization=version.organization,
        created_by=author,
        quadrant_version=version,
        closed_at=timezone.now(),
        readiness_snapshot={
            "version": 1,
            "revision": version.revision,
            "blockers": [],
            "retirements": proof,
            "inherited_from": str(closure.pk),
        },
    )
