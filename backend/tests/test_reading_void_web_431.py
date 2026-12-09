"""#431 G-PILOT-5: a supervisor voids an accepted reading from the web; the phone void keeps its own event."""

import pytest

from field_sync.models import CourierChange
from lab.commands import execute_lab_command
from ovitraps.models import OvitrapVoid
from tests.lab_support import (
    AT,
    actor_with_codes,
    capture_bag,
    count_input,
    lab_context,
    receive,
)
from tests.ovitrap_support import envelope, ingest

W53 = "/api/v1/dashboards/entomology/"
BODY = {"reason_code": "other", "reason": "Synthetic supervisor correction of a reading"}


def void_url(reading):
    return f"/api/v1/readings/{reading.pk}/void/"


@pytest.mark.django_db
def test_supervisor_voids_a_reading_and_every_total_drops_it(api_client, monkeypatch, make_member):
    context = lab_context(monkeypatch)
    bag = capture_bag(context, "B431-R1")
    reading = bag.reading
    supervisor = actor_with_codes(context, make_member, ("reading.void", "reading.read"))
    actor_with_codes(context, make_member, ("field.bootstrap",))  # a phone to receive the tombstone
    api_client.force_authenticate(supervisor.user)

    response = api_client.post(void_url(reading), BODY, format="json")

    assert response.status_code == 201, response.content
    reading.event.refresh_from_db()
    assert reading.event.voided_by_id == supervisor.user.pk
    assert reading.event.void_reason_code == "other"
    record = OvitrapVoid.objects.get()
    assert (record.event_id, record.target_event_id) == (None, reading.event_id)
    assert (record.created_by_id, record.reason_code) == (supervisor.user.pk, "other")
    assert response.json()["is_countable"] is False  # still on record, marked voided
    again = api_client.post(void_url(reading), BODY, format="json")
    assert (again.status_code, again.json()["code"]) == (409, "already_voided")

    # The courier's phone gets the tombstone through the ordinary change feed.
    change = CourierChange.objects.filter(kind="ovitraps").order_by("sequence").last()
    assert change is not None
    assert change.payload["voided"] is True
    assert change.payload["voided_resource_type"] == "reading"

    monkeypatch.setattr("analytics.entomology_views.server_now", lambda: AT)
    viewer = actor_with_codes(context, make_member, ("analytics.entomology.read",))
    api_client.force_authenticate(viewer.user)
    totals = api_client.get(W53, {"week": "2026-W06"}).json()["totals"]
    assert (totals["counted"], totals["missing_count"]) == (0, 0)


@pytest.mark.django_db
def test_void_needs_the_grant_a_scope_and_the_right_organization(
    api_client, monkeypatch, make_member, org_b
):
    context = lab_context(monkeypatch)
    reading = capture_bag(context, "B431-R2").reading
    reader = actor_with_codes(context, make_member, ("reading.read",))
    api_client.force_authenticate(reader.user)
    assert api_client.post(void_url(reading), BODY, format="json").status_code == 403
    foreign, _member = make_member(org_b, ["reading.void"])
    api_client.force_authenticate(foreign)
    assert api_client.post(void_url(reading), BODY, format="json").status_code == 404
    assert not OvitrapVoid.objects.exists()

    supervisor = actor_with_codes(context, make_member, ("reading.void",))
    api_client.force_authenticate(supervisor.user)
    short = {**BODY, "reason": "x"}
    assert api_client.post(void_url(reading), short, format="json").status_code == 400
    unknown = {**BODY, "reason_code": "not-a-code"}
    assert api_client.post(void_url(reading), unknown, format="json").status_code == 400
    assert not OvitrapVoid.objects.exists()


@pytest.mark.django_db
def test_a_laboratory_count_blocks_the_void_and_nothing_is_written(
    api_client, monkeypatch, make_member
):
    context = lab_context(monkeypatch)
    bag = capture_bag(context, "B431-R3")
    receive(context, bag)
    assert execute_lab_command(context.actor, count_input(context, bag, 5)).status == 201
    supervisor = actor_with_codes(context, make_member, ("reading.void",))
    api_client.force_authenticate(supervisor.user)

    response = api_client.post(void_url(bag.reading), BODY, format="json")

    assert response.status_code == 409
    assert response.json()["code"] == "ovitrap_void_blocked"
    assert response.json()["blocked_by"][0]["reason"] == "lab_result_active"
    bag.reading.event.refresh_from_db()
    assert bag.reading.event.voided_at is None
    assert not OvitrapVoid.objects.exists()


@pytest.mark.django_db
def test_the_phone_void_still_records_its_own_void_event(monkeypatch):
    context = lab_context(monkeypatch)
    reading = capture_bag(context, "B431-R4").reading
    other = context.field
    void = envelope(other, "record.void", voids_event_id=reading.event_id, payload=BODY)
    assert ingest(other, void).status == "accepted"  # the author voids their own event
    assert OvitrapVoid.objects.get().event_id == void.id
