"""Review preserves both allocations and the target motorcycle's severe hold (#389)."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from django.utils import timezone

from catalogs.seeds import seed_default_catalogs
from field_sync.models import FieldEvent
from organizations.models import Center, Membership
from reviews.actions import ReviewDecisionRequest, decide_review
from reviews.inspection import inspect_shift, original_source_envelope
from reviews.models import ReviewDependency, ReviewEffectReceipt, ReviewItem, ReviewSourceSnapshot
from reviews.safety import has_pending_severe
from reviews.scope import subject_facts, subject_facts_many
from shifts.models import MotorcycleBlockEvent, Shift
from tests.factories import MotorcycleFactory
from tests.fleet_support import grant_fleet_scope
from tests.review_support import audit_current_membership, reviewer
from tests.shift_support import all_ok_checks, make_check_items, open_event
from tests.sync_support import event, make_phone

pytestmark = pytest.mark.django_db
OPENED = datetime(2026, 11, 30, 8, tzinfo=UTC)
CHANGED = OPENED + timedelta(hours=1)
NOW = CHANGED + timedelta(hours=1)


@pytest.fixture
def frame(org_a, make_member, monkeypatch):
    monkeypatch.setattr(timezone, "now", lambda: OPENED - timedelta(hours=1))
    user, member = grant_fleet_scope(make_member(org_a, ("field_event.sync", "field.upload")))
    audit_current_membership(member)
    monkeypatch.setattr(timezone, "now", lambda: NOW)
    phone = make_phone(lambda *_args, **_kwargs: (user, member), org_a)
    seed_default_catalogs(org_a)
    make_check_items(org_a)
    centers = [
        Center.objects.create(organization=org_a, code=code, name=code) for code in ("FROM", "TO")
    ]
    old, target = [MotorcycleFactory(organization=org_a, center=center) for center in centers]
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
            "note": "The front tire was punctured",
            "to_motorcycle_code": target.code,
            "to_odometer_km": 5_000,
            "to_checks": all_ok_checks(),
        },
    )
    return SimpleNamespace(phone=phone, shift=shift, old=old, target=target, capture=capture)


def test_change_review_subjects_cover_both_motorcycles_and_pin_the_target(frame):
    result = frame.phone.sync([frame.capture])
    assert result.data["results"][0]["status"] == "accepted", result.data
    source = FieldEvent.objects.get(pk=frame.capture["id"])
    envelope = original_source_envelope(source)
    for facts in (
        subject_facts(frame.phone.organization, envelope),
        subject_facts_many(frame.phone.organization, [envelope])[source.pk],
    ):
        assert facts.resolved
        assert facts.resource_kind == "motorcycle"
        assert facts.resource_id == frame.target.pk
        assert facts.contexts == (
            {"center_id": str(frame.old.center_id), "quadrant_id": None},
            {"center_id": str(frame.target.center_id), "quadrant_id": None},
        )


def test_original_opening_and_change_remain_exact_after_a_later_change(frame):
    assert frame.phone.sync([frame.capture]).data["results"][0]["status"] == "accepted"
    source = FieldEvent.objects.get(pk=frame.capture["id"])
    frame.shift.refresh_from_db()
    assert (
        inspect_shift(
            frame.shift.opened_event, original_source_envelope(frame.shift.opened_event)
        ).state
        == "complete_owned"
    )
    later = event(
        type="shift.motorcycle_change",
        shift_id=str(frame.shift.pk),
        device_time=(CHANGED + timedelta(minutes=15)).isoformat(),
        payload={
            **frame.capture["payload"],
            "from_motorcycle_code": frame.target.code,
            "from_odometer_km": 5_020,
            "to_motorcycle_code": frame.old.code,
            "to_odometer_km": 12_020,
        },
    )
    assert frame.phone.sync([later]).data["results"][0]["status"] == "accepted"
    frame.shift.refresh_from_db()
    assert inspect_shift(source, original_source_envelope(source)).state == "complete_owned"


def test_change_retains_a_pending_opening_dependency_even_without_the_generic_shift_guard(
    org_a, make_member
):
    from tests.review_support import reviewed_open

    phone, old, opening_item, opening = reviewed_open(org_a, make_member)
    target = MotorcycleFactory(organization=org_a)
    capture = event(
        type="shift.motorcycle_change",
        shift_id=opening["shift_id"],
        device_time=(opening_item.field_event.device_time + timedelta(seconds=1)).isoformat(),
        payload={
            "from_motorcycle_code": old.code,
            "from_odometer_km": 12_020,
            "reason_code": "flat_tire",
            "to_motorcycle_code": target.code,
            "to_odometer_km": 5_000,
            "to_checks": all_ok_checks(),
        },
    )
    result = phone.sync([capture]).data["results"][0]
    assert (result["status"], result["code"]) == ("in_review", "causal_parent_pending")
    dependency = ReviewDependency.objects.get(source_event_id=capture["id"])
    assert dependency.kind == "shift"
    assert dependency.candidate_source_id == opening_item.field_event_id
    assert not Shift.objects.filter(pk=opening["shift_id"]).exists()


@pytest.mark.parametrize("observation", ["odometer_decreased", "severe_check"])
def test_review_acceptance_applies_the_original_change_once(frame, make_member, observation):
    if observation == "severe_check":
        frame.capture["payload"]["to_checks"][0]["result"] = "severe"
    else:
        frame.capture["payload"]["from_odometer_km"] = 11_999
    result = frame.phone.sync([frame.capture])
    assert result.data["results"][0]["code"] == observation, result.data
    item = ReviewItem.objects.get(field_event_id=frame.capture["id"])
    assert frame.shift.motorcycle_uses.count() == 1
    assert not MotorcycleBlockEvent.objects.filter(field_event=item.field_event).exists()
    snapshot = ReviewSourceSnapshot.objects.get(source_event=item.field_event)
    assert snapshot.resource_id == frame.target.pk
    assert snapshot.has_severe_observation is (observation == "severe_check")
    assert has_pending_severe(frame.target.pk) is (observation == "severe_check")
    assert not has_pending_severe(frame.old.pk)
    actor = reviewer(frame.phone.organization, make_member)
    decision = decide_review(
        actor,
        item.pk,
        ReviewDecisionRequest("accept", 0, "Original motorcycle change is valid", []),
    )
    frame.shift.refresh_from_db()
    assert frame.shift.motorcycle_id == frame.target.pk
    assert frame.shift.motorcycle_uses.count() == 2
    frame.target.refresh_from_db()
    frame.old.refresh_from_db()
    assert frame.target.is_blocked is (observation == "severe_check")
    assert not frame.old.is_blocked
    assert ReviewEffectReceipt.objects.get(source_event=item.field_event).decision_id == decision.pk
    assert not has_pending_severe(frame.target.pk)
    assert frame.phone.sync([frame.capture]).data["results"][0]["code"] == observation
    assert frame.shift.motorcycle_uses.count() == 2


def test_severe_change_terminal_void_requires_and_retains_target_inspection(frame, make_member):
    from fleet.services import append_service
    from reviews.contracts import SafetyDispositionRequest
    from reviews.models import ReviewSafetyDisposition
    from tests.uploads_support import verified_upload

    frame.capture["payload"]["to_checks"][0]["result"] = "severe"
    result = frame.phone.sync([frame.capture])
    assert result.data["results"][0]["code"] == "severe_check", result.data
    item = ReviewItem.objects.get(field_event_id=frame.capture["id"])
    actor = reviewer(frame.phone.organization, make_member)
    profile = Membership.objects.get(
        organization=actor.organization, user=actor.user
    ).profiles.get()
    profile.permission_codes += ["motorcycle.service_clear", "motorcycle.manage"]
    profile.save(update_fields=["permission_codes"])
    inspection = append_service(
        frame.target,
        actor.user,
        {
            "kind": "inspection",
            "performed_at": NOW.date(),
            "odometer_km": 5_000,
            "notes": "Current target inspection",
        },
    )
    upload = verified_upload(actor.organization, actor.user)
    decision = decide_review(
        actor,
        item.pk,
        ReviewDecisionRequest(
            "void",
            0,
            "Incorrect target checklist; inspection confirms safety",
            [upload.public_id],
            SafetyDispositionRequest(inspection.pk, True),
        ),
    )
    disposition = ReviewSafetyDisposition.objects.get(decision=decision)
    assert disposition.motorcycle_id == frame.target.pk
    assert disposition.inspection_id == inspection.pk
    assert decision.is_terminal
    assert not has_pending_severe(frame.target.pk)
    assert frame.shift.motorcycle_uses.count() == 1
    assert not ReviewEffectReceipt.objects.filter(source_event=item.field_event).exists()
