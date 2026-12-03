"""Scoped evaluation correction frame, parent/rubric provenance and notice outcome reads (#334)."""

from datetime import timedelta
from decimal import Decimal
from uuid import UUID, uuid4

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from geography.models import Quadrant
from organizations.models import Center, all_scope
from people.models import TrainingNoticeCause
from people.notices import recover_notice
from people.selectors import completion_state_sequence
from tests.factories import ProfileFactory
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


def add_profile(people, member, codes, scope):
    """A second contributing profile, as the scope suites build one."""
    other = ProfileFactory(
        organization=people.organization, permission_codes=list(codes), scope=scope
    )
    member.profiles.add(other)
    return other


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


def lookups(center, quadrant):
    return {"center_id": center.pk, "quadrant_id": quadrant.pk}


def adverse(people, rubric, count, **context):
    values = {**evaluation_values(people, rubric, score="60"), **context}
    return [write_person(people, "evaluation.create", values) for _ in range(count)]


def correct(people, rubric, kind, target, **context):
    """Void or revise-to-incomplete with the genuine current frame, as the author."""
    frame = {
        "expected_revision": 1,
        "expected_completion_sequence": completion_state_sequence(
            people.organization.pk, people.phone.user.pk
        ),
        "reason_code": "other",
        "reason": "Synthetic correction of the observation",
    }
    if kind == "void":
        return write_person(people, "evaluation.void", frame, target=UUID(target))
    safe = None if kind == "revise_incomplete" else True
    values = {**evaluation_values(people, rubric, safe=safe), **context, **frame}
    return write_person(people, "evaluation.revise", values, target=UUID(target))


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
        {**evaluation_values(people, rubric), **lookups(center_b, quadrant_b)},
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
@pytest.mark.parametrize("kind", ["void", "revise_incomplete"])
@pytest.mark.parametrize("where", ["visible", "invisible"])
def test_every_completion_state_change_makes_an_earlier_frame_stale(
    people, make_member, kind, where
):
    rubric = rubric_version(people)
    center_b, quadrant_b = other_context(people)
    place = {} if where == "visible" else lookups(center_b, quadrant_b)
    target = write_person(people, "evaluation.create", evaluation_values(people, rubric))
    changed = write_person(
        people, "evaluation.create", {**evaluation_values(people, rubric), **place}
    )
    client, _, _ = reader(
        people,
        make_member,
        ("evaluation.read", "evaluation.create"),
        selected(people.center, people.quadrant),
    )
    url = f"{API}/evaluations/{target['id']}"
    frame = client.get(f"{url}/correction-frame/").data
    correct(people, rubric, kind, changed["id"], **place)
    command = {
        "expected_revision": frame["expected_revision"],
        "expected_completion_sequence": frame["expected_completion_sequence"],
        "reason_code": "other",
        "reason": "Correct the synthetic observation",
    }
    stale = client.post(f"{url}/void/", {**command, "command_id": str(uuid4())}, format="json")
    assert stale.status_code == 409, stale.data
    assert stale.data["blocked_by"][0]["reason"] == "stale_completion_sequence"
    fresh = client.get(f"{url}/correction-frame/").data
    assert fresh["expected_completion_sequence"] > frame["expected_completion_sequence"]
    accepted = client.post(
        f"{url}/void/",
        {
            **command,
            "command_id": str(uuid4()),
            "expected_completion_sequence": fresh["expected_completion_sequence"],
        },
        format="json",
    )
    assert accepted.status_code == 201, accepted.data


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
def test_frame_needs_create_over_the_evaluation_context_not_just_somewhere(people, make_member):
    rubric = rubric_version(people)
    center_b, quadrant_b = other_context(people)
    in_a = write_person(people, "evaluation.create", evaluation_values(people, rubric))
    in_b = write_person(
        people,
        "evaluation.create",
        {**evaluation_values(people, rubric), **lookups(center_b, quadrant_b)},
    )
    client, member, _ = reader(people, make_member, ("evaluation.read",))
    add_profile(people, member, ("evaluation.create",), selected(center_b, quadrant_b))
    denied = client.get(f"{API}/evaluations/{in_a['id']}/correction-frame/")
    assert denied.status_code == 404
    assert client.get(f"{API}/evaluations/{in_a['id']}/").status_code == 200
    assert client.get(f"{API}/evaluations/{in_b['id']}/correction-frame/").status_code == 200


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
    revised = correct(people, rubric, "revise_complete", off_page)
    with CaptureQueriesContext(connection) as queries:
        detail = client.get(f"{API}/evaluations/{off_page}/")
    assert detail.status_code == 200, detail.data
    pinned = detail.data["rubric_version"]
    assert pinned["id"] == str(rubric.pk) != newer["id"]
    assert (pinned["rubric_code"], pinned["version"]) == ("B03-RUBRIC", 1)
    assert pinned["weights"] == {"presentation": 20, "execution": 50, "coverage": 30}
    assert pinned["critical_checks"] == ["safe"]
    assert detail.data["revision"] == 2
    assert detail.data["current"]["id"] == revised["evaluation"]["attempt_id"]
    # The revision adds an attempt; parent, rubric version and rubric stay one joined read.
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
    assert row["observed_at"] is None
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
    assert (row["route_revision"], len(row["policy_version_ids"])) == (1, 1)
    # A fourth adverse result extends the episode; it is not another trigger.
    adverse(people, rubric, 1)
    row = hr_client.get(url).data["results"][0]
    assert (row["adverse_count"], row["trigger"]["completion_sequence"]) == (4, 3)
    assert hr_client.get(url).data["count"] == 1


@pytest.mark.django_db(transaction=True)
def test_notice_row_hides_facts_over_unseen_contexts_and_never_leaks_them(people, make_member):
    rubric = rubric_version(people)
    center_b, quadrant_b = other_context(people)
    in_b = lookups(center_b, quadrant_b)
    _, hr, _ = reader(people, make_member, ("evaluation.read",))
    client, _, _ = reader(
        people, make_member, ("evaluation.read",), selected(people.center, people.quadrant)
    )
    admin = APIClient()
    admin.force_authenticate(people.actor.user)
    url = f"{API}/users/{people.phone.user.pk}/evaluation-notices/"
    adverse(people, rubric, 3)
    cause = TrainingNoticeCause.objects.get()
    recover_notice(cause.pk)
    row = client.get(url).data["results"][0]
    assert (row["is_current"], row["adverse_count"], row["outcome"]) == (
        True,
        3,
        "recipient_unconfigured",
    )
    # R2: an adverse result in an unseen context changes the episode; the reader learns nothing.
    adverse(people, rubric, 1, **in_b)
    row = client.get(url).data["results"][0]
    assert (row["is_current"], row["adverse_count"]) == (None, None)
    assert admin.get(url).data["results"][0]["adverse_count"] == 4
    # R1: a reroute over A+B pins B's policy and observes a vector with B: the row disappears.
    write_person(
        people,
        "notice_policy.version",
        {**people.context.lookups(), "recipient_membership_id": hr.pk},
    )
    write_person(
        people,
        "notice_policy.version",
        {**in_b, "recipient_membership_id": hr.pk, "reroute_cause_ids": [cause.pk]},
    )
    recover_notice(cause.pk)
    assert admin.get(url).data["results"][0]["outcome"] == "delivery_unavailable"
    assert client.get(url).data["count"] == 0
    assert client.get(url).data["results"] == []
    # A visible pass in A does not bring a row with unseen facts back.
    write_person(people, "evaluation.create", evaluation_values(people, rubric, score="95"))
    assert client.get(url).data["count"] == 0
    assert admin.get(url).data["count"] == 1


@pytest.mark.django_db(transaction=True)
def test_invisible_pass_cannot_be_observed_through_the_current_episode_fields(people, make_member):
    rubric = rubric_version(people)
    center_b, quadrant_b = other_context(people)
    client, _, _ = reader(
        people, make_member, ("evaluation.read",), selected(people.center, people.quadrant)
    )
    url = f"{API}/users/{people.phone.user.pk}/evaluation-notices/"
    adverse(people, rubric, 3)
    row = client.get(url).data["results"][0]
    assert (row["is_current"], row["adverse_count"]) == (True, 3)
    write_person(
        people,
        "evaluation.create",
        {**evaluation_values(people, rubric, score="95"), **lookups(center_b, quadrant_b)},
    )
    row = client.get(url).data["results"][0]
    assert (row["is_current"], row["adverse_count"]) == (None, None)


@pytest.mark.django_db(transaction=True)
def test_split_grants_never_combine_to_show_a_cause_spanning_both_contexts(people, make_member):
    rubric = rubric_version(people)
    center_b, quadrant_b = other_context(people)
    adverse(people, rubric, 1)
    adverse(people, rubric, 1, **lookups(center_b, quadrant_b))
    adverse(people, rubric, 1)
    assert TrainingNoticeCause.objects.count() == 1
    url = f"{API}/users/{people.phone.user.pk}/evaluation-notices/"
    client, member, _ = reader(
        people, make_member, ("evaluation.read",), selected(people.center, people.quadrant)
    )
    add_profile(people, member, ("evaluation.read",), selected(center_b, quadrant_b))
    assert client.get(url).data["count"] == 0
    whole, _, _ = reader(people, make_member, ("evaluation.read",))
    assert whole.get(url).data["count"] == 1


@pytest.mark.django_db(transaction=True)
def test_notice_outcome_requires_evaluation_read_refuses_foreign_subjects_and_unsupported_filters(
    people, make_member, org_b
):
    client, _, _ = reader(people, make_member, ("evaluation.read",))
    url = f"{API}/users/{people.phone.user.pk}/evaluation-notices/"
    assert client.get(url).data["count"] == 0
    operational, _, _ = reader(people, make_member, ("training.read",))
    assert operational.get(url).status_code == 403
    _, foreign_member = make_member(org_b, ("evaluation.read",))
    assert (
        client.get(f"{API}/users/{foreign_member.user_id}/evaluation-notices/").status_code == 404
    )
    assert client.get(f"{API}/users/{uuid4()}/evaluation-notices/").status_code == 404
    unsupported = client.get(f"{url}?center={uuid4()}")
    assert unsupported.status_code == 400, unsupported.data
    assert unsupported.data["fields"]["center"][0]["code"] == "unsupported_filter"


@pytest.mark.django_db(transaction=True)
def test_notice_outcome_query_count_is_constant_and_only_the_current_cause_has_episode_fields(
    people, make_member
):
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
    assert len(two) == len(one) <= 9  # 7 + the route and intent history reads of #413
    second = client.get(f"{url}?page_size=1&page=2")
    rows = {
        row["trigger"]["completion_sequence"]: row
        for row in (listed.data["results"][0], second.data["results"][0])
    }
    assert set(rows) == {3, 7}
    assert (rows[7]["is_current"], rows[7]["adverse_count"]) == (True, 3)
    assert (rows[3]["is_current"], rows[3]["adverse_count"]) == (None, None)


@pytest.mark.django_db(transaction=True)
def test_superseded_outcome_hides_the_row_when_the_resetting_pass_is_in_an_unseen_context(
    people, make_member
):
    rubric = rubric_version(people)
    center_b, quadrant_b = other_context(people)
    client, _, _ = reader(
        people, make_member, ("evaluation.read",), selected(people.center, people.quadrant)
    )
    url = f"{API}/users/{people.phone.user.pk}/evaluation-notices/"
    adverse(people, rubric, 3)
    cause = TrainingNoticeCause.objects.get()
    recover_notice(cause.pk)
    assert client.get(url).data["results"][0]["outcome"] == "recipient_unconfigured"
    write_person(
        people,
        "evaluation.create",
        {**evaluation_values(people, rubric, score="95"), **lookups(center_b, quadrant_b)},
    )
    recover_notice(cause.pk)
    whole, _, _ = reader(people, make_member, ("evaluation.read",))
    assert whole.get(url).data["results"][0]["outcome"] == "superseded"
    hidden = client.get(url).data
    assert (hidden["count"], hidden["results"]) == (0, [])
    # A later pass in the reader's own context cannot bring the row back.
    write_person(people, "evaluation.create", evaluation_values(people, rubric, score="95"))
    recover_notice(cause.pk)
    assert client.get(url).data["count"] == 0


@pytest.mark.django_db(transaction=True)
def test_split_grants_still_show_a_cause_that_only_involves_one_of_them(people, make_member):
    rubric = rubric_version(people)
    center_b, quadrant_b = other_context(people)
    adverse(people, rubric, 3, **lookups(center_b, quadrant_b))
    url = f"{API}/users/{people.phone.user.pk}/evaluation-notices/"
    only_a, _, _ = reader(
        people, make_member, ("evaluation.read",), selected(people.center, people.quadrant)
    )
    split, member, _ = reader(
        people, make_member, ("evaluation.read",), selected(people.center, people.quadrant)
    )
    add_profile(people, member, ("evaluation.read",), selected(center_b, quadrant_b))
    assert only_a.get(url).data["count"] == 0
    row = split.get(url).data["results"][0]
    assert row["contexts"] == [{"center_id": str(center_b.pk), "quadrant_id": str(quadrant_b.pk)}]
