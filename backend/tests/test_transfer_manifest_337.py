"""Physical labels resolve only identities proven by the authorized signed manifest."""

from decimal import Decimal
from types import SimpleNamespace
from uuid import uuid4

import pytest

from inventory.exceptions import InventoryConflictError
from inventory.transfers.presentation import (
    resolve_manifest_code,
    source_lifecycle,
    transfer_lifecycle,
)
from tests.test_inventory_transfers_106 import custody as custody_fixture

custody = custody_fixture


@pytest.mark.parametrize(
    ("biological", "required", "insecticide_free", "blocker"),
    [
        (False, None, False, None),
        (True, None, True, "storage_safety_not_configured"),
        (True, False, None, None),
        (True, True, None, "storage_safety_not_configured"),
        (True, True, False, "storage_safety_not_configured"),
        (True, True, True, None),
    ],
)
def test_preparation_and_dispatch_share_the_destination_biological_storage_rule(
    biological, required, insecticide_free, blocker
):
    from inventory.transfers.stock import destination_safety_blocker

    supply = SimpleNamespace(is_biological=biological, requires_insecticide_free=required)
    assert destination_safety_blocker(supply, insecticide_free) == blocker


def manifest_line(*, lot=None, piece_code=None, unit="piece"):
    lot = lot or SimpleNamespace(pk=uuid4(), code="LOT-337")
    piece = (
        None
        if piece_code is None
        else SimpleNamespace(pk=uuid4(), egg_paddle=SimpleNamespace(code=piece_code))
    )
    return SimpleNamespace(
        pk=uuid4(),
        lot=lot,
        lot_id=lot.pk,
        piece=piece,
        piece_id=None if piece is None else piece.pk,
        piece_ordinal=None if piece is None else 1,
        unit_version=SimpleNamespace(unit=unit, label="Retained supply"),
        quantity=Decimal("1.000001") if piece is None else Decimal(1),
    )


def manifest_transfer(lines, *, revision=2, events=None):
    return SimpleNamespace(
        lines=SimpleNamespace(all=lambda: lines),
        events=SimpleNamespace(
            all=lambda: events if events is not None else [SimpleNamespace(revision=revision)]
        ),
    )


@pytest.mark.parametrize("label", ["lot_code", "lot_qr", "paddle_code", "paddle_qr"])
def test_exact_existing_labels_resolve_the_proven_manifest_line(label):
    line = manifest_line(piece_code="P-337")
    codes = {
        "lot_code": line.lot.code,
        "lot_qr": f"wbf:1:lot:{line.lot_id}",
        "paddle_code": "P-337",
        "paddle_qr": "wbf:1:paddle:P-337",
    }
    result = resolve_manifest_code(
        manifest_transfer([line]), {"code": codes[label], "expected_revision": 2}
    )
    assert result == {
        "status": "expected",
        "revision": 2,
        "matches": [
            {
                "line_id": str(line.pk),
                "lot_code": "LOT-337",
                "piece_code": "P-337",
                "piece_ordinal": 1,
                "unit": "piece",
                "supply_label": "Retained supply",
                "quantity": "1",
            }
        ],
    }


@pytest.mark.parametrize(
    "label",
    ["unknown", "wbf:1:lot:invalid", "wbf:1:piece:P-337", "wbf:1:motorcycle:P-337"],
)
def test_unknown_and_unsupported_labels_never_gain_an_expected_identity(label):
    transfer = manifest_transfer([manifest_line(piece_code="P-337")])
    assert resolve_manifest_code(transfer, {"code": label, "expected_revision": 2}) == {
        "status": "unknown",
        "revision": 2,
        "matches": [],
    }


def test_foreign_known_resource_and_unknown_label_are_indistinguishable():
    line = manifest_line()
    transfer = manifest_transfer([line])
    labels = ("not-registered", f"wbf:1:lot:{uuid4()}", str(line.pk), str(line.lot_id))
    responses = [
        resolve_manifest_code(transfer, {"code": label, "expected_revision": 2}) for label in labels
    ]
    assert responses == [{"status": "unknown", "revision": 2, "matches": []}] * len(labels)


@pytest.mark.parametrize("kind", ["lot", "paddle", "motorcycle"])
def test_typed_qr_identity_never_matches_a_colliding_bare_human_code(kind):
    target = manifest_line(piece_code="P-337" if kind == "paddle" else None)
    value = target.lot_id if kind == "lot" else "P-337"
    label = f"wbf:1:{kind}:{value}"
    collision = manifest_line(lot=SimpleNamespace(pk=uuid4(), code=label))
    result = resolve_manifest_code(
        manifest_transfer([target, collision]), {"code": label, "expected_revision": 2}
    )
    assert result["status"] == ("unknown" if kind == "motorcycle" else "expected")
    assert [match["line_id"] for match in result["matches"]] == (
        [] if kind == "motorcycle" else [str(target.pk)]
    )


def test_ambiguous_lot_preserves_each_exact_line_and_unit_without_guessing():
    first = manifest_line(unit="g")
    second = manifest_line(lot=first.lot, unit="kg")
    result = resolve_manifest_code(
        manifest_transfer([first, second]), {"code": first.lot.code, "expected_revision": 2}
    )
    assert result["status"] == "ambiguous"
    assert {(match["line_id"], match["unit"]) for match in result["matches"]} == {
        (str(first.pk), "g"),
        (str(second.pk), "kg"),
    }
    assert {match["quantity"] for match in result["matches"]} == {"1.000001"}


def test_resolution_rejects_a_stale_manifest_revision():
    transfer = manifest_transfer([manifest_line()], revision=3)
    with pytest.raises(InventoryConflictError) as error:
        resolve_manifest_code(transfer, {"code": "LOT-337", "expected_revision": 2})
    assert error.value.blocked_by[0]["reason"] == "transfer_revision_conflict"
    assert error.value.blocked_by[0]["current_revision"] == 3


def linked_source(**values):
    return SimpleNamespace(
        pk=uuid4(),
        status="in_review",
        status_code="clock_skew",
        status_params={"threshold_seconds": 30},
        payload_sha256="a" * 64,
        voided_at=None,
        void_reason_code="",
        void_reason="",
        voided_by_id=None,
        **values,
    )


def test_original_review_status_is_distinct_from_effective_materialization():
    source = linked_source(review_effect_receipt=SimpleNamespace(payload_sha256="a" * 64))
    event = SimpleNamespace(source_link=SimpleNamespace(source_event=source), void_audit=None)
    result = source_lifecycle(event)
    assert result["status"] == "in_review"
    assert result["is_effective"] is True
    assert result["is_voided"] is False
    assert result["voided_by_label"] is None
    assert transfer_lifecycle(manifest_transfer([], events=[event])) == "active"


def test_only_a_matching_effect_receipt_lifts_the_retained_review_state():
    source = linked_source(review_effect_receipt=SimpleNamespace(payload_sha256="b" * 64))
    event = SimpleNamespace(source_link=SimpleNamespace(source_event=source), void_audit=None)
    assert source_lifecycle(event)["is_effective"] is False
    assert transfer_lifecycle(manifest_transfer([], events=[event])) == "in_review"


def test_source_void_is_projected_from_retained_facts_without_changing_manifest_state():
    from tests.inventory_support import AT

    source = linked_source()
    source.voided_at = AT
    source.void_reason_code = "other"
    source.void_reason = "Correct the retained source"
    source.voided_by_id = uuid4()
    source.voided_by = SimpleNamespace(username="audit-operator")
    event = SimpleNamespace(source_link=SimpleNamespace(source_event=source), void_audit=None)
    result = source_lifecycle(event)
    assert result["voided_at"] == AT
    assert result["void_reason"] == source.void_reason
    assert result["voided_by_id"] == str(source.voided_by_id)
    assert result["voided_by_label"] == "audit-operator"
    assert result["is_effective"] is False
    assert transfer_lifecycle(manifest_transfer([], events=[event])) == "voided"


def test_http_transfer_event_has_no_invented_source_lifecycle():
    event = SimpleNamespace(source_link=None, void_audit=None)
    assert source_lifecycle(event) is None
    assert transfer_lifecycle(manifest_transfer([], events=[event])) == "active"


def test_review_only_void_marks_a_transfer_without_a_materialized_custody_event():
    transfer = manifest_transfer([], events=[])
    transfer._source_lifecycles = [
        {"status": "in_review", "is_effective": False, "is_voided": True}
    ]
    assert transfer_lifecycle(transfer) == "voided"


@pytest.mark.django_db
def test_resolver_needs_only_complete_receiving_action_and_keeps_foreign_transfer_opaque(
    custody, org_b, make_member
):
    from rest_framework.test import APIClient

    from tests.inventory_support import allow_all
    from tests.test_inventory_transfers_106 import prepared

    context, _ = custody
    transfer = prepared(custody).event.transfer
    user, member = make_member(context.actor.organization, ("transfer.receive",))
    allow_all(member)
    client = APIClient()
    client.force_authenticate(user)
    endpoint = f"/api/v1/transfers/{transfer.pk}/resolve-code/"
    query = {"code": context.lot.code, "expected_revision": 1}
    response = client.get(endpoint, query)
    assert response.status_code == 200, response.data
    assert response.data["status"] == "expected"
    assert response.data["matches"][0]["lot_code"] == context.lot.code
    assert response.data["matches"][0]["unit"] == context.supply_version.unit
    foreign_user, foreign_member = make_member(org_b, ("transfer.receive",))
    allow_all(foreign_member)
    client.force_authenticate(foreign_user)
    foreign = client.get(endpoint, query)
    unknown = client.get(f"/api/v1/transfers/{uuid4()}/resolve-code/", query)
    assert foreign.status_code == unknown.status_code == 404
    assert foreign.data == unknown.data


@pytest.mark.django_db
@pytest.mark.parametrize("decision", ["accept", "void"])
def test_actual_pending_review_is_distinct_from_its_later_terminal_outcome(
    custody, make_member, decision
):
    from dataclasses import replace
    from datetime import timedelta

    from django.utils import timezone

    from inventory.transfers.models import Transfer
    from inventory.transfers.policy import json_facts
    from inventory.transfers.presentation import transfer_lifecycle_annotations
    from inventory.transfers.selectors import with_transfer_projection
    from reviews.actions import ReviewDecisionRequest, decide_review
    from reviews.models import ReviewItem
    from tests.inventory_support import allow_all
    from tests.sync_support import configure_clock_skew, event
    from tests.test_inventory_transfers_106 import custody_phone, dispatch_request, prepared
    from uploads.access import UploadActor

    context, _ = custody
    configure_clock_skew(context.actor.organization)
    phone = custody_phone(context)
    first = prepared(custody)
    command = dispatch_request(replace(context.actor, device_id=phone.device_id), first)
    capture = event(
        type="transfer.dispatch",
        payload=json_facts({"transfer_id": first.event.transfer_id, **command.values}),
    )
    response = phone.sync([capture], sent_at=(timezone.now() - timedelta(hours=1)).isoformat())
    assert response.data["results"][0]["code"] == "clock_skew"
    query = with_transfer_projection(Transfer.objects.annotate(**transfer_lifecycle_annotations()))
    pending = query.get(pk=first.event.transfer_id)
    assert transfer_lifecycle(pending) == "in_review"
    assert len(pending._source_lifecycles) == 1
    assert pending._source_lifecycles[0]["source_event_id"] == capture["id"]
    assert pending._source_lifecycles[0]["is_effective"] is False
    assert pending._source_lifecycles[0]["is_voided"] is False
    reviewer, member = make_member(
        context.actor.organization, ("review_item.decide", "transfer.dispatch")
    )
    allow_all(member)
    item = ReviewItem.objects.get(field_event_id=capture["id"])
    decide_review(
        UploadActor(reviewer, context.actor.organization),
        item.pk,
        ReviewDecisionRequest(decision, 0, "Verify the real retained signed custody source"),
    )
    projected = query.get(pk=first.event.transfer_id)
    assert transfer_lifecycle(projected) == ("voided" if decision == "void" else "active")
    assert projected._source_lifecycles[0]["is_effective"] is (decision == "accept")
    assert projected._source_lifecycles[0]["is_voided"] is (decision == "void")
    if decision == "void":
        source = item.field_event
        lifecycle = source_lifecycle(
            SimpleNamespace(source_link=SimpleNamespace(source_event=source), void_audit=None)
        )
        assert lifecycle["is_voided"] is True
        assert lifecycle["is_effective"] is False
        assert lifecycle["void_reason"] == projected._source_lifecycles[0]["void_reason"]
        assert lifecycle["voided_by_label"] == reviewer.username
        assert (
            projected._source_lifecycles[0]["void_reason"]
            == "Verify the real retained signed custody source"
        )
        assert projected._source_lifecycles[0]["voided_at"] is not None
        assert projected._source_lifecycles[0]["voided_by_label"] == reviewer.username
    if decision == "accept":
        materialized = next(row for row in projected.events.all() if row.kind == "dispatch")
        lifecycle = source_lifecycle(materialized)
        assert lifecycle["status"] == "in_review"
        assert lifecycle["is_effective"] is True
    assert_search_void_flag(context, make_member, projected, is_voided=decision == "void")


def assert_search_void_flag(context, make_member, transfer, *, is_voided):
    """Review of #455: search hides a voided transfer and flags it when voided rows are asked for."""
    from rest_framework.test import APIClient

    from inventory.transfers.models import Transfer
    from inventory.transfers.presentation import transfer_voided
    from tests.inventory_support import allow_all

    assert Transfer.objects.filter(transfer_voided(), pk=transfer.pk).exists() is is_voided
    user, member = make_member(context.actor.organization, ("home.read", "transfer.read"))
    allow_all(member)
    client = APIClient()
    client.force_authenticate(user)

    def hits(**extra):
        query = {"q": transfer.code, "type": "transfer", **extra}
        response = client.get("/api/v1/search/", query)
        assert response.status_code == 200, response.data
        return [(hit["id"], hit["is_voided"]) for hit in response.json()["groups"][0]["hits"]]

    assert hits() == ([] if is_voided else [(str(transfer.pk), False)])
    assert hits(include_voided="true") == [(str(transfer.pk), is_voided)]


@pytest.mark.django_db
def test_piece_choices_keep_stable_human_ordinals_and_resolve_without_per_line_queries(
    custody, make_member, django_assert_num_queries
):
    from inventory.models import Piece
    from inventory.transfers.commands import PrepareTransferCommand
    from inventory.transfers.models import Transfer
    from inventory.transfers.selectors import with_transfer_projection
    from inventory.transfers.services import prepare_transfer
    from tests.inventory_support import inventory_context

    original, destination = custody
    context = inventory_context(
        original.actor.organization, make_member, identity_kind="piece", quantity="3"
    )
    context.profile.permission_codes.append("transfer.create")
    context.profile.save(update_fields=["permission_codes"])
    pieces = list(Piece.objects.filter(lot=context.lot).order_by("created_at", "pk"))
    first = prepare_transfer(
        PrepareTransferCommand(
            context.actor,
            {
                "code": "TRANSFER-PIECE-337",
                "origin_id": context.location.pk,
                "destination_id": destination.pk,
                "lines": [
                    {
                        "lot_id": context.lot.pk,
                        "piece_id": piece.pk,
                        "unit_version_id": context.supply_version.pk,
                        "quantity": Decimal(1),
                    }
                    for piece in (pieces[2], pieces[0])
                ],
            },
        )
    )
    projected = with_transfer_projection(Transfer.objects.all()).get(pk=first.event.transfer_id)
    with django_assert_num_queries(0):
        result = resolve_manifest_code(
            projected, {"code": context.lot.code, "expected_revision": 1}
        )
    assert result["status"] == "ambiguous"
    assert {match["piece_ordinal"] for match in result["matches"]} == {1, 3}
    assert {match["piece_code"] for match in result["matches"]} == {None}
    assert {match["unit"] for match in result["matches"]} == {"piece"}
