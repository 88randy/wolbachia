"""Scoped evaluation correction frame, parent/rubric provenance and notice outcome reads (#334)."""

from datetime import timedelta
from decimal import Decimal
from uuid import uuid4

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from geography.models import Quadrant
from organizations.models import Center, all_scope
from people.models import TrainingNoticeCause
from people.notices import recover_notice
from tests.people_support import (
    evaluation_values,
    people_context,
    rubric_version,
    write_person,
)

API = "/api/v1"


def selected(center, quadrant):
    return {
        "centers": {"mode": "selected", "ids": [str(center.pk)]},
        "quadrants": {"mode": "selected", "ids": [str(quadrant.pk)]},
    }


def reader(people, make_member, codes, scope=None):
    user, member = make_member(people.organization, codes)
    member.scope = all_scope()
    member.save(update_fields=["scope"])
    profile = member.profiles.get()
    profile.scope = scope or all_scope()
    profile.save(update_fields=["scope"])
    client = APIClient()
    client.force_authenticate(user)
    return client, member, profile


def other_context(people):
    center = Center.objects.create(
        organization=people.organization,
        created_by=people.actor.user,
        code="B03-OTHER",
        name="Synthetic other context",
    )
    quadrant = Quadrant.objects.create(
        organization=people.organization,
        created_by=people.actor.user,
        center=center,
        code="B03-OQ",
    )
    return center, quadrant


def adverse(people, rubric, count, **context):
    values = {**evaluation_values(people, rubric, score="60"), **context}
    return [write_person(people, "evaluation.create", values) for _ in range(count)]


@pytest.fixture
def people(org_a, make_member, monkeypatch, settings, tmp_path):
    return people_context(org_a, make_member, monkeypatch, settings, tmp_path)


@pytest.mark.django_db(transaction=True)
def test_correction_frame_carries_subject_global_sequence_and_rejects_stale_frames(
    people, make_member
):
    rubric = rubric_version(people)
    first = write_person(people, "evaluation.create", evaluation_values(people, rubric))
    client, _, profile = reader(
        people,
        make_member,
        ("evaluation.read", "evaluation.create"),
        selected(people.center, people.quadrant),
    )
    frame = client.get(f"{API}/evaluations/{first['id']}/correction-frame/")
    assert frame.status_code == 200, frame.data
    assert dict(frame.data) == {
        "evaluation_id": first["id"],
        "expected_revision": 1,
        "expected_completion_sequence": 1,
        "is_voided": False,
    }
    # A completion in a context the reader cannot see still advances the subject-global sequence.
    center_b, quadrant_b = other_context(people)
    write_person(
        people,
        "evaluation.create",
        {
            **evaluation_values(people, rubric),
            "center_id": center_b.pk,
            "quadrant_id": quadrant_b.pk,
        },
    )
    assert client.get(f"{API}/evaluations/").data["count"] == 1
    correction = {
        "command_id": str(uuid4()),
        "expected_revision": frame.data["expected_revision"],
        "expected_completion_sequence": frame.data["expected_completion_sequence"],
        "reason_code": "other",
        "reason": "Correct the synthetic observation",
    }
    stale = client.post(f"{API}/evaluations/{first['id']}/void/", correction, format="json")
    assert stale.status_code == 409, stale.data
    assert stale.data["blocked_by"][0]["reason"] == "stale_completion_sequence"
    fresh = client.get(f"{API}/evaluations/{first['id']}/correction-frame/").data
    assert fresh["expected_completion_sequence"] == 2
    accepted = client.post(
        f"{API}/evaluations/{first['id']}/void/",
        {**correction, "command_id": str(uuid4()), "expected_completion_sequence": 2},
        format="json",
    )
    assert accepted.status_code == 201, accepted.data
    voided = client.get(f"{API}/evaluations/{first['id']}/correction-frame/").data
    assert voided["is_voided"] is True
    # Narrowing the scope to another context removes the target; no replay of the frame.
    profile.scope = selected(center_b, quadrant_b)
    profile.save(update_fields=["scope"])
    assert client.get(f"{API}/evaluations/{first['id']}/correction-frame/").status_code == 404


@pytest.mark.django_db(transaction=True)
def test_frame_and_detail_need_both_actions_and_hide_foreign_and_unknown_targets(
    people, make_member, org_b, monkeypatch, settings, tmp_path
):
    rubric = rubric_version(people)
    first = write_person(people, "evaluation.create", evaluation_values(people, rubric))
    foreign_people = people_context(org_b, make_member, monkeypatch, settings, tmp_path)
    foreign = write_person(
        foreign_people,
        "evaluation.create",
        evaluation_values(foreign_people, rubric_version(foreign_people)),
    )
    read_only, _, _ = reader(people, make_member, ("evaluation.read",))
    create_only, _, _ = reader(people, make_member, ("evaluation.create",))
    operational, _, _ = reader(people, make_member, ("training.read",))
    both, _, _ = reader(people, make_member, ("evaluation.read", "evaluation.create"))
    for target in (foreign["id"], str(uuid4())):
        for route in ("", "correction-frame/"):
            assert both.get(f"{API}/evaluations/{target}/{route}").status_code == 404
    assert both.get(f"{API}/evaluations/{first['id']}/").status_code == 200
    assert read_only.get(f"{API}/evaluations/{first['id']}/").status_code == 200
    assert read_only.get(f"{API}/evaluations/{first['id']}/correction-frame/").status_code == 403
    assert create_only.get(f"{API}/evaluations/{first['id']}/").status_code == 403
    for route in ("", "correction-frame/"):
        assert operational.get(f"{API}/evaluations/{first['id']}/{route}").status_code == 403
    assert both.get(f"{API}/evaluations/{first['id']}/correction-frame/").status_code == 200


@pytest.mark.django_db(transaction=True)
def test_detail_pins_original_rubric_independently_of_list_page_and_later_versions(
    people, make_member
):
    rubric = rubric_version(people)
    write_ids = [
        write_person(people, "evaluation.create", evaluation_values(people, rubric))
        for _ in range(3)
    ]
    newer = write_person(
        people,
        "rubric.version",
        {
            "expected_revision": 1,
            "weights": {"presentation": 10, "execution": 60, "coverage": 30},
            "pass_threshold": Decimal("70"),
            "critical_checks": ["safe", "tidy"],
            "effective_from": people.clock["now"] - timedelta(hours=1),
        },
        target=rubric.rubric_id,
    )
    client, _, _ = reader(people, make_member, ("evaluation.read",))
    page = client.get(f"{API}/evaluations/?page_size=1").data
    assert page["count"] == 3
    # Deep link to a row the current page does not contain: no list needed.
    off_page = next(row["id"] for row in write_ids if row["id"] != page["results"][0]["id"])
    with CaptureQueriesContext(connection) as queries:
        detail = client.get(f"{API}/evaluations/{off_page}/")
    assert detail.status_code == 200, detail.data
    pinned = detail.data["rubric_version"]
    assert pinned["id"] == str(rubric.pk) != newer["id"]
    assert (pinned["rubric_code"], pinned["version"]) == ("B03-RUBRIC", 1)
    assert pinned["weights"] == {"presentation": 20, "execution": 50, "coverage": 30}
    assert pinned["critical_checks"] == ["safe"]
    expected = next(row for row in write_ids if row["id"] == off_page)
    assert detail.data["current"]["id"] == expected["evaluation"]["attempt_id"]
    # Parent, rubric version and rubric are joined: the count does not grow with attempts.
    assert len(queries) <= 7


@pytest.mark.django_db(transaction=True)
def test_notice_outcome_keeps_cause_intent_and_transport_distinct_and_never_claims_delivery(
    people, make_member
):
    rubric = rubric_version(people)
    hr_client, hr, _ = reader(people, make_member, ("evaluation.read",))
    third = adverse(people, rubric, 3)[-1]
    cause = TrainingNoticeCause.objects.get()
    url = f"{API}/users/{people.phone.user.pk}/evaluation-notices/"
    row = hr_client.get(url).data["results"][0]
    assert row["outcome"] == "pending"
    assert (row["observation_count"], row["observed_at"]) == (0, None)
    assert (row["has_intent"], row["is_published"]) == (False, False)
    assert row["id"] == str(cause.pk)
    assert row["trigger"]["evaluation_id"] == third["id"]
    assert row["trigger"]["attempt_id"] == third["evaluation"]["attempt_id"]
    assert row["trigger"]["rubric_version_id"] == str(rubric.pk)
    assert (row["trigger"]["completion_sequence"], row["episode_start_sequence"]) == (3, 1)
    assert row["contexts"] == [people.context.payload()]
    recover_notice(cause.pk)
    row = hr_client.get(url).data["results"][0]
    assert (row["outcome"], row["has_intent"]) == ("recipient_unconfigured", False)
    assert not {"recipient", "recipient_membership_id", "recipient_name"} & row.keys()
    write_person(
        people,
        "notice_policy.version",
        {
            **people.context.lookups(),
            "recipient_membership_id": hr.pk,
            "reroute_cause_ids": [cause.pk],
        },
    )
    recover_notice(cause.pk)
    row = hr_client.get(url).data["results"][0]
    assert (row["outcome"], row["has_intent"], row["is_published"]) == (
        "delivery_unavailable",
        True,
        False,
    )
    assert row["observation_count"] == 2
    assert (row["route_revision"], len(row["policy_version_ids"])) == (1, 1)
    # A fourth adverse result extends the episode; it is not another trigger.
    adverse(people, rubric, 1)
    row = hr_client.get(url).data["results"][0]
    assert (row["adverse_count"], row["trigger"]["completion_sequence"]) == (4, 3)
    assert hr_client.get(url).data["count"] == 1


@pytest.mark.django_db(transaction=True)
def test_notice_outcome_requires_whole_current_context_vector_and_operational_read_is_refused(
    people, make_member, org_b
):
    rubric = rubric_version(people)
    adverse(people, rubric, 3)
    client, _, profile = reader(
        people,
        make_member,
        ("evaluation.read",),
        selected(people.center, people.quadrant),
    )
    url = f"{API}/users/{people.phone.user.pk}/evaluation-notices/"
    assert client.get(url).data["count"] == 1
    center_b, quadrant_b = other_context(people)
    adverse(people, rubric, 1, center_id=center_b.pk, quadrant_id=quadrant_b.pk)
    # The cause now spans contexts the reader cannot cover: hidden, not partially shown.
    assert client.get(url).data["count"] == 0
    profile.scope = all_scope()
    profile.save(update_fields=["scope"])
    assert client.get(url).data["count"] == 1
    operational, _, _ = reader(people, make_member, ("training.read",))
    assert operational.get(url).status_code == 403
    _, foreign_member = make_member(org_b, ("evaluation.read",))
    assert (
        client.get(f"{API}/users/{foreign_member.user_id}/evaluation-notices/").status_code == 404
    )
    assert client.get(f"{API}/users/{uuid4()}/evaluation-notices/").status_code == 404


@pytest.mark.django_db(transaction=True)
def test_notice_outcome_query_count_is_constant_and_paginates(people, make_member):
    rubric = rubric_version(people)
    client, _, _ = reader(people, make_member, ("evaluation.read",))
    url = f"{API}/users/{people.phone.user.pk}/evaluation-notices/"
    adverse(people, rubric, 3)
    with CaptureQueriesContext(connection) as one:
        assert client.get(url).data["count"] == 1
    write_person(people, "evaluation.create", evaluation_values(people, rubric, score="95"))
    adverse(people, rubric, 3)
    for cause in TrainingNoticeCause.objects.all():
        recover_notice(cause.pk)
    with CaptureQueriesContext(connection) as two:
        listed = client.get(f"{url}?page_size=1")
    assert listed.data["count"] == 2
    assert len(listed.data["results"]) == 1
    assert len(two) == len(one) <= 6
    second = client.get(f"{url}?page_size=1&page=2")
    seen = {listed.data["results"][0]["id"], second.data["results"][0]["id"]}
    assert seen == {str(cause.pk) for cause in TrainingNoticeCause.objects.all()}
