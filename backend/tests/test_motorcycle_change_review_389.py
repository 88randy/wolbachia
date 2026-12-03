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
from tests.factories import MotorcycleFactory, ShiftFactory
from tests.fleet_support import grant_fleet_scope
from tests.review_support import audit_current_membership, reviewer
from tests.shift_support import all_ok_checks, make_check_items, open_event
from tests.sync_support import event, make_phone, second_device_of

pytestmark = pytest.mark.django_db
OPENED = datetime(2026, 11, 30, 8, tzinfo=UTC)
CHANGED = OPENED + timedelta(hours=1)
NOW = CHANGED + timedelta(hours=1)


def retain_target_odometer_history(frame, target_start=20_000):
    ShiftFactory(
        organization=frame.phone.organization,
        code="JOR-HIST-CHANGE",
        motorcycle=frame.target,
        is_closed=True,
        opened_at_device=OPENED - timedelta(days=1),
        closed_at_device=OPENED - timedelta(hours=1),
        odometer_open_km=target_start + 1,
        odometer_close_km=target_start + 1,
    )
    frame.capture["payload"]["to_odometer_km"] = target_start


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
    from tests.shift_support import close_event

    closing = close_event(
        opening["shift_id"],
        odometer_km=5_030,
        device_time=(opening_item.field_event.device_time + timedelta(seconds=2)).isoformat(),
    )
    result = phone.sync([closing]).data["results"][0]
    assert (result["status"], result["code"]) == ("in_review", "causal_parent_pending")
    assert (
        str(ReviewDependency.objects.get(source_event_id=closing["id"]).candidate_source_id)
        == capture["id"]
    )
    from tests.test_fleet_b_05 import fuel

    loading = fuel(opening["shift_id"], target.code, 5_010)
    loading["device_time"] = (
        opening_item.field_event.device_time + timedelta(seconds=3)
    ).isoformat()
    assert phone.sync([loading]).data["results"][0]["code"] == "causal_parent_pending"
    assert ReviewSourceSnapshot.objects.get(source_event_id=loading["id"]).facts["owner"][
        "fuel"
    ] == {"version": 1, "available": False}


@pytest.mark.parametrize(
    "observation", ["odometer_decreased", "severe_check", "severe_check_with_decrease"]
)
def test_review_acceptance_applies_the_original_change_once(frame, make_member, observation):
    has_severe = observation in {"severe_check", "severe_check_with_decrease"}
    if has_severe:
        frame.capture["payload"]["to_checks"][0]["result"] = "severe"
    if observation != "severe_check":
        retain_target_odometer_history(frame, target_start=5_000)
    expected_code = "severe_check" if has_severe else "odometer_decreased"
    result = frame.phone.sync([frame.capture])
    assert result.data["results"][0]["code"] == expected_code, result.data
    item = ReviewItem.objects.get(field_event_id=frame.capture["id"])
    assert frame.shift.motorcycle_uses.count() == 1
    assert not MotorcycleBlockEvent.objects.filter(field_event=item.field_event).exists()
    snapshot = ReviewSourceSnapshot.objects.get(source_event=item.field_event)
    assert snapshot.resource_id == frame.target.pk
    assert snapshot.has_severe_observation is has_severe
    assert has_pending_severe(frame.target.pk) is has_severe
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
    assert frame.target.is_blocked is has_severe
    assert not frame.old.is_blocked
    assert ReviewEffectReceipt.objects.get(source_event=item.field_event).decision_id == decision.pk
    assert not has_pending_severe(frame.target.pk)
    assert frame.phone.sync([frame.capture]).data["results"][0]["code"] == expected_code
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


def dependent_capture(frame, kind):
    from tests.shift_support import close_event
    from tests.test_fleet_b_05 import fuel

    captured_at = (CHANGED + timedelta(minutes=10)).isoformat()
    if kind == "shift.close":
        return close_event(frame.shift.pk, odometer_km=20_030, device_time=captured_at)
    if kind == "fuel.load":
        return {**fuel(frame.shift.pk, frame.target.code, 20_010), "device_time": captured_at}
    replacement = MotorcycleFactory(organization=frame.phone.organization)
    return event(
        type="shift.motorcycle_change",
        shift_id=str(frame.shift.pk),
        device_time=captured_at,
        payload={
            **frame.capture["payload"],
            "from_motorcycle_code": frame.target.code,
            "from_odometer_km": 20_020,
            "to_motorcycle_code": replacement.code,
            "to_odometer_km": 30_000,
        },
    )


@pytest.mark.parametrize("kind", ["fuel.load", "shift.motorcycle_change", "shift.close"])
@pytest.mark.parametrize("decision_kind", ["accept", "void"])
def test_pending_change_quarantines_later_capture_until_its_exact_parent_is_accepted(
    frame, make_member, kind, decision_kind
):
    from fleet.models import FuelLoad
    from reviews.exceptions import ReviewBlockedError
    from reviews.models import ReviewDependencyResolution

    retain_target_odometer_history(frame)
    assert frame.phone.sync([frame.capture]).data["results"][0]["code"] == "odometer_decreased"
    capture = dependent_capture(frame, kind)
    result = frame.phone.sync([capture]).data["results"][0]
    assert (result["status"], result["code"]) == ("in_review", "causal_parent_pending")
    parent_item = ReviewItem.objects.get(field_event_id=frame.capture["id"])
    child_item = ReviewItem.objects.get(field_event_id=capture["id"])
    dependency = ReviewDependency.objects.get(source_event=child_item.field_event)
    assert dependency.kind == "shift"
    assert dependency.declared_id == frame.shift.pk
    assert dependency.candidate_source_id == parent_item.field_event_id
    frame.shift.refresh_from_db()
    assert (frame.shift.status, frame.shift.motorcycle_id) == ("open", frame.old.pk)
    assert frame.shift.motorcycle_uses.count() == 1
    assert frame.shift.motorcycle_uses.get().end_km is None
    assert not FuelLoad.objects.filter(event_id=capture["id"]).exists()

    actor = reviewer(frame.phone.organization, make_member)
    accept = ReviewDecisionRequest("accept", 0, "Resolve the exact causal motorcycle change", [])
    with pytest.raises(ReviewBlockedError):
        decide_review(actor, child_item.pk, accept)
    decide_review(
        actor,
        parent_item.pk,
        ReviewDecisionRequest(decision_kind, 0, "Verify the original change capture", []),
    )
    assert not ReviewEffectReceipt.objects.filter(source_event=child_item.field_event).exists()
    if decision_kind == "void":
        if kind == "shift.close":
            decide_review(actor, child_item.pk, accept)
            frame.shift.refresh_from_db()
            assert frame.shift.status == "closed"
            assert frame.shift.motorcycle_uses.get().end_km == 20_030
            return
        with pytest.raises(ReviewBlockedError) as blocked:
            decide_review(actor, child_item.pk, accept)
        assert "causal_parent_pending" not in [
            entry["reason"] for entry in blocked.value.blocked_by
        ]
        discarded = decide_review(
            actor,
            child_item.pk,
            ReviewDecisionRequest(
                "void", 0, "Discard capture whose causal change was rejected", []
            ),
        )
        assert discarded.is_terminal
        assert not ReviewDependencyResolution.objects.filter(dependency=dependency).exists()
        assert frame.shift.motorcycle_uses.count() == 1
        return

    decide_review(actor, child_item.pk, accept)
    resolution = ReviewDependencyResolution.objects.get(dependency=dependency)
    assert resolution.parent_source_id == parent_item.field_event_id
    assert resolution.parent_effect_receipt.source_event_id == parent_item.field_event_id
    frame.shift.refresh_from_db()
    uses = list(frame.shift.motorcycle_uses.order_by("sequence"))
    assert (uses[0].motorcycle_id, uses[0].end_km) == (frame.old.pk, 12_020)
    assert uses[1].motorcycle_id == frame.target.pk
    if kind == "fuel.load":
        load = FuelLoad.objects.get(event_id=capture["id"])
        assert (load.motorcycle_id, load.odometer_km) == (frame.target.pk, 20_010)
    elif kind == "shift.close":
        assert (frame.shift.status, uses[1].end_km) == ("closed", 20_030)
    else:
        assert (len(uses), uses[1].end_km, uses[2].start_km) == (3, 20_020, 30_000)


@pytest.mark.parametrize("observation", ["severe_check", "clock_skew"])
def test_each_review_cause_of_a_change_is_a_causal_parent(frame, observation):
    from tests.sync_support import configure_clock_skew

    overrides = {}
    if observation == "severe_check":
        frame.capture["payload"]["to_checks"][0]["result"] = "severe"
    else:
        configure_clock_skew(frame.phone.organization)
        overrides["sent_at"] = (NOW - timedelta(hours=1)).isoformat()
    assert frame.phone.sync([frame.capture], **overrides).data["results"][0]["code"] == observation
    result = frame.phone.sync([dependent_capture(frame, "shift.close")]).data["results"][0]
    assert (result["status"], result["code"]) == ("in_review", "causal_parent_pending")


def test_shift_dependency_uses_exact_change_type_and_strictly_earlier_device_time(frame):
    from tests.factories import FieldEventFactory
    from tests.test_fleet_b_05 import fuel

    FieldEventFactory(
        organization=frame.phone.organization,
        created_by=frame.phone.user,
        device_id=frame.phone.device_id,
        shift_id=frame.shift.pk,
        type="unregistered.motorcycle_change",
        status="in_review",
        status_code="clock_skew",
        device_time=CHANGED - timedelta(minutes=1),
    )
    frame.capture["payload"]["from_odometer_km"] = 11_999
    assert frame.phone.sync([frame.capture]).data["results"][0]["code"] == "odometer_decreased"
    earlier = fuel(frame.shift.pk, frame.old.code, 12_010)
    earlier["device_time"] = CHANGED.isoformat()
    assert frame.phone.sync([earlier]).data["results"][0]["status"] == "accepted"


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("first", ["capture", "decision"])
@pytest.mark.parametrize("decision_kind", ["accept", "void"])
@pytest.mark.parametrize("kind", ["fuel.load", "shift.motorcycle_change", "shift.close"])
def test_change_decision_and_later_capture_serialize_in_both_winner_orders(
    frame, make_member, monkeypatch, first, decision_kind, kind
):
    import threading
    from concurrent.futures import ThreadPoolExecutor

    from django.db import connection

    from field_sync.exceptions import SyncInProgressError
    from reviews import history, source_store

    retain_target_odometer_history(frame)
    assert frame.phone.sync([frame.capture]).data["results"][0]["code"] == "odometer_decreased"
    parent = ReviewItem.objects.get(field_event_id=frame.capture["id"])
    actor = reviewer(frame.phone.organization, make_member)
    capture = dependent_capture(frame, kind)
    request = ReviewDecisionRequest(decision_kind, 0, "Check change against concurrent capture", [])
    meeting = threading.Barrier(2, timeout=10)
    release = threading.Event()
    stored = source_store.store_source_facts
    published = history.publish_review_decision

    def retain_capture(batch, envelope, source, prepared):
        stored(batch, envelope, source, prepared)
        if first == "capture" and str(source.pk) == capture["id"]:
            meeting.wait()
            assert release.wait(timeout=10)

    def retain_decision(decision, source):
        published(decision, source)
        if first == "decision" and source.pk == parent.field_event_id:
            meeting.wait()
            assert release.wait(timeout=10)

    monkeypatch.setattr(source_store, "store_source_facts", retain_capture)
    monkeypatch.setattr(history, "publish_review_decision", retain_decision)
    contenders = {
        "capture": lambda: frame.phone.sync([capture]),
        "decision": lambda: decide_review(actor, parent.pk, request),
    }

    def run_winner():
        try:
            return contenders[first]()
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=1) as pool:
        job = pool.submit(run_winner)
        try:
            meeting.wait()
            if first == "capture":
                with pytest.raises(SyncInProgressError):
                    decide_review(actor, parent.pk, request)
            else:
                refused = frame.phone.sync([capture])
                assert (refused.status_code, refused.data["code"]) == (429, "sync_in_progress")
                assert not FieldEvent.objects.filter(pk=capture["id"]).exists()
        finally:
            release.set()
        winner = job.result(timeout=10)
    monkeypatch.setattr(source_store, "store_source_facts", stored)
    monkeypatch.setattr(history, "publish_review_decision", published)
    if first == "capture":
        result = winner.data["results"][0]
        decide_review(actor, parent.pk, request)
    else:
        result = frame.phone.sync([capture]).data["results"][0]
    if first == "decision":
        expected_status = (
            "accepted" if decision_kind == "accept" or kind == "shift.close" else "rejected"
        )
        assert result["status"] == expected_status
        assert result["code"] != "causal_parent_pending"
    else:
        assert (result["status"], result["code"]) == ("in_review", "causal_parent_pending")
        resolve_racing_capture(actor, capture, decision_kind)
    frame.shift.refresh_from_db()
    uses = list(frame.shift.motorcycle_uses.order_by("sequence"))
    if decision_kind == "accept":
        assert (uses[0].motorcycle_id, uses[0].end_km) == (frame.old.pk, 12_020)
        assert (uses[1].motorcycle_id, uses[1].start_km) == (frame.target.pk, 20_000)
        expected = {
            "fuel.load": ("open", 2, None),
            "shift.motorcycle_change": ("open", 3, None),
            "shift.close": ("closed", 2, 20_030),
        }
        assert (frame.shift.status, len(uses), uses[-1].end_km) == expected[kind]
    else:
        expected = ("closed", 1, 20_030) if kind == "shift.close" else ("open", 1, None)
        assert (frame.shift.status, len(uses), uses[0].end_km) == expected


def resolve_racing_capture(actor, capture, decision_kind):
    from reviews.exceptions import ReviewBlockedError

    item = ReviewItem.objects.get(field_event_id=capture["id"])
    accept = ReviewDecisionRequest("accept", 0, "Resolve the captured dependent event", [])
    if decision_kind == "accept" or capture["type"] == "shift.close":
        decide_review(actor, item.pk, accept)
        return
    with pytest.raises(ReviewBlockedError) as blocked:
        decide_review(actor, item.pk, accept)
    assert "causal_parent_pending" not in [entry["reason"] for entry in blocked.value.blocked_by]
    decide_review(
        actor,
        item.pk,
        ReviewDecisionRequest("void", 0, "Discard rejected change's dependent capture", []),
    )


@pytest.mark.parametrize("held", [False, True])
def test_voided_change_releases_close_on_real_use_and_next_day_open(
    frame, make_member, monkeypatch, held
):
    from tests.shift_support import close_event

    frame.capture["payload"]["from_odometer_km"] = 11_999
    assert frame.phone.sync([frame.capture]).data["results"][0]["code"] == "odometer_decreased"
    parent = ReviewItem.objects.get(field_event_id=frame.capture["id"])
    closing = close_event(
        frame.shift.pk,
        odometer_km=12_050,
        device_time=(CHANGED + timedelta(minutes=10)).isoformat(),
    )
    if held:
        assert frame.phone.sync([closing]).data["results"][0]["code"] == "causal_parent_pending"
    actor = reviewer(frame.phone.organization, make_member)
    decide_review(actor, parent.pk, ReviewDecisionRequest("void", 0, "Discard invalid change", []))
    if held:
        child = ReviewItem.objects.get(field_event_id=closing["id"])
        decide_review(actor, child.pk, ReviewDecisionRequest("accept", 0, "Close actual use A", []))
        assert ReviewEffectReceipt.objects.filter(source_event_id=closing["id"]).exists()
    else:
        result = frame.phone.sync([closing]).data["results"][0]
        assert (result["status"], result["code"]) == ("accepted", "accepted")
    frame.shift.refresh_from_db()
    use = frame.shift.motorcycle_uses.get()
    assert (frame.shift.status, use.motorcycle_id, use.end_km) == ("closed", frame.old.pk, 12_050)
    monkeypatch.setattr(timezone, "now", lambda: NOW + timedelta(days=1))
    opening = open_event(
        frame.old.code,
        payload_odometer_km=12_050,
        device_time=(OPENED + timedelta(days=1)).isoformat(),
    )
    next_day_phone = second_device_of(frame.phone)
    response = next_day_phone.sync([opening])
    assert response.status_code == 200, response.data
    assert response.data["results"][0]["status"] == "accepted"


def test_pending_change_lookup_costs_the_same_queries_for_one_event_or_many(frame):
    """#424: `pending_shift_change` is one query per sync batch, not one per event and phase."""
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    from tests.test_fleet_b_05 import fuel

    frame.capture["payload"]["from_odometer_km"] = 11_999
    assert frame.phone.sync([frame.capture]).data["results"][0]["code"] == "odometer_decreased"

    def lookups(count, first_km):
        batch = [
            {
                **fuel(frame.shift.pk, frame.target.code, first_km + index),
                "device_time": (CHANGED + timedelta(minutes=10 + index)).isoformat(),
            }
            for index in range(count)
        ]
        with CaptureQueriesContext(connection) as captured:
            results = frame.phone.sync(batch).data["results"]
        assert {(row["status"], row["code"]) for row in results} == {
            ("in_review", "causal_parent_pending")
        }
        marker = "\"type\" = 'shift.motorcycle_change'"
        return sum(marker in query["sql"] for query in captured)

    one = lookups(1, 20_010)
    many = lookups(6, 20_100)

    assert many == one
    assert 1 <= one <= 3  # two preparation passes and the ingest, whatever the number of events
