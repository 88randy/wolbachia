"""A repeated motorcycle still changes the prepared use history."""

import threading
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from django.db import connection, transaction

from field_sync.envelope import describe_payload
from field_sync.exceptions import SyncInProgressError
from field_sync.registry import EventContext
from reviews.boundaries import retain_domain_boundary
from reviews.inspection import original_source_envelope
from reviews.scope import SubjectFacts
from reviews.transactions import review_transaction
from shifts.models import ShiftMotorcycleUse
from shifts.review import ShiftReviewAdapter
from shifts.validation import ShiftDecisionRequest, decide_shift
from tests.factories import FieldEventFactory, MotorcycleFactory, ShiftFactory
from tests.fleet_support import grant_fleet_scope
from tests.review_support import reviewer
from uploads.access import UploadActor


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("operation", ["decide", "prepare_close", "retain_domain"])
def test_review_retries_when_a_new_use_repeats_an_already_prepared_motorcycle(
    org_a, make_member, operation
):
    started = datetime(2026, 11, 1, 8, tzinfo=UTC)
    close_payload = {"odometer_km": 12050, "note": ""}
    shift = ShiftFactory(
        organization=org_a,
        is_closed=True,
        opened_at_device=started,
        closed_at_device=started + timedelta(hours=3),
        closed_event__payload=close_payload,
        closed_event__payload_sha256=describe_payload(close_payload).sha256,
    )
    grant_fleet_scope(make_member(org_a, ("field_event.sync",), user=shift.courier))
    second = MotorcycleFactory(organization=org_a)
    sources = [
        FieldEventFactory(organization=org_a, created_by=shift.courier, device=shift.device)
        for _ in range(4)
    ]
    ShiftMotorcycleUse.objects.create(
        organization=org_a,
        created_by=shift.courier,
        shift=shift,
        motorcycle=second,
        sequence=2,
        started_event=sources[0],
        started_at_device=started + timedelta(hours=1),
        start_km=5000,
        ended_event=sources[1],
        ended_at_device=started + timedelta(hours=2),
        end_km=5020,
    )
    actor = reviewer(org_a, make_member)
    ctx = EventContext(
        org_a,
        shift.courier,
        shift.device,
        replace(original_source_envelope(shift.closed_event), shift_id=shift.pk),
        shift.closed_event.server_received_at,
    )
    before_lock = threading.Barrier(2)
    committed = threading.Barrier(2)

    def append_repeated_motorcycle():
        try:
            before_lock.wait(timeout=10)
            with transaction.atomic():
                ShiftMotorcycleUse.objects.create(
                    organization=org_a,
                    created_by=shift.courier,
                    shift=shift,
                    motorcycle=shift.motorcycle,
                    sequence=3,
                    started_event=sources[2],
                    started_at_device=started + timedelta(hours=2),
                    start_km=12050,
                    ended_event=sources[3],
                    ended_at_device=started + timedelta(hours=3),
                    end_km=12070,
                )
            committed.wait(timeout=10)
        finally:
            connection.close()

    def append_before_motorcycle_lock(execute, sql, params, many, context):
        if 'FROM "shifts_motorcycle"' in sql and "FOR UPDATE" in sql:
            before_lock.wait(timeout=10)
            committed.wait(timeout=10)
        return execute(sql, params, many, context)

    def prepare():
        if operation == "decide":
            decide_shift(actor, shift.pk, ShiftDecisionRequest("observe", 0, "Review use history"))
            return
        with review_transaction(
            UploadActor(shift.courier, org_a), shift.closed_event, {shift.opened_event_id}
        ):
            if operation == "prepare_close":
                ShiftReviewAdapter().prepare_boundary(ctx, {"odometer_km": 12070})
            else:
                retain_domain_boundary(ctx, SimpleNamespace(checks_shift=True), SubjectFacts())

    with ThreadPoolExecutor(max_workers=1) as pool:
        appended = pool.submit(append_repeated_motorcycle)
        with (
            connection.execute_wrapper(append_before_motorcycle_lock),
            pytest.raises(SyncInProgressError),
        ):
            prepare()
        appended.result(timeout=10)
