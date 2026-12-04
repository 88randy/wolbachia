"""Issue357: immutable corrections, scoped human codes and selectable piece identities."""

from decimal import Decimal
from uuid import UUID, uuid4

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from tests.test_inventory_allocations_b_10 import allocation as allocation_fixture

allocation = allocation_fixture


def test_reconciliation_code_is_optional_for_existing_projection_consumers():
    from drf_spectacular.generators import SchemaGenerator

    schemas = SchemaGenerator(urlconf="config.urls").get_schema(public=True)["components"][
        "schemas"
    ]
    reconciliation = schemas["SupplyReconciliation"]
    assert reconciliation["properties"]["discrepancy_code"]["nullable"] is True
    assert "discrepancy_code" not in reconciliation["required"]


@pytest.fixture
def write_off(org_a, make_member, request):
    from tests.inventory_support import inventory_context

    request.getfixturevalue("void_catalog")
    identity = getattr(request, "param", "lot")
    context = inventory_context(org_a, make_member, identity_kind=identity)
    context.profile.permission_codes.append("inventory.write_off")
    context.profile.save(update_fields=["permission_codes"])
    written = create_write_off(context)
    client = APIClient()
    client.force_login(context.actor.user)
    return context, client, written


def create_write_off(context):
    from inventory.allocations.commands import IntentExecution
    from inventory.allocations.intents import execute_inventory_intent, prepare_inventory_intent
    from inventory.models import Piece
    from tests.inventory_support import AT

    piece = Piece.objects.filter(lot=context.lot).first()
    prepared = prepare_inventory_intent(
        context.actor,
        {
            "command_id": uuid4(),
            "kind": "lot_write_off",
            "lot_id": context.lot.pk,
            "location_id": context.location.pk,
            "piece_id": None if piece is None else piece.pk,
            "unit_version_id": context.supply_version.pk,
            "quantity": Decimal(1),
            "expected_revision": 1,
            "owner_id": context.actor.user.pk,
            "date": AT.date(),
            "reason_code": "other",
            "reason": "Synthetic inventory correction",
            "evidence": [],
        },
    )
    written = execute_inventory_intent(
        context.actor, IntentExecution(UUID(prepared.body["intent"]["id"]), "lot_write_off")
    )
    return written.body["write_off"]


def test_void_query_publishes_only_required_kind():
    from drf_spectacular.generators import SchemaGenerator

    schema = SchemaGenerator(urlconf="config.urls").get_schema(public=True)
    parameters = schema["paths"]["/api/v1/write-offs/{id}/void/"]["post"]["parameters"]
    query = [parameter for parameter in parameters if parameter["in"] == "query"]
    assert [(parameter["name"], parameter.get("required")) for parameter in query] == [
        ("kind", True)
    ]
    assert set(query[0]["schema"]["enum"]) == {"bag", "lot"}


@pytest.mark.django_db
@pytest.mark.parametrize(("kind", "status"), [(None, 400), ("bag", 404)])
def test_void_requires_kind_and_conceals_mismatched_write_off_kind(write_off, kind, status):
    context, client, original = write_off
    context.profile.permission_codes.append("bag.dispose")
    context.profile.save(update_fields=["permission_codes"])
    suffix = "" if kind is None else f"?kind={kind}"
    response = client.post(
        f"/api/v1/write-offs/{original['id']}/void/{suffix}",
        {
            "command_id": str(uuid4()),
            "reason_code": "other",
            "reason": "Correct an authored write-off",
        },
        format="json",
    )
    assert response.status_code == status, response.data


@pytest.mark.django_db
@pytest.mark.parametrize("write_off", ["piece"], indirect=True)
def test_piece_write_off_void_restores_same_piece_location_and_unit(write_off):
    from inventory.models import StockMovement

    context, client, original = write_off
    response = client.post(
        f"/api/v1/write-offs/{original['id']}/void/?kind=lot",
        {
            "command_id": str(uuid4()),
            "reason_code": "other",
            "reason": "Correct the identified piece write-off",
        },
        format="json",
    )
    assert response.status_code == 201, response.data
    movements = StockMovement.objects.filter(lot=context.lot, piece_id=original["piece_id"])
    inverse = movements.get(operation__source_kind="write_off_void")
    assert (inverse.location_id, inverse.unit_version_id, inverse.quantity) == (
        context.location.pk,
        context.supply_version.pk,
        Decimal(1),
    )
    assert sum(movements.values_list("quantity", flat=True)) == Decimal(1)


@pytest.mark.django_db
def test_write_off_void_preserves_original_restores_exact_stock_and_hides_by_default(write_off):
    from inventory.allocations.commands import IntentExecution
    from inventory.allocations.intents import execute_inventory_intent
    from inventory.allocations.models import LotWriteOff, WriteOffVoid
    from inventory.models import StockMovement

    context, client, original = write_off
    url = f"/api/v1/write-offs/{original['id']}/void/?kind=lot"
    payload = {
        "command_id": str(uuid4()),
        "reason_code": "other",
        "reason": "Correct the recorded quantity",
    }
    assert client.post(url, {**payload, "reason": "short"}, format="json").status_code == 400
    response = client.post(url, payload, format="json")
    assert response.status_code == 201, response.data
    assert client.post(url, payload, format="json").data == response.data
    duplicate = client.post(url, {**payload, "command_id": str(uuid4())}, format="json")
    assert (duplicate.status_code, duplicate.data["code"]) == (409, "already_voided")
    assert (LotWriteOff.objects.get().quantity, WriteOffVoid.objects.count()) == (Decimal(1), 1)
    assert sum(
        StockMovement.objects.filter(lot=context.lot).values_list("quantity", flat=True)
    ) == Decimal(3)
    assert response.data["write_off"]["is_voided"] is True
    assert response.data["write_off"]["voided_by"] == str(context.actor.user.pk)
    assert response.data["write_off"]["void_reason"] == payload["reason"]
    movements = client.get(
        f"/api/v1/locations/{context.location.pk}/movements/", {"lot": str(context.lot.pk)}
    )
    restored = next(
        row for row in movements.data["results"] if row["source_kind"] == "write_off_void"
    )
    assert (restored["source_id"], Decimal(restored["quantity"])) == (
        str(WriteOffVoid.objects.get().pk),
        Decimal(1),
    )
    execution = LotWriteOff.objects.get().execution
    assert execute_inventory_intent(
        context.actor, IntentExecution(execution.intent_id, "lot_write_off")
    ).body == {"write_off": original}
    assert client.get("/api/v1/write-offs/").data["count"] == 0
    shown = client.get("/api/v1/write-offs/", {"include_voided": "true"})
    assert shown.data["results"][0]["is_voided"] is True


@pytest.mark.django_db
def test_void_authority_is_rechecked_and_other_organization_is_opaque(
    write_off, org_b, make_member
):
    context, client, original = write_off
    payload = {
        "command_id": str(uuid4()),
        "reason_code": "other",
        "reason": "Correct an authored inventory fact",
    }
    url = f"/api/v1/write-offs/{original['id']}/void/?kind=lot"
    foreign, _ = make_member(org_b, ["inventory.write_off"])
    client.force_login(foreign)
    assert client.post(url, payload, format="json").status_code == 404
    client.force_login(context.actor.user)
    context.profile.permission_codes.remove("inventory.write_off")
    context.profile.save(update_fields=["permission_codes"])
    assert client.post(url, payload, format="json").status_code == 403


@pytest.mark.django_db
def test_write_off_list_void_projection_has_bounded_queries(write_off):
    context, client, original = write_off
    client.post(
        f"/api/v1/write-offs/{original['id']}/void/?kind=lot",
        {
            "command_id": str(uuid4()),
            "reason_code": "other",
            "reason": "Correct a retained quantity entry",
        },
        format="json",
    )
    with CaptureQueriesContext(connection) as queries:
        response = client.get("/api/v1/write-offs/", {"include_voided": "true"})
    assert response.status_code == 200
    assert response.data["results"][0]["voided_by_name"]
    for _ in range(2):
        another = create_write_off(context)
        assert (
            client.post(
                f"/api/v1/write-offs/{another['id']}/void/?kind=lot",
                {
                    "command_id": str(uuid4()),
                    "reason_code": "other",
                    "reason": "Correct another retained quantity",
                },
                format="json",
            ).status_code
            == 201
        )
    with CaptureQueriesContext(connection) as several_queries:
        several = client.get("/api/v1/write-offs/", {"include_voided": "true"})
    assert several.data["count"] == 3
    assert all(row["voided_by_name"] for row in several.data["results"])
    assert len(several_queries) == len(queries) <= 20


@pytest.mark.django_db
def test_supply_discrepancy_code_opens_exact_scoped_read_only_record(
    allocation, org_b, make_member, void_catalog
):
    from inventory.allocations.commands import IntentExecution
    from inventory.allocations.intents import execute_inventory_intent, prepare_inventory_intent
    from tests.test_inventory_allocations_b_10 import receive_capture

    capture, _ = receive_capture(allocation)
    assert allocation.phone.sync([capture]).data["results"][0]["status"] == "accepted"
    client = APIClient()
    client.force_login(allocation.context.actor.user)
    frame = client.get("/api/v1/reconciliations/").data["results"][0]
    assert frame["discrepancy_code"] == "SD-0001"
    with CaptureQueriesContext(connection) as queries:
        detail = client.get("/api/v1/supply-discrepancies/", {"code": frame["discrepancy_code"]})
    assert detail.status_code == 200, detail.data
    assert detail.data["results"][0]["id"] == frame["discrepancy_id"]
    assert detail.data["results"][0]["status"] == "open"
    assert len(queries) <= 20
    prepared = prepare_inventory_intent(
        allocation.context.actor,
        {
            "command_id": uuid4(),
            "kind": "reconcile_justify",
            "reconciliation_id": UUID(frame["id"]),
            "discrepancy_id": UUID(frame["discrepancy_id"]),
            "expected_revision": frame["revision"],
            "reason_code": "other",
            "reason": "Verified current reconciliation discrepancy",
            "evidence": [],
        },
    )
    execute_inventory_intent(
        allocation.context.actor,
        IntentExecution(
            UUID(prepared.body["intent"]["id"]), "reconcile_justify", UUID(frame["id"])
        ),
    )
    closed = client.get(
        "/api/v1/supply-discrepancies/", {"code": frame["discrepancy_code"], "status": "closed"}
    )
    assert closed.data["results"][0]["closed_at"]
    assert closed.data["results"][0]["status"] == "closed"
    foreign, _ = make_member(org_b, ["inventory.reconcile"])
    client.force_login(foreign)
    assert (
        client.get("/api/v1/supply-discrepancies/", {"code": frame["discrepancy_code"]}).data[
            "count"
        ]
        == 0
    )
    client.force_login(allocation.context.actor.user)
    allocation.context.profile.permission_codes.remove("inventory.reconcile")
    allocation.context.profile.save(update_fields=["permission_codes"])
    assert (
        client.get("/api/v1/supply-discrepancies/", {"code": frame["discrepancy_code"]}).status_code
        == 403
    )


@pytest.mark.django_db
def test_discrepancy_projection_query_count_does_not_grow_per_record(org_a, make_member, request):
    from tests import test_inventory_allocations_b_10 as allocation_tests

    first = allocation_tests.allocation.__wrapped__(org_a, make_member, request)
    capture, _ = allocation_tests.receive_capture(first)
    assert first.phone.sync([capture]).data["results"][0]["status"] == "accepted"
    client = APIClient()
    client.force_login(first.context.actor.user)
    with CaptureQueriesContext(connection) as one_queries:
        one = client.get("/api/v1/supply-discrepancies/")
    assert one.data["count"] == 1
    second = allocation_tests.allocation.__wrapped__(org_a, make_member, request)
    capture, _ = allocation_tests.receive_capture(second)
    assert second.phone.sync([capture]).data["results"][0]["status"] == "accepted"
    with CaptureQueriesContext(connection) as several_queries:
        several = client.get("/api/v1/supply-discrepancies/")
    assert several.data["count"] == 2
    assert len(several_queries) == len(one_queries) <= 20


@pytest.mark.django_db(transaction=True)
def test_void_sql_guards_refuse_incomplete_compensation_and_mutation(write_off, org_b):
    from django.db import DatabaseError, transaction

    from inventory.allocations.models import LotWriteOff, WriteOffVoid

    context, client, original = write_off
    fact = LotWriteOff.objects.get(pk=original["id"])
    for organization in (context.actor.organization, org_b):
        with pytest.raises(DatabaseError), transaction.atomic():
            WriteOffVoid.objects.create(
                organization=organization,
                created_by=context.actor.user,
                execution=fact.execution,
                command_id=uuid4(),
                input_hash="a" * 64,
                reason_code="other",
                reason="A correction without its required inverse stock",
            )
    assert not WriteOffVoid.objects.exists()
    assert (
        client.post(
            f"/api/v1/write-offs/{original['id']}/void/?kind=lot",
            {
                "command_id": str(uuid4()),
                "reason_code": "other",
                "reason": "Correct a retained write-off fact",
            },
            format="json",
        ).status_code
        == 201
    )
    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(
            "UPDATE inventory_writeoffvoid SET reason = %s WHERE execution_id = %s",
            ["Edited immutable fact", fact.execution_id],
        )


@pytest.mark.django_db
def test_piece_plan_queries_remain_bounded_for_several_selected_pieces(org_a, make_member):
    from inventory.allocations.commands import AssignmentWrite
    from inventory.allocations.services import write_assignment
    from inventory.models import Piece
    from tests.inventory_support import AT, inventory_context

    context = inventory_context(org_a, make_member, identity_kind="piece", quantity="3")
    context.profile.permission_codes += ["inventory.allocate", "field_event.sync"]
    context.profile.save(update_fields=["permission_codes"])
    pieces = list(Piece.objects.filter(lot=context.lot).order_by("pk"))

    def command(selected):
        return AssignmentWrite(
            context.actor,
            {
                "command_id": uuid4(),
                "courier_id": context.actor.user.pk,
                "origin_id": context.location.pk,
                "date": AT.date(),
                "shift_id": None,
                "lines": [
                    {
                        "id": uuid4(),
                        "lot_id": context.lot.pk,
                        "piece_id": piece.pk,
                        "unit_version_id": context.supply_version.pk,
                        "quantity": Decimal(1),
                    }
                    for piece in selected
                ],
            },
        )

    with CaptureQueriesContext(connection) as one_queries:
        assert write_assignment(command(pieces[:1])).status == 201
    with CaptureQueriesContext(connection) as several_queries:
        several = write_assignment(command(pieces))
    assert len(several.body["assignment"]["lines"]) == 3
    assert len(several_queries) == len(one_queries) <= 60


@pytest.mark.django_db
@pytest.mark.parametrize("allocation", ["piece"], indirect=True)
def test_piece_stock_is_pageable_and_reserved_piece_cannot_be_assigned(allocation):
    from inventory.allocations.commands import AssignmentWrite
    from inventory.allocations.services import write_assignment
    from inventory.exceptions import InventoryConflictError
    from inventory.models import Piece
    from tests.inventory_support import AT

    context = allocation.context
    piece = Piece.objects.get(lot=context.lot)
    client = APIClient()
    client.force_login(context.actor.user)
    with CaptureQueriesContext(connection) as queries:
        stock = client.get(
            f"/api/v1/locations/{context.location.pk}/stock/",
            {
                "lot": str(context.lot.pk),
                "piece_id": str(piece.pk),
                "ordering": "piece_id",
                "page_size": 1,
            },
        )
    assert stock.status_code == 200, stock.data
    assert stock.data["results"][0]["piece_id"] == str(piece.pk)
    assert stock.data["results"][0]["unit_version_id"] == str(context.supply_version.pk)
    assert len(queries) <= 30
    new_line_id = uuid4()
    with pytest.raises(InventoryConflictError) as conflict:
        write_assignment(
            AssignmentWrite(
                context.actor,
                {
                    "command_id": uuid4(),
                    "courier_id": context.actor.user.pk,
                    "origin_id": context.location.pk,
                    "date": AT.date(),
                    "shift_id": None,
                    "lines": [
                        {
                            "id": new_line_id,
                            "lot_id": context.lot.pk,
                            "piece_id": piece.pk,
                            "unit_version_id": context.supply_version.pk,
                            "quantity": Decimal(1),
                        }
                    ],
                },
            )
        )
    assert conflict.value.blocked_by[0]["reason"] == "supply_insufficient_stock"
    assert conflict.value.blocked_by[0]["params"] == {
        "line_id": str(new_line_id),
        "lot_id": str(context.lot.pk),
        "piece_id": str(piece.pk),
        "piece_code": piece.code,
    }


@pytest.mark.django_db
@pytest.mark.parametrize("allocation", ["piece"], indirect=True)
def test_released_assignment_revision_can_retain_its_own_reserved_piece(allocation):
    from inventory.allocations.commands import AssignmentWrite
    from inventory.allocations.models import OriginReleaseLine, SupplyAssignment
    from inventory.allocations.services import write_assignment

    assignment = SupplyAssignment.objects.get(pk=allocation.assignment_id)
    released = OriginReleaseLine.objects.select_related("line").get(
        release_id=allocation.release_id
    )
    line_id = uuid4()
    result = write_assignment(
        AssignmentWrite(
            allocation.context.actor,
            {
                "command_id": uuid4(),
                "expected_revision": 1,
                "courier_id": assignment.courier_id,
                "origin_id": assignment.origin_id,
                "date": assignment.date,
                "shift_id": assignment.shift_id,
                "lines": [
                    {
                        "id": line_id,
                        "lot_id": released.line.lot_id,
                        "piece_id": released.line.piece_id,
                        "unit_version_id": released.line.unit_version_id,
                        "quantity": Decimal(1),
                    }
                ],
            },
            assignment.pk,
        )
    )
    assert result.status == 201
    assert result.body["assignment"]["revision"] == 2
    assert result.body["assignment"]["lines"][0]["piece_id"] == str(released.line.piece_id)
    assert OriginReleaseLine.objects.count() == 1
