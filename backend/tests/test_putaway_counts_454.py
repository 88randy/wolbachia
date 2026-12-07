"""#454: scan put-away and count by location through the one ledger."""

import threading
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from types import SimpleNamespace
from uuid import uuid4

import pytest
from django.db import close_old_connections
from django.db.models import Sum

from inventory import location_counts, putaway
from inventory.exceptions import InventoryInProgressError
from inventory.location_counts import CountCommand, count_location
from inventory.masters import MasterChange, revise_location
from inventory.models import (
    LocationCount,
    LocationCountDifference,
    Piece,
    StockMovement,
    StockOperation,
)
from inventory.permissions import ADMIN_CODES
from inventory.putaway import PutawayCommand, put_away
from tests.inventory_support import allow_all, inventory_context
from uploads.access import UploadActor

pytestmark = pytest.mark.django_db

PUTAWAY = "/api/v1/inventory/putaway/"
COUNTS = "/api/v1/inventory/location-counts/"


def make_location(stock, code):
    return revise_location(
        MasterChange(
            stock.actor,
            {
                "code": code,
                "center_id": stock.center.pk,
                "quadrant_id": None,
                "name": "Synthetic shelf",
                "kind": "warehouse",
                "owner_id": stock.member.pk,
                "geometry": {"type": "Point", "coordinates": [-99.0, 19.0]},
                "is_insecticide_free": True,
            },
        )
    ).location


@pytest.fixture
def ctx(org_a, make_member, api_client):
    stock = inventory_context(org_a, make_member, quantity="3")
    shelf = make_location(stock, "LOC-SHELF-1")
    api_client.force_authenticate(stock.actor.user)
    return SimpleNamespace(stock=stock, shelf=shelf, client=api_client, lot=stock.lot, org=org_a)


def qr(lot):
    return f"wbf:1:lot:{lot.pk}"


def balance(lot, location):
    total = StockMovement.objects.filter(lot=lot, location=location).aggregate(t=Sum("quantity"))
    return total["t"] or Decimal(0)


def move(ctx, codes, location=None, client_uuid=None):
    return ctx.client.post(
        PUTAWAY,
        {
            "client_uuid": str(client_uuid or uuid4()),
            "location_code": (location or ctx.shelf).code,
            "unit_codes": codes,
        },
        format="json",
    )


def count(ctx, codes, location=None, **extra):
    return ctx.client.post(
        COUNTS,
        {
            "client_uuid": str(extra.pop("client_uuid", uuid4())),
            "location_code": (location or ctx.stock.location).code,
            "scanned_codes": codes,
            **extra,
        },
        format="json",
    )


def contender(ctx, make_member):
    user, member = make_member(ctx.org, ADMIN_CODES)
    allow_all(member)
    return UploadActor(user, ctx.org)


def test_putaway_moves_the_scanned_lot_and_is_idempotent_by_client_uuid(ctx):
    token = uuid4()
    first = move(ctx, [qr(ctx.lot)], client_uuid=token)
    assert first.status_code == 201
    assert [(r["status"], r["reason"]) for r in first.json()["results"]] == [("moved", None)]
    assert balance(ctx.lot, ctx.stock.location) == 0
    assert balance(ctx.lot, ctx.shelf) == 3
    replay = move(ctx, [qr(ctx.lot)], client_uuid=token)
    assert (replay.status_code, replay.json()["results"]) == (200, first.json()["results"])
    assert StockOperation.objects.filter(source_kind="location_putaway").count() == 1
    clash = move(ctx, [qr(ctx.lot), "P-1"], client_uuid=token)
    assert (clash.status_code, clash.json()["code"]) == (409, "client_uuid_conflict")


def test_a_unit_already_at_the_location_creates_no_movement(ctx):
    move(ctx, [qr(ctx.lot)])
    again = move(ctx, [qr(ctx.lot)])
    assert again.json()["results"][0]["status"] == "already_there"
    assert StockOperation.objects.filter(source_kind="location_putaway").count() == 1


def test_putaway_rejects_unknown_and_foreign_codes_per_unit(ctx, org_b, make_member):
    foreign = inventory_context(org_b, make_member)
    results = move(ctx, [qr(foreign.lot), f"wbf:1:lot:{uuid4()}", "garbage"]).json()["results"]
    assert [r["reason"] for r in results] == ["putaway_unknown_code"] * 3
    assert not StockOperation.objects.filter(source_kind="location_putaway").exists()
    other = make_location(foreign, "LOC-FOREIGN")
    assert move(ctx, [qr(ctx.lot)], location=other).status_code == 404


def test_putaway_needs_its_action_in_scope(ctx):
    ctx.stock.profile.permission_codes = [
        code for code in ctx.stock.profile.permission_codes if code != "stock.putaway"
    ]
    ctx.stock.profile.save(update_fields=["permission_codes"])
    assert move(ctx, [qr(ctx.lot)]).status_code == 403
    assert balance(ctx.lot, ctx.shelf) == 0


def test_putaway_moves_one_piece_of_a_piece_lot(org_a, make_member, api_client):
    stock = inventory_context(org_a, make_member, identity_kind="piece", quantity="2")
    shelf = make_location(stock, "LOC-SHELF-P")
    api_client.force_authenticate(stock.actor.user)
    first, second = Piece.objects.filter(lot=stock.lot).order_by("code")
    client_ctx = SimpleNamespace(client=api_client, shelf=shelf)
    result = move(client_ctx, [first.code]).json()["results"]
    assert result[0]["status"] == "moved"
    moved = StockMovement.objects.filter(location=shelf, piece=first).aggregate(t=Sum("quantity"))
    assert moved["t"] == 1
    assert not StockMovement.objects.filter(location=shelf, piece=second).exists()


@pytest.mark.django_db(transaction=True)
def test_contending_putaways_never_move_the_same_stock_twice(ctx, make_member, monkeypatch):
    other = contender(ctx, make_member)
    reached, release = threading.Event(), threading.Event()
    original = putaway._append_ledger

    def parked(*args):
        result = original(*args)
        if threading.current_thread().name.startswith("putaway-winner"):
            reached.set()
            assert release.wait(timeout=10)
        return result

    monkeypatch.setattr(putaway, "_append_ledger", parked)
    command = PutawayCommand(uuid4(), ctx.shelf.code, (qr(ctx.lot),))

    def winner():
        close_old_connections()
        try:
            return put_away(ctx.stock.actor, command).results
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=1, thread_name_prefix="putaway-winner") as pool:
        future = pool.submit(winner)
        try:
            assert reached.wait(timeout=10)
            with pytest.raises(InventoryInProgressError):
                put_away(other, PutawayCommand(uuid4(), ctx.shelf.code, (qr(ctx.lot),)))
        finally:
            release.set()
        assert future.result(timeout=10)[0]["status"] == "moved"
    retry = put_away(other, PutawayCommand(uuid4(), ctx.shelf.code, (qr(ctx.lot),)))
    assert retry.results[0]["status"] == "already_there"
    assert balance(ctx.lot, ctx.shelf) == 3
    assert balance(ctx.lot, ctx.stock.location) == 0


def test_count_splits_found_missing_unexpected_and_unrecognized(ctx, make_member):
    stranger = inventory_context(ctx.org, make_member)
    response = count(ctx, [qr(stranger.lot), "nonsense"])
    assert response.status_code == 201
    body = response.json()
    assert [row["lot_code"] for row in body["missing"]] == [ctx.lot.code]
    assert [row["lot_id"] for row in body["unexpected"]] == [str(stranger.lot.pk)]
    assert body["unrecognized"] == ["nonsense"]
    assert body["found"] == []
    kinds = sorted(LocationCountDifference.objects.values_list("kind", flat=True))
    assert kinds == ["missing", "unexpected", "unrecognized"]
    assert body["difference_count"] == 3


def test_count_with_every_unit_found_opens_no_discrepancy(ctx):
    body = count(ctx, [qr(ctx.lot)]).json()
    assert [row["lot_code"] for row in body["found"]] == [ctx.lot.code]
    assert (body["missing"], body["unexpected"], body["difference_count"]) == ([], [], 0)
    assert not LocationCountDifference.objects.exists()


def test_count_preview_records_nothing_and_close_is_idempotent(ctx):
    preview = count(ctx, ["x"], preview=True)
    assert (preview.status_code, preview.json()["is_closed"]) == (200, False)
    assert not LocationCount.objects.exists()
    token = uuid4()
    closed = count(ctx, ["x"], client_uuid=token)
    replay = count(ctx, ["x"], client_uuid=token)
    assert (closed.status_code, replay.status_code) == (201, 200)
    assert replay.json()["id"] == closed.json()["id"]
    assert LocationCountDifference.objects.count() == 2
    clash = count(ctx, ["y"], client_uuid=token)
    assert (clash.status_code, clash.json()["code"]) == (409, "client_uuid_conflict")


def test_count_denies_a_foreign_location_and_a_missing_action(ctx, org_b, make_member):
    foreign = make_location(inventory_context(org_b, make_member), "LOC-FOREIGN")
    assert count(ctx, ["x"], location=foreign).status_code == 404
    ctx.stock.profile.permission_codes = [
        code for code in ctx.stock.profile.permission_codes if code != "stock.count"
    ]
    ctx.stock.profile.save(update_fields=["permission_codes"])
    assert count(ctx, ["x"]).status_code == 403
    assert not LocationCount.objects.exists()


@pytest.mark.django_db(transaction=True)
def test_concurrent_counts_of_one_location_run_one_at_a_time(ctx, make_member, monkeypatch):
    other = contender(ctx, make_member)
    reached, release = threading.Event(), threading.Event()
    original = location_counts._record_count

    def parked(*args):
        result = original(*args)
        if threading.current_thread().name.startswith("count-winner"):
            reached.set()
            assert release.wait(timeout=10)
        return result

    monkeypatch.setattr(location_counts, "_record_count", parked)
    token = uuid4()
    winning = CountCommand(token, ctx.stock.location.code, ("x",))

    def winner():
        close_old_connections()
        try:
            return count_location(ctx.stock.actor, winning).result["difference_count"]
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=1, thread_name_prefix="count-winner") as pool:
        future = pool.submit(winner)
        try:
            assert reached.wait(timeout=10)
            with pytest.raises(InventoryInProgressError):
                count_location(other, CountCommand(uuid4(), ctx.stock.location.code, ("x",)))
        finally:
            release.set()
        assert future.result(timeout=10) == 2
    retried = count_location(ctx.stock.actor, winning)
    assert retried.is_replay
    assert LocationCountDifference.objects.count() == 2
