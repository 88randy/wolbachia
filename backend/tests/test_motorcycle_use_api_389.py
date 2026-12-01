"""#389 read contract: segments in the shift detail, incident links and a motorcycle's history."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from uuid import uuid4

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from field_sync.envelope import describe_payload
from geography.models import Quadrant
from incidents.models import Incident, IncidentEvent, IncidentTypeVersion
from organizations.models import Center
from shifts.models import ShiftMotorcycleUse
from tests.factories import (
    CatalogItemFactory,
    FieldEventFactory,
    MembershipFactory,
    MotorcycleFactory,
    ShiftFactory,
)
from tests.fleet_support import grant_fleet_scope

pytestmark = pytest.mark.django_db
START = datetime(2026, 11, 1, 8, tzinfo=UTC)
CHANGED = START + timedelta(hours=1)
LATER = CHANGED + timedelta(hours=1)


def _end_use(use, event, at, end_km):
    use.ended_event, use.ended_at_device, use.end_km = event, at, end_km
    use.save(update_fields=["ended_event", "ended_at_device", "end_km"])


def _change_event(shift, at):
    return FieldEventFactory(
        organization=shift.organization,
        created_by=shift.courier,
        device=shift.device,
        type="shift.motorcycle_change",
        device_time=at,
    )


def _start_use(shift, motorcycle, event, at, sequence, reason):
    return ShiftMotorcycleUse.objects.create(
        organization=shift.organization,
        created_by=shift.courier,
        shift=shift,
        motorcycle=motorcycle,
        sequence=sequence,
        started_event=event,
        started_at_device=at,
        start_km=5000,
        reason_code=reason,
    )


def build_shift(organization, *, suffix="A"):
    """One shift on a first motorcycle, changed at CHANGED to a second one."""
    center = Center.objects.create(
        organization=organization, code=f"U{suffix}", name=f"Use center {suffix}"
    )
    first = MotorcycleFactory(organization=organization, center=center)
    second = MotorcycleFactory(organization=organization, center=center)
    shift = ShiftFactory(organization=organization, motorcycle=first, opened_at_device=START)
    change = _change_event(shift, CHANGED)
    _end_use(shift.motorcycle_uses.get(sequence=1), change, CHANGED, 12020)
    _start_use(shift, second, change, CHANGED, 2, "breakdown")
    shift.motorcycle = second
    shift.save(update_fields=["motorcycle"])
    return SimpleNamespace(shift=shift, first=first, second=second, center=center)


def report_incident(frame, motorcycle, at, *, sequence=1, shift_id=None):
    organization = frame.shift.organization
    terminal = MembershipFactory(organization=organization)
    item = CatalogItemFactory(organization=organization, catalog__organization=organization)
    version = IncidentTypeVersion.objects.create(
        organization=organization,
        created_by=terminal.user,
        item=item,
        revision=1,
        code=item.code,
        label="Synthetic type",
        severity="high",
        terminal=terminal,
        supervisor_sla_seconds=60,
        coordinator_sla_seconds=120,
    )
    source = FieldEventFactory(
        organization=organization,
        created_by=frame.shift.courier,
        device=frame.shift.device,
        type="incident.report",
        shift_id=shift_id or frame.shift.pk,
        device_time=at,
        payload={"resource_ref": {"kind": "motorcycle", "id": str(motorcycle.pk)}},
    )
    incident = Incident.objects.create(
        organization=organization,
        created_by=frame.shift.courier,
        sequence=sequence,
        code=f"I-{sequence:06d}",
        type_version=version,
        center=frame.center,
        source_event=source,
        device_time=at,
        server_received_at=at,
        description="Synthetic breakdown",
    )
    IncidentEvent.objects.create(
        organization=organization,
        created_by=None,
        actor_kind="system",
        incident=incident,
        revision=1,
        action="report",
        state="open",
        owner=terminal,
        stage=0,
        severity="high",
        stage_entered_at=at,
        last_reminder_at=at,
    )
    return incident


def client_for(organization, make_member, codes):
    user, _ = grant_fleet_scope(make_member(organization, codes))
    client = APIClient()
    client.force_authenticate(user)
    return client


def test_the_shift_detail_lists_the_segments_in_order(org_a, make_member):
    frame = build_shift(org_a)
    client = client_for(org_a, make_member, ("shift.read",))

    body = client.get(f"/api/v1/shifts/{frame.shift.pk}/").data

    assert [
        (u["sequence"], u["motorcycle_code"], u["start_km"], u["end_km"], u["reason_code"])
        for u in body["motorcycle_uses"]
    ] == [
        (1, frame.first.code, 12000, 12020, ""),
        (2, frame.second.code, 5000, None, "breakdown"),
    ]
    assert all(use["incident_codes"] == [] for use in body["motorcycle_uses"])


def test_an_incident_links_only_to_the_use_of_its_motorcycle_and_window(org_a, make_member):
    frame = build_shift(org_a)
    breakdown = report_incident(frame, frame.first, CHANGED - timedelta(minutes=1))
    report_incident(frame, frame.second, START + timedelta(minutes=5), sequence=2)
    report_incident(frame, frame.first, CHANGED, sequence=3, shift_id=ShiftFactory().pk)
    client = client_for(org_a, make_member, ("shift.read", "incident.read"))

    uses = client.get(f"/api/v1/shifts/{frame.shift.pk}/").data["motorcycle_uses"]

    assert [use["incident_codes"] for use in uses] == [[breakdown.code], []]


def test_without_incident_read_the_link_stays_empty(org_a, make_member):
    frame = build_shift(org_a)
    report_incident(frame, frame.first, CHANGED - timedelta(minutes=1))
    client = client_for(org_a, make_member, ("shift.read",))

    uses = client.get(f"/api/v1/shifts/{frame.shift.pk}/").data["motorcycle_uses"]

    assert [use["incident_codes"] for use in uses] == [[], []]


def test_the_detail_query_count_does_not_grow_with_the_segments(org_a, make_member):
    client = client_for(org_a, make_member, ("shift.read", "incident.read"))
    big = build_shift(org_a, suffix="B")
    report_incident(big, big.first, CHANGED - timedelta(minutes=1), sequence=9)
    path = f"/api/v1/shifts/{big.shift.pk}/"
    client.get(path)  # warm per-process caches
    with CaptureQueriesContext(connection) as before:
        client.get(path)
    change = _change_event(big.shift, LATER)
    _end_use(big.shift.motorcycle_uses.get(sequence=2), change, LATER, 5030)
    _start_use(
        big.shift,
        MotorcycleFactory(organization=org_a, center=big.center),
        change,
        LATER,
        3,
        "other",
    )
    with CaptureQueriesContext(connection) as after:
        response = client.get(path)
    assert len(response.data["motorcycle_uses"]) == 3

    # The pre-existing validation projection checks each motorcycle on its own; the segment
    # list and the incident link must stay one query each however many segments there are.
    def reads(captured, table):
        return sum(f'FROM "{table}"' in q["sql"] for q in captured.captured_queries)

    for table in ("incidents_incident", "shifts_shiftmotorcycleuse"):
        assert reads(after, table) == reads(before, table), table


def test_the_history_of_a_motorcycle_is_scoped_and_foreign_ids_are_404(org_a, org_b, make_member):
    frame = build_shift(org_a)
    foreign = build_shift(org_b, suffix="F")
    client = client_for(org_a, make_member, ("motorcycle.read", "shift.read"))

    body = client.get(f"/api/v1/motorcycles/{frame.first.pk}/uses/").data

    assert body["count"] == 1
    row = body["results"][0]
    assert (row["shift"], row["shift_code"], row["sequence"]) == (
        frame.shift.pk,
        frame.shift.code,
        1,
    )
    assert client.get(f"/api/v1/motorcycles/{foreign.first.pk}/uses/").status_code == 404


def test_the_history_needs_both_permissions(org_a, make_member):
    frame = build_shift(org_a)
    only_fleet = client_for(org_a, make_member, ("motorcycle.read",))
    only_shift = client_for(org_a, make_member, ("shift.read",))
    path = f"/api/v1/motorcycles/{frame.first.pk}/uses/"

    assert only_fleet.get(path).data["count"] == 0
    assert only_shift.get(path).status_code == 403


def test_the_history_query_count_is_constant(org_a, make_member):
    client = client_for(org_a, make_member, ("motorcycle.read", "shift.read"))
    one = build_shift(org_a, suffix="1")
    with CaptureQueriesContext(connection) as before:
        client.get(f"/api/v1/motorcycles/{one.first.pk}/uses/")
    many = build_shift(org_a, suffix="2")
    for _ in range(3):
        ShiftFactory(organization=org_a, motorcycle=many.first, is_closed=True)
    with CaptureQueriesContext(connection) as after:
        body = client.get(f"/api/v1/motorcycles/{many.first.pk}/uses/").data
    assert body["count"] == 4
    assert len(after) <= len(before) + 1


def test_a_scoped_history_page_does_not_load_every_shift(org_a, make_member):
    frame = build_shift(org_a, suffix="paged")
    user, membership = make_member(org_a, ("motorcycle.read", "shift.read"))
    scope = {
        "centers": {"mode": "selected", "ids": [str(frame.center.pk)]},
        "quadrants": {"mode": "all", "ids": []},
    }
    membership.scope = scope
    membership.save(update_fields=["scope"])
    for profile in membership.profiles.all():
        profile.scope = scope
        profile.save(update_fields=["scope"])
    client = APIClient()
    client.force_authenticate(user)
    path = f"/api/v1/motorcycles/{frame.first.pk}/uses/?page_size=1"
    with CaptureQueriesContext(connection) as few:
        first_page = client.get(path)
    for _ in range(3):
        ShiftFactory(organization=org_a, motorcycle=frame.first, is_closed=True)
    with CaptureQueriesContext(connection) as many:
        response = client.get(path)

    assert first_page.status_code == response.status_code == 200
    assert response.data["count"] == 4
    assert len(response.data["results"]) == 1
    assert len(many) <= len(few) + 1


def test_history_hides_a_use_when_the_shifts_work_is_outside_scope(org_a, make_member):
    frame = build_shift(org_a, suffix="work")
    quadrant = Quadrant.objects.create(organization=org_a, center=frame.center, code="HIDDEN")
    user, membership = make_member(org_a, ("motorcycle.read", "shift.read"))
    scope = {
        "centers": {"mode": "selected", "ids": [str(frame.center.pk)]},
        "quadrants": {"mode": "none", "ids": []},
    }
    membership.scope = scope
    membership.save(update_fields=["scope"])
    for profile in membership.profiles.all():
        profile.scope = scope
        profile.save(update_fields=["scope"])
    client = APIClient()
    client.force_authenticate(user)
    path = f"/api/v1/motorcycles/{frame.first.pk}/uses/?page_size=1"
    assert len(client.get(path).data["results"]) == 1
    payload = {
        "type_id": str(uuid4()),
        "description": "Work in a quadrant the reader cannot access",
        "scope": {"center_id": str(frame.center.pk), "quadrant_id": str(quadrant.pk)},
    }
    FieldEventFactory(
        organization=org_a,
        created_by=frame.shift.courier,
        device=frame.shift.device,
        shift_id=frame.shift.pk,
        type="incident.report",
        payload=payload,
        payload_sha256=describe_payload(payload).sha256,
    )
    older = ShiftFactory(
        organization=org_a,
        motorcycle=frame.first,
        is_closed=True,
        opened_at_device=START - timedelta(hours=1),
    )

    assert client.get(f"/api/v1/shifts/{frame.shift.pk}/").status_code == 404
    response = client.get(path)
    assert response.status_code == 200
    assert response.data["count"] == 2
    assert response.data["results"] == []
    assert response.data["next"] is not None
    following = client.get(response.data["next"])
    assert [row["shift"] for row in following.data["results"]] == [older.pk]
