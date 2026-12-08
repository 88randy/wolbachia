"""#405 / #457: the transfer read issues the same queries for 2 and 10 reviewed-source transfers."""

from dataclasses import replace
from datetime import timedelta

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from inventory.transfers.policy import json_facts
from reviews.actions import ReviewDecisionRequest, decide_review
from reviews.models import ReviewItem
from tests.inventory_support import allow_all
from tests.sync_support import configure_clock_skew, event
from tests.test_inventory_transfers_106 import custody as custody_fixture
from tests.test_inventory_transfers_106 import custody_phone, dispatch_request, prepared
from uploads.access import UploadActor

custody = custody_fixture
pytestmark = pytest.mark.django_db
LIST = "/api/v1/transfers/"


@pytest.mark.parametrize("decision", ["accept", "void"])
def test_transfer_read_query_count_is_constant_with_reviewed_sources(
    custody, make_member, decision
):
    context, _ = custody
    organization = context.actor.organization
    configure_clock_skew(organization)
    phone = custody_phone(context)
    reviewer, reviewer_member = make_member(
        organization, ("review_item.decide", "transfer.dispatch")
    )
    allow_all(reviewer_member)
    reader, reader_member = make_member(organization, ("home.read", "transfer.read"))
    allow_all(reader_member)
    client = APIClient()
    client.force_authenticate(reader)

    def add_reviewed_transfers(count):
        for _ in range(count):
            first = prepared(custody, "0.1")
            command = dispatch_request(replace(context.actor, device_id=phone.device_id), first)
            capture = event(
                type="transfer.dispatch",
                payload=json_facts({"transfer_id": first.event.transfer_id, **command.values}),
            )
            phone.sync([capture], sent_at=(timezone.now() - timedelta(hours=1)).isoformat())
            decide_review(
                UploadActor(reviewer, organization),
                ReviewItem.objects.get(field_event_id=capture["id"]).pk,
                ReviewDecisionRequest(decision, 0, "Reviewed to measure the transfer read budget"),
            )

    def measure():
        with CaptureQueriesContext(connection) as queries:
            response = client.get(LIST)
        assert response.status_code == 200, response.content
        return len(queries), response.json()["results"]

    add_reviewed_transfers(2)
    measure()
    few, rows = measure()
    assert len(rows) == 2
    assert {row["lifecycle"] for row in rows} == {"voided" if decision == "void" else "active"}
    add_reviewed_transfers(8)
    many, rows = measure()
    assert len(rows) == 10
    assert many == few
