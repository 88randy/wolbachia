"""Current projections and closed, scoped resource references."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any, TypedDict, cast
from uuid import UUID

from django.db.models import Exists, OuterRef, Q, QuerySet, Subquery
from django.http import Http404
from django_stubs_ext import WithAnnotations

from catalogs.models import CatalogItem
from field_sync.permissions import FIELD_EVENT_SYNC
from geography.models import Quadrant
from incidents.models import (
    Incident,
    IncidentBlocker,
    IncidentEvent,
    IncidentTypeVersion,
    NoticePublicationReceipt,
)
from incidents.permissions import INCIDENT_CREATE
from organizations.models import Center, Membership, Organization
from organizations.scope import EffectiveScope
from organizations.selectors import filter_by_effective_scope
from ovitraps.lifecycle.models import OvitrapIncidentLink
from shifts.models import Motorcycle, Shift, ShiftMotorcycleUse


def current_event(incident: Incident) -> IncidentEvent:
    return cast(IncidentEvent, incident.events.order_by("-revision")[0])


class IncidentProjection(TypedDict):
    revision: int
    state: str
    owner_id: UUID
    severity: str
    deadline: Any
    stage: int
    last_reminder_at: Any
    latest_event_id: UUID
    notice_outboxed: bool


def projected_incidents(
    organization: Organization,
) -> QuerySet[WithAnnotations[Incident, IncidentProjection]]:
    latest = IncidentEvent.objects.filter(incident=OuterRef("pk")).order_by("-revision")
    return cast(
        "QuerySet[WithAnnotations[Incident, IncidentProjection]]",
        Incident.objects.filter(organization=organization).annotate(
            revision=Subquery(latest.values("revision")[:1]),
            state=Subquery(latest.values("state")[:1]),
            owner_id=Subquery(latest.values("owner_id")[:1]),
            severity=Subquery(latest.values("severity")[:1]),
            deadline=Subquery(latest.values("deadline")[:1]),
            stage=Subquery(latest.values("stage")[:1]),
            last_reminder_at=Subquery(latest.values("last_reminder_at")[:1]),
            latest_event_id=Subquery(latest.values("pk")[:1]),
            notice_outboxed=Exists(
                NoticePublicationReceipt.objects.filter(
                    cause_kind="incident_event", cause_id=OuterRef("latest_event_id")
                )
            ),
        ),
    )


def scoped_incidents(member: Membership, permission: str) -> QuerySet[Incident]:
    query = projected_incidents(member.organization)
    full = filter_by_effective_scope(query, member, permission)
    # Reuse the existing center resource authorization for rows with no applicable
    # quadrant; never borrow a quadrant from another action/profile grant.
    centers = filter_by_effective_scope(
        Center.objects.filter(organization=member.organization), member, permission
    )
    return query.filter(Q(pk__in=full.values("pk")) | Q(quadrant__isnull=True, center__in=centers))


def motorcycle_use_incident_codes(
    member: Membership, shift: Shift, uses: list[ShiftMotorcycleUse]
) -> dict[UUID, list[str]]:
    """Codes of the readable, non-voided incidents reported about each use's motorcycle.

    The link is the immutable capture of `incident.report`: same shift, `resource_ref` of kind
    motorcycle and that motorcycle, `device_time` within the use (both ends inclusive, because the
    phone sends the report atomically with the change). Unreadable incidents are left out.
    """
    rows = list(
        scoped_incidents(member, "incident.read")
        .filter(
            source_event__shift_id=shift.pk,
            source_event__payload__resource_ref__kind="motorcycle",
            source_event__payload__resource_ref__id__in=[str(use.motorcycle_id) for use in uses],
        )
        .exclude(state="voided")  # type: ignore[misc]  # annotated by projected_incidents
        .order_by("device_time", "pk")
        .values_list("code", "device_time", "source_event__payload__resource_ref__id")
    )
    return {
        use.pk: [
            code
            for code, at, motorcycle_id in rows
            if motorcycle_id == str(use.motorcycle_id)
            and use.started_at_device <= at
            and (use.ended_at_device is None or at <= use.ended_at_device)
        ]
        for use in uses
    }


def latest_types(organization: Organization) -> QuerySet[IncidentTypeVersion]:
    latest = IncidentTypeVersion.objects.filter(item_id=OuterRef("item_id")).order_by("-revision")
    return IncidentTypeVersion.objects.filter(
        organization=organization, pk=Subquery(latest.values("pk")[:1])
    ).select_related("supervisor__user", "coordinator__user", "terminal__user")


def type_versions(organization: Organization, item_id: UUID) -> QuerySet[IncidentTypeVersion]:
    """The stable organization catalog item names immutable history, never a version UUID."""
    if not CatalogItem.objects.filter(
        organization=organization, catalog__slug="incident-type", pk=item_id
    ).exists():
        raise Http404
    return (
        IncidentTypeVersion.objects.filter(organization=organization, item_id=item_id)
        .select_related("supervisor__user", "coordinator__user", "terminal__user")
        .order_by("-revision", "pk")
    )


def unconfigured_type_items(
    organization: Organization, code: str | None = None
) -> QuerySet[CatalogItem]:
    """Expose real catalog identities for first configuration without supplying policy defaults."""
    configured = IncidentTypeVersion.objects.filter(
        organization=organization, item_id=OuterRef("pk")
    )
    rows = (
        CatalogItem.objects.filter(organization=organization, catalog__slug="incident-type")
        .filter(~Exists(configured))
        .order_by("is_other", "sort", "pk")
    )
    return rows.filter(code=code) if code is not None else rows


def active_blockers(organization: Organization) -> QuerySet[IncidentBlocker]:
    """No unrelated incident/fleet/removal blocker is resolved by this incident's close."""
    return IncidentBlocker.objects.filter(
        organization=organization,
        incident__in=projected_incidents(organization).filter(state="open"),
    )


@dataclass(frozen=True)
class ResourceContext:
    center_id: UUID
    quadrant_id: UUID | None = None
    resource_kind: str | None = None
    resource_id: UUID | None = None
    marker: OvitrapIncidentLink | None = None


def resource_context(  # noqa: PLR0913 -- optional shift capture context, never a client-supplied scope
    organization: Organization,
    data: dict[str, Any],
    shift_id: UUID | None = None,
    *,
    device_time: datetime | None = None,
) -> ResourceContext:
    explicit = _explicit_scope(organization, data.get("scope"))
    reference = data.get("resource_ref")
    if reference:
        context = _resource_scope(organization, reference)
        if explicit and (
            explicit.center_id != context.center_id or explicit.quadrant_id != context.quadrant_id
        ):
            raise Http404
        return context
    if explicit:
        return explicit
    if shift_id and device_time is not None:
        from shifts.selectors import motorcycle_use_at

        shift = (
            Shift.objects.select_related("motorcycle")
            .filter(organization=organization, pk=shift_id)
            .first()
        )
        use = None if shift is None else motorcycle_use_at(shift, device_time)
        if use is not None and use.motorcycle.center_id:
            return ResourceContext(use.motorcycle.center_id)
    raise Http404


def own_center_context(organization: Organization, scope: EffectiveScope) -> ResourceContext | None:
    """The one active center that the courier's reporting grants cover, else None.

    A report without a shift is scoped by the membership, never by the client, GPS or a base center.
    """
    ids: set[str] = set()
    for codes, work in scope.grants:
        if INCIDENT_CREATE not in codes or FIELD_EVENT_SYNC not in codes:
            continue
        if work["centers"]["mode"] == "all":
            return None  # "all" is not one center
        ids.update(work["centers"]["ids"])
    if len(ids) != 1:
        return None
    (center_id,) = ids
    active = Center.objects.filter(organization=organization, pk=center_id, is_active=True)
    return ResourceContext(UUID(center_id)) if active.exists() else None


def _explicit_scope(
    organization: Organization, value: dict[str, Any] | None
) -> ResourceContext | None:
    if not value:
        return None
    context = explicit_scope_contexts(organization, [value])[0]
    if context is None:
        raise Http404
    return context


def explicit_scope_contexts(
    organization: Organization, scopes: list[dict[str, Any]]
) -> list[ResourceContext | None]:
    """Resolve the same real center/quadrant pairs once per table for a read batch."""
    pairs = [
        (
            UUID(str(value["center_id"])),
            UUID(str(value["quadrant_id"])) if value.get("quadrant_id") else None,
        )
        for value in scopes
    ]
    centers = set(
        Center.objects.filter(
            organization=organization, pk__in={center for center, _quadrant in pairs}
        ).values_list("pk", flat=True)
    )
    quadrants = dict(
        Quadrant.objects.filter(
            organization=organization,
            pk__in={quadrant for _center, quadrant in pairs if quadrant is not None},
            center_id__in=centers,
        ).values_list("pk", "center_id")
    )
    return [
        ResourceContext(center, quadrant)
        if center in centers and (quadrant is None or quadrants.get(quadrant) == center)
        else None
        for center, quadrant in pairs
    ]


def _resource_scope(organization: Organization, reference: dict[str, Any]) -> ResourceContext:
    if reference["kind"] == "motorcycle":
        motorcycle = Motorcycle.objects.filter(
            organization=organization, pk=reference["id"]
        ).first()
        if motorcycle is None or motorcycle.center_id is None:
            raise Http404
        return ResourceContext(
            motorcycle.center_id, resource_kind="motorcycle", resource_id=motorcycle.pk
        )
    if reference["kind"] != "ovitrap_marker":
        raise Http404
    marker = (
        OvitrapIncidentLink.objects.select_related("ovitrap__sampling_point__block__quadrant")
        .filter(organization=organization, pk=reference["id"])
        .first()
    )
    if marker is None:
        raise Http404
    point = marker.ovitrap.sampling_point
    return ResourceContext(point.center_id, point.quadrant_id, "ovitrap", marker.ovitrap_id, marker)


def require_context(scope: EffectiveScope, permission: str, context: ResourceContext) -> None:
    if not scope.allows(
        permission,
        str(context.center_id),
        str(context.quadrant_id) if context.quadrant_id else None,
    ):
        raise Http404
