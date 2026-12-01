"""Causal fuel children use real motorcycle history, independent of decision order."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from django.utils import timezone

from catalogs.seeds import seed_default_catalogs
from fleet.models import FuelLoad
from reviews.actions import ReviewDecisionRequest, decide_review
from reviews.exceptions import ReviewBlockedError
from reviews.models import ReviewEffectReceipt, ReviewItem, ReviewSourceSnapshot
from shifts.models import Shift
from tests.factories import MotorcycleFactory, ShiftFactory
from tests.fleet_support import grant_fleet_scope
from tests.review_support import audit_current_membership, reviewer
from tests.shift_support import all_ok_checks, close_event, make_check_items, open_event
from tests.sync_support import event, make_phone
from tests.test_fleet_b_05 import fuel

pytestmark = pytest.mark.django_db
OPENED = datetime(2026, 11, 30, 8, tzinfo=UTC)
CHANGED = OPENED + timedelta(hours=1)
NOW = CHANGED + timedelta(hours=1)


@pytest.fixture
def fuel_change(org_a, make_member, monkeypatch):
    monkeypatch.setattr(timezone, "now", lambda: OPENED - timedelta(hours=2))
    user, member = grant_fleet_scope(make_member(org_a, ("field_event.sync", "field.upload")))
    audit_current_membership(member)
    monkeypatch.setattr(timezone, "now", lambda: NOW)
    phone = make_phone(lambda *_args, **_kwargs: (user, member), org_a)
    seed_default_catalogs(org_a)
    make_check_items(org_a)
    old, target = [MotorcycleFactory(organization=org_a) for _ in range(2)]
    ShiftFactory(
        code="JOR-HIST-FUEL",
        organization=org_a,
        motorcycle=target,
        is_closed=True,
        opened_at_device=OPENED - timedelta(hours=2),
        closed_at_device=OPENED - timedelta(hours=1),
        odometer_open_km=19_990,
        odometer_close_km=20_005,
    )
    opening = open_event(old.code, device_time=OPENED.isoformat())
    assert phone.sync([opening]).data["results"][0]["status"] == "accepted"
    shift = Shift.objects.get(pk=opening["shift_id"])
    capture = event(
        type="shift.motorcycle_change",
        shift_id=str(shift.pk),
        device_time=CHANGED.isoformat(),
        payload={
            "from_motorcycle_code": old.code,
            "from_odometer_km": 12_020,
            "reason_code": "flat_tire",
            "to_motorcycle_code": target.code,
            "to_odometer_km": 20_000,
            "to_checks": all_ok_checks(),
        },
    )
    assert phone.sync([capture]).data["results"][0]["code"] == "odometer_decreased"
    return SimpleNamespace(phone=phone, shift=shift, old=old, target=target, capture=capture)


def accept(actor, capture):
    item = ReviewItem.objects.get(field_event_id=capture["id"])
    return decide_review(
        actor, item.pk, ReviewDecisionRequest("accept", 0, "Verify the original capture", [])
    )


@pytest.mark.parametrize("decision_order", [(0, 1), (1, 0)])
@pytest.mark.parametrize("close_first", [False, True])
def test_held_fuel_siblings_accept_in_either_order_after_change_and_optional_close(
    fuel_change, make_member, decision_order, close_first
):
    frame = fuel_change
    children = [
        {
            **fuel(frame.shift.pk, frame.target.code, km),
            "device_time": (CHANGED + timedelta(minutes=position + 1)).isoformat(),
        }
        for position, km in enumerate((20_010, 20_020))
    ]
    closing = close_event(
        frame.shift.pk,
        odometer_km=20_030,
        device_time=(CHANGED + timedelta(minutes=3)).isoformat(),
    )
    captures = [*children, closing] if close_first else children
    assert [result["code"] for result in frame.phone.sync(captures).data["results"]] == [
        "causal_parent_pending"
    ] * len(captures)
    actor = reviewer(frame.phone.organization, make_member)
    accept(actor, frame.capture)
    assert not FuelLoad.objects.filter(event_id__in=[child["id"] for child in children]).exists()
    if close_first:
        accept(actor, closing)
    for position in decision_order:
        accept(actor, children[position])

    loads = FuelLoad.objects.filter(event_id__in=[child["id"] for child in children])
    assert list(loads.order_by("odometer_km").values_list("odometer_km", flat=True)) == [
        20_010,
        20_020,
    ]
    assert set(loads.values_list("motorcycle_id", flat=True)) == {frame.target.pk}
    assert (
        ReviewEffectReceipt.objects.filter(
            source_event_id__in=[child["id"] for child in children]
        ).count()
        == 2
    )
    frame.shift.refresh_from_db()
    assert frame.shift.status == ("closed" if close_first else "open")


def test_held_original_motorcycle_fuel_is_decidable_after_change_is_voided(
    fuel_change, make_member
):
    frame = fuel_change
    child = {
        **fuel(frame.shift.pk, frame.old.code, 12_030),
        "device_time": (CHANGED + timedelta(minutes=1)).isoformat(),
    }
    assert frame.phone.sync([child]).data["results"][0]["code"] == "causal_parent_pending"
    assert ReviewSourceSnapshot.objects.get(source_event_id=child["id"]).facts["owner"]["fuel"] == {
        "version": 1,
        "available": False,
    }
    actor = reviewer(frame.phone.organization, make_member)
    parent_item = ReviewItem.objects.get(field_event_id=frame.capture["id"])
    decide_review(
        actor,
        parent_item.pk,
        ReviewDecisionRequest("void", 0, "Discard the incorrect motorcycle change", []),
    )
    assert not FuelLoad.objects.filter(event_id=child["id"]).exists()
    accept(actor, child)
    load = FuelLoad.objects.get(event_id=child["id"])
    assert (load.motorcycle_id, load.odometer_km) == (frame.old.pk, 12_030)


def test_held_fuel_still_blocks_a_genuine_capture_time_odometer_decrease(fuel_change, make_member):
    frame = fuel_change
    child = {
        **fuel(frame.shift.pk, frame.target.code, 20_004),
        "device_time": (CHANGED + timedelta(minutes=1)).isoformat(),
    }
    assert frame.phone.sync([child]).data["results"][0]["code"] == "causal_parent_pending"
    actor = reviewer(frame.phone.organization, make_member)
    accept(actor, frame.capture)
    with pytest.raises(ReviewBlockedError) as blocked:
        accept(actor, child)
    assert [item["reason"] for item in blocked.value.blocked_by] == ["odometer_decreased"]
    assert not FuelLoad.objects.filter(event_id=child["id"]).exists()
    assert not ReviewEffectReceipt.objects.filter(source_event_id=child["id"]).exists()
