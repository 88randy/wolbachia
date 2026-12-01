"""Action-only choices preserve paired authority and the canonical stock identities."""

from decimal import Decimal
from uuid import uuid4

import pytest
from django.http import Http404

from inventory.masters import MasterChange, revise_location, revise_supply_type
from inventory.transfers.choice_selectors import (
    preparation_locations,
    preparation_stock,
    stock_places,
)
from organizations.models import Center, Profile, all_scope
from tests.inventory_support import allow_all
from tests.test_inventory_allocations_b_10 import allocation as allocation_fixture
from tests.test_inventory_transfers_106 import custody as custody_fixture
from uploads.access import UploadActor

custody = custody_fixture
allocation = allocation_fixture
pytestmark = pytest.mark.django_db


def location(context, code, center=None, quadrant=None):
    return revise_location(
        MasterChange(
            context.actor,
            {
                "code": code,
                "center_id": (center or context.center).pk,
                "quadrant_id": quadrant.pk if quadrant else None,
                "name": code,
                "kind": "warehouse",
                "owner_id": context.member.pk,
                "geometry": {"type": "Point", "coordinates": [-99, 19]},
                "is_insecticide_free": True,
            },
        )
    ).location


def restrict(member, centers):
    member.scope = all_scope()
    member.save(update_fields=["scope"])
    profile = member.profiles.get()
    profile.scope = {
        "centers": {"mode": "selected", "ids": [str(center.pk) for center in centers]},
        "quadrants": {"mode": "none", "ids": []},
    }
    profile.save(update_fields=["scope"])
    return profile


@pytest.mark.parametrize("action", ["create", "dispatch"])
def test_transfer_only_choices_preserve_exact_unit_and_decimal(custody, make_member, action):
    context, destination = custody
    user, member = make_member(context.actor.organization, (f"transfer.{action}",))
    allow_all(member)
    actor = UploadActor(user, context.actor.organization)
    places = list(preparation_locations(actor, {"action": action}))
    assert {row["id"] for row in places} == {context.location.pk, destination.pk}
    rows = list(
        preparation_stock(
            actor, {"action": action, "origin": context.location.pk, "destination": destination.pk}
        )
    )
    assert len(rows) == 1
    assert rows[0]["lot_id"] == context.lot.pk
    assert rows[0]["unit_version_id"] == context.supply_version.pk
    assert rows[0]["available"] == Decimal("5")


@pytest.mark.parametrize("granted", ["both", "origin", "destination", "neither", "split"])
def test_choices_require_one_binding_for_both_endpoints(custody, make_member, granted):
    context, _ = custody
    center = Center.objects.create(
        organization=context.actor.organization,
        created_by=context.actor.user,
        code="C-OTHER",
        name="Other",
    )
    destination = location(context, "OTHER-STORE", center)
    user, member = make_member(context.actor.organization, ("transfer.create",))
    selected = {
        "both": [context.center, center],
        "origin": [context.center],
        "destination": [center],
    }
    restrict(member, selected.get(granted, []))
    if granted == "split":
        restrict(member, [context.center])
        profile = Profile.objects.create(
            organization=context.actor.organization,
            created_by=context.actor.user,
            slug="destination-only",
            label_es="Destination only",
            label_en="Destination only",
            permission_codes=["transfer.create"],
            scope={
                "centers": {"mode": "selected", "ids": [str(center.pk)]},
                "quadrants": {"mode": "none", "ids": []},
            },
        )
        member.profiles.add(profile)
    actor = UploadActor(user, context.actor.organization)
    values = {"action": "create", "origin": context.location.pk, "destination": destination.pk}
    if granted == "both":
        assert list(preparation_stock(actor, values))
    else:
        with pytest.raises(Http404):
            preparation_stock(actor, values)


def test_inactive_supply_is_returned_with_advisory_blocker(custody):
    from inventory.transfers.choice_selectors import project_stock_choices

    context, destination = custody
    revise_supply_type(MasterChange(context.actor, {"is_active": False}, context.supply.pk, 1))
    values = {"action": "create", "origin": context.location.pk, "destination": destination.pk}
    rows = list(preparation_stock(context.actor, values))
    choices = project_stock_choices(context.actor, rows, stock_places(context.actor, values))
    assert choices[0]["available"] == "5"
    assert {row["code"] for row in choices[0]["blocked_by"]} == {"supply_type_inactive"}


def test_unknown_and_foreign_origins_are_opaque(custody, org_b, make_member):
    from tests.inventory_support import inventory_context

    context, destination = custody
    foreign = inventory_context(org_b, make_member)
    for origin in (uuid4(), foreign.location.pk):
        with pytest.raises(Http404):
            preparation_stock(
                context.actor, {"action": "create", "origin": origin, "destination": destination.pk}
            )


def test_choices_http_pages_and_searches_after_action_scope(custody, make_member, api_client):
    context, destination = custody
    user, member = make_member(context.actor.organization, ("transfer.create",))
    allow_all(member)
    api_client.force_authenticate(user)
    url = "/api/v1/transfers/preparation-locations/"
    response = api_client.get(url, {"action": "create", "page_size": 1})
    assert response.status_code == 200, response.data
    assert response.data["count"] == 2
    assert len(response.data["results"]) == 1
    exact = api_client.get(url, {"action": "create", "search": destination.code})
    assert [row["code"] for row in exact.data["results"]] == [destination.code]
    denied = api_client.get(url, {"action": "dispatch"})
    assert denied.status_code == 403


@pytest.mark.parametrize("pair", [(False, False), (False, True), (True, False), (True, True)])
@pytest.mark.parametrize("grant", ["all", "origin", "destination", "empty", "split_dimensions"])
def test_location_choices_apply_each_real_quadrant_pair_before_search_count(
    custody, make_member, pair, grant
):
    from geography.models import Quadrant

    context, _ = custody
    quadrants = [
        Quadrant.objects.create(
            organization=context.actor.organization,
            created_by=context.actor.user,
            center=context.center,
            code=f"Q-{index}",
        )
        for index in (1, 2)
    ]
    origin = location(context, "PAIR-ORIGIN", quadrant=quadrants[0] if pair[0] else None)
    destination = location(context, "PAIR-DESTINATION", quadrant=quadrants[1] if pair[1] else None)
    user, member = make_member(context.actor.organization, ("transfer.dispatch",))
    profile = restrict(member, [context.center])
    selected = {"all": quadrants, "origin": quadrants[:1], "destination": quadrants[1:]}.get(
        grant, []
    )
    profile.scope["quadrants"] = {"mode": "selected", "ids": [str(row.pk) for row in selected]}
    profile.save(update_fields=["scope"])
    if grant == "split_dimensions":
        other = Profile.objects.create(
            organization=context.actor.organization,
            created_by=context.actor.user,
            slug="quadrants-only",
            label_es="Quadrants",
            label_en="Quadrants",
            permission_codes=["transfer.dispatch"],
            scope={"centers": {"mode": "none", "ids": []}, "quadrants": {"mode": "all", "ids": []}},
        )
        member.profiles.add(other)
    actor = UploadActor(user, context.actor.organization)
    permitted = (not pair[0] or quadrants[0] in selected) and (
        not pair[1] or quadrants[1] in selected
    )
    values = {"action": "dispatch", "counterpart": origin.pk, "search": destination.code}
    if pair[0] and quadrants[0] not in selected:
        with pytest.raises(Http404):
            preparation_locations(actor, values)
    else:
        rows = list(preparation_locations(actor, values))
        assert [row["id"] for row in rows] == ([destination.pk] if permitted else [])


@pytest.mark.parametrize("allocation", ["lot", "piece"], indirect=True)
def test_availability_subtracts_real_active_uncredited_reservations(allocation):
    from inventory.allocations.models import SupplyAssignmentLine
    from inventory.allocations.stock import spendable_balance
    from inventory.transactions import inventory_transaction
    from inventory.transfers.choice_selectors import project_stock_choices

    context = allocation.context
    context.profile.permission_codes += ["transfer.create"]
    context.profile.save(update_fields=["permission_codes"])
    destination = location(context, "RESERVED-DEST")
    values = {"action": "create", "origin": context.location.pk, "destination": destination.pk}
    with inventory_transaction(context.actor):
        line = SupplyAssignmentLine.objects.get(pk=allocation.line_id)
        expected = spendable_balance(line, context.location)
        rows = list(preparation_stock(context.actor, values))
        choices = project_stock_choices(context.actor, rows, stock_places(context.actor, values))
    assert rows[0]["available"] == expected == 0
    assert choices[0]["blocked_by"] == [{"code": "transfer_insufficient_stock", "params": {}}]


def test_choice_safety_and_metadata_queries_stay_bounded_for_a_full_page(custody, api_client):
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    from inventory.services import LotChange, revise_lot

    context, destination = custody
    for index in range(9):
        revise_lot(
            LotChange(
                context.actor,
                {
                    "code": f"QUERY-LOT-{index}",
                    "supply_id": context.supply.pk,
                    "initial_location_id": context.location.pk,
                    "quantity": Decimal("1.000001"),
                    "provenance": "Synthetic query bound",
                },
            )
        )
    api_client.force_authenticate(context.actor.user)
    query = {"action": "dispatch", "origin": context.location.pk, "destination": destination.pk}
    counts = []
    for size in (1, 200):
        with CaptureQueriesContext(connection) as captured:
            response = api_client.get(
                "/api/v1/transfers/preparation-stock/", {**query, "page_size": size}
            )
        assert response.status_code == 200, response.data
        assert response.data["count"] == 10
        assert len(response.data["results"]) == min(size, 10)
        counts.append(len(captured))
    assert counts[0] == counts[1]
    assert counts[1] <= 40


def test_choice_units_and_labels_remain_pinned_to_each_real_ledger_identity(custody):
    from inventory.services import LotChange, revise_lot
    from inventory.transfers.choice_selectors import project_stock_choices

    context, destination = custody
    revise_supply_type(
        MasterChange(context.actor, {"label": "Current renamed supply"}, context.supply.pk, 1)
    )
    other = revise_supply_type(
        MasterChange(
            context.actor,
            {
                "code": "SUPPLY-KG",
                "label": "Mass supply",
                "unit": "kg",
                "identity_kind": "lot",
                "is_biological": False,
                "expiry_required": False,
                "requires_insecticide_free": None,
            },
        )
    )
    revise_lot(
        LotChange(
            context.actor,
            {
                "code": "LOT-KG",
                "supply_id": other.supply_type_id,
                "initial_location_id": context.location.pk,
                "quantity": Decimal("1.000001"),
                "provenance": "Synthetic distinct exact unit",
            },
        )
    )
    values = {"action": "create", "origin": context.location.pk, "destination": destination.pk}
    choices = project_stock_choices(
        context.actor,
        list(preparation_stock(context.actor, values)),
        stock_places(context.actor, values),
    )
    assert {
        (row["unit_version_id"], row["unit"], row["supply_label"], row["available"])
        for row in choices
    } == {
        (context.supply_version.pk, "piece", "Synthetic supply", "5"),
        (other.pk, "kg", "Mass supply", "1.000001"),
    }


def test_expiry_blocks_advisory_choices_before_dispatch_revalidation(custody):
    from inventory.services import LotChange, revise_lot
    from inventory.transfers.choice_selectors import project_stock_choices
    from tests.inventory_support import AT

    context, destination = custody
    revise_lot(
        LotChange(context.actor, {"expires_at": AT}, context.lot.pk, context.version.revision)
    )
    values = {"action": "dispatch", "origin": context.location.pk, "destination": destination.pk}
    choices = project_stock_choices(
        context.actor,
        list(preparation_stock(context.actor, values)),
        stock_places(context.actor, values),
    )
    assert choices[0]["available"] == "5"
    assert choices[0]["blocked_by"] == [{"code": "lot_expired", "params": {}}]


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("first", ["choices", "dispatch"])
@pytest.mark.parametrize("endpoint", ["preparation-locations", "preparation-stock", "resolve-code"])
def test_advisory_reads_and_dispatch_do_not_block_each_other_in_either_order(
    custody, make_member, first, endpoint
):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event

    from rest_framework.test import APIClient

    from inventory.exceptions import InventoryConflictError
    from inventory.transfers.services import dispatch_transfer
    from tests.test_inventory_allocations_b_10 import held_supply_operation
    from tests.test_inventory_transfers_106 import dispatch_request, prepared

    context, destination = custody
    user, member = make_member(context.actor.organization, ("transfer.dispatch", "field.upload"))
    allow_all(member)
    actor = UploadActor(user, context.actor.organization)
    transfer = prepared(custody, "5")
    command = dispatch_request(actor, transfer)
    stale = dispatch_request(actor, prepared(custody, "5"))
    query = {"action": "dispatch", "origin": context.location.pk, "destination": destination.pk}

    def read_choices():
        client = APIClient()
        client.force_authenticate(context.actor.user)
        if endpoint == "resolve-code":
            return client.get(
                f"/api/v1/transfers/{transfer.event.transfer_id}/resolve-code/",
                {"code": context.lot.code, "expected_revision": 1},
            )
        return client.get(f"/api/v1/transfers/{endpoint}/", query)

    operations = {"choices": read_choices, "dispatch": lambda: dispatch_transfer(command)}
    holding, release = Event(), Event()
    with ThreadPoolExecutor(max_workers=1) as pool:
        future = pool.submit(held_supply_operation, operations[first], holding, release)
        try:
            assert holding.wait(10), "The real read/writer did not reach the transaction barrier"
            if first == "choices":
                dispatch_transfer(command)
            else:
                response = read_choices()
                assert response.status_code == 200, response.data
        finally:
            release.set()
        winner = future.result(timeout=20)
    if first == "choices":
        assert winner.status_code == 200, winner.data
    client = APIClient()
    client.force_authenticate(context.actor.user)
    assert client.get("/api/v1/transfers/preparation-stock/", query).data["results"] == []
    with pytest.raises(InventoryConflictError) as error:
        dispatch_transfer(stale)
    assert error.value.blocked_by[0]["reason"] == "transfer_insufficient_stock"
