"""#389 wiring across independent incident events, fuel, closure and phone recovery."""

from datetime import timedelta
from uuid import UUID

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from fleet.models import FuelLoad
from fleet.selectors import motorcycle_metrics
from incidents.configuration import write_type
from incidents.models import Incident
from incidents.permissions import MANAGEMENT_CODES
from incidents.selectors import active_blockers
from organizations.models import Center, Membership
from tests.factories import MotorcycleFactory
from tests.fleet_support import grant_fleet_scope
from tests.shift_support import close_event, open_event
from tests.sync_support import event, make_phone
from tests.test_fleet_b_05 import fuel
from tests.test_motorcycle_change_event_389 import NOW, change_event
from tests.test_motorcycle_change_event_389 import setup_change as change_fixture
from uploads.access import UploadActor

pytestmark = pytest.mark.django_db
setup_change = change_fixture
BOOTSTRAP = "/api/v1/field/bootstrap/"


def accepted(phone, events):
    response = phone.sync(events)
    assert response.status_code == 200, response.data
    assert [row["status"] for row in response.data["results"]] == ["accepted"] * len(events), (
        response.data
    )
    return response


def place_motorcycle(motorcycle, code):
    motorcycle.center = Center.objects.create(
        organization=motorcycle.organization, code=code, name=f"Synthetic {code}"
    )
    motorcycle.save(update_fields=["center"])


def configure_breakdown(phone, make_member, blocks_dispatch):
    member = Membership.objects.get(organization=phone.organization, user=phone.user)
    profile = member.profiles.get()
    profile.permission_codes = [*profile.permission_codes, "incident.create"]
    profile.save(update_fields=["permission_codes"])
    user, owner = grant_fleet_scope(
        make_member(phone.organization, (*MANAGEMENT_CODES, "organization.update", "role.update"))
    )
    return write_type(
        UploadActor(user, phone.organization),
        {
            "code": "motorcycle-breakdown",
            "label": "Motorcycle breakdown",
            "severity": "high",
            "terminal_id": owner.pk,
            "supervisor_sla_seconds": 60,
            "coordinator_sla_seconds": 120,
            "report_evidence_min": 0,
            "blocker_kinds": ["dispatch"] if blocks_dispatch else [],
        },
    )


@pytest.mark.parametrize("blocks_dispatch", [False, True])
@pytest.mark.parametrize("incident_first", [False, True])
def test_change_and_existing_incident_report_accept_either_batch_order(
    setup_change, make_member, blocks_dispatch, incident_first
):
    phone, shift, target = setup_change
    original = shift.motorcycle
    place_motorcycle(original, "BREAKDOWN")
    version = configure_breakdown(phone, make_member, blocks_dispatch)
    change = change_event(shift, target, reason_code="breakdown")
    reported = event(
        type="incident.report",
        shift_id=str(shift.pk),
        device_time=(NOW + timedelta(seconds=-1 if incident_first else 1)).isoformat(),
        payload={
            "type_id": str(version.pk),
            "description": "Engine stopped during the delivery route",
            "evidence_ids": [],
            "resource_ref": {"kind": "motorcycle", "id": str(original.pk)},
        },
    )

    accepted(phone, [reported, change] if incident_first else [change, reported])

    shift.refresh_from_db()
    assert shift.motorcycle_id == target.pk
    incident = Incident.objects.get(source_event_id=reported["id"])
    assert incident.type_version_id == version.pk
    assert incident.center_id == original.center_id
    assert list(
        active_blockers(phone.organization)
        .filter(incident=incident)
        .values_list("resource_kind", "resource_id", "kind")
    ) == ([("motorcycle", original.pk, "dispatch")] if blocks_dispatch else [])
    replacement_phone = make_phone(
        lambda *args, **kwargs: grant_fleet_scope(make_member(*args, **kwargs)),
        phone.organization,
    )
    reused = replacement_phone.sync(
        [open_event(original.code, payload_odometer_km=12_020, device_time=NOW.isoformat())]
    )
    assert reused.status_code == 200, reused.data
    result = reused.data["results"][0]
    assert (result["status"], result["code"]) == (
        ("rejected", "motorcycle_blocked") if blocks_dispatch else ("accepted", "accepted")
    )


def test_fuel_and_close_keep_each_motorcycles_kilometers(setup_change, make_member, api_client):
    phone, shift, target = setup_change
    original = shift.motorcycle
    place_motorcycle(original, "ORIGINAL")
    place_motorcycle(target, "REPLACEMENT")
    before = fuel(shift.pk, original.code, 12_010)
    before["device_time"] = (NOW - timedelta(minutes=10)).isoformat()
    after = fuel(shift.pk, target.code, 5_010)
    after["device_time"] = (NOW + timedelta(seconds=1)).isoformat()
    closing = close_event(
        shift.pk, odometer_km=5_030, device_time=(NOW + timedelta(minutes=10)).isoformat()
    )

    accepted(phone, [before, change_event(shift, target), after, closing])

    shift.refresh_from_db()
    assert (shift.status, shift.motorcycle_id, shift.odometer_close_km) == (
        "closed",
        target.pk,
        5_030,
    )
    first, last = shift.motorcycle_uses.order_by("sequence")
    assert (first.motorcycle_id, first.end_km, last.motorcycle_id, last.end_km) == (
        original.pk,
        12_020,
        target.pk,
        5_030,
    )
    assert last.ended_event_id == UUID(closing["id"])
    loads = FuelLoad.objects.filter(shift=shift).order_by("event__device_time")
    assert list(loads.values_list("motorcycle_id", "baseline_id")) == [
        (original.pk, None),
        (target.pk, None),
    ]
    assert motorcycle_metrics(original)["latest_odometer"] == 12_020
    assert motorcycle_metrics(target)["latest_odometer"] == 5_030
    reader, _ = grant_fleet_scope(make_member(phone.organization, ("analytics.operations.read",)))
    api_client.force_authenticate(reader)
    for motorcycle, expected_km in ((original, 20), (target, 30)):
        response = api_client.get(
            "/api/v1/analytics/operations/",
            {
                "center": str(motorcycle.center_id),
                "date_from": "2026-11-30",
                "date_to": "2026-11-30",
            },
        )
        assert response.status_code == 200, response.data
        chart = next(row for row in response.data["charts"] if row["key"] == "fuel_per_km")
        assert sum(row["km"] for row in chart["table"]["rows"]) == expected_km
        assert sum(row["litres"] for row in chart["table"]["rows"]) == 1


def capture_recovery_reads(phone, etag=None):
    headers = {} if etag is None else {"HTTP_IF_NONE_MATCH": etag}
    with CaptureQueriesContext(connection) as bootstrap_queries:
        bootstrap = phone.client.get(BOOTSTRAP, **headers)
    with CaptureQueriesContext(connection) as changes_queries:
        changes = phone.sync([])
    assert bootstrap.status_code == 200, bootstrap.data
    assert changes.status_code == 200, changes.data
    return bootstrap, changes.data["changes"], (len(bootstrap_queries), len(changes_queries))


def test_recovery_queries_stay_bounded_as_uses_grow_and_etag_tracks_current_motorcycle(
    setup_change,
):
    phone, shift, target = setup_change
    targets = [target, *MotorcycleFactory.create_batch(4, organization=phone.organization)]
    capture_recovery_reads(phone)
    before, _, few_queries = capture_recovery_reads(phone)

    for index, motorcycle in enumerate(targets):
        change = change_event(shift, motorcycle, from_odometer_km=12_020 if index == 0 else 5_010)
        change["device_time"] = (NOW + timedelta(seconds=index)).isoformat()
        accepted(phone, [change])
        shift.refresh_from_db()

    after, changes, many_queries = capture_recovery_reads(phone, before["ETag"])

    assert shift.motorcycle_uses.count() == 6
    assert after["ETag"] != before["ETag"]
    assert after.data["open_shift"]["motorcycle_code"] == targets[-1].code
    assert changes["open_shift"] == after.data["open_shift"]
    assert changes["open_shift"]["shift_id"] == str(shift.pk)
    assert changes["open_shift"]["current_start_km"] == 5_000
    assert many_queries[0] <= few_queries[0]
    assert many_queries[1] <= few_queries[1]
    unchanged = phone.client.get(BOOTSTRAP, HTTP_IF_NONE_MATCH=after["ETag"])
    assert unchanged.status_code == 304
