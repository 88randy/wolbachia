"""#431 decision 2 (blind only for the user drawn for a recount) and LAB-02-G2 (who corrects)."""

from uuid import uuid4

import pytest

from lab.commands import execute_lab_command
from lab.models import EggCountAttempt, RecountRequest
from tests.lab_support import (
    AT,
    actor_with_codes,
    capture_bag,
    count_input,
    lab_context,
    receive,
)
from tests.test_lab_recounts_b_19 import configure_qa, qa_command

W53 = "/api/v1/dashboards/entomology/"
COUNTS = "/api/v1/egg-counts/"
READER = ("analytics.entomology.read", "egg_count.read", "recount.create")
WEEK = {"week": "2026-W06"}


def counted_with_open_request(monkeypatch):
    """One count whose recount request exists (eggs flag absent), QA configured."""
    context = lab_context(monkeypatch)
    configure_qa(context)
    bag = capture_bag(context, "B431-1", has_eggs=False)
    receive(context, bag)
    outcome = execute_lab_command(context.actor, count_input(context, bag, 12))
    assert outcome.status == 201, outcome.body
    request = RecountRequest.objects.get(count_id=outcome.body["count"]["id"])
    monkeypatch.setattr("analytics.entomology_views.server_now", lambda: AT)
    return context, request


def w53(api_client, actor):
    api_client.force_authenticate(actor.user)
    response = api_client.get(W53, WEEK)
    assert response.status_code == 200, response.content
    return response.json()


@pytest.mark.django_db
def test_only_the_drawn_user_is_blind_in_w53_and_w35(api_client, monkeypatch, make_member):
    context, request = counted_with_open_request(monkeypatch)
    drawn = actor_with_codes(context, make_member, READER)
    first = actor_with_codes(context, make_member, READER)
    second = actor_with_codes(context, make_member, READER)
    _, claimed = qa_command(
        drawn, request, "recount_claim", {"expected_revision": 0, "role": "second"}
    )
    assert claimed.status == 201

    seen_first, seen_second = w53(api_client, first), w53(api_client, second)
    assert seen_first["totals"] == seen_second["totals"]
    assert seen_first["totals"]["eggs"] == 12
    assert seen_first["hidden_by_qa_count"] == seen_second["hidden_by_qa_count"] == 0

    blind = w53(api_client, drawn)
    assert blind["totals"]["counted"] == 0
    assert blind["hidden_by_qa_count"] == 1

    api_client.force_authenticate(first.user)
    page = api_client.get(COUNTS).json()
    assert (len(page["results"]), page["hidden_by_qa_count"]) == (1, 0)
    api_client.force_authenticate(drawn.user)
    page = api_client.get(COUNTS).json()
    assert (len(page["results"]), page["hidden_by_qa_count"]) == (0, 1)


@pytest.mark.django_db
def test_a_resolved_or_unclaimed_request_hides_nothing(api_client, monkeypatch, make_member):
    context, _request = counted_with_open_request(monkeypatch)
    holder = actor_with_codes(context, make_member, READER)
    assert w53(api_client, holder)["hidden_by_qa_count"] == 0
    assert EggCountAttempt.objects.count() == 1


def void_body(**values):
    return {
        "command_id": str(uuid4()),
        "expected_revision": 1,
        "reason_code": "other",
        "reason": "Synthetic correction of the count",
        **values,
    }


@pytest.mark.django_db
def test_only_the_author_or_a_supervisor_voids_a_count(api_client, monkeypatch, make_member):
    context = lab_context(monkeypatch)
    bag = capture_bag(context, "B431-2")
    receive(context, bag)
    author = actor_with_codes(
        context, make_member, ("egg_count.create", "egg_count.read", "egg_count.void")
    )
    outcome = execute_lab_command(author, count_input(context, bag, 7))
    assert outcome.status == 201, outcome.body
    url = f"{COUNTS}{outcome.body['count']['id']}/"
    other = actor_with_codes(context, make_member, ("egg_count.read", "egg_count.void"))
    supervisor = actor_with_codes(
        context, make_member, ("egg_count.read", "egg_count.void", "egg_count.void_any")
    )

    api_client.force_authenticate(other.user)
    assert api_client.get(url + "void-context/").status_code == 403
    assert api_client.post(url + "void/", void_body(), format="json").status_code == 403

    api_client.force_authenticate(supervisor.user)
    assert api_client.get(url + "void-context/").status_code == 200
    assert api_client.post(url + "void/", void_body(), format="json").status_code == 200


@pytest.mark.django_db
def test_the_author_voids_their_own_count_and_a_foreign_organization_gets_404(
    api_client, monkeypatch, make_member, org_b
):
    context = lab_context(monkeypatch)
    bag = capture_bag(context, "B431-3")
    receive(context, bag)
    author = actor_with_codes(
        context, make_member, ("egg_count.create", "egg_count.read", "egg_count.void")
    )
    outcome = execute_lab_command(author, count_input(context, bag, 7))
    url = f"{COUNTS}{outcome.body['count']['id']}/"
    foreign_user, foreign_member = make_member(org_b, ["egg_count.void", "egg_count.void_any"])
    api_client.force_authenticate(foreign_user)
    assert api_client.post(url + "void/", void_body(), format="json").status_code == 404

    api_client.force_authenticate(author.user)
    assert api_client.post(url + "void/", void_body(), format="json").status_code == 200
