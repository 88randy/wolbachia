"""Discovery lab follow-ups of #363: bag actor guard, pinned scope, recounts, one sample rule (#416)."""

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from discovery.timeline import sources_for
from lab.models import LabNumericDisclosure, RecountAttempt, RecountResolution
from organizations.models import all_scope
from tests.inventory_support import inventory_context
from tests.lab_support import actor_with_codes
from tests.test_core_b_27 import selected
from tests.test_discovery_lab_363 import (
    SEARCH,
    collect,
    counted_bag,
    history_url,
    make_reader,
)
from tests.test_discovery_lab_363 import discovery_bag_context as bag_context_fixture
from tests.test_discovery_lab_363 import discovery_context as context_fixture
from tests.test_discovery_lab_363 import samples_context as samples_fixture
from tests.test_lab_recounts_b_19 import configure_qa, qa_command

pytestmark = pytest.mark.django_db
discovery_bag_context = bag_context_fixture
discovery_context = context_fixture
samples_context = samples_fixture


def test_bag_sources_require_the_acting_member_explicitly():
    with pytest.raises(ValueError, match="requires the acting member"):
        sources_for("bag", object(), object(), actor=None)  # type: ignore[arg-type]


def recounted_bag(context, make_member):
    """A count, one independent recount within tolerance and the adjudication that selects it."""
    method = configure_qa(context)
    bag, count = counted_bag(context, has_eggs=False)
    request = count.recount_request
    counter = actor_with_codes(context, make_member, ("recount.create", "egg_count.read"))
    steps = (
        ("recount_claim", {"expected_revision": 0, "role": "second"}),
        (
            "recount",
            {
                "request_id": request.pk,
                "expected_revision": 1,
                "expected_result_revision": 1,
                "value": count.value,
                "confirmed_implausible": False,
                "method_version": method.pk,
            },
        ),
        (
            "recount_adjudicate",
            {
                "expected_revision": 2,
                "expected_result_revision": 1,
                "final_attempt_id": count.pk,
                "reason_code": "other",
                "reason": "Synthetic selection of the first observation within tolerance",
            },
        ),
    )
    for action, values in steps:
        _, outcome = qa_command(counter, request, action, values)
        assert outcome.status == 201, outcome.body
    return bag, count


def test_bag_history_shows_recounts_and_adjudications_to_a_reader_who_may_see_the_count(
    discovery_bag_context, make_member, api_client
):
    context = discovery_bag_context
    bag, count = recounted_bag(context, make_member)
    user, _member, _profile = make_reader(
        context, make_member, codes=("home.read", "egg_count.read")
    )
    api_client.force_authenticate(user)

    response = api_client.get(history_url(bag.code, "bag"), {"page_size": 100})

    assert response.status_code == 200, response.content
    by_type = {row["source_type"]: row for row in response.json()["results"]}
    attempt, resolution = RecountAttempt.objects.get(), RecountResolution.objects.get()
    assert by_type["lab_recount"]["source_id"] == str(attempt.pk)
    assert by_type["lab_recount"]["kind"] == "lab.recount"
    assert by_type["lab_recount"]["params"] == {
        "count_id": str(count.pk),
        "request_id": str(count.recount_request.pk),
        "role": "second",
        "value": count.value,
    }
    assert by_type["lab_adjudication"]["source_id"] == str(resolution.pk)
    assert by_type["lab_adjudication"]["params"]["value"] == count.value
    assert LabNumericDisclosure.objects.filter(created_by=user, count=count).exists()


def test_bag_history_hides_recounts_and_adjudications_while_the_count_is_blind(
    discovery_bag_context, make_member, api_client
):
    context = discovery_bag_context
    bag, count = recounted_bag(context, make_member)
    user, _member, _profile = make_reader(
        context, make_member, codes=("home.read", "egg_count.read", "recount.create")
    )
    api_client.force_authenticate(user)

    response = api_client.get(history_url(bag.code, "bag"), {"page_size": 100})

    assert response.status_code == 200, response.content
    body = response.content.decode()
    assert not {"lab_count", "lab_recount", "lab_adjudication"} & {
        row["source_type"] for row in response.json()["results"]
    }
    assert str(RecountAttempt.objects.get().pk) not in body
    assert str(RecountResolution.objects.get().pk) not in body
    assert not LabNumericDisclosure.objects.filter(created_by=user, count=count).exists()


def test_bag_history_scope_reads_stay_bounded(discovery_bag_context, api_client):
    context = discovery_bag_context
    bag, _count = counted_bag(context)
    api_client.force_authenticate(context.actor.user)
    api_client.get(history_url(bag.code, "bag"))  # warm caches

    with CaptureQueriesContext(connection) as queries:
        response = api_client.get(history_url(bag.code, "bag"))

    assert response.status_code == 200, response.content
    reads = [q for q in queries if 'FROM "organizations_membership"' in q["sql"]]
    # One authentication read plus four scope snapshots; it was one plus seven before (#363).
    assert len(reads) <= 5


def test_sample_list_and_search_apply_the_same_visibility_rule(
    discovery_context, make_member, api_client
):
    context = discovery_context
    reading_sample, _capture = collect(context, code="DISCOVERY-RULE-READING")
    stock = inventory_context(context.actor.organization, make_member)
    collect(context, code="DISCOVERY-RULE-LOT", source_ref={"kind": "lot", "id": str(stock.lot.pk)})
    quadrant = context.field.point.block.quadrant
    scopes = (
        all_scope(),
        selected(centers=[quadrant.center_id], quadrants=[quadrant.pk]),
        selected(centers=[stock.center.pk, reading_sample.center_id]),
        selected(centers=[stock.center.pk]),
        selected(quadrants=[quadrant.pk]),
        selected(),
    )
    user, _member, profile = make_reader(context, make_member)
    api_client.force_authenticate(user)
    for scope in scopes:
        profile.scope = scope
        profile.save(update_fields=["scope"])
        listed = api_client.get("/api/v1/wolbachia-samples/", {"page_size": 100}).json()["results"]
        groups = api_client.get(SEARCH, {"q": "DISCOVERY-RULE", "type": "sample"}).json()["groups"]
        found = {hit["code"] for group in groups for hit in group["hits"]}
        assert {row["code"] for row in listed} == found, scope
