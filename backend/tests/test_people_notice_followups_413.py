"""Notice outcome follow-ups of #334: route history, unsupported ordering, long histories (#413)."""

from uuid import UUID

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from people.models import TrainingNoticeCause, TrainingNoticeRoute
from people.notices import recover_notice
from people.selectors import completion_state_sequence
from tests.people_support import evaluation_values, rubric_version, write_person
from tests.test_people_read_frames_334 import (
    API,
    adverse,
    lookups,
    other_context,
    reader,
    selected,
)
from tests.test_people_read_frames_334 import people as people_fixture

LONG_HISTORY = 50
people = people_fixture


def notices_url(people):
    return f"{API}/users/{people.phone.user.pk}/evaluation-notices/"


def reroute(people, cause, recipient, **context):
    write_person(
        people,
        "notice_policy.version",
        {**context, "recipient_membership_id": recipient.pk, "reroute_cause_ids": [cause.pk]},
    )
    recover_notice(cause.pk)


@pytest.mark.django_db(transaction=True)
def test_an_earlier_route_over_another_context_leaves_no_trace_for_a_reader_of_the_current_one(
    people, make_member
):
    rubric = rubric_version(people)
    center_b, quadrant_b = other_context(people)
    in_b = lookups(center_b, quadrant_b)
    _, hr, _ = reader(people, make_member, ("evaluation.read",))
    only_a, _, _ = reader(
        people, make_member, ("evaluation.read",), selected(people.center, people.quadrant)
    )
    admin = APIClient()
    admin.force_authenticate(people.actor.user)
    url = notices_url(people)
    adverse(people, rubric, 3)
    fourth = adverse(people, rubric, 1, **in_b)[0]
    cause = TrainingNoticeCause.objects.get()
    recover_notice(cause.pk)
    write_person(
        people,
        "notice_policy.version",
        {**people.context.lookups(), "recipient_membership_id": hr.pk},
    )
    reroute(people, cause, hr, **in_b)
    assert TrainingNoticeRoute.objects.get().policy_ids
    # Voiding the result in B shrinks the episode to A: the current route no longer mentions B.
    write_person(
        people,
        "evaluation.void",
        {
            "expected_revision": 1,
            "expected_completion_sequence": completion_state_sequence(
                people.organization.pk, people.phone.user.pk
            ),
            "reason_code": "other",
            "reason": "Synthetic correction of the observation",
        },
        target=UUID(fourth["id"]),
    )
    reroute(people, cause, hr, expected_revision=1, **people.context.lookups())

    row = admin.get(url).data["results"][0]
    assert (row["route_revision"], row["has_intent"]) == (2, True)
    hidden = only_a.get(url).data
    assert (hidden["count"], hidden["results"]) == (0, [])


@pytest.mark.django_db(transaction=True)
def test_notice_outcomes_refuse_ordering_and_any_unknown_parameter(people, make_member):
    client, _, _ = reader(people, make_member, ("evaluation.read",))
    url = notices_url(people)

    for parameter in ("ordering", "search", "unknown"):
        response = client.get(url, {parameter: "x"})
        assert response.status_code == 400, response.data
        assert response.data["fields"][parameter][0]["code"] == "unsupported_filter"
    assert client.get(url, {"page": 1, "page_size": 5}).status_code == 200


@pytest.mark.django_db(transaction=True)
def test_query_counts_stay_constant_for_a_subject_with_a_long_history(people, make_member):
    rubric = rubric_version(people)
    client, _, _ = reader(people, make_member, ("evaluation.read", "evaluation.create"))
    first = adverse(people, rubric, 3)[0]
    cause = TrainingNoticeCause.objects.get()
    recover_notice(cause.pk)
    list_url = notices_url(people)
    frame_url = f"{API}/evaluations/{first['id']}/correction-frame/"

    def measure():
        counts = []
        for call in (
            lambda: client.get(list_url),
            lambda: client.get(frame_url),
            lambda: completion_state_sequence(people.organization.pk, people.phone.user.pk),
        ):
            with CaptureQueriesContext(connection) as queries:
                call()
            counts.append(len(queries))
        return counts

    measure()  # warm caches
    short = measure()
    for _ in range(LONG_HISTORY):
        write_person(people, "evaluation.create", evaluation_values(people, rubric, score="95"))
    measure()
    assert measure() == short
