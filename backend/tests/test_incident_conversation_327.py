"""#327: own-incident feed, offline replies, call configuration and delivery receipts (§9)."""

from dataclasses import replace
from datetime import timedelta
from types import SimpleNamespace
from uuid import uuid4

import pytest
from rest_framework.test import APIClient

from field_sync.envelope import describe_payload
from field_sync.models import FieldEvent
from field_sync.services import sync_batch
from incidents.models import (
    Incident,
    IncidentCommentSource,
    IncidentEvent,
    NoticePublicationReceipt,
)
from incidents.services import Decision, decide, report
from incidents.views import OwnIncidentPagination
from notifications.delivery_models import EmailDeliveryAttempt
from notifications.models import FieldEventNotification, Notification, NotificationRead
from organizations.models import Center, Membership
from rules.selectors import build_rules_snapshot
from tests.ovitrap_support import CAPTURED, envelope, ingest, second_courier, setup_field
from tests.test_incidents_b_06 import configured, source
from uploads.access import UploadActor

MINE = "/api/v1/incidents/mine/"


@pytest.fixture
def case(monkeypatch, settings, tmp_path):
    settings.UPLOADS_PRIVATE_ROOT = tmp_path / "private"
    monkeypatch.setattr("incidents.services.server_now", lambda: CAPTURED)
    monkeypatch.setattr("incidents.tasks.publish_incident_notices.delay", lambda *_args: None)
    return configured(setup_field())


def _client(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


def _colleague(case_):
    """Another courier of the same organization with the same incident grants."""
    batch = second_courier(case_.field)
    return SimpleNamespace(batch=batch, actor=UploadActor(batch.user, batch.organization))


def _comment(case_, incident, text="Synthetic reply", **changes):
    payload = {"incident_id": str(incident.pk), "text": text}
    sent = envelope(case_.field, "incident.comment")
    return replace(sent, payload=payload, payload_info=describe_payload(payload), **changes)


def _pages(client):
    ids, url = [], MINE
    while url:
        response = client.get(url)
        assert response.status_code == 200, response.data
        ids += [row["id"] for row in response.data["results"]]
        url = response.data["next"]
    return ids


@pytest.mark.django_db
def test_own_feed_pages_completely_and_isolates_user_scope_and_organization(case, monkeypatch):
    monkeypatch.setattr(OwnIncidentPagination, "page_size", 2)
    mine = [report(case.actor, case.data) for _ in range(4)]
    assert ingest(case.field, source(case)).status == "accepted"
    mine.append(Incident.objects.get(source_event__isnull=False))
    colleague = _colleague(case)
    theirs = report(colleague.actor, case.data)
    other_center = Center.objects.create(
        organization=case.actor.organization, code="C-OUT", name="Out of scope"
    )
    hidden = report(case.actor, {**case.data, "scope": {"center_id": other_center.pk}})
    foreign_case = configured(setup_field())
    foreign = report(foreign_case.actor, foreign_case.data)
    member = Membership.objects.get(user=case.actor.user)
    member.scope = {
        "centers": {"mode": "selected", "ids": [str(case.field.point.center_id)]},
        "quadrants": {"mode": "all", "ids": []},
    }
    member.save(update_fields=["scope"])

    client = _client(case.actor.user)
    # Newest first, every own in-scope incident exactly once across cursor pages.
    assert _pages(client) == [str(row.pk) for row in reversed(mine)]
    assert _pages(_client(colleague.batch.user)) == [str(theirs.pk)]
    # A report made while paging lands before the first cursor, not inside a later page.
    first = client.get(MINE)
    report(case.actor, case.data)
    rest = _pages_from(client, first.data["next"])
    assert [row["id"] for row in first.data["results"]] + rest == [
        str(row.pk) for row in reversed(mine)
    ]
    for other in (theirs, hidden, foreign):
        response = client.post(
            f"/api/v1/incidents/{other.pk}/read-cursor/", {"last_read_revision": 1}, format="json"
        )
        assert response.status_code == 404


def _pages_from(client, url):
    ids = []
    while url:
        response = client.get(url)
        ids += [row["id"] for row in response.data["results"]]
        url = response.data["next"]
    return ids


@pytest.mark.django_db
def test_comments_and_read_cursor_only_advance_to_real_comments(case):
    incident = report(case.actor, case.data)
    colleague = _colleague(case)
    decide(colleague.actor, incident.pk, Decision("comment", 1, text="Synthetic supervisor note"))
    client = _client(case.actor.user)
    url = f"/api/v1/incidents/{incident.pk}/read-cursor/"

    item = client.get(MINE).data["results"][0]
    assert item["last_read_revision"] == 0
    assert [
        (row["revision"], row["author_is_me"], row["device_time"]) for row in item["comments"]
    ] == [(2, False, None)]
    rejected = client.post(url, {"last_read_revision": 1}, format="json")
    assert rejected.status_code == 400
    assert rejected.data["fields"]["last_read_revision"][0]["code"] == "unknown_comment"
    assert client.post(url, {"last_read_revision": 2}, format="json").data == {
        "last_read_revision": 2
    }
    decide(case.actor, incident.pk, Decision("comment", 2, text="Synthetic own note"))
    assert (
        client.post(url, {"last_read_revision": 3}, format="json").data["last_read_revision"] == 3
    )
    # A stale cursor from another device never moves it back.
    assert (
        client.post(url, {"last_read_revision": 2}, format="json").data["last_read_revision"] == 3
    )
    assert client.get(MINE).data["results"][0]["last_read_revision"] == 3
    # The colleague commented but did not author it: no cursor of theirs on this incident.
    assert (
        _client(colleague.batch.user)
        .post(url, {"last_read_revision": 2}, format="json")
        .status_code
        == 404
    )


@pytest.mark.django_db
def test_offline_reply_applies_once_across_replay_and_lost_response(case):
    incident = report(case.actor, case.data)
    sent = _comment(case, incident)
    assert ingest(case.field, sent).status == "accepted"
    # The response was lost: the phone resends the same UUID after the thread moved on.
    decide(case.actor, incident.pk, Decision("comment", 2, text="Synthetic web note"))
    replay = ingest(case.field, sent)
    assert (replay.status, replay.code) == ("accepted", "accepted")
    assert IncidentEvent.objects.filter(incident=incident, action="comment").count() == 2
    link = IncidentCommentSource.objects.get()
    assert link.source_event_id == sent.id
    assert FieldEvent.objects.get(pk=sent.id).device_time == CAPTURED
    comment = _client(case.actor.user).get(MINE).data["results"][0]["comments"][0]
    assert (comment["source_event_id"], comment["author_is_me"]) == (str(sent.id), True)
    assert comment["device_time"].startswith("2026-02-04T18:00:00")
    # A reply to a voided case is rejected and changes nothing.
    voided = report(case.actor, case.data)
    decide(case.actor, voided.pk, Decision("void", 1, text="Synthetic void reason text"))
    closed = ingest(case.field, _comment(case, voided, id=uuid4()))
    assert (closed.status, closed.code) == ("rejected", "incident_comment_closed")
    colleague = _colleague(case)
    theirs = report(colleague.actor, case.data)
    foreign = ingest(case.field, _comment(case, theirs, id=uuid4()))
    assert (foreign.status, foreign.code) == ("rejected", "incident_inaccessible")
    assert IncidentCommentSource.objects.count() == 1


@pytest.mark.django_db
def test_call_phones_are_typed_e164_and_versioned_in_the_rules_snapshot(case):
    organization = case.actor.organization
    absent = build_rules_snapshot(organization, CAPTURED)
    assert absent["contacts"] == {"work_phone": None, "emergency_phone": None}
    client = _client(case.actor.user)
    for invalid in ("555-0100", "+0123", "+1555555010012345", "911"):
        response = client.patch(
            "/api/v1/organization/",
            {"expected_revision": organization.revision, "emergency_phone": invalid},
            format="json",
        )
        assert response.status_code == 400
        assert response.data["fields"]["emergency_phone"][0]["code"] == "invalid_e164"
    response = client.patch(
        "/api/v1/organization/",
        {
            "expected_revision": organization.revision,
            "work_phone": "+15555550100",
            "emergency_phone": "+15555550199",
        },
        format="json",
    )
    assert response.status_code == 200, response.data
    assert response.data["emergency_phone"] == "+15555550199"
    organization.refresh_from_db()
    valid = build_rules_snapshot(organization, CAPTURED)
    assert valid["contacts"] == {"work_phone": "+15555550100", "emergency_phone": "+15555550199"}
    assert valid["version"] != absent["version"]


@pytest.mark.django_db
def test_receipts_come_only_from_delivery_rows_not_ingestion_or_outbox(case):
    assert ingest(case.field, source(case)).status == "accepted"
    incident = Incident.objects.get()
    latest = IncidentEvent.objects.get(incident=incident)
    NoticePublicationReceipt.objects.create(
        organization=incident.organization,
        actor_kind="system",
        cause_kind="incident_event",
        cause_id=latest.pk,
    )
    client = _client(case.actor.user)
    detail = client.get(f"/api/v1/incidents/{incident.pk}/")
    assert detail.data["publication_state"] == "outboxed"
    assert client.get(MINE).data["results"][0]["receipts"] == []

    colleague = _colleague(case)
    supervisor = Membership.objects.get(user=colleague.batch.user)
    own = Membership.objects.get(user=case.actor.user)
    notices = {}
    for member in (supervisor, own):
        notices[member.pk] = Notification.objects.create(
            organization=incident.organization,
            recipient=member,
            kind="critical",
            code="field.critical_event",
        )
        FieldEventNotification.objects.create(
            organization=incident.organization,
            field_event=incident.source_event,
            recipient=member,
            reason="critical_event",
            is_scope_resolved=True,
            notification=notices[member.pk],
        )
    for status in ("failed", "failed_final"):
        EmailDeliveryAttempt.objects.create(
            organization=incident.organization,
            notification=notices[supervisor.pk],
            status=status,
            code=status,
        )
    receipts = client.get(MINE).data["results"][0]["receipts"]
    assert [(row["channel"], row["recipient_role"], row["outcome"]) for row in receipts] == [
        ("in_app", "supervisor", "delivered"),
        ("email", "supervisor", "failed_final"),
    ]
    NotificationRead.objects.create(
        organization=incident.organization,
        notification=notices[supervisor.pk],
        created_by=colleague.batch.user,
    )
    receipts = client.get(MINE).data["results"][0]["receipts"]
    assert receipts[0]["outcome"] == "read"


@pytest.mark.django_db
def test_held_reply_is_applied_once_on_acceptance_and_voided_on_rejection(case):
    from django.utils import timezone

    from reviews.actions import ReviewDecisionRequest, decide_review
    from reviews.models import ReviewItem
    from tests.factories import RuleParameterFactory, RuleParameterVersionFactory
    from tests.review_support import audit_current_membership

    case.field.profile.permission_codes += ["review_item.decide"]
    case.field.profile.save(update_fields=["permission_codes"])
    parameter = RuleParameterFactory(
        organization=case.actor.organization, key="clock_skew_review_seconds"
    )
    RuleParameterVersionFactory(
        parameter=parameter, value=300, effective_from=CAPTURED - timedelta(days=1)
    )
    incident = report(case.actor, case.data)
    # Review needs authority history recorded before the held capture.
    audit_current_membership(Membership.objects.get(user=case.actor.user))
    now = timezone.now()
    skewed = replace(case.field.batch, sent_at=now - timedelta(hours=1), received_at=now)
    reviewer = _colleague(case).actor

    held = _comment(case, incident, device_time=now)
    first = sync_batch(skewed, [held], None).results[0]
    assert (first.status, first.code) == ("in_review", "clock_skew")
    assert not IncidentEvent.objects.filter(action="comment").exists()
    item = ReviewItem.objects.get(field_event_id=held.id)
    decide_review(
        reviewer, item.pk, ReviewDecisionRequest("accept", 0, "Synthetic reviewed reply clock")
    )
    assert IncidentCommentSource.objects.get().source_event_id == held.id
    # A replay of the held UUID returns its stored verdict and never adds a second comment.
    assert ingest(case.field, held).status == "in_review"
    assert IncidentEvent.objects.filter(action="comment").count() == 1

    rejected = _comment(case, incident, id=uuid4(), device_time=now)
    assert sync_batch(skewed, [rejected], None).results[0].status == "in_review"
    item = ReviewItem.objects.get(field_event_id=rejected.id)
    decision = decide_review(
        reviewer, item.pk, ReviewDecisionRequest("void", 0, "Synthetic rejected reply reason")
    )
    assert (decision.kind, decision.reason) == ("void", "Synthetic rejected reply reason")
    assert not IncidentCommentSource.objects.filter(source_event_id=rejected.id).exists()
    assert IncidentEvent.objects.filter(action="comment").count() == 1
