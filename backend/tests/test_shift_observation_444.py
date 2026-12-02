"""W29 observation loop (#444): observe returns the shift to the courier, who replies from the phone.

Covers the sync event `shift.observation_reply` (idempotent replay, ownership, supersession),
the observed -> replied -> approved / re-observed state machine, the operation notices and who
receives them, and the constant-query work summary.
"""

from dataclasses import replace
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from accounts.models import Device
from field_sync.cursor import decode_cursor
from field_sync.envelope import EventEnvelope, describe_payload
from field_sync.models import CourierChange, EventStatus
from field_sync.services import bootstrap_bundle, sync_batch
from notifications.codes import CODE_KINDS, validate_message
from notifications.models import Notification, OperationNotification
from notifications.operations import Notice, deliver, notify_silent_devices
from notifications.selectors import inbox_rows
from organizations.models import Membership, all_scope
from reviews.models import ShiftDecision, ShiftObservationReply
from shifts.validation import ShiftDecisionRequest, decide_shift, validation_projection
from tests.factories import (
    DeviceSessionFactory,
    FieldEventFactory,
    MembershipFactory,
    ProfileFactory,
    ShiftFactory,
)
from tests.fleet_support import grant_fleet_scope
from tests.ovitrap_support import CAPTURED, setup_field
from tests.review_support import audit_current_membership, reviewer

pytestmark = pytest.mark.django_db

REASON = "The close odometer needs a photo"


def build_courier(*, has_phone=True):
    """A courier with notification read access, a closed shift and, optionally, a phone session."""
    field = setup_field()
    field.profile.permission_codes += ["field.bootstrap", "notification.read", "shift.read"]
    field.profile.save(update_fields=["permission_codes"])
    grant_fleet_scope((field.batch.user, field.membership))
    audit_current_membership(field.membership)
    if has_phone:
        DeviceSessionFactory(
            organization=field.batch.organization, user=field.batch.user, device=field.batch.device
        )
    field.shift = ShiftFactory(
        organization=field.batch.organization,
        is_closed=True,
        courier=field.batch.user,
        device=field.batch.device,
    )
    return field


@pytest.fixture
def courier():
    return build_courier()


def supervisor_of(field, make_member):
    actor = reviewer(field.batch.organization, make_member)
    return actor, Membership.objects.get(user=actor.user, organization=field.batch.organization)


def observe(actor, shift, revision=0):
    return decide_shift(actor, shift.pk, ShiftDecisionRequest("observe", revision, REASON))


def approve(actor, shift, revision):
    return decide_shift(actor, shift.pk, ShiftDecisionRequest("approve", revision, REASON))


def reply_event(field, decision, **overrides):
    payload = {"decision_id": str(decision.pk), "note": "Photo of the odometer retaken"}
    payload |= overrides.pop("payload", {})
    values = {
        "index": 0,
        "id": uuid4(),
        "type": "shift.observation_reply",
        "schema_version": 1,
        "device_time": CAPTURED,
        "payload": payload,
        "payload_info": describe_payload(payload),
        "rules_version": "phone-rules-historical",
        "catalog_version": field.catalog_version,
        "manual_capture": False,
        "shift_id": field.shift.pk,
    }
    return EventEnvelope(**{**values, **overrides})


def send(batch, sent):
    return sync_batch(batch, [sent], None).results[0]


def notices(member, code):
    return Notification.objects.filter(recipient=member, code=code)


def test_observe_notifies_the_courier_once_and_the_next_sync_page_carries_it(courier, make_member):
    actor, _supervisor = supervisor_of(courier, make_member)
    cursor = bootstrap_bundle(courier.batch)["cursor"]
    decision = observe(actor, courier.shift)

    assert notices(courier.membership, "shift.observed").count() == 1
    page = sync_batch(
        courier.batch,
        [],
        decode_cursor(cursor, courier.batch.organization.pk, courier.batch.user.pk),
    ).changes
    [change] = page.notifications
    assert change["data"]["code"] == "shift.observed"
    assert change["data"]["params"] == {
        "shift_id": str(courier.shift.pk),
        "decision_id": str(decision.pk),
    }
    assert change["data"]["object_ref"]["kind"] == "shift"

    # Producers are idempotent per decision: a replay publishes nothing new.
    from notifications.operations import notify_shift_decision

    notify_shift_decision(decision)
    assert notices(courier.membership, "shift.observed").count() == 1
    assert OperationNotification.objects.filter(code="shift.observed").count() == 1

    approval = approve(actor, courier.shift, 1)
    assert notices(courier.membership, "shift.approved").count() == 1
    assert approval.kind == "approve"


def test_reply_is_accepted_once_for_the_latest_observation_and_replays_idempotently(
    courier, make_member
):
    actor, supervisor = supervisor_of(courier, make_member)
    decision = observe(actor, courier.shift)
    assert validation_projection(courier.shift)["courier_state"] == "awaiting_courier"
    sent = reply_event(courier, decision)

    assert send(courier.batch, sent).status == "accepted"
    assert send(courier.batch, sent).status == "accepted"  # replay of the same event id
    [reply] = ShiftObservationReply.objects.all()
    assert (reply.decision_id, reply.shift_id, reply.note) == (
        decision.pk,
        courier.shift.pk,
        "Photo of the odometer retaken",
    )
    assert notices(supervisor, "shift.reply_received").count() == 1
    assert validation_projection(courier.shift)["courier_state"] == "reply_received"


@pytest.mark.parametrize("payload", [{"note": ""}, {"note": "  "}])
def test_reply_needs_a_note_or_evidence(courier, make_member, payload):
    actor, _supervisor = supervisor_of(courier, make_member)
    decision = observe(actor, courier.shift)
    result = send(courier.batch, reply_event(courier, decision, payload=payload))
    assert (result.status, result.code) == ("rejected", "invalid_payload")
    assert not ShiftObservationReply.objects.exists()


def test_reply_with_only_evidence_is_accepted(courier, make_member):
    actor, _supervisor = supervisor_of(courier, make_member)
    decision = observe(actor, courier.shift)
    sent = reply_event(courier, decision, payload={"note": "", "evidence_ids": [str(uuid4())]})
    assert send(courier.batch, sent).status == "accepted"
    assert ShiftObservationReply.objects.get().evidence_ids != []


def test_state_machine_observed_replied_approved_or_reobserved(courier, make_member):
    actor, _supervisor = supervisor_of(courier, make_member)
    first = observe(actor, courier.shift)
    assert send(courier.batch, reply_event(courier, first)).status == "accepted"

    # A second observation starts a new round: awaiting again, and the old decision is superseded.
    second = observe(actor, courier.shift, revision=1)
    assert validation_projection(courier.shift)["courier_state"] == "awaiting_courier"
    late = send(courier.batch, reply_event(courier, first))
    assert (late.status, late.code) == ("rejected", "observation_superseded")
    assert send(courier.batch, reply_event(courier, second)).status == "accepted"
    assert validation_projection(courier.shift)["courier_state"] == "reply_received"

    approve(actor, courier.shift, revision=2)
    projection = validation_projection(courier.shift)
    assert (projection["kind"], projection["courier_state"]) == ("approve", None)
    after = send(courier.batch, reply_event(courier, second))
    assert (after.status, after.code) == ("rejected", "observation_superseded")
    assert ShiftObservationReply.objects.count() == 2
    assert ShiftDecision.objects.filter(shift=courier.shift).count() == 3


def test_reply_to_an_approval_or_an_unknown_decision_is_not_observed(courier, make_member):
    actor, _supervisor = supervisor_of(courier, make_member)
    approval = approve(actor, courier.shift, 0)
    for decision_id in (approval.pk, uuid4()):
        sent = reply_event(courier, approval, payload={"decision_id": str(decision_id)})
        result = send(courier.batch, sent)
        assert (result.status, result.code) == ("rejected", "shift_not_observed")


def test_a_foreign_courier_cannot_reply_and_nothing_leaks(courier, make_member):
    actor, _supervisor = supervisor_of(courier, make_member)
    decision = observe(actor, courier.shift)
    other = MembershipFactory(organization=courier.batch.organization, scope=all_scope())
    other.profiles.add(courier.profile)
    batch = replace(courier.batch, user=other.user, device=courier.batch.device)
    result = send(batch, reply_event(courier, decision))
    assert (result.status, result.code) == ("rejected", "shift_not_observed")
    assert not ShiftObservationReply.objects.exists()


def test_another_organization_cannot_reply_to_this_shift(courier, make_member):
    actor, _supervisor = supervisor_of(courier, make_member)
    decision = observe(actor, courier.shift)
    foreign = setup_field()
    foreign.shift = courier.shift
    result = send(foreign.batch, reply_event(foreign, decision))
    assert (result.status, result.code) == ("rejected", "shift_not_observed")
    assert not ShiftObservationReply.objects.exists()


def test_a_reply_cannot_be_voided_by_the_courier(courier, make_member):
    actor, _supervisor = supervisor_of(courier, make_member)
    decision = observe(actor, courier.shift)
    sent = reply_event(courier, decision)
    assert send(courier.batch, sent).status == "accepted"
    payload = {"reason_code": "other", "reason": "mistake"}
    void = replace(
        reply_event(courier, decision),
        id=uuid4(),
        type="record.void",
        payload=payload,
        payload_info=describe_payload(payload),
        voids_event_id=sent.id,
        shift_id=None,
    )
    result = send(courier.batch, void)
    assert (result.status, result.code) != ("accepted", "accepted")
    assert ShiftObservationReply.objects.count() == 1


def inbox_codes(member):
    return {row.code for row in inbox_rows(member)}


def test_delivery_scope_owner_notices_cross_scope_but_supervisor_notices_do_not(
    courier, make_member
):
    other_center = uuid4()
    narrowed = {
        "centers": {"mode": "selected", "ids": [str(other_center)]},
        "quadrants": {"mode": "all", "ids": []},
    }
    courier.membership.scope = narrowed
    courier.membership.save(update_fields=["scope"])
    courier.profile.scope = narrowed
    courier.profile.save(update_fields=["scope"])
    member = Membership.objects.get(pk=courier.membership.pk)
    for owner in (True, False):
        deliver(
            Notice(
                code="relocation.decided" if owner else "relocation.pending",
                source_key=f"scope-{owner}",
                params={"proposal_id": str(uuid4())},
                object_kind="relocation",
                object_id=uuid4(),
                center_id=uuid4(),
                is_owner=owner,
            ),
            member,
        )
    assert inbox_codes(member) == {"relocation.decided"}


def test_a_foreign_courier_and_another_organization_never_see_the_shift_notice(
    courier, make_member
):
    actor, _supervisor = supervisor_of(courier, make_member)
    observe(actor, courier.shift)
    peer = MembershipFactory(organization=courier.batch.organization, scope=all_scope())
    peer.profiles.add(courier.profile)
    outsider = setup_field()
    outsider.profile.permission_codes += ["notification.read"]
    outsider.profile.save(update_fields=["permission_codes"])
    assert inbox_codes(courier.membership) == {"shift.observed"}
    assert inbox_codes(Membership.objects.get(pk=peer.pk)) == set()
    assert inbox_codes(outsider.membership) == set()


def test_every_operation_code_validates_and_rejects_foreign_params():
    new = {
        "shift.observed": {"shift_id", "decision_id"},
        "shift.approved": {"shift_id", "decision_id"},
        "shift.reply_received": {"shift_id", "decision_id"},
        "relocation.pending": {"proposal_id"},
        "relocation.decided": {"proposal_id"},
        "permit.suspended": {"permit_id"},
        "device.not_uploading": {"device_id"},
    }
    for code, keys in new.items():
        assert code in CODE_KINDS
        assert validate_message(code, {key: str(uuid4()) for key in keys}) == "system"
        with pytest.raises(Exception):  # noqa: B017, PT011 -- FieldValidationError family
            validate_message(code, {"text": "prose"})
        with pytest.raises(Exception):  # noqa: B017, PT011
            validate_message(code, {next(iter(keys)): "not-a-uuid"})


def silent_device(organization, last_seen_at, *, live=True, revoked=False):
    device = Device.objects.create(
        organization=organization,
        last_seen_at=last_seen_at,
        is_revoked=revoked,
        revoked_at=timezone.now() if revoked else None,
    )
    if live:
        DeviceSessionFactory(organization=organization, device=device)
    return device


def test_device_not_uploading_is_idempotent_per_window_and_skips_revoked_or_dissociated(
    courier, make_member
):
    organization = courier.batch.organization
    watcher_user, watcher = make_member(organization, ("device.read", "notification.read"))
    grant_fleet_scope((watcher_user, watcher))
    now = timezone.now()
    stale = silent_device(organization, now - timedelta(hours=30))
    silent_device(organization, now - timedelta(hours=30), revoked=True)
    silent_device(organization, now - timedelta(hours=30), live=False)
    silent_device(organization, now - timedelta(hours=2))  # still within the 24 h default

    assert notify_silent_devices(now) == 1
    assert notify_silent_devices(now + timedelta(minutes=15)) == 0  # same window
    [row] = notices(watcher, "device.not_uploading")
    assert row.params == {"device_id": str(stale.pk)}
    # A day later the stale phone is in its next window and the 2 h one has crossed the threshold.
    assert notify_silent_devices(now + timedelta(hours=24)) == 2
    assert notices(watcher, "device.not_uploading").count() == 3


def test_device_not_uploading_ignores_dissociated_legacy_session(org_a, make_member):
    watcher_user, watcher = make_member(org_a, ("device.read", "notification.read"))
    grant_fleet_scope((watcher_user, watcher))
    now = datetime(2026, 2, 5, 18, tzinfo=UTC)
    device = silent_device(org_a, now - timedelta(hours=30), live=False)
    DeviceSessionFactory(
        organization=org_a,
        device=device,
        user=None,
        end_basis="legacy_empty",
        end_reason="unknown",
        retention_anchor=now - timedelta(days=500),
        dissociated_at=now - timedelta(days=1),
    )

    assert notify_silent_devices(now) == 0
    assert not notices(watcher, "device.not_uploading").exists()


def closed_work(courier, count):
    """`count` effective ovitrap.place sources plus every kind of excluded source."""
    base = {
        "organization": courier.batch.organization,
        "created_by": courier.batch.user,
        "device": courier.batch.device,
        "shift_id": courier.shift.pk,
    }
    for _index in range(count):
        FieldEventFactory(
            **base,
            type="ovitrap.place",
            payload={"sampling_point_id": str(courier.point.pk), "ovitrap_id": str(uuid4())},
        )
    FieldEventFactory(**base, type="track.segment")
    FieldEventFactory(**base, type="shift.observation_reply")
    FieldEventFactory(**base, type="ovitrap.check", status=EventStatus.IN_REVIEW)
    FieldEventFactory(
        **base,
        type="ovitrap.remove",
        voided_at=timezone.now(),
        voided_by=courier.batch.user,
        void_reason="Captured by mistake",
        void_reason_code="other",
    )
    FieldEventFactory(**base, type="ovitrap.check", payload={"ovitrap_id": str(uuid4())})


def summary(client, shift):
    return client.get(f"/api/v1/shifts/{shift.pk}/work-summary/")


def supervisor_client(courier, make_member, api_client):
    actor, _member = supervisor_of(courier, make_member)
    api_client.force_authenticate(actor.user)
    return api_client


def test_work_summary_counts_effective_sources_and_has_constant_queries(
    courier, make_member, api_client
):
    client = supervisor_client(courier, make_member, api_client)
    closed_work(courier, 2)
    with CaptureQueriesContext(connection) as small:
        response = summary(client, courier.shift)
    assert response.status_code == 200, response.content
    body = response.json()
    assert (body["placements"], body["checks"], body["removals"]) == (2, 1, 0)
    assert body["points"] == 1
    assert body["items"]["count"] == 3  # 2 placements + 1 check; track/reply/review/voided excluded
    assert {item["type"] for item in body["items"]["results"]} == {"ovitrap.place", "ovitrap.check"}

    closed_work(courier, 8)
    with CaptureQueriesContext(connection) as large:
        assert summary(client, courier.shift).json()["placements"] == 10
    assert len(large) == len(small)


def test_work_summary_is_scoped_to_readable_shifts_of_the_organization(
    courier, make_member, api_client
):
    foreign = setup_field()
    foreign_actor = reviewer(foreign.batch.organization, make_member)
    api_client.force_authenticate(foreign_actor.user)
    assert summary(api_client, courier.shift).status_code == 404

    nobody = MembershipFactory(organization=courier.batch.organization, scope=all_scope())
    nobody.profiles.add(ProfileFactory(organization=courier.batch.organization, scope=all_scope()))
    api_client.force_authenticate(nobody.user)
    assert summary(api_client, courier.shift).status_code == 403


def test_courier_phone_session_is_what_delivers_the_notice_to_the_feed(make_member):
    """Without a live phone session the notice is stored but no courier change is published."""
    courier = build_courier(has_phone=False)
    actor, _supervisor = supervisor_of(courier, make_member)
    before = CourierChange.objects.filter(courier=courier.batch.user, kind="notifications").count()
    observe(actor, courier.shift)
    after = CourierChange.objects.filter(courier=courier.batch.user, kind="notifications").count()
    assert notices(courier.membership, "shift.observed").count() == 1
    assert after == before
