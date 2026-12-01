"""Motorcycle changes preserve one shift and immutable, independently metered uses."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from django.db import DatabaseError, connection, transaction
from django.utils import timezone

from catalogs.models import CatalogItem
from catalogs.seeds import seed_default_catalogs
from field_sync.models import FieldEvent
from organizations.models import Center, Membership
from shifts.models import MotorcycleCheck, ShiftMotorcycleUse
from shifts.payloads import ShiftMotorcycleChangePayloadSerializer
from tests.factories import MotorcycleFactory, ShiftFactory
from tests.fleet_support import grant_fleet_scope
from tests.shift_support import close_event, make_check_items
from tests.sync_support import configure_clock_skew, event, make_phone

pytestmark = pytest.mark.django_db
NOW = datetime(2026, 11, 30, 15, tzinfo=UTC)


def change_event(shift, target, **changes):
    payload = {
        "from_motorcycle_code": shift.motorcycle.code,
        "from_odometer_km": 12_020,
        "to_motorcycle_code": target.code,
        "to_odometer_km": 5_000,
        "reason_code": "flat_tire",
        "note": "Rear tire punctured",
        "to_checks": [{"item": "tires", "result": "ok"}],
    }
    payload.update(changes)
    return event(
        type="shift.motorcycle_change",
        shift_id=str(shift.pk),
        device_time=NOW.isoformat(),
        payload=payload,
    )


@pytest.fixture
def setup_change(org_a, make_member, monkeypatch):
    monkeypatch.setattr(timezone, "now", lambda: NOW)
    phone = make_phone(
        lambda *args, **kwargs: grant_fleet_scope(make_member(*args, **kwargs)),
        org_a,
        ("field_event.sync", "field.bootstrap"),
    )
    seed_default_catalogs(org_a)
    make_check_items(org_a)
    shift = ShiftFactory(
        organization=org_a,
        courier=phone.user,
        device_id=phone.device_id,
        opened_at_device=NOW - timedelta(hours=1),
    )
    target = MotorcycleFactory(organization=org_a)
    return phone, shift, target


def sync_result(phone, sent):
    response = phone.sync([sent])
    assert response.status_code == 200, response.data
    return response.data["results"][0]


def test_change_is_atomic_and_replay_keeps_one_new_use_and_check(setup_change):
    phone, shift, target = setup_change
    original = shift.motorcycle
    sent = change_event(shift, target)
    result = sync_result(phone, sent)
    assert (result["status"], result["code"]) == ("accepted", "accepted")
    assert sync_result(phone, sent) == result
    shift.refresh_from_db()
    assert shift.motorcycle_id == target.pk
    assert shift.odometer_open_km == 12_000
    first, second = shift.motorcycle_uses.order_by("sequence")
    assert (first.motorcycle_id, first.start_km, first.end_km) == (original.pk, 12_000, 12_020)
    assert first.ended_event_id == second.started_event_id == UUID(sent["id"])
    assert first.ended_at_device == second.started_at_device == NOW
    assert (second.motorcycle_id, second.start_km, second.reason_code, second.note) == (
        target.pk,
        5_000,
        "flat_tire",
        "Rear tire punctured",
    )
    assert list(MotorcycleCheck.objects.filter(use=second).values_list("item__code", "result")) == [
        ("tires", "ok")
    ]
    source = FieldEvent.objects.get(pk=sent["id"])
    assert source.device_time == source.server_received_at == NOW


def test_database_refuses_a_current_motorcycle_without_a_matching_use_transition(setup_change):
    _phone, shift, target = setup_change
    with (
        pytest.raises(DatabaseError, match="audited open-use transition"),
        transaction.atomic(),
        connection.cursor() as cursor,
    ):
        cursor.execute(
            "UPDATE shifts_shift SET motorcycle_id=%s WHERE id=%s", [target.pk, shift.pk]
        )
    shift.refresh_from_db()
    assert shift.motorcycle_id != target.pk


def test_change_proof_preserves_a_legacy_uses_missing_start_author(setup_change, make_member):
    from reviews.inspection import inspect_shift, original_source_envelope

    phone, _shift, target = setup_change
    legacy_phone = make_phone(
        lambda *args, **kwargs: grant_fleet_scope(make_member(*args, **kwargs)),
        phone.organization,
    )
    legacy = ShiftFactory(
        organization=phone.organization,
        courier=legacy_phone.user,
        device_id=legacy_phone.device_id,
        created_by=None,
        opened_at_device=NOW - timedelta(hours=1),
    )
    sent = change_event(legacy, target)
    assert sync_result(legacy_phone, sent)["status"] == "accepted"
    source = FieldEvent.objects.get(pk=sent["id"])
    assert inspect_shift(source, original_source_envelope(source)).state == "complete_owned"
    assert legacy.motorcycle_uses.get(sequence=1).created_by_id is None


@pytest.mark.parametrize(
    ("changes", "code", "field"),
    [
        ({"to_motorcycle_code": "UNKNOWN"}, "motorcycle_unknown", None),
        ({"from_motorcycle_code": "UNKNOWN"}, "motorcycle_unknown", None),
        ({"from_odometer_km": 1_000_000}, "odometer_out_of_range", None),
        ({"to_odometer_km": 1_000_000}, "odometer_out_of_range", None),
        ({"reason_code": "unknown"}, "invalid_payload", "reason_code"),
        ({"reason_code": "other", "note": " "}, "invalid_payload", "note"),
        ({"to_checks": [{"item": "unknown", "result": "ok"}]}, "invalid_payload", "to_checks"),
        ({"to_checks": [{"item": "tires", "result": "ok"}] * 2}, "invalid_payload", "to_checks"),
    ],
)
def test_rejections_leave_the_original_use_open(setup_change, changes, code, field):
    phone, shift, target = setup_change
    result = sync_result(phone, change_event(shift, target, **changes))
    assert (result["status"], result["code"]) == ("rejected", code)
    if field:
        assert any(key.split(".")[0] == field for key in result["params"]["fields"])
    assert (
        ShiftMotorcycleUse.objects.filter(shift=shift, ended_event__isnull=True).get().sequence == 1
    )
    assert shift.motorcycle_uses.count() == 1


@pytest.mark.parametrize(
    "unavailable",
    [
        "blocked",
        "in_use",
        "foreign",
        "voided",
        "inactive_reason",
        "stale_from",
        "before_start",
    ],
)
def test_unavailable_motorcycles_and_invalid_boundaries(setup_change, org_b, unavailable):
    phone, shift, target = setup_change
    sent = change_event(shift, target)
    expected = "motorcycle_unknown"
    if unavailable == "blocked":
        target.is_blocked, target.blocked_reason = True, "out_of_service"
        target.save()
        expected = "motorcycle_blocked"
    elif unavailable == "in_use":
        ShiftFactory(organization=phone.organization, motorcycle=target)
        expected = "motorcycle_in_use"
    elif unavailable == "foreign":
        sent["payload"]["to_motorcycle_code"] = MotorcycleFactory(organization=org_b).code
    elif unavailable == "voided":
        target.voided_at, target.void_reason = NOW, "Retired"
        target.voided_by, target.void_reason_code = phone.user, "other"
        target.save()
    elif unavailable == "inactive_reason":
        CatalogItem.objects.filter(
            organization=phone.organization,
            catalog__slug="motorcycle-change-reason",
            code="flat_tire",
        ).update(is_active=False)
        expected = "invalid_payload"
    elif unavailable == "stale_from":
        sent["payload"]["from_motorcycle_code"] = MotorcycleFactory(
            organization=phone.organization
        ).code
        expected = "invalid_payload"
    else:
        sent["device_time"] = (shift.opened_at_device - timedelta(seconds=1)).isoformat()
        expected = "invalid_payload"
    result = sync_result(phone, sent)
    assert (result["status"], result["code"]) == ("rejected", expected)
    assert shift.motorcycle_uses.count() == 1


def test_same_motorcycle_is_invalid_at_the_payload_boundary():
    serializer = ShiftMotorcycleChangePayloadSerializer(
        data={
            "from_motorcycle_code": "M-1",
            "from_odometer_km": 12_020,
            "to_motorcycle_code": "M-1",
            "to_odometer_km": 12_020,
            "reason_code": "flat_tire",
            "to_checks": [],
        }
    )

    assert not serializer.is_valid()
    assert serializer.errors["to_motorcycle_code"][0].code == "same_motorcycle"


@pytest.mark.parametrize("shift_state", ["missing", "foreign_courier", "foreign_org", "closed"])
def test_change_requires_the_couriers_own_open_shift(setup_change, org_b, shift_state):
    phone, shift, target = setup_change
    sent = change_event(shift, target)
    if shift_state == "missing":
        sent.pop("shift_id")
        expected = "invalid_payload"
    elif shift_state in {"foreign_courier", "foreign_org"}:
        other = ShiftFactory(
            organization=org_b if shift_state == "foreign_org" else phone.organization
        )
        sent["shift_id"] = str(other.pk)
        expected = "shift_not_open"
    else:
        assert sync_result(phone, close_event(shift.pk))["status"] == "accepted"
        expected = "shift_not_open"
    result = sync_result(phone, sent)
    assert (result["status"], result["code"]) == ("rejected", expected)


@pytest.mark.parametrize("unavailable", ["inactive_center", "outside_scope"])
def test_replacement_allocation_must_be_active_and_accessible(setup_change, unavailable):
    phone, shift, target = setup_change
    original_center = Center.objects.create(organization=phone.organization, code="OLD", name="Old")
    target.center = Center.objects.create(
        organization=phone.organization,
        code="NEW",
        name="New",
        is_active=unavailable != "inactive_center",
    )
    target.save(update_fields=["center"])
    if unavailable == "outside_scope":
        shift.motorcycle.center = original_center
        shift.motorcycle.save(update_fields=["center"])
        profile = Membership.objects.get(
            organization=phone.organization, user=phone.user
        ).profiles.get()
        profile.scope = {
            "centers": {"mode": "selected", "ids": [str(original_center.pk)]},
            "quadrants": {"mode": "all", "ids": []},
        }
        profile.save(update_fields=["scope"])
    result = sync_result(phone, change_event(shift, target))
    assert (result["status"], result["code"]) == (
        "rejected",
        "center_inactive" if unavailable == "inactive_center" else "motorcycle_unknown",
    )
    assert shift.motorcycle_uses.count() == 1


@pytest.mark.parametrize("next_event", ["change", "close"])
def test_historical_motorcycle_outside_scope_does_not_block_current_use(setup_change, next_event):
    phone, shift, target = setup_change
    original = shift.motorcycle
    operational = Center.objects.create(
        organization=phone.organization, code="OPERATIONAL", name="Operational"
    )
    workshop = Center.objects.create(
        organization=phone.organization, code="WORKSHOP", name="Workshop"
    )
    for motorcycle in (original, target):
        motorcycle.center = operational
        motorcycle.save(update_fields=["center"])
    assert sync_result(phone, change_event(shift, target))["status"] == "accepted"
    shift.refresh_from_db()
    original.center = workshop
    original.save(update_fields=["center"])
    profile = Membership.objects.get(
        organization=phone.organization, user=phone.user
    ).profiles.get()
    profile.scope = {
        "centers": {"mode": "selected", "ids": [str(operational.pk)]},
        "quadrants": {"mode": "all", "ids": []},
    }
    profile.save(update_fields=["scope"])
    if next_event == "change":
        replacement = MotorcycleFactory(organization=phone.organization, center=operational)
        sent = change_event(shift, replacement, from_odometer_km=5_020)
    else:
        sent = close_event(shift.pk, odometer_km=5_020)
    sent["device_time"] = (NOW + timedelta(minutes=10)).isoformat()

    result = sync_result(phone, sent)

    assert (result["status"], result["code"]) == ("accepted", "accepted")
    shift.refresh_from_db()
    assert shift.motorcycle_uses.get(sequence=2).ended_event_id == UUID(sent["id"])
    assert shift.status == ("open" if next_event == "change" else "closed")


def test_motorcycle_change_cannot_be_voided_by_its_author(setup_change):
    phone, shift, target = setup_change
    changed = change_event(shift, target)
    assert sync_result(phone, changed)["status"] == "accepted"
    void = event(
        type="record.void",
        voids_event_id=changed["id"],
        payload={"reason_code": "other", "reason": "Incorrect motorcycle selection"},
    )
    result = sync_result(phone, void)
    assert (result["status"], result["code"]) == ("rejected", "shift_event_not_voidable")
    assert FieldEvent.objects.get(pk=changed["id"]).voided_at is None
    assert shift.motorcycle_uses.count() == 2


@pytest.mark.parametrize("observation", ["from_decreased", "to_decreased", "severe", "clock"])
def test_review_retains_the_source_without_changing_uses(setup_change, observation):
    phone, shift, target = setup_change
    changes = {}
    expected = "odometer_decreased"
    if observation == "from_decreased":
        changes["from_odometer_km"] = 11_999
    elif observation == "to_decreased":
        ShiftFactory(
            organization=phone.organization,
            motorcycle=target,
            is_closed=True,
            odometer_open_km=5_100,
            odometer_close_km=5_120,
        )
    elif observation == "severe":
        changes["to_checks"] = [{"item": "tires", "result": "severe"}]
        expected = "severe_check"
    else:
        configure_clock_skew(phone.organization)
        expected = "clock_skew"
    sent = change_event(shift, target, **changes)
    if observation == "clock":
        sent["device_time"] = (NOW + timedelta(hours=1)).isoformat()
    result = sync_result(phone, sent)
    assert (result["status"], result["code"]) == ("in_review", expected)
    shift.refresh_from_db()
    assert shift.motorcycle_id != target.pk
    assert shift.motorcycle_uses.count() == 1
    assert shift.motorcycle_uses.get().ended_event_id is None
    assert not MotorcycleCheck.objects.filter(use__shift=shift).exists()
    assert FieldEvent.objects.get(pk=sent["id"]).status == "in_review"
