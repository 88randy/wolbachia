"""Own open-shift recovery metadata shares the ordinary courier lock and transport."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from accounts.models import RevokeReason
from accounts.revocation import Revocation, revoke_session
from field_sync.producers import BOOTSTRAP_SCHEMA_VERSION, bundle_schema_version
from shifts.models import Shift
from tests.factories import MotorcycleFactory, ShiftFactory
from tests.fleet_support import grant_fleet_scope
from tests.shift_support import close_event, make_check_items, open_event
from tests.sync_support import event, make_phone, second_device_of
from tests.test_field_sync_b_13 import BOOTSTRAP

pytestmark = pytest.mark.django_db
NOW = datetime(2026, 11, 30, 12, tzinfo=UTC)


@pytest.fixture
def phone(org_a, make_member, monkeypatch):
    monkeypatch.setattr(timezone, "now", lambda: NOW)

    def scoped_member(*args, **kwargs):
        return grant_fleet_scope(make_member(*args, **kwargs))

    return make_phone(scoped_member, org_a, ("field.bootstrap", "field_event.sync"))


def test_bootstrap_etag_tracks_open_and_second_device_close_without_schema_bump(phone):
    motorcycle = MotorcycleFactory(organization=phone.organization)
    make_check_items(phone.organization)
    empty = phone.client.get(BOOTSTRAP)
    assert empty.status_code == 200
    assert empty.data["open_shift"] is None
    schema = bundle_schema_version()
    opened = open_event(motorcycle.code, device_time=(NOW - timedelta(hours=1)).isoformat())
    assert phone.sync([opened]).data["results"][0]["status"] == "accepted"

    active = phone.client.get(BOOTSTRAP, HTTP_IF_NONE_MATCH=empty["ETag"])
    assert active.status_code == 200
    shift = Shift.objects.get(pk=opened["shift_id"])
    snapshot = active.data["open_shift"]
    assert set(snapshot) == {
        "shift_id",
        "code",
        "motorcycle_code",
        "opened_at_device",
        "current_start_km",
    }
    assert snapshot["shift_id"] == str(shift.pk)
    assert snapshot["code"] == shift.code
    assert snapshot["motorcycle_code"] == motorcycle.code
    assert snapshot["current_start_km"] == 12_000
    assert parse_datetime(snapshot["opened_at_device"]) == shift.opened_at_device
    assert active["ETag"] != empty["ETag"]
    assert phone.client.get(BOOTSTRAP, HTTP_IF_NONE_MATCH=active["ETag"]).status_code == 304

    reconnect = second_device_of(phone)
    recovered = reconnect.client.get(BOOTSTRAP)
    assert recovered.status_code == 200
    server_shift_id = UUID(recovered.data["open_shift"]["shift_id"])
    closed = reconnect.sync([close_event(server_shift_id)])
    assert closed.data["results"][0]["status"] == "accepted"
    assert closed.data["changes"]["open_shift"] is None
    shift.refresh_from_db()
    assert shift.status == "closed"
    assert shift.closed_event.device_id == reconnect.device_id
    assert shift.closed_event.device_id != shift.device_id
    after = reconnect.client.get(BOOTSTRAP, HTTP_IF_NONE_MATCH=active["ETag"])
    assert after.status_code == 200
    assert after.data["open_shift"] is None
    assert after["ETag"] != active["ETag"]
    assert after.data["schema_version"] == schema
    assert BOOTSTRAP_SCHEMA_VERSION == 2
    next_open = open_event(
        motorcycle.code,
        device_time=(NOW + timedelta(milliseconds=1)).isoformat(),
        payload_odometer_km=12_050,
    )
    resumed = reconnect.sync([next_open])
    assert resumed.data["results"][0]["status"] == "accepted"
    assert resumed.data["changes"]["open_shift"]["shift_id"] == next_open["shift_id"]


@pytest.mark.parametrize("foreign_organization", [False, True])
def test_snapshot_never_exposes_another_courier_or_organization(phone, org_b, foreign_organization):
    arguments = (
        {"organization": org_b, "courier": phone.user}
        if foreign_organization
        else {"organization": phone.organization}
    )
    ShiftFactory(**arguments)
    bootstrap = phone.client.get(BOOTSTRAP)
    assert bootstrap.status_code == 200
    assert bootstrap.data["open_shift"] is None
    pulled = phone.sync([])
    assert pulled.status_code == 200
    assert pulled.data["changes"]["open_shift"] is None


def test_every_changes_page_repeats_current_open_shift(phone, settings):
    shift = ShiftFactory(organization=phone.organization, courier=phone.user)
    settings.API_CURSOR_PAGE_SIZE = 1
    first = phone.sync([event(type="unknown.event") for _ in range(3)])
    assert first.status_code == 200
    changes = first.data["changes"]
    for page in range(3):
        assert changes["open_shift"]["shift_id"] == str(shift.pk)
        assert changes["has_more"] is (page < 2)
        if changes["has_more"]:
            response = phone.sync([], cursor=changes["cursor"])
            assert response.status_code == 200
            changes = response.data["changes"]


def test_revoked_final_upload_never_discloses_open_shift(phone):
    shift = ShiftFactory(organization=phone.organization, courier=phone.user)
    revoke_session(
        phone.issued.session, Revocation(RevokeReason.ADMIN_REVOKE, allow_final_upload=True)
    )
    final = phone.sync([close_event(UUID(str(shift.pk)))])
    assert final.status_code == 200
    assert final.data["changes"]["open_shift"] is None
    assert final.data["changes"]["cursor"] is None
