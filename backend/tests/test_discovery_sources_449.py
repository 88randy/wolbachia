"""#449: every record type with a record page is reachable by code from the palette.

Each added search source reuses its domain's visibility: another organization's record is never
found, a member without the type's read permission gets no group and no history, and voided
records are hidden unless asked for.
"""

from collections.abc import Callable
from typing import Any
from uuid import uuid4

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from geography.models import Quadrant
from inventory.masters import MasterChange, revise_location
from inventory.transfers.models import Discrepancy, Transfer
from inventory.transfers.services import dispatch_transfer, receive_transfer
from lab.pcr.models import ExternalLab, PcrBatch, PcrBatchEvent
from organizations.models import all_scope
from releases.models import Permit
from tests.factories import ShiftFactory
from tests.inventory_support import InventoryContext, inventory_context
from tests.releases_support import accept_release, release_setup
from tests.test_inventory_transfers_106 import (
    TRANSFER_CODES,
    dispatch_request,
    prepared,
    receive_request,
)

SEARCH = "/api/v1/search/"
READ_CODES = {
    "shift": "shift.read",
    "lot": "lot.read",
    "supply": "supply_type.read",
    "location": "location.read",
    "transfer": "transfer.read",
    "discrepancy": "discrepancy.read",
    "permit": "permit.manage",
    "pcr": "pcr.read",
    "center": "center.read",
}

pytestmark = pytest.mark.django_db


def history_url(record_type, code):
    return f"/api/v1/records/{record_type}/{code}/history/"


def reader(make_member, organization, codes):
    user, membership = make_member(organization, ("home.read", *codes))
    for holder in (membership, *membership.profiles.all()):
        holder.scope = all_scope()
        holder.save(update_fields=["scope"])
    return user


def _custody(context: InventoryContext):
    """The real prepare/dispatch path of #106 (the database guards custody provenance)."""
    context.profile.permission_codes = [*context.profile.permission_codes, *TRANSFER_CODES]
    context.profile.save(update_fields=["permission_codes"])
    destination = revise_location(
        MasterChange(
            context.actor,
            {
                "code": f"DEST-{uuid4().hex[:6]}",
                "center_id": context.center.pk,
                "quadrant_id": None,
                "name": "Synthetic destination",
                "kind": "warehouse",
                "owner_id": context.member.pk,
                "geometry": {"type": "Point", "coordinates": [-99.0, 19.0]},
                "is_insecticide_free": True,
            },
        )
    ).location
    return context, destination


def _transfer(context: InventoryContext) -> Transfer:
    return prepared(_custody(context)).event.transfer


def _discrepancy(context: InventoryContext) -> Discrepancy:
    sent = dispatch_transfer(dispatch_request(context.actor, prepared(_custody(context))))
    receipt = receive_transfer(receive_request(context.actor, sent, "2", missing=True))
    return Discrepancy.objects.get(receipt_event=receipt.event)


def _permit(context: InventoryContext) -> Permit:
    organization = context.center.organization
    quadrant = Quadrant.objects.create(
        organization=organization, code=f"Q-{uuid4().hex[:6]}", center=context.center
    )
    return Permit.objects.create(
        organization=organization,
        created_by=context.actor.user,
        code=f"P-{uuid4().hex[:6]}",
        center=context.center,
        quadrant=quadrant,
    )


def _pcr_batch(context: InventoryContext) -> PcrBatch:
    organization = context.center.organization
    lab = ExternalLab.objects.create(organization=organization, name=f"Lab {uuid4().hex[:6]}")
    return PcrBatch.objects.create(
        organization=organization,
        created_by=context.actor.user,
        code=f"PCR-{uuid4().hex[:6]}",
        external_lab=lab,
        targets=["wolbachia"],
    )


BUILDERS: dict[str, Callable[[InventoryContext], Any]] = {
    "shift": lambda context: ShiftFactory(organization=context.center.organization),
    "lot": lambda context: context.lot,
    "supply": lambda context: context.supply,
    "location": lambda context: context.location,
    "transfer": _transfer,
    "discrepancy": _discrepancy,
    "permit": _permit,
    "pcr": _pcr_batch,
    "center": lambda context: context.center,
}


def hits(api_client, record_type, code, **extra):
    """(id, code, is_voided) of the hits; ids tell apart equal sequential codes of two orgs."""
    response = api_client.get(SEARCH, {"q": code, "type": record_type, **extra})
    assert response.status_code == 200, response.data
    return [
        (hit["id"], hit["code"], hit["is_voided"]) for hit in response.json()["groups"][0]["hits"]
    ]


@pytest.mark.parametrize("record_type", sorted(BUILDERS))
def test_added_source_finds_own_records_only(api_client, org_a, org_b, make_member, record_type):
    own = BUILDERS[record_type](inventory_context(org_a, make_member))
    foreign = BUILDERS[record_type](inventory_context(org_b, make_member))
    api_client.force_authenticate(reader(make_member, org_a, (READ_CODES[record_type],)))

    assert hits(api_client, record_type, own.code) == [(str(own.pk), own.code, False)]
    assert str(foreign.pk) not in {hit[0] for hit in hits(api_client, record_type, foreign.code)}
    history = api_client.get(history_url(record_type, own.code))
    assert history.status_code == 200
    assert history.json()["record"]["id"] == str(own.pk)
    if foreign.code != own.code:
        assert api_client.get(history_url(record_type, foreign.code)).status_code == 404


@pytest.mark.parametrize("record_type", sorted(BUILDERS))
def test_added_source_is_absent_without_its_read_permission(
    api_client, org_a, make_member, record_type
):
    code = BUILDERS[record_type](inventory_context(org_a, make_member)).code
    others = tuple(value for key, value in READ_CODES.items() if key != record_type)
    api_client.force_authenticate(reader(make_member, org_a, others))

    groups = api_client.get(SEARCH, {"q": code}).json()["groups"]

    assert record_type not in {group["type"] for group in groups}
    assert api_client.get(history_url(record_type, code)).status_code == 404


def test_voided_pcr_batch_is_hidden_by_default_and_flagged_when_included(
    api_client, org_a, make_member
):
    context = inventory_context(org_a, make_member)
    batch = _pcr_batch(context)
    PcrBatchEvent.objects.create(
        organization=org_a,
        created_by=context.actor.user,
        batch=batch,
        kind="void",
        occurred_at=timezone.now(),
        reason="Registered twice by mistake",
    )
    api_client.force_authenticate(reader(make_member, org_a, ("pcr.read",)))

    assert hits(api_client, "pcr", batch.code) == []
    assert hits(api_client, "pcr", batch.code, include_voided="true") == [
        (str(batch.pk), batch.code, True)
    ]


def test_scoped_center_reader_does_not_find_another_centers_lot(api_client, org_a, make_member):
    inside = inventory_context(org_a, make_member)
    outside = inventory_context(org_a, make_member)
    user, membership = make_member(org_a, ("home.read", "lot.read"))
    scope = {
        "centers": {"mode": "selected", "ids": [str(inside.center.pk)]},
        "quadrants": {"mode": "all", "ids": []},
    }
    for holder in (membership, *membership.profiles.all()):
        holder.scope = scope
        holder.save(update_fields=["scope"])
    api_client.force_authenticate(user)

    assert hits(api_client, "lot", inside.lot.code) == [
        (str(inside.lot.pk), inside.lot.code, False)
    ]
    assert hits(api_client, "lot", outside.lot.code) == []


def test_search_query_count_does_not_grow_with_the_added_records(api_client, org_a, make_member):
    api_client.force_authenticate(reader(make_member, org_a, tuple(READ_CODES.values())))

    def queries():
        with CaptureQueriesContext(connection) as captured:
            assert api_client.get(SEARCH, {"q": "JOR-"}).status_code == 200
        return len(captured)

    ShiftFactory(organization=org_a)
    few = queries()
    for _ in range(5):
        ShiftFactory(organization=org_a)

    assert queries() == few


# Private evidence I/O (release setup) refuses to run inside the test transaction.
@pytest.mark.django_db(transaction=True)
def test_release_is_found_by_its_readers_only(
    api_client, org_a, org_b, make_member, monkeypatch, settings, tmp_path
):
    release = accept_release(release_setup(org_a, make_member, monkeypatch, settings, tmp_path))
    api_client.force_authenticate(reader(make_member, org_a, ("release.read",)))
    assert hits(api_client, "release", release.code) == [(str(release.pk), release.code, False)]

    api_client.force_authenticate(reader(make_member, org_b, ("release.read",)))
    assert hits(api_client, "release", release.code) == []

    api_client.force_authenticate(reader(make_member, org_a, ("lot.read",)))
    groups = api_client.get(SEARCH, {"q": release.code}).json()["groups"]
    assert "release" not in {group["type"] for group in groups}


def test_partial_scope_shift_search_resolves_only_matching_codes(
    api_client, org_a, make_member, monkeypatch
):
    """Review of #455: the code filter runs before the Python whole-shift check."""
    from organizations.models import Center
    from shifts import validation
    from tests.factories import MotorcycleFactory

    mine = Center.objects.create(organization=org_a, code="MINE", name="Mine")
    target = ShiftFactory(
        organization=org_a,
        code="ZZZ-0001",
        motorcycle=MotorcycleFactory(organization=org_a, center=mine),
    )
    user, membership = make_member(org_a, ("home.read", "shift.read"))
    scope = {
        "centers": {"mode": "selected", "ids": [str(mine.pk)]},
        "quadrants": {"mode": "all", "ids": []},
    }
    for holder in (membership, *membership.profiles.all()):
        holder.scope = scope
        holder.save(update_fields=["scope"])
    api_client.force_authenticate(user)
    checked: list[str] = []
    exact = validation.shift_scope_allows

    def counting(scope_, shift, permission):
        checked.append(str(shift.pk))
        return exact(scope_, shift, permission)

    monkeypatch.setattr(validation, "shift_scope_allows", counting)

    def search():
        checked.clear()
        with CaptureQueriesContext(connection) as captured:
            assert hits(api_client, "shift", "ZZZ") == [(str(target.pk), target.code, False)]
            assert api_client.get(history_url("shift", target.code)).status_code == 200
        return len(captured), set(checked)

    few_queries, few_checked = search()
    for _ in range(6):
        ShiftFactory(
            organization=org_a, motorcycle=MotorcycleFactory(organization=org_a, center=mine)
        )

    many_queries, many_checked = search()
    assert many_queries == few_queries
    assert many_checked == few_checked == {str(target.pk)}
