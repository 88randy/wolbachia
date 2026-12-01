"""Discovery consumes laboratory visibility and immutable retained facts (#363)."""

from contextlib import contextmanager
from dataclasses import replace
from datetime import timedelta
from types import SimpleNamespace
from uuid import UUID

import pytest
from django.contrib.sessions.models import Session
from django.db import connection
from django.test.utils import CaptureQueriesContext

from accounts.models import Device
from core.services import void_record
from geography.models import Quadrant
from lab.access import LabTarget
from lab.commands import execute_lab_command
from lab.models import EggCountAttempt, LabNumericDisclosure, LabResultVoid
from lab.samples.models import WolbachiaSample
from lab.samples.selectors import prevalence_inputs
from organizations.models import Center, all_scope
from tests.factories import ProfileFactory
from tests.inventory_support import inventory_context
from tests.lab_support import capture_bag, command, count_input, lab_context, receive
from tests.releases_support import accept_release, grant_release_codes, release_setup
from tests.test_core_b_27 import selected
from tests.test_lab_samples_b_21 import collect, result_values, sample_command
from tests.test_lab_samples_b_21 import samples_context as samples_context
from uploads.access import UploadActor

SEARCH = "/api/v1/search/"
pytestmark = pytest.mark.django_db


def history_url(code, record_type="sample"):
    return f"/api/v1/records/{record_type}/{code}/history/"


@pytest.fixture
def discovery_context(samples_context):
    context = samples_context
    profile = context.field.profile
    profile.permission_codes = [*profile.permission_codes, "home.read"]
    profile.save(update_fields=["permission_codes"])
    return context


@pytest.fixture
def discovery_bag_context(monkeypatch):
    context = lab_context(monkeypatch)
    profile = context.field.profile
    profile.permission_codes = [*profile.permission_codes, "home.read"]
    profile.save(update_fields=["permission_codes"])
    return context


def test_sample_search_and_history_use_the_real_human_code(discovery_context, api_client):
    context = discovery_context
    sample, _capture = collect(context, code="DISCOVERY-SAMPLE-363")
    api_client.force_authenticate(context.actor.user)

    search = api_client.get(SEARCH, {"q": "discovery-sample", "type": "sample"})
    history = api_client.get(history_url(sample.code))

    assert search.status_code == history.status_code == 200
    group = search.json()["groups"][0]
    assert (group["type"], group["count"]) == ("sample", 1)
    assert group["hits"] == [
        {"type": "sample", "id": str(sample.pk), "code": sample.code, "is_voided": False}
    ]
    assert history.json()["record"] == group["hits"][0]
    assert [entry["source_id"] for entry in history.json()["results"]] == [str(sample.pk)]


def make_reader(context, make_member, scope=None, codes=("home.read", "sample.read")):
    user, member = make_member(context.actor.organization, codes)
    member.scope = all_scope()
    member.save(update_fields=["scope"])
    profile = member.profiles.get()
    profile.scope = all_scope() if scope is None else scope
    profile.save(update_fields=["scope"])
    return user, member, profile


def assert_sample_hidden(client, code):
    search = client.get(SEARCH, {"q": code, "type": "sample"})
    history = client.get(history_url(code))
    assert search.status_code == 200, search.content
    assert history.status_code == 404, history.content
    assert search.json()["groups"] == [{"type": "sample", "count": 0, "hits": []}]
    return history.json()


def test_sample_missing_permission_is_absent_including_counts(
    discovery_context, make_member, api_client
):
    context = discovery_context
    sample, _capture = collect(context)
    user, _member, _profile = make_reader(context, make_member, codes=("home.read",))
    api_client.force_authenticate(user)

    search = api_client.get(SEARCH, {"q": sample.code})
    typed = api_client.get(SEARCH, {"q": sample.code, "type": "sample"})

    assert search.status_code == typed.status_code == 200
    assert "sample" not in {group["type"] for group in search.json()["groups"]}
    assert typed.json()["groups"] == []
    assert api_client.get(history_url(sample.code)).status_code == 404


def test_foreign_and_unknown_sample_codes_are_equally_opaque(
    discovery_context, make_member, org_b, api_client
):
    sample, _capture = collect(discovery_context)
    user, member = make_member(org_b, ("home.read", "sample.read"))
    member.scope = all_scope()
    member.save(update_fields=["scope"])
    profile = member.profiles.get()
    profile.scope = all_scope()
    profile.save(update_fields=["scope"])
    api_client.force_authenticate(user)

    foreign = assert_sample_hidden(api_client, sample.code)
    unknown = assert_sample_hidden(api_client, "UNKNOWN-SAMPLE-363")

    assert foreign == unknown


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("source_kind", ["reading", "lot", "release"])
def test_sample_visibility_requires_one_grant_covering_retained_and_actual_source_pairs(
    discovery_context, source_kind, make_member, api_client, monkeypatch, settings, tmp_path
):
    context = discovery_context
    source_quadrant = context.field.point.block.quadrant
    source = context.reading
    if source_kind == "lot":
        source = inventory_context(
            context.actor.organization, make_member, quadrant=source_quadrant
        ).lot
    elif source_kind == "release":
        released = release_setup(
            context.actor.organization, make_member, monkeypatch, settings, tmp_path
        )
        source = accept_release(released)
        source_quadrant = released.quadrant
        context.clock["now"] = released.clock["now"] + timedelta(minutes=1)
        monkeypatch.setattr("django.utils.timezone.now", lambda: context.clock["now"])
        context.field.batch = replace(
            context.field.batch,
            user=released.phone.user,
            device=Device.objects.get(pk=released.phone.device_id),
            sent_at=context.clock["now"],
            received_at=context.clock["now"],
        )
        context.actor = UploadActor(released.phone.user, context.actor.organization)
        grant_release_codes(released.people.subject, ("sample.collect",))
    sample, _capture = collect(
        context,
        code=f"DISCOVERY-{source_kind.upper()}",
        source_ref={"kind": source_kind, "id": str(source.pk)},
    )
    # PostgreSQL requires collection and genuine source pairs to agree, and parents are immutable.
    other_center = Center.objects.create(
        organization=context.actor.organization, code="DISCOVERY-OTHER", name="Synthetic center"
    )
    other_quadrant = Quadrant.objects.create(
        organization=context.actor.organization, center=other_center, code="DISCOVERY-OTHER"
    )
    allowed = selected(centers=[source_quadrant.center_id], quadrants=[source_quadrant.pk])
    user, member, profile = make_reader(context, make_member, allowed)
    api_client.force_authenticate(user)
    own = api_client.get(history_url(sample.code))
    assert own.status_code == 200, own.content
    assert own.json()["record"]["id"] == str(sample.pk)
    visible = api_client.get(SEARCH, {"q": sample.code, "type": "sample"}).json()["groups"][0]
    assert visible["count"] == 1
    assert [hit["id"] for hit in visible["hits"]] == [str(sample.pk)]
    denied = (
        selected(centers=[other_center.pk], quadrants=[source_quadrant.pk]),
        selected(centers=[source_quadrant.center_id], quadrants=[other_quadrant.pk]),
        selected(centers=[source_quadrant.center_id]),
        selected(quadrants=[source_quadrant.pk]),
        selected(),
        {"centers": {"mode": "selected", "ids": []}, "quadrants": allowed["quadrants"]},
        {"centers": allowed["centers"], "quadrants": {"mode": "selected", "ids": []}},
    )
    for scope in denied:
        profile.scope = scope
        profile.save(update_fields=["scope"])
        assert_sample_hidden(api_client, sample.code)
    profile.scope = selected(centers=[source_quadrant.center_id], quadrants=[other_quadrant.pk])
    profile.save(update_fields=["scope"])
    source_profile = ProfileFactory(
        organization=context.actor.organization,
        permission_codes=["sample.read"],
        scope=selected(centers=[other_center.pk], quadrants=[source_quadrant.pk]),
    )
    member.profiles.add(source_profile)
    assert_sample_hidden(api_client, sample.code)


def test_lot_sample_without_quadrant_and_reading_sample_obey_applicable_scope(
    discovery_context, make_member, api_client
):
    context = discovery_context
    reading_sample, _capture = collect(context, code="DISCOVERY-READING-QUADRANT")
    stock = inventory_context(context.actor.organization, make_member)
    lot_sample, _capture = collect(
        context, code="DISCOVERY-NO-QUADRANT", source_ref={"kind": "lot", "id": str(stock.lot.pk)}
    )
    scope = selected(centers=[stock.center.pk, reading_sample.center_id])
    user, _member, profile = make_reader(context, make_member, scope)
    api_client.force_authenticate(user)
    assert api_client.get(history_url(lot_sample.code)).status_code == 200
    group = api_client.get(SEARCH, {"q": lot_sample.code, "type": "sample"}).json()["groups"][0]
    assert group["count"] == 1
    assert_sample_hidden(api_client, reading_sample.code)
    profile.scope = selected()
    profile.save(update_fields=["scope"])
    assert_sample_hidden(api_client, lot_sample.code)


def test_sample_history_retains_invalid_attempts_without_feeding_prevalence(
    discovery_context, api_client
):
    context = discovery_context
    sample, _capture = collect(context)
    sample_command(context, sample, "receive")
    api_client.force_authenticate(context.actor.user)
    previous = None
    for status in ("invalid", "disputed"):
        context.clock["now"] += timedelta(minutes=1)
        sample_command(
            context, sample, "results", **result_values(context, status, repeat_of=previous)
        )
        attempt = sample.attempts.latest("revision")
        previous = attempt.pk
        history = api_client.get(history_url(sample.code))
        assert history.status_code == 200
        entry = next(
            row for row in history.json()["results"] if row["source_id"] == str(attempt.pk)
        )
        assert entry["source_type"] == "sample_result_attempt"
        assert entry["params"]["status"] == status
        assert entry["params"]["result"] is None
        assert prevalence_inputs(WolbachiaSample.objects.filter(pk=sample.pk)) == {
            "positive": 0,
            "tested": 0,
            "prevalence": None,
        }
    context.clock["now"] += timedelta(minutes=1)
    sample_command(
        context, sample, "results", **result_values(context, "valid", "positive", previous)
    )
    history = api_client.get(history_url(sample.code)).json()
    attempts = [row for row in history["results"] if row["source_type"] == "sample_result_attempt"]
    assert [row["params"]["revision"] for row in attempts] == [3, 2, 1]
    assert [row["params"]["status"] for row in attempts] == ["valid", "disputed", "invalid"]
    assert {row["source_id"] for row in history["results"]} == {
        str(sample.pk),
        str(sample.receipt.pk),
        *(str(row.pk) for row in sample.attempts.all()),
    }


def test_voided_sample_stays_in_history_with_its_actual_void(discovery_context, api_client):
    context = discovery_context
    sample, _capture = collect(context)
    void_record(
        sample.event,
        context.actor.user,
        reason="Correct synthetic sample collection",
        reason_code="other",
    )
    api_client.force_authenticate(context.actor.user)

    hidden = api_client.get(SEARCH, {"q": sample.code, "type": "sample"}).json()["groups"][0]
    included = api_client.get(
        SEARCH, {"q": sample.code, "type": "sample", "include_voided": "true"}
    ).json()["groups"][0]
    history = api_client.get(history_url(sample.code)).json()

    assert hidden == {"type": "sample", "count": 0, "hits": []}
    assert included["count"] == 1
    assert included["hits"][0]["is_voided"] is True
    assert history["record"]["is_voided"] is True
    void = next(row for row in history["results"] if row["source_type"] == "sample_void")
    assert void["source_id"] == str(sample.event_id)
    assert void["kind"] == "record.void"
    assert void["author"] == {"username": context.actor.user.username}
    assert void["reason"] == "Correct synthetic sample collection"
    assert void["params"]["reason_code"] == "other"


def test_sample_search_query_count_is_bounded_as_hits_grow(discovery_context, api_client):
    context = discovery_context
    sample, _capture = collect(context, code="DISCOVERY-QUERY-0")
    api_client.force_authenticate(context.actor.user)

    def measured():
        with CaptureQueriesContext(connection) as queries:
            response = api_client.get(
                SEARCH, {"q": "DISCOVERY-QUERY", "type": "sample", "page_size": 50}
            )
        assert response.status_code == 200, response.content
        assert not any("NOWAIT" in row["sql"] for row in queries)
        return len(queries), response.json()["groups"][0]

    measured()
    small, first = measured()
    for index in range(1, 10):
        collect(context, code=f"DISCOVERY-QUERY-{index}")
    large, second = measured()

    assert (first["count"], second["count"]) == (1, 10)
    assert (len(first["hits"]), len(second["hits"])) == (1, 10)
    assert large == small
    assert large <= 25


def test_sample_history_queries_stay_bounded_with_distinct_attempt_authors(
    discovery_context, api_client, make_member
):
    context = discovery_context
    sample, _capture = collect(context)
    sample_command(context, sample, "receive")
    authors = []
    previous = None

    def add_attempt(revision):
        nonlocal previous
        reader = context.actor
        user, _member, _profile = make_reader(context, make_member, codes=("sample.result_create",))
        authors.append(user.username)
        context.actor = UploadActor(user, reader.organization)
        context.clock["now"] += timedelta(minutes=1)
        sample_command(
            context, sample, "results", **result_values(context, "invalid", repeat_of=previous)
        )
        context.actor = reader
        previous = sample.attempts.get(revision=revision).pk

    def measured():
        with CaptureQueriesContext(connection) as queries:
            response = api_client.get(history_url(sample.code), {"page_size": 100})
        assert response.status_code == 200, response.content
        assert not any("NOWAIT" in row["sql"] for row in queries)
        return len(queries), response.json()["results"]

    api_client.force_authenticate(context.actor.user)
    add_attempt(1)
    measured()
    small, first = measured()
    for revision in range(2, 10):
        add_attempt(revision)
    large, second = measured()

    assert (len(first), len(second)) == (3, 11)
    assert large == small
    assert large <= 30
    attempts = [row for row in second if row["source_type"] == "sample_result_attempt"]
    assert {row["author"]["username"] for row in attempts} == set(authors)


def assert_bag_hidden(client, code):
    search = client.get(SEARCH, {"q": code, "type": "bag"})
    history = client.get(history_url(code, "bag"))
    assert search.status_code == 200, search.content
    assert history.status_code == 404, history.content
    assert search.json()["groups"] == [{"type": "bag", "count": 0, "hits": []}]
    return history.json()


def counted_bag(context, code="DISCOVERY-BAG-363", has_eggs=True):
    bag = capture_bag(context, code, has_eggs=has_eggs)
    assert receive(context, bag).status == 200
    response = execute_lab_command(context.actor, count_input(context, bag, 12))
    assert response.status == 201, response.body
    return bag, EggCountAttempt.objects.get(pk=response.body["count"]["id"])


def replace_count(context, count, revision, value=13):
    response = command(
        context,
        "void_count",
        LabTarget("count", count.pk),
        {
            "expected_revision": revision,
            "reason_code": "data-entry-error",
            "reason": "Correct synthetic observation",
            "replacement": {"kind": "count", "value": value, "confirmed_implausible": False},
        },
    )
    assert response.status == 200, response.body
    return EggCountAttempt.objects.get(pk=response.body["count"]["id"])


def test_bag_search_and_count_history_use_bag_code_and_retain_real_void(
    discovery_bag_context, api_client
):
    context = discovery_bag_context
    bag, original = counted_bag(context)
    replacement = replace_count(context, original, 1)
    void = LabResultVoid.objects.get(count=original)
    api_client.force_authenticate(context.actor.user)

    search = api_client.get(SEARCH, {"q": bag.code, "type": "bag"})
    response = api_client.get(history_url(bag.code, "bag"))

    assert search.status_code == response.status_code == 200
    group = search.json()["groups"][0]
    assert (group["type"], group["count"]) == ("bag", 1)
    assert group["hits"] == [
        {"type": "bag", "id": str(bag.pk), "code": bag.code, "is_voided": False}
    ]
    history = response.json()
    assert history["record"] == group["hits"][0]
    entries = {entry["source_id"]: entry for entry in history["results"]}
    assert entries[str(original.pk)]["kind"] == "lab.count"
    assert entries[str(original.pk)]["params"]["value"] == 12
    assert entries[str(replacement.pk)]["params"]["value"] == 13
    assert entries[str(replacement.pk)]["params"]["ordinal"] == 2
    retained_void = entries[str(void.pk)]
    assert retained_void["source_type"] == "lab_count_void"
    assert retained_void["kind"] == "record.void"
    assert retained_void["author"] == {"username": context.actor.user.username}
    assert retained_void["reason"] == void.reason
    assert retained_void["params"] == {
        "count_id": str(original.pk),
        "reason_code": "data-entry-error",
    }
    assert retained_void["occurred_at"] == void.created_at.isoformat().replace("+00:00", "Z")


def test_bag_without_count_read_permission_is_absent_including_counts(
    discovery_bag_context, make_member, api_client
):
    context = discovery_bag_context
    bag, _count = counted_bag(context)
    user, _member, _profile = make_reader(
        context, make_member, codes=("home.read", "sample.read", "bag.receive")
    )
    api_client.force_authenticate(user)

    groups = api_client.get(SEARCH, {"q": bag.code}).json()["groups"]
    typed = api_client.get(SEARCH, {"q": bag.code, "type": "bag"})

    assert "bag" not in {group["type"] for group in groups}
    assert typed.status_code == 200
    assert typed.json()["groups"] == []
    assert api_client.get(history_url(bag.code, "bag")).status_code == 404


def test_bag_history_search_and_counts_require_one_complete_center_quadrant_grant(
    discovery_bag_context, make_member, api_client
):
    context = discovery_bag_context
    bag, _count = counted_bag(context)
    quadrant = bag.reading.ovitrap.sampling_point.block.quadrant
    other_center = Center.objects.create(
        organization=context.actor.organization, code="BAG-OTHER", name="Synthetic other center"
    )
    other_quadrant = Quadrant.objects.create(
        organization=context.actor.organization, center=other_center, code="BAG-OTHER"
    )
    allowed = selected(centers=[quadrant.center_id], quadrants=[quadrant.pk])
    user, member, profile = make_reader(
        context, make_member, allowed, codes=("home.read", "egg_count.read")
    )
    api_client.force_authenticate(user)
    response = api_client.get(history_url(bag.code, "bag"))
    assert response.status_code == 200, response.content
    assert response.json()["record"]["id"] == str(bag.pk)
    group = api_client.get(SEARCH, {"q": bag.code, "type": "bag"}).json()["groups"][0]
    assert (group["count"], [hit["id"] for hit in group["hits"]]) == (1, [str(bag.pk)])
    for scope in (
        selected(centers=[other_center.pk], quadrants=[quadrant.pk]),
        selected(centers=[quadrant.center_id], quadrants=[other_quadrant.pk]),
        selected(centers=[quadrant.center_id]),
        selected(quadrants=[quadrant.pk]),
        selected(),
        {"centers": {"mode": "selected", "ids": []}, "quadrants": allowed["quadrants"]},
        {"centers": allowed["centers"], "quadrants": {"mode": "selected", "ids": []}},
    ):
        profile.scope = scope
        profile.save(update_fields=["scope"])
        assert_bag_hidden(api_client, bag.code)
    profile.scope = selected(centers=[quadrant.center_id], quadrants=[other_quadrant.pk])
    profile.save(update_fields=["scope"])
    member.profiles.add(
        ProfileFactory(
            organization=context.actor.organization,
            permission_codes=["egg_count.read"],
            scope=selected(centers=[other_center.pk], quadrants=[quadrant.pk]),
        )
    )
    assert_bag_hidden(api_client, bag.code)


def test_foreign_and_unknown_bag_codes_are_equally_opaque(
    discovery_bag_context, make_member, org_b, api_client
):
    context = discovery_bag_context
    bag, _count = counted_bag(context)
    foreign_context = UploadActor(context.actor.user, org_b)
    user, _member, _profile = make_reader(
        SimpleNamespace(actor=foreign_context),
        make_member,
        codes=("home.read", "egg_count.read"),
    )
    api_client.force_authenticate(user)

    assert assert_bag_hidden(api_client, bag.code) == assert_bag_hidden(
        api_client, "UNKNOWN-BAG-363"
    )


def test_voided_bag_retains_source_void_provenance(discovery_bag_context, api_client):
    context = discovery_bag_context
    bag = capture_bag(context, "DISCOVERY-BAG-VOID")
    void_record(
        bag.event,
        context.actor.user,
        reason="Correct synthetic bag collection",
        reason_code="other",
    )
    api_client.force_authenticate(context.actor.user)

    hidden = api_client.get(SEARCH, {"q": bag.code, "type": "bag"}).json()["groups"][0]
    included = api_client.get(
        SEARCH, {"q": bag.code, "type": "bag", "include_voided": "true"}
    ).json()["groups"][0]
    history = api_client.get(history_url(bag.code, "bag")).json()

    assert hidden == {"type": "bag", "count": 0, "hits": []}
    assert included["hits"][0]["is_voided"] is True
    assert history["record"]["is_voided"] is True
    void = next(row for row in history["results"] if row["source_type"] == "bag_void")
    assert void["source_id"] == str(bag.event_id)
    assert void["reason"] == "Correct synthetic bag collection"
    assert void["params"]["reason_code"] == "other"


def test_bag_history_hides_blind_counts_and_voids_without_disclosing_them(
    discovery_bag_context, make_member, api_client
):
    context = discovery_bag_context
    bag, original = counted_bag(context)
    replacement = replace_count(context, original, 1)
    user, _member, _profile = make_reader(
        context, make_member, codes=("home.read", "egg_count.read", "recount.create")
    )
    api_client.force_authenticate(user)

    response = api_client.get(history_url(bag.code, "bag"))

    assert response.status_code == 200, response.content
    history = response.json()
    assert not {"lab_count", "lab_count_void"} & {row["source_type"] for row in history["results"]}
    assert str(original.pk) not in response.content.decode()
    assert str(replacement.pk) not in response.content.decode()
    assert not LabNumericDisclosure.objects.filter(created_by=user, count__bag=bag).exists()


def test_bag_history_records_numeric_disclosure_before_recount_eligibility(
    discovery_bag_context, make_member, api_client
):
    context = discovery_bag_context
    bag, count = counted_bag(context, has_eggs=False)
    user, _member, profile = make_reader(
        context, make_member, codes=("home.read", "egg_count.read")
    )
    api_client.force_authenticate(user)

    response = api_client.get(history_url(bag.code, "bag"))

    assert response.status_code == 200, response.content
    assert any(row["source_id"] == str(count.pk) for row in response.json()["results"])
    assert LabNumericDisclosure.objects.filter(created_by=user, count=count).exists()
    profile.permission_codes.append("recount.create")
    profile.save(update_fields=["permission_codes"])
    from lab.independent_qa.selectors import eligibility_reason

    assert (
        eligibility_reason(
            UploadActor(user, context.actor.organization), count.recount_request, "second"
        )
        == "lab_recount_disclosed"
    )


def test_bag_history_discloses_only_counts_delivered_on_the_returned_page(
    discovery_bag_context, make_member, api_client
):
    context = discovery_bag_context
    bag, original = counted_bag(context)
    replacement = replace_count(context, original, 1)
    user, _member, _profile = make_reader(
        context, make_member, codes=("home.read", "egg_count.read")
    )
    api_client.force_authenticate(user)

    page = api_client.get(history_url(bag.code, "bag"), {"page_size": 1}).json()

    assert page["results"][0]["source_type"] == "lab_count_void"
    assert not LabNumericDisclosure.objects.filter(created_by=user, count=replacement).exists()
    cursors = set()
    while not any(row["source_id"] == str(replacement.pk) for row in page["results"]):
        assert page["next_cursor"] is not None
        assert page["next_cursor"] not in cursors
        cursors.add(page["next_cursor"])
        assert not LabNumericDisclosure.objects.filter(created_by=user, count=replacement).exists()
        page = api_client.get(
            history_url(bag.code, "bag"), {"page_size": 1, "cursor": page["next_cursor"]}
        ).json()
    assert LabNumericDisclosure.objects.filter(created_by=user, count=replacement).exists()


def test_bag_history_rechecks_web_session_before_disclosing_numeric_facts(
    discovery_bag_context, make_member, api_client, monkeypatch
):
    from lab.independent_qa.services import numeric_read_transaction

    context = discovery_bag_context
    bag, count = counted_bag(context)
    user, _member, _profile = make_reader(
        context, make_member, codes=("home.read", "egg_count.read")
    )
    api_client.force_login(user)
    session_key = api_client.session.session_key

    @contextmanager
    def revoke_before_numeric_read(actor):
        Session.objects.filter(session_key=session_key).delete()
        with numeric_read_transaction(actor):
            yield

    monkeypatch.setattr("discovery.views.numeric_read_transaction", revoke_before_numeric_read)

    response = api_client.get(history_url(bag.code, "bag"))

    assert response.status_code == 401, response.content
    assert response.json()["code"] == "session_revoked"
    assert not LabNumericDisclosure.objects.filter(created_by=user, count=count).exists()


def test_bag_search_queries_stay_bounded_as_hits_grow(discovery_bag_context, api_client):
    context = discovery_bag_context
    capture_bag(context, "DISCOVERY-BAG-QUERY-0")
    api_client.force_authenticate(context.actor.user)

    def measured():
        with CaptureQueriesContext(connection) as queries:
            response = api_client.get(
                SEARCH, {"q": "DISCOVERY-BAG-QUERY", "type": "bag", "page_size": 50}
            )
        assert response.status_code == 200, response.content
        assert not any("NOWAIT" in row["sql"] for row in queries)
        return len(queries), response.json()["groups"][0]

    measured()
    small, first = measured()
    for index in range(1, 10):
        capture_bag(context, f"DISCOVERY-BAG-QUERY-{index}", new_source=True)
    large, second = measured()

    assert (first["count"], second["count"]) == (1, 10)
    assert (len(first["hits"]), len(second["hits"])) == (1, 10)
    assert large == small
    assert large <= 25


def test_bag_history_queries_stay_bounded_with_distinct_count_and_void_authors(
    discovery_bag_context, api_client, make_member
):
    context = discovery_bag_context
    bag, current = counted_bag(context)
    reader = context.actor
    authors = {current.created_by.username}
    api_client.force_authenticate(reader.user)

    def add_replacement(revision):
        nonlocal current
        user, _member, _profile = make_reader(
            context, make_member, codes=("egg_count.create", "egg_count.void")
        )
        context.actor = UploadActor(user, reader.organization)
        current = replace_count(context, current, revision)
        authors.add(user.username)
        context.actor = reader

    def measured():
        with CaptureQueriesContext(connection) as queries:
            response = api_client.get(history_url(bag.code, "bag"), {"page_size": 100})
        assert response.status_code == 200, response.content
        assert not any("NOWAIT" in row["sql"] for row in queries)
        entries = [
            row
            for row in response.json()["results"]
            if row["source_type"] in {"lab_count", "lab_count_void"}
        ]
        return len(queries), entries

    add_replacement(1)
    measured()
    small, first = measured()
    for revision in range(2, 6):
        add_replacement(revision)
    measured()
    large, second = measured()

    assert (len(first), len(second)) == (3, 11)
    assert large == small
    assert large <= 35
    assert {row["author"]["username"] for row in second} == authors

    entries = []
    cursor = None
    cursors = set()
    while True:
        params = {"page_size": 2, **({"cursor": cursor} if cursor else {})}
        page = api_client.get(history_url(bag.code, "bag"), params).json()
        entries.extend(page["results"])
        cursor = page["next_cursor"]
        if cursor is None:
            break
        assert cursor not in cursors
        cursors.add(cursor)
    identities = [(row["source_type"], UUID(row["source_id"])) for row in entries]
    assert len(identities) == len(set(identities))
    assert {row["source_id"] for row in second} <= {row["source_id"] for row in entries}
