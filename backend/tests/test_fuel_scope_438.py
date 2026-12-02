"""#438: fuel uses current paired center authority, or retained historical review authority."""

from contextlib import contextmanager
from datetime import UTC, datetime, timedelta

import pytest
from django.utils import timezone

from fleet.models import FuelLoad
from organizations.models import Center, all_scope
from reviews.actions import ReviewDecisionRequest, decide_review
from reviews.models import ReviewEffectReceipt, ReviewItem
from tests.factories import MotorcycleFactory
from tests.fleet_support import grant_fleet_scope
from tests.review_support import audit_current_membership, reviewer
from tests.shift_support import open_event
from tests.sync_support import configure_clock_skew, make_phone
from tests.test_fleet_b_05 import fuel

pytestmark = pytest.mark.django_db
CAPTURED_AT = datetime(2026, 11, 30, 10, tzinfo=UTC)


def center_scope(center):
    return {
        "centers": {"mode": "selected", "ids": [str(center.pk)]},
        "quadrants": {"mode": "all", "ids": []},
    }


@pytest.fixture
def fuel_shift(org_a, make_member, monkeypatch, request):
    monkeypatch.setattr(timezone, "now", lambda: CAPTURED_AT - timedelta(hours=2))
    user, member = grant_fleet_scope(make_member(org_a, ("field_event.sync",)))
    assigned = Center.objects.create(organization=org_a, code="A", name="Assigned center")
    other = Center.objects.create(organization=org_a, code="B", name="Other center")
    member.scope = all_scope() if getattr(request, "param", False) else center_scope(assigned)
    member.save(update_fields=["scope"])
    audit_current_membership(member)
    motorcycle = MotorcycleFactory(organization=org_a, center=assigned)
    monkeypatch.setattr(timezone, "now", lambda: CAPTURED_AT)
    phone = make_phone(lambda *_args, **_kwargs: (user, member), org_a)
    opening = open_event(motorcycle.code, payload_checks=[])
    assert phone.sync([opening]).data["results"][0]["status"] == "accepted"
    return phone, member, motorcycle, opening["shift_id"], other


@pytest.mark.parametrize("scope_mode", ["other", "none", "empty"])
def test_fuel_rejects_lost_current_center_scope_without_writing_or_disclosing(
    fuel_shift, scope_mode
):
    phone, member, motorcycle, shift_id, other = fuel_shift
    member.scope = center_scope(other)
    if scope_mode != "other":
        member.scope["centers"] = {
            "mode": "selected" if scope_mode == "empty" else "none",
            "ids": [],
        }
    member.save(update_fields=["scope"])

    response = phone.sync([fuel(shift_id, motorcycle.code, 12001)])

    assert response.status_code == 200, response.data
    (result,) = response.data["results"]
    assert (result["status"], result["code"], result["params"]) == (
        "rejected",
        "motorcycle_unknown",
        {},
    )
    assert not FuelLoad.objects.exists()


@pytest.mark.parametrize("has_all_grant", [False, True])
def test_unassigned_fuel_motorcycle_requires_explicit_all_center_grant(fuel_shift, has_all_grant):
    phone, member, motorcycle, shift_id, _other = fuel_shift
    motorcycle.center = None
    motorcycle.save(update_fields=["center"])
    if has_all_grant:
        member.scope = all_scope()
        member.save(update_fields=["scope"])

    capture = fuel(shift_id, motorcycle.code, 12001)
    (result,) = phone.sync([capture]).data["results"]

    assert (result["status"], result["code"]) == (
        ("accepted", "accepted") if has_all_grant else ("rejected", "motorcycle_unknown")
    )
    assert FuelLoad.objects.filter(event_id=capture["id"]).exists() == has_all_grant


def test_fuel_unknown_and_foreign_motorcycles_share_the_nondisclosing_refusal(fuel_shift, org_b):
    phone, _member, _motorcycle, shift_id, _other = fuel_shift
    foreign = MotorcycleFactory(organization=org_b)
    captures = [fuel(shift_id, code, 12001) for code in ("UNKNOWN-MOTO", foreign.code)]
    unknown, other_org = phone.sync(captures).data["results"]

    assert (unknown["status"], unknown["params"]) == ("rejected", {})
    assert (unknown["status"], unknown["code"], unknown["params"]) == (
        other_org["status"],
        other_org["code"],
        other_org["params"],
    )
    assert not FuelLoad.objects.exists()


def test_fuel_rechecks_scope_after_acquiring_the_motorcycle_lock(fuel_shift, monkeypatch):
    from fleet import fuel_services

    phone, member, motorcycle, shift_id, other = fuel_shift
    original_lock = fuel_services.lock_motorcycle

    @contextmanager
    def narrow_scope_under_lock(candidate):
        with original_lock(candidate) as locked:
            member.scope = center_scope(other)
            member.save(update_fields=["scope"])
            yield locked

    monkeypatch.setattr(fuel_services, "lock_motorcycle", narrow_scope_under_lock)
    (result,) = phone.sync([fuel(shift_id, motorcycle.code, 12001)]).data["results"]

    assert (result["status"], result["code"]) == ("rejected", "motorcycle_unknown")
    assert not FuelLoad.objects.exists()


@pytest.mark.parametrize("fuel_shift", [True], indirect=True)
def test_accepting_held_fuel_uses_historical_scope_after_current_scope_is_narrowed(
    fuel_shift, make_member
):
    phone, member, motorcycle, shift_id, other = fuel_shift
    configure_clock_skew(phone.organization)
    capture = fuel(shift_id, motorcycle.code, 12001)
    (result,) = phone.sync([capture], sent_at=(CAPTURED_AT + timedelta(days=1)).isoformat()).data[
        "results"
    ]
    assert (result["status"], result["code"]) == ("in_review", "clock_skew")
    assert not FuelLoad.objects.exists()
    member.scope = center_scope(other)
    member.save(update_fields=["scope"])
    item = ReviewItem.objects.get(field_event_id=capture["id"])

    decide_review(
        reviewer(phone.organization, make_member),
        item.pk,
        ReviewDecisionRequest("accept", 0, "Confirmed the original capture and clock"),
    )

    assert FuelLoad.objects.filter(event_id=capture["id"], motorcycle=motorcycle).exists()
    assert ReviewEffectReceipt.objects.filter(source_event_id=capture["id"]).exists()
    item.field_event.refresh_from_db()
    assert item.field_event.status == "in_review"
