"""Bag label pool (#372): mint, pool endpoints, binding at `ovitrap.check`, concurrent binding."""

from types import SimpleNamespace
from uuid import uuid4

import pytest
from django.db import DatabaseError, IntegrityError, connection, transaction

from core.exceptions import ImmutableRecordError
from field_sync.exceptions import SyncInProgressError
from field_sync.services import sync_batch
from ovitraps.bag_labels import mint_bag_labels
from ovitraps.models import Bag, BagLabel, OvitrapReading
from tests.factories import MembershipFactory, OrganizationFactory
from tests.ovitrap_support import envelope, ingest, make_point, second_courier, setup_field
from tests.sync_support import run_in_threads


@pytest.fixture
def field():
    return setup_field()


def place(field):
    assert ingest(field, envelope(field)).status == "accepted"


def check(field, **payload):
    return ingest(field, envelope(field, "ovitrap.check", payload=payload))


def mint(field, count=1):
    return mint_bag_labels(field.batch.organization, field.batch.user, count)


def second_phone(field):
    """Another courier with their own trap, placed and ready to check."""
    other = SimpleNamespace(
        **{
            **vars(field),
            "point": make_point(field.point.block.quadrant, "P-second"),
            "identity": uuid4(),
            "batch": second_courier(field),
        }
    )
    place(other)
    return other


def allow(field, code):
    field.profile.permission_codes = [*field.profile.permission_codes, code]
    field.profile.save()


# --- mint and endpoints ---------------------------------------------------------------------


@pytest.mark.django_db
def test_minting_returns_consecutive_b_codes_per_organization(field, api_client):
    allow(field, "lot.create")
    api_client.force_authenticate(field.batch.user)

    response = api_client.post("/api/v1/bag-labels/", {"count": 3}, format="json")

    assert response.status_code == 201, response.data
    labels = response.data["labels"]
    assert [label["code"] for label in labels] == ["B-0001", "B-0002", "B-0003"]
    assert len({label["id"] for label in labels}) == 3
    other = OrganizationFactory()
    assert [label.code for label in mint_bag_labels(other, field.batch.user, 2)] == [
        "B-0001",
        "B-0002",
    ]


@pytest.mark.django_db
def test_minted_codes_skip_codes_already_carried_by_a_bag(field):
    place(field)
    assert check(field, bag_code="B-0002").status == "accepted"

    assert [label.code for label in mint(field, 3)] == ["B-0001", "B-0003", "B-0004"]


@pytest.mark.django_db
@pytest.mark.parametrize("count", [0, 201, -1, "x", None])
def test_minting_rejects_a_bad_count(field, api_client, count):
    allow(field, "lot.create")
    api_client.force_authenticate(field.batch.user)

    response = api_client.post("/api/v1/bag-labels/", {"count": count}, format="json")

    assert response.status_code == 400
    assert not BagLabel.objects.exists()


@pytest.mark.django_db
def test_minting_and_listing_need_the_label_permission(field, api_client):
    denied = MembershipFactory(organization=field.batch.organization)
    api_client.force_authenticate(denied.user)

    assert api_client.post("/api/v1/bag-labels/", {"count": 1}, format="json").status_code == 403
    assert api_client.get("/api/v1/bag-labels/unused/").status_code == 403
    assert api_client.get("/api/v1/field/bag-labels/").status_code == 403


@pytest.mark.django_db
def test_labels_are_insert_only_in_the_orm_and_in_the_database(field):
    (label,) = mint(field)

    label.code = "B-9999"
    with pytest.raises(ImmutableRecordError):
        label.save()
    with pytest.raises(DatabaseError, match="insert-only"), transaction.atomic():
        raw_sql("UPDATE ovitraps_baglabel SET code = 'X' WHERE id = %s", label.pk)


def raw_sql(sql, *params):
    with connection.cursor() as cursor:
        cursor.execute(sql, params)


def move_bag_to_organization(bag, organization):
    """Point the bag at another organization while its label stays put (guards off for the probe)."""
    with transaction.atomic():
        raw_sql("ALTER TABLE ovitraps_bag DISABLE TRIGGER USER")
        raw_sql("SET CONSTRAINTS ovitraps_bag_label_same_org IMMEDIATE")
        raw_sql(
            "UPDATE ovitraps_bag SET organization_id = %s WHERE id = %s", organization.pk, bag.pk
        )


@pytest.mark.django_db
def test_the_database_refuses_a_bag_bound_to_a_label_of_another_organization(field):
    (label,) = mint(field)
    place(field)
    check(field, bag_code=label.code, bag_label_id=str(label.pk))

    with pytest.raises(IntegrityError, match="ovitraps_bag_label_same_org"):
        move_bag_to_organization(Bag.objects.get(), OrganizationFactory())


@pytest.mark.django_db
def test_unused_and_field_pools_list_only_unused_labels_of_the_organization(field, api_client):
    allow(field, "lot.create")
    allow(field, "field.bootstrap")
    used, free = mint(field, 2)
    mint_bag_labels(OrganizationFactory(), field.batch.user, 1)
    place(field)
    assert check(field, bag_code=used.code, bag_label_id=str(used.pk)).status == "accepted"
    api_client.force_authenticate(field.batch.user)

    for url in ("/api/v1/bag-labels/unused/", "/api/v1/field/bag-labels/"):
        response = api_client.get(url)
        assert response.status_code == 200, response.data
        assert [(row["id"], row["code"]) for row in response.data["labels"]] == [
            (str(free.pk), free.code)
        ]


# --- binding at ovitrap.check ---------------------------------------------------------------


@pytest.mark.django_db
def test_a_scanned_label_binds_its_bag_and_leaves_the_pool(field):
    (label,) = mint(field)
    place(field)

    result = check(field, bag_code=label.code, bag_label_id=str(label.pk))

    assert result.status == "accepted", result
    bag = Bag.objects.get()
    assert (bag.label_id, bag.code) == (label.pk, label.code)


@pytest.mark.django_db
def test_a_typed_code_of_an_unused_label_binds_it(field):
    (label,) = mint(field)
    place(field)

    result = check(field, bag_code=label.code)

    assert result.status == "accepted", result
    assert Bag.objects.get().label_id == label.pk


@pytest.mark.django_db
def test_a_free_typed_code_and_existing_bags_without_label_keep_working(field):
    place(field)

    assert check(field, bag_code="B-MER-001").status == "accepted"
    assert Bag.objects.get().label_id is None


@pytest.mark.django_db
@pytest.mark.parametrize("scan", [True, False])
def test_reusing_a_label_goes_to_review_and_keeps_the_first_bag(field, scan):
    (label,) = mint(field)
    place(field)
    other = second_phone(field)
    extra = {"bag_label_id": str(label.pk)} if scan else {}
    assert check(field, bag_code=label.code, **extra).status == "accepted"

    result = check(other, bag_code=label.code, **extra)

    assert (result.status, result.code) == ("in_review", "ovitrap_bag_label_used")
    assert Bag.objects.get().label_id == label.pk
    assert not OvitrapReading.objects.filter(ovitrap__client_uuid=other.identity).exists()


@pytest.mark.django_db
def test_a_label_of_another_organization_is_refused_with_a_code(field):
    foreign = mint_bag_labels(OrganizationFactory(), field.batch.user, 1)[0]
    place(field)

    scanned = check(field, bag_code=foreign.code, bag_label_id=str(foreign.pk))

    assert (scanned.status, scanned.code) == ("rejected", "ovitrap_bag_label_unknown")
    assert not Bag.objects.exists()


@pytest.mark.django_db
def test_an_unknown_label_identity_is_refused_with_a_code(field):
    place(field)

    result = check(field, bag_code="B-0001", bag_label_id=str(uuid4()))

    assert (result.status, result.code) == ("rejected", "ovitrap_bag_label_unknown")


@pytest.mark.django_db
def test_a_scanned_label_must_match_its_typed_code(field):
    first, second = mint(field, 2)
    place(field)

    result = check(field, bag_code=second.code, bag_label_id=str(first.pk))

    assert (result.status, result.code) == ("rejected", "ovitrap_bag_label_mismatch")
    assert not Bag.objects.exists()


@pytest.mark.django_db
def test_a_label_identity_needs_a_bag_code(field):
    (label,) = mint(field)
    place(field)

    result = check(
        field,
        bag_label_id=str(label.pk),
        bag_code=None,
        paddle_present=False,
        has_eggs=None,
        paddle_type=None,
    )

    assert result.status == "rejected"
    assert result.code == "invalid_payload"


@pytest.mark.django_db
def test_a_repeated_free_code_goes_to_review_and_keeps_the_first_bag(field):
    place(field)
    other = second_phone(field)
    assert check(field, bag_code="B-MER-001").status == "accepted"

    result = check(other, bag_code="B-MER-001")

    assert (result.status, result.code) == ("in_review", "ovitrap_bag_code_used")
    assert Bag.objects.get().collector_id == field.batch.user.pk
    assert not OvitrapReading.objects.filter(ovitrap__client_uuid=other.identity).exists()


def bind_label_in_database(label, bag):
    with transaction.atomic():
        raw_sql("ALTER TABLE ovitraps_bag DISABLE TRIGGER USER")  # the bag row is insert-only
        raw_sql("UPDATE ovitraps_bag SET label_id = %s WHERE id = %s", label.pk, bag.pk)


@pytest.mark.django_db
def test_the_database_allows_one_bag_per_label(field):
    (label,) = mint(field)
    place(field)
    other = second_phone(field)
    check(field, bag_code=label.code)
    check(other, bag_code="B-MER-001")

    with pytest.raises(IntegrityError, match="ovitrap_bag_label_uniq"):
        bind_label_in_database(label, Bag.objects.get(code="B-MER-001"))


# --- concurrency ----------------------------------------------------------------------------


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("first_is_other", [False, True])
def test_either_phone_can_win_the_label_and_the_loser_goes_to_review(field, first_is_other):
    (label,) = mint(field)
    place(field)
    other = second_phone(field)
    winner, loser = (other, field) if first_is_other else (field, other)

    assert check(winner, bag_code=label.code, bag_label_id=str(label.pk)).status == "accepted"
    result = check(loser, bag_code=label.code, bag_label_id=str(label.pk))

    assert (result.status, result.code) == ("in_review", "ovitrap_bag_label_used")
    assert Bag.objects.get().collector_id == winner.batch.user.pk


@pytest.mark.django_db(transaction=True)
def test_two_phones_binding_one_label_at_the_same_time_never_share_it(field):
    (label,) = mint(field)
    place(field)
    other = second_phone(field)
    payload = {"bag_code": label.code, "bag_label_id": str(label.pk)}
    jobs = [
        (phone.batch, envelope(phone, "ovitrap.check", payload=payload)) for phone in (field, other)
    ]

    def run(job):
        return sync_batch(job[0], [job[1]], None).results[0]

    results = run_in_threads(lambda: run(jobs[0]), lambda: run(jobs[1]))
    for index, result in enumerate(results):
        if isinstance(result, SyncInProgressError):  # a busy lock answers 429; the phone retries
            results[index] = run(jobs[index])

    assert not any(isinstance(result, Exception) for result in results), results
    assert sorted(result.status for result in results) == ["accepted", "in_review"]
    assert {result.code for result in results} == {"accepted", "ovitrap_bag_label_used"}
    assert Bag.objects.count() == 1
