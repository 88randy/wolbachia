"""No operational effects for review; only committed source audit producers run later."""

from typing import Any

from django.http import Http404
from rest_framework.exceptions import PermissionDenied

from field_sync.exceptions import EventNeedsReview, EventRejected
from field_sync.models import FieldEvent
from field_sync.permissions import FIELD_EVENT_SYNC
from field_sync.registry import EventContext
from incidents.conversation import own_incidents
from incidents.exceptions import IncidentConflictError
from incidents.models import Incident, IncidentCommentSource, IncidentOrigin
from incidents.permissions import INCIDENT_CREATE
from incidents.selectors import (
    ResourceContext,
    current_event,
    latest_types,
    own_center_context,
    require_context,
    resource_context,
)
from incidents.services import (
    IncidentCapture,
    append_event,
    capture_version,
    create_incident,
    next_values,
)
from organizations.models import Membership, Organization
from organizations.scope import EffectiveScope
from ovitraps.codes import EVIDENCE_REQUIRED
from uploads.access import UploadActor, current_scope
from uploads.gates import require_event_evidence

INCIDENT_CONFIGURATION_UNAVAILABLE = "incident_configuration_unavailable"
INCIDENT_SCOPE_UNAVAILABLE = "incident_scope_unavailable"
INCIDENT_INACCESSIBLE = "incident_inaccessible"
INCIDENT_EVIDENCE_REQUIRED = "incident_evidence_required"
CODES = (
    INCIDENT_CONFIGURATION_UNAVAILABLE,
    INCIDENT_SCOPE_UNAVAILABLE,
    INCIDENT_INACCESSIBLE,
    INCIDENT_EVIDENCE_REQUIRED,
)
INCIDENT_COMMENT_CLOSED = "incident_comment_closed"
COMMENT_CODES = (INCIDENT_INACCESSIBLE, INCIDENT_COMMENT_CLOSED)


def apply_incident(ctx: EventContext, data: dict[str, Any]) -> None:
    if ctx.review_code and not ctx.acknowledges(ctx.review_code):
        raise EventNeedsReview(ctx.review_code)
    actor = UploadActor(ctx.user, ctx.organization, ctx.device.pk)
    context = _source_context(ctx, data)
    scope = _scope(ctx)
    try:
        require_context(scope, FIELD_EVENT_SYNC, context)
        require_context(scope, INCIDENT_CREATE, context)
    except Http404:
        raise EventRejected(INCIDENT_INACCESSIBLE) from None
    if context.marker and ctx.review_authorization is None:
        original = FieldEvent.objects.select_for_update(nowait=True, no_key=True).get(
            organization=ctx.organization, pk=context.marker.event_id
        )
        if original.voided_at is not None:
            raise EventRejected(INCIDENT_INACCESSIBLE)
    Organization.objects.select_for_update(nowait=True, no_key=True).get(pk=ctx.organization.pk)
    if ctx.envelope.type == "emergency.accident":
        version = (
            latest_types(ctx.organization)
            .filter(code="emergency-accident", is_active=True, severity="critical")
            .first()
        )
        if version is None:
            raise EventNeedsReview(INCIDENT_CONFIGURATION_UNAVAILABLE)
        data = {**data, "type_id": version.pk}
    capture = IncidentCapture(
        actor,
        data,
        context,
        ctx.envelope.device_time,
        ctx.server_received_at,
        ctx.envelope.id,
        ctx.review_authorization,
    )
    try:
        version = capture_version(capture)
        from incidents.configuration import chain

        chain(version, context)
    except Http404:
        raise EventRejected(INCIDENT_INACCESSIBLE) from None
    except IncidentConflictError:
        raise EventNeedsReview(INCIDENT_CONFIGURATION_UNAVAILABLE) from None
    _require_source_evidence(ctx, data, version.report_evidence_min)
    if context.marker and IncidentOrigin.objects.filter(marker=context.marker).exists():
        raise EventRejected(INCIDENT_INACCESSIBLE)
    create_incident(capture)


def _require_source_evidence(ctx: EventContext, data: dict[str, Any], minimum: int) -> None:
    if len(set(data.get("evidence_ids", []))) < minimum:
        raise EventNeedsReview(INCIDENT_EVIDENCE_REQUIRED)
    if minimum:
        try:
            require_event_evidence(ctx, [str(identifier) for identifier in data["evidence_ids"]])
        except EventNeedsReview as error:
            if error.code == EVIDENCE_REQUIRED:
                raise EventNeedsReview(INCIDENT_EVIDENCE_REQUIRED) from error
            raise


def apply_incident_comment(ctx: EventContext, data: dict[str, Any]) -> None:
    """Append the reply once; the FieldEvent UUID and its comment source dedupe replays."""
    if ctx.review_code and not ctx.acknowledges(ctx.review_code):
        raise EventNeedsReview(ctx.review_code)
    actor = UploadActor(ctx.user, ctx.organization, ctx.device.pk)
    member = Membership.objects.filter(organization=ctx.organization, user=ctx.user).first()
    visible = (
        None if member is None else own_incidents(member).filter(pk=data["incident_id"]).first()
    )
    if visible is None:
        raise EventRejected(INCIDENT_INACCESSIBLE)
    try:
        require_context(
            current_scope(actor),
            INCIDENT_CREATE,
            ResourceContext(visible.center_id, visible.quadrant_id),
        )
    except Http404:
        raise EventRejected(INCIDENT_INACCESSIBLE) from None
    Organization.objects.select_for_update(nowait=True, no_key=True).get(pk=ctx.organization.pk)
    incident = Incident.objects.select_for_update(nowait=True, no_key=True).get(pk=visible.pk)
    previous = current_event(incident)
    if previous.state != "open":
        raise EventRejected(INCIDENT_COMMENT_CLOSED)
    event = append_event(
        incident, {**next_values(previous, "comment"), "text": data["text"].strip()}, actor
    )
    IncidentCommentSource.objects.create(
        organization=ctx.organization,
        created_by=ctx.user,
        event=event,
        source_event_id=ctx.envelope.id,
    )


def _scope(ctx: EventContext) -> EffectiveScope:
    if ctx.review_authorization:
        return ctx.review_authorization.historical_scope
    return current_scope(UploadActor(ctx.user, ctx.organization, ctx.device.pk))


def _source_context(ctx: EventContext, data: dict[str, Any]) -> ResourceContext:
    try:
        return resource_context(
            ctx.organization, data, ctx.envelope.shift_id, device_time=ctx.envelope.device_time
        )
    except Http404:
        # Supplied foreign references must not be disguised as ambiguous local captures.
        if data.get("scope") or data.get("resource_ref"):
            raise EventRejected(INCIDENT_INACCESSIBLE) from None
        if ctx.envelope.shift_id is None:
            # Owner decision 2026-12-08: a courier can always report; no shift means own center.
            try:
                own = own_center_context(ctx.organization, _scope(ctx))
            except PermissionDenied:
                own = None
            if own is not None:
                return own
        raise EventNeedsReview(INCIDENT_SCOPE_UNAVAILABLE) from None
