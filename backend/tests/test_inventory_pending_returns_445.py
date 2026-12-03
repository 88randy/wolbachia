"""Issue 445: the reconciliation read exposes the courier returns still to accept."""

from decimal import Decimal
from uuid import UUID, uuid4

import pytest
from rest_framework.test import APIClient

from tests.test_inventory_allocations_b_10 import allocation as allocation_fixture

allocation = allocation_fixture


def declare_return(allocation, *quantities):
    from tests.sync_support import event
    from tests.test_inventory_allocations_b_10 import receive_capture

    received, line_id = receive_capture(allocation)
    assert allocation.phone.sync([received]).data["results"][0]["status"] == "accepted"
    declared = event(
        type="supplies.reconcile",
        shift_id=str(allocation.shift_id),
        payload={
            "command_id": str(uuid4()),
            "assignment_id": str(allocation.assignment_id),
            "expected_revision": 1,
            "used": [],
            "shrinkage": [],
            "returned": [
                {
                    "receipt_line_id": str(line_id),
                    "receipt_source_event_id": received["id"],
                    "quantity": quantity,
                    "destination_id": str(allocation.context.location.pk),
                }
                for quantity in quantities or ("8",)
            ],
        },
    )
    assert allocation.phone.sync([declared]).data["results"][0]["status"] == "accepted"


def accept(allocation, declaration, quantity):
    from inventory.allocations.commands import IntentExecution
    from inventory.allocations.intents import execute_inventory_intent, prepare_inventory_intent
    from inventory.allocations.models import ReconciliationVersion
    from tests.test_inventory_transfers_106 import verified_upload
    from uploads.models import AttachmentLink, Upload

    actor = allocation.context.actor
    frame = ReconciliationVersion.objects.filter(
        reconciliation__assignment_id=allocation.assignment_id
    ).first()
    signature = verified_upload(actor)
    prepared = prepare_inventory_intent(
        actor,
        {
            "command_id": uuid4(),
            "kind": "return_accept",
            "declaration_id": declaration.pk,
            "expected_revision": frame.revision,
            "quantity": Decimal(quantity),
            "evidence": [{"upload_id": signature, "role": "signature"}],
        },
    )
    intent_id = UUID(prepared.body["intent"]["id"])
    AttachmentLink.objects.create(
        organization=actor.organization,
        created_by=actor.user,
        upload=Upload.objects.get(public_id=signature),
        inventory_intent_id=intent_id,
    )
    target = declaration.event.assignment.reconciliation.pk
    execute_inventory_intent(actor, IntentExecution(intent_id, "return_accept", target))


@pytest.mark.django_db
def test_pending_returns_list_scoped_and_shrink_as_they_are_accepted(
    allocation, org_b, make_member
):
    from inventory.allocations.models import ReturnDeclaration

    declare_return(allocation)
    declaration = ReturnDeclaration.objects.get()
    client = APIClient()
    client.force_login(allocation.context.actor.user)

    pending = client.get("/api/v1/reconciliations/", {"pending_returns": "true"})
    assert pending.status_code == 200, pending.data
    assert pending.data["count"] == 1
    row = pending.data["results"][0]["pending_returns"]
    assert [item["declaration_id"] for item in row] == [str(declaration.pk)]
    assert row[0]["destination_id"] == str(allocation.context.location.pk)
    assert Decimal(row[0]["remaining"]) == Decimal(8)
    detail = client.get(f"/api/v1/reconciliations/{pending.data['results'][0]['id']}/")
    assert detail.data["pending_returns"] == row

    accept(allocation, declaration, "3")
    partial = client.get("/api/v1/reconciliations/", {"pending_returns": "true"})
    assert Decimal(partial.data["results"][0]["pending_returns"][0]["remaining"]) == Decimal(5)

    accept(allocation, declaration, "5")
    assert client.get("/api/v1/reconciliations/", {"pending_returns": "true"}).data["count"] == 0
    settled = client.get("/api/v1/reconciliations/", {"pending_returns": "false"}).data
    assert settled["count"] == 1
    assert settled["results"][0]["pending_returns"] == []

    foreign, _ = make_member(org_b, ["inventory.reconcile"])
    client.force_login(foreign)
    assert client.get("/api/v1/reconciliations/", {"pending_returns": "false"}).data["count"] == 0

    reader, _ = make_member(allocation.context.actor.organization, ["lot.read"])
    client.force_login(reader)
    assert client.get("/api/v1/reconciliations/", {"pending_returns": "true"}).status_code == 403


@pytest.mark.django_db
def test_pending_remaining_is_capped_by_what_the_receipt_and_custody_still_hold(allocation):
    """Review of #455: the read offers no more than `_accept_return` accepts."""
    from inventory.allocations.models import ReturnDeclaration
    from inventory.exceptions import InventoryConflictError

    declare_return(allocation, "6", "6")
    first, second = ReturnDeclaration.objects.order_by("created_at", "pk")
    client = APIClient()
    client.force_login(allocation.context.actor.user)

    def remaining():
        rows = client.get("/api/v1/reconciliations/", {"pending_returns": "true"}).data
        return {
            item["declaration_id"]: Decimal(item["remaining"])
            for row in rows["results"]
            for item in row["pending_returns"]
        }

    assert remaining() == {str(first.pk): Decimal(6), str(second.pk): Decimal(6)}
    accept(allocation, first, "6")
    # 8 received, 6 accepted: only 2 are left in the receipt and in the courier's custody.
    assert remaining() == {str(second.pk): Decimal(2)}
    with pytest.raises(InventoryConflictError):
        accept(allocation, second, "3")
    accept(allocation, second, "2")
    assert remaining() == {}
