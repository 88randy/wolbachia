"""#454: derived label state, reprint reason and the confirming scan."""

from decimal import Decimal
from functools import partial
from types import SimpleNamespace
from uuid import uuid4

import pytest
from django.utils import timezone

from catalogs.seeds import seed_default_catalogs
from inventory.services import LotChange, revise_lot
from reporting.models import LabelApplication, LabelPrintReceipt
from tests.inventory_support import inventory_context
from tests.query_budget import assert_constant_queries

pytestmark = pytest.mark.django_db


@pytest.fixture
def ctx(org_a, make_member, api_client):
    stock = inventory_context(org_a, make_member)
    stock.profile.permission_codes = [*stock.profile.permission_codes, "lot.label"]
    stock.profile.save(update_fields=["permission_codes"])
    seed_default_catalogs(org_a)
    api_client.force_authenticate(stock.actor.user)
    return SimpleNamespace(stock=stock, client=api_client, lot=stock.lot, org=org_a)


def qr(lot):
    return f"wbf:1:lot:{lot.pk}"


def state_of(ctx, lot=None):
    lot = lot or ctx.lot
    rows = ctx.client.get("/api/v1/lots/", {"code": lot.code}).json()["results"]
    return rows[0]["label_state"]


def print_label(ctx, **query):
    return ctx.client.get(f"/api/v1/lots/{ctx.lot.pk}/labels/", {"quantity": 2, **query})


def confirm(ctx, code=None, client_uuid=None):
    return ctx.client.post(
        "/api/v1/labels/applications/",
        {
            "client_uuid": str(client_uuid or uuid4()),
            "code": code or qr(ctx.lot),
            "device_time": timezone.now().isoformat(),
        },
        format="json",
    )


def test_state_follows_print_reprint_and_scan(ctx):
    assert state_of(ctx) == "unlabeled"
    assert print_label(ctx).status_code == 200
    assert state_of(ctx) == "printed"
    assert confirm(ctx).status_code == 201
    assert state_of(ctx) == "applied"
    assert print_label(ctx, reason="damaged").status_code == 200
    assert state_of(ctx) == "reprinted"
    assert confirm(ctx).status_code == 201
    assert state_of(ctx) == "applied"
    assert LabelApplication.objects.filter(resource_id=ctx.lot.pk).count() == 2


def test_list_filter_takes_a_comma_list_and_refuses_unknown_states(ctx):
    path = "/api/v1/lots/"
    to_label = ctx.client.get(path, {"label_state": "unlabeled,printed,reprinted"}).json()
    assert [row["id"] for row in to_label["results"]] == [str(ctx.lot.pk)]
    assert ctx.client.get(path, {"label_state": "applied"}).json()["count"] == 0
    refused = ctx.client.get(path, {"label_state": "stuck"})
    assert refused.status_code == 400


def test_reprint_needs_a_catalog_reason_and_other_needs_text(ctx):
    assert print_label(ctx).status_code == 200
    missing = print_label(ctx)
    assert (missing.status_code, missing.json()["code"]) == (400, "label_reprint_reason_required")
    unknown = print_label(ctx, reason="because")
    assert unknown.status_code == 400
    assert print_label(ctx, reason="other").status_code == 400
    assert (
        print_label(ctx, reason="other", reason_text="The glue peeled off in the sun").status_code
        == 200
    )
    reprint = LabelPrintReceipt.objects.filter(resource_id=ctx.lot.pk).order_by("created_at")
    assert [row.reason for row in reprint] == [None, "other"]
    history = ctx.client.get(f"/api/v1/lots/{ctx.lot.pk}/label-prints/").json()["results"]
    assert {row["reason"] for row in history} == {None, "other"}


def test_scan_before_print_is_refused_and_foreign_or_unknown_codes_are_not_found(
    ctx, org_b, make_member
):
    refused = confirm(ctx)
    assert (refused.status_code, refused.json()["code"]) == (409, "label_not_printed")
    foreign = inventory_context(org_b, make_member)
    assert confirm(ctx, code=qr(foreign.lot)).status_code == 404
    assert confirm(ctx, code=f"wbf:1:lot:{uuid4()}").status_code == 404
    assert confirm(ctx, code="not a qr").status_code == 400
    assert not LabelApplication.objects.exists()


def test_only_the_first_scan_after_a_print_counts_and_client_uuid_is_idempotent(ctx):
    print_label(ctx)
    first_uuid = uuid4()
    first = confirm(ctx, client_uuid=first_uuid)
    replay = confirm(ctx, client_uuid=first_uuid)
    later = confirm(ctx)
    assert (first.status_code, replay.status_code, later.status_code) == (201, 200, 200)
    assert {first.json()["id"], replay.json()["id"], later.json()["id"]} == {first.json()["id"]}
    assert LabelApplication.objects.count() == 1


def test_the_same_client_uuid_cannot_confirm_another_record(ctx):
    print_label(ctx)
    shared = uuid4()
    assert confirm(ctx, client_uuid=shared).status_code == 201
    clash = confirm(ctx, code=f"wbf:1:lot:{uuid4()}", client_uuid=shared)
    assert (clash.status_code, clash.json()["code"]) == (409, "client_uuid_conflict")


def test_confirming_needs_the_record_label_permission(ctx):
    print_label(ctx)
    ctx.stock.profile.permission_codes = [
        code for code in ctx.stock.profile.permission_codes if code != "lot.label"
    ]
    ctx.stock.profile.permission_codes.append("ovitrap.label")
    ctx.stock.profile.save(update_fields=["permission_codes"])
    assert confirm(ctx).status_code == 403
    assert not LabelApplication.objects.exists()


def receipt_for(organization, author, lot):
    return LabelPrintReceipt.objects.create(
        organization=organization,
        created_by=author,
        resource_type="lot",
        resource_id=lot.pk,
        code=lot.code,
        template_version="t",
        paper="label",
        quantity=1,
        width_mm=50,
        height_mm=25,
        artifact_sha256="0" * 64,
    )


def add_printed_lots(ctx, count):
    for _ in range(count):
        version = revise_lot(
            LotChange(
                ctx.stock.actor,
                {
                    "code": f"L-{uuid4().hex[:8]}",
                    "supply_id": ctx.stock.supply.pk,
                    "initial_location_id": ctx.stock.location.pk,
                    "quantity": Decimal("3"),
                    "provenance": "Synthetic authored receipt",
                },
            )
        )
        receipt_for(ctx.org, ctx.stock.actor.user, version.lot)


def test_label_state_costs_the_same_queries_for_few_or_many_lots(ctx):
    assert_constant_queries(
        ctx.client, "/api/v1/lots/?label_state=printed", partial(add_printed_lots, ctx)
    )


def test_label_state_ignores_another_organizations_receipts(ctx, org_b, make_member):
    foreign = inventory_context(org_b, make_member)
    receipt_for(org_b, foreign.actor.user, ctx.lot)
    assert state_of(ctx) == "unlabeled"
    assert print_label(ctx).status_code == 200
