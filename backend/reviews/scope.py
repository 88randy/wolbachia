"""Actual subject vectors; unresolved audit requires two explicit all bounds in one grant."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any
from uuid import UUID

from django.core.exceptions import ValidationError
from django.http import Http404

from field_sync.envelope import EventEnvelope
from field_sync.models import FieldEvent
from organizations.models import Organization
from organizations.scope import EffectiveScope

if TYPE_CHECKING:
    from geography.models import ReleasePoint, SamplingPoint
    from inventory.models import Lot
    from releases.models import Permit, ReleaseDevice


@dataclass(frozen=True)
class SubjectFacts:
    resolved: bool = False
    contexts: tuple[dict[str, str | None], ...] = ()
    resource_kind: str = ""
    resource_id: UUID | None = None
    facts: dict[str, Any] = field(default_factory=dict)


def vector_allows(  # noqa: PLR0913 -- permission with the complete resolved subject vector
    scope: EffectiveScope, permission: str, contexts: list | tuple, resolved: bool = True
) -> bool:
    return (
        resolved
        and bool(contexts)
        and all(_allows_context(scope, permission, context) for context in contexts)
    )


def subject_allows(scope: EffectiveScope, permission: str, subjects: SubjectFacts) -> bool:
    """Transfer policy owns its stronger one-binding vector; old owner semantics remain exact."""
    if subjects.resource_kind in {"transfer", "supply_assignment"}:
        from inventory.transfers.scope import allows_transfer_vector

        return subjects.resolved and allows_transfer_vector(scope, permission, subjects.contexts)
    return vector_allows(scope, permission, subjects.contexts, subjects.resolved)


def _allows_context(scope: EffectiveScope, permission: str, context: dict[str, Any]) -> bool:
    center, quadrant = context["center_id"], context["quadrant_id"]
    if center is None:
        return quadrant is None and any(
            permission in codes and grant["centers"]["mode"] == "all"
            for codes, grant in scope.grants
        )
    return scope.allows(permission, center, quadrant)


def unresolved_scope_allows(scope: EffectiveScope, permission: str) -> bool:
    return any(
        permission in codes
        and grant["centers"]["mode"] == "all"
        and grant["quadrants"]["mode"] == "all"
        for codes, grant in scope.grants
    )


def _payload(organization: Organization, envelope: EventEnvelope) -> dict[str, Any] | None:
    from field_sync.registry import OrgScopedRequest, get_handler

    handler = get_handler(envelope.type, envelope.schema_version)
    if handler is None:
        return None
    serializer = handler.payload_serializer(
        data=envelope.payload,
        context={"request": OrgScopedRequest(organization), "organization": organization},
    )
    return dict(serializer.validated_data) if serializer.is_valid() else None


def subject_facts(organization: Organization, envelope: EventEnvelope) -> SubjectFacts:
    data = _payload(organization, envelope)
    if data is None:
        return SubjectFacts()
    try:
        selectors = {
            "release.record": release_subjects,
            "community.activity": _community_subject,
            "sample.collect": sample_subjects,
            "shift.motorcycle_change": _motorcycle_change_subject,
            "incident.comment": _comment_subject,
        }
        if selector := selectors.get(envelope.type):
            return selector(organization, data)
        if envelope.type in {"supplies.receive", "supplies.reconcile"}:
            return _supply_subject(organization, envelope, data)
        if envelope.type in {"transfer.dispatch", "transfer.receive"}:
            from inventory.transfers.models import Transfer
            from inventory.transfers.scope import transfer_contexts

            transfer = (
                Transfer.objects.filter(organization=organization, pk=data["transfer_id"])
                .select_related("origin", "destination")
                .first()
            )
            return (
                SubjectFacts()
                if transfer is None
                else SubjectFacts(
                    True,
                    transfer_contexts(transfer),
                    "transfer",
                    transfer.pk,
                    {"transfer_action": envelope.type},
                )
            )
        if envelope.type.startswith("ovitrap."):
            return _point_subject(organization, data)
        if envelope.type == "record.void":
            return _void_subject(organization, envelope)
        if envelope.type in {"incident.report", "emergency.accident"}:
            return _incident_subject(organization, envelope)
        if envelope.type in {
            "shift.open",
            "shift.close",
            "fuel.load",
            "track.segment",
            "shift.observation_reply",
        }:
            return _motorcycle_subject(organization, envelope, data)
    except (Http404, ValidationError, ValueError, TypeError):
        return SubjectFacts()
    return SubjectFacts()


def subject_facts_many(
    organization: Organization, envelopes: list[EventEnvelope]
) -> dict[UUID, SubjectFacts]:
    """Resolve current subjects in request-local batches without changing write preflights."""
    from reviews.subject_batches import resolve_many

    return resolve_many(organization, envelopes)


def _community_subject(organization: Organization, values: dict[str, Any]) -> SubjectFacts:
    from community.permissions import block_context
    from geography.models import Block

    block = (
        Block.objects.filter(organization=organization, pk=values["zone_id"])
        .select_related("quadrant")
        .first()
    )
    return (
        SubjectFacts()
        if block is None
        else SubjectFacts(True, (block_context(block),), "block", block.pk)
    )


def sample_subjects(organization: Organization, values: dict[str, Any]) -> SubjectFacts:
    from lab.samples.services import resolve_source

    source = resolve_source(organization, values["source_ref"])
    return SubjectFacts(
        True,
        (
            {
                "center_id": str(source.center_id),
                "quadrant_id": str(source.quadrant_id) if source.quadrant_id else None,
            },
        ),
        "wolbachia_sample",
        values["sample_id"],
    )


def release_subjects(organization: Organization, values: dict[str, Any]) -> SubjectFacts:
    """Resolve the real release vector; a declared UUID never establishes ownership."""
    from inventory.models import Lot
    from releases.models import Permit, ReleaseDevice
    from scheduling.models import ScheduledTask

    permit = Permit.objects.filter(organization=organization, pk=values["permit_id"]).first()
    device = ReleaseDevice.objects.filter(
        organization=organization, pk=values["release_device_id"], source_lot_id=values["lot_id"]
    ).first()
    lot = Lot.objects.filter(organization=organization, pk=values["lot_id"]).first()
    task = (
        ScheduledTask.objects.filter(organization=organization, pk=values["schedule_task_id"])
        .select_related("point__block__quadrant", "release_point__quadrant")
        .first()
    )
    return _release_subject_facts((permit, device, lot, None if task is None else task.place))


def _release_subjects_many(
    organization: Organization, releases: dict[UUID, dict[str, Any]]
) -> dict[UUID, SubjectFacts]:
    from inventory.models import Lot
    from releases.models import Permit, ReleaseDevice
    from scheduling.models import ScheduledTask

    permits = Permit.objects.filter(organization=organization).in_bulk(
        {values["permit_id"] for values in releases.values()}
    )
    devices = ReleaseDevice.objects.filter(organization=organization).in_bulk(
        {values["release_device_id"] for values in releases.values()}
    )
    lots = Lot.objects.filter(organization=organization).in_bulk(
        {values["lot_id"] for values in releases.values()}
    )
    tasks = (
        ScheduledTask.objects.filter(organization=organization)
        .select_related("point__block__quadrant", "release_point__quadrant")
        .in_bulk({values["schedule_task_id"] for values in releases.values()})
    )
    facts = {}
    for identifier, values in releases.items():
        device = devices.get(values["release_device_id"])
        task = tasks.get(values["schedule_task_id"])
        facts[identifier] = _release_subject_facts(
            (
                permits.get(values["permit_id"]),
                device if device is not None and device.source_lot_id == values["lot_id"] else None,
                lots.get(values["lot_id"]),
                None if task is None else task.place,
            )
        )
    return facts


def _release_subject_facts(
    rows: tuple[
        Permit | None, ReleaseDevice | None, Lot | None, SamplingPoint | ReleasePoint | None
    ],
) -> SubjectFacts:
    permit, device, lot, point = rows
    if permit is None or device is None or lot is None or point is None:
        return SubjectFacts()
    contexts = tuple(
        {
            "center_id": str(row.center_id),
            "quadrant_id": None if row.quadrant_id is None else str(row.quadrant_id),
        }
        for row in (permit, device, lot, point)
    )
    return SubjectFacts(True, contexts, "release", permit.pk)


def _supply_subject(
    organization: Organization, envelope: EventEnvelope, data: dict[str, Any]
) -> SubjectFacts:
    from inventory.allocations.models import SupplyAssignment
    from inventory.allocations.scope import assignment_contexts, location_context
    from inventory.models import Location

    assignment = (
        SupplyAssignment.objects.filter(organization=organization, pk=data["assignment_id"])
        .select_related("origin")
        .first()
    )
    if assignment is None:
        return SubjectFacts()
    contexts = assignment_contexts(assignment)
    for row in data.get("returned", []):
        location = Location.objects.filter(
            organization=organization, pk=row["destination_id"]
        ).first()
        if location is None:
            return SubjectFacts()
        contexts.append(location_context(location))
    for row in data.get("used", []):
        if row.get("work_kind") == "field_event":
            point = _supply_work_point(assignment, row["work_source_id"])
            if point is None:
                return SubjectFacts()
            contexts.append(
                {
                    "center_id": str(point.block.quadrant.center_id),
                    "quadrant_id": str(point.block.quadrant_id),
                }
            )
    return SubjectFacts(
        True, tuple(contexts), "supply_assignment", assignment.pk, {"supply_action": envelope.type}
    )


def _supply_work_point(assignment: Any, identifier: UUID) -> Any:  # noqa: ANN401 -- concrete real Assignment and SamplingPoint
    from ovitraps.models import Ovitrap, OvitrapReading

    placed = (
        Ovitrap.objects.filter(
            organization=assignment.organization,
            event_id=identifier,
            event__created_by_id=assignment.courier_id,
        )
        .select_related("sampling_point__block__quadrant")
        .first()
    )
    if placed is not None:
        return placed.sampling_point
    reading = (
        OvitrapReading.objects.filter(
            organization=assignment.organization,
            event_id=identifier,
            event__created_by_id=assignment.courier_id,
        )
        .select_related("ovitrap__sampling_point__block__quadrant")
        .first()
    )
    return None if reading is None else reading.ovitrap.sampling_point


def _point_subject(organization: Organization, data: dict[str, Any]) -> SubjectFacts:
    from geography.models import SamplingPoint
    from ovitraps.models import Ovitrap

    point = None
    if identifier := data.get("sampling_point_id"):
        point = (
            SamplingPoint.objects.filter(organization=organization, pk=identifier)
            .select_related("block__quadrant")
            .first()
        )
    elif identifier := data.get("ovitrap_id"):
        identity = (
            Ovitrap.objects.filter(organization=organization, client_uuid=identifier)
            .select_related("sampling_point__block__quadrant")
            .first()
        )
        point = None if identity is None else identity.sampling_point
        if identity is None:
            from reviews.models import ReviewParentClaim, ReviewSourceSnapshot

            claim = ReviewParentClaim.objects.filter(
                organization=organization, kind="ovitrap", identity=identifier
            ).first()
            snapshot = (
                None
                if claim is None
                else ReviewSourceSnapshot.objects.filter(
                    source_event_id=claim.source_event_id, resource_kind="sampling_point"
                ).first()
            )
            if snapshot is not None:
                point = (
                    SamplingPoint.objects.filter(organization=organization, pk=snapshot.resource_id)
                    .select_related("block__quadrant")
                    .first()
                )
    if point is None:
        return SubjectFacts()
    return SubjectFacts(
        True,
        (
            {
                "center_id": str(point.block.quadrant.center_id),
                "quadrant_id": str(point.block.quadrant_id),
            },
        ),
        "sampling_point",
        point.pk,
    )


def _void_subject(organization: Organization, envelope: EventEnvelope) -> SubjectFacts:
    from reviews.inspection import original_source_envelope

    if envelope.voids_event_id is None:
        return SubjectFacts()
    target = FieldEvent.objects.filter(
        organization=organization, pk=envelope.voids_event_id
    ).first()
    if target is None or target.type == "record.void":
        return SubjectFacts()
    declaration = FieldEvent.objects.filter(organization=organization, pk=envelope.id).first()
    if declaration is not None and target.created_by_id != declaration.created_by_id:
        return SubjectFacts()
    return subject_facts(organization, original_source_envelope(target))


def _comment_subject(organization: Organization, values: dict[str, Any]) -> SubjectFacts:
    """A reply is reviewed in the center/quadrant of the incident it answers (#327)."""
    from incidents.models import Incident

    incident = Incident.objects.filter(organization=organization, pk=values["incident_id"]).first()
    if incident is None:
        return SubjectFacts()
    quadrant = None if incident.quadrant_id is None else str(incident.quadrant_id)
    return SubjectFacts(
        True,
        ({"center_id": str(incident.center_id), "quadrant_id": quadrant},),
        "incident",
        incident.pk,
    )


def _incident_subject(organization: Organization, envelope: EventEnvelope) -> SubjectFacts:
    from incidents.selectors import resource_context

    context = resource_context(
        organization, envelope.payload, envelope.shift_id, device_time=envelope.device_time
    )
    kind, resource_id = context.resource_kind or "", context.resource_id
    if (
        not kind
        and envelope.shift_id is not None
        and not envelope.payload.get("scope")
        and not envelope.payload.get("resource_ref")
    ):
        from shifts.models import Shift
        from shifts.selectors import motorcycle_use_at

        shift = Shift.objects.filter(organization=organization, pk=envelope.shift_id).first()
        use = None if shift is None else motorcycle_use_at(shift, envelope.device_time)
        if use is not None:
            kind, resource_id = "motorcycle", use.motorcycle_id
    return SubjectFacts(
        True,
        (
            {
                "center_id": str(context.center_id),
                "quadrant_id": None if context.quadrant_id is None else str(context.quadrant_id),
            },
        ),
        kind,
        resource_id,
    )


def _motorcycle_subject(
    organization: Organization, envelope: EventEnvelope, data: dict[str, Any]
) -> SubjectFacts:
    from shifts.models import Motorcycle, Shift
    from shifts.selectors import motorcycle_use_at

    motorcycle = None
    if envelope.type in {"shift.open", "fuel.load"}:
        code = data.get("motorcycle_code", data.get("motorcycle_id"))
        motorcycle = Motorcycle.objects.filter(organization=organization, code=code).first()
    elif envelope.shift_id is not None:
        shift = (
            Shift.objects.filter(organization=organization, pk=envelope.shift_id)
            .select_related("motorcycle")
            .first()
        )
        use = (
            None
            if shift is None
            else motorcycle_use_at(
                shift,
                envelope.device_time,
                is_closing=envelope.type in {"shift.close", "shift.observation_reply"},
            )
        )
        motorcycle = None if use is None else use.motorcycle
        if shift is None and envelope.type == "track.segment":
            motorcycle = pending_opening_motorcycles(organization, [envelope.shift_id]).get(
                envelope.shift_id
            )
    if motorcycle is None:
        return SubjectFacts()
    return SubjectFacts(
        True,
        (
            {
                "center_id": None if motorcycle.center_id is None else str(motorcycle.center_id),
                "quadrant_id": None,
            },
        ),
        "motorcycle",
        motorcycle.pk,
    )


def pending_opening_motorcycles(
    organization: Organization, shift_ids: list[UUID]
) -> dict[UUID, Any]:
    """Motorcycle named by a `shift.open` still in review, for segments of a shift with no row yet.

    The courier's center is the motorcycle's center, the same subject the opened shift would give.
    """
    from reviews.models import ReviewParentClaim
    from shifts.models import Motorcycle

    claims = ReviewParentClaim.objects.filter(
        kind="shift",
        identity__in=shift_ids,
        source_event__organization=organization,
        source_event__type="shift.open",
    ).select_related("source_event")
    codes = {claim.identity: claim.source_event.payload.get("motorcycle_code") for claim in claims}
    motorcycles = {
        row.code: row
        for row in Motorcycle.objects.filter(
            organization=organization, code__in=set(codes.values())
        )
    }
    return {identity: motorcycles[code] for identity, code in codes.items() if code in motorcycles}


def _motorcycle_change_subject(organization: Organization, data: dict[str, Any]) -> SubjectFacts:
    from shifts.models import Motorcycle

    motorcycles = {
        row.code: row
        for row in Motorcycle.objects.filter(
            organization=organization,
            code__in=[data["from_motorcycle_code"], data["to_motorcycle_code"]],
        )
    }
    return motorcycle_change_facts(motorcycles, data)


def motorcycle_change_facts(motorcycles: dict[str, Any], data: dict[str, Any]) -> SubjectFacts:
    """Require both current allocations; the target owns a severe replacement checklist."""
    old = motorcycles.get(data["from_motorcycle_code"])
    target = motorcycles.get(data["to_motorcycle_code"])
    if old is None or target is None:
        return SubjectFacts()
    return SubjectFacts(
        True,
        tuple(
            {
                "center_id": None if row.center_id is None else str(row.center_id),
                "quadrant_id": None,
            }
            for row in (old, target)
        ),
        "motorcycle",
        target.pk,
    )
