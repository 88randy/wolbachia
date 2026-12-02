"""W29 work summary of one shift: what the courier did, from the shift's effective sources.

Read model with a constant number of queries: counts and the point set are computed over the
whole (bounded) source set, and only the requested page of `items` is resolved to human codes.
"""

from dataclasses import dataclass
from typing import Any
from uuid import UUID

from django.db.models import Count, QuerySet

from field_sync.models import EventStatus, FieldEvent
from geography.models import SamplingPoint
from incidents.models import Incident
from ovitraps.models import Ovitrap, OvitrapReading
from releases.models import Permit
from shifts.models import Shift
from shifts.validation import shift_sources

INCIDENT_TYPES = ("incident.report", "emergency.accident")
OVITRAP_TYPES = ("ovitrap.check", "ovitrap.remove", "ovitrap.replace", "ovitrap.relocate")
COUNTED = {
    "placements": ("ovitrap.place",),
    "checks": ("ovitrap.check",),
    "removals": ("ovitrap.remove",),
    "releases": ("release.record",),
}


@dataclass(frozen=True)
class WorkSummary:
    points: int
    readings: int
    placements: int
    checks: int
    removals: int
    releases: int
    incidents: list[dict[str, Any]]


def effective_work(shift: Shift) -> QuerySet[FieldEvent]:
    """Accepted, non-voided work events; track segments and replies are already excluded."""
    return shift_sources(shift).filter(status=EventStatus.ACCEPTED, voided_at__isnull=True)


def _uuid(value: object) -> UUID | None:
    try:
        return UUID(str(value))
    except ValueError:
        return None


def _point_ids(events: QuerySet[FieldEvent], organization_id: UUID) -> set[UUID]:
    """Distinct sampling points touched: placed ones by payload, the rest through their ovitrap."""
    placed: set[UUID] = set()
    traps: set[UUID] = set()
    for event_type, payload in events.filter(
        type__in=("ovitrap.place", *OVITRAP_TYPES)
    ).values_list("type", "payload"):
        identifier = _uuid(
            payload.get("sampling_point_id" if event_type == "ovitrap.place" else "ovitrap_id")
        )
        if identifier is not None:
            (placed if event_type == "ovitrap.place" else traps).add(identifier)
    via_traps = set(
        Ovitrap.objects.filter(organization_id=organization_id, client_uuid__in=traps).values_list(
            "sampling_point_id", flat=True
        )
    )
    return placed | via_traps


def work_summary(shift: Shift) -> WorkSummary:
    events = effective_work(shift)
    # order_by() clears the pk ordering, which would otherwise split every group.
    by_type = dict(events.order_by().values_list("type").annotate(n=Count("pk")))
    counts = {name: sum(by_type.get(kind, 0) for kind in kinds) for name, kinds in COUNTED.items()}
    incidents = Incident.objects.filter(source_event__in=events).order_by("code")
    return WorkSummary(
        points=len(_point_ids(events, shift.organization_id)),
        readings=OvitrapReading.objects.filter(event__in=events).count(),
        incidents=[{"code": row.code, "id": row.pk} for row in incidents],
        **counts,
    )


def work_items(shift: Shift) -> QuerySet[FieldEvent]:
    return effective_work(shift).order_by("device_time", "pk")


def describe_items(shift: Shift, page: list[FieldEvent]) -> list[dict[str, Any]]:
    """Resolve one page of events to `{id, type, code, device_time, status, link}` in 4 queries."""
    organization_id = shift.organization_id
    ids = {event.pk for event in page}
    traps = {
        identifier
        for event in page
        if event.type in OVITRAP_TYPES and (identifier := _uuid(event.payload.get("ovitrap_id")))
    }
    codes_by_trap = dict(
        Ovitrap.objects.filter(organization_id=organization_id, client_uuid__in=traps).values_list(
            "client_uuid", "code"
        )
    )
    point_ids = {
        identifier
        for event in page
        if event.type == "ovitrap.place"
        and (identifier := _uuid(event.payload.get("sampling_point_id")))
    }
    point_codes = dict(
        SamplingPoint.objects.filter(organization_id=organization_id, pk__in=point_ids).values_list(
            "pk", "code"
        )
    )
    permit_ids = {
        identifier
        for event in page
        if event.type == "release.record" and (identifier := _uuid(event.payload.get("permit_id")))
    }
    permit_codes = dict(
        Permit.objects.filter(organization_id=organization_id, pk__in=permit_ids).values_list(
            "pk", "code"
        )
    )
    incident_codes = dict(
        Incident.objects.filter(source_event_id__in=ids).values_list("source_event_id", "code")
    )
    lookups = {
        "ovitrap": codes_by_trap,
        "sampling_point": point_codes,
        "permit": permit_codes,
        "incident": incident_codes,
    }
    rows = []
    for event in page:
        kind, code = _link(event, lookups)
        rows.append(
            {
                "id": event.pk,
                "type": event.type,
                "code": code,
                "device_time": event.device_time,
                "status": event.status,
                "link": None if code is None else {"kind": kind, "code": code},
            }
        )
    return rows


def _link(event: FieldEvent, lookups: dict[str, dict[UUID, str]]) -> tuple[str, str | None]:
    """The kind of record an event concerns and its human code (None when it has none)."""
    if event.type in OVITRAP_TYPES:
        return "ovitrap", lookups["ovitrap"].get(_uuid(event.payload.get("ovitrap_id")) or event.pk)
    if event.type == "ovitrap.place":
        key = _uuid(event.payload.get("sampling_point_id")) or event.pk
        return "sampling_point", lookups["sampling_point"].get(key)
    if event.type == "release.record":
        return "permit", lookups["permit"].get(_uuid(event.payload.get("permit_id")) or event.pk)
    if event.type in INCIDENT_TYPES:
        return "incident", lookups["incident"].get(event.pk)
    return "event", None
