"""Capture rebuilding is bounded by current work and not a courier's retained archive."""

from dataclasses import replace
from datetime import timedelta
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from core.time import epi_week_start, local_day_start, localdate
from field_sync.producers import ProducerContext
from inventory.models import Lot, LotVersion
from lab.samples.capture import sample_capture_snapshot
from lab.samples.capture_sources import capture_sources
from organizations.models import all_scope
from organizations.scope import EffectiveScope
from releases.capture_projections import prepare_release_capture
from releases.models import ReleaseSchedule
from scheduling.models import ScheduledTask, TaskOwnership
from tests.releases_support import accept_release, release_setup
from tests.test_lab_samples_b_21 import samples_context as sample_context_fixture

samples_context = sample_context_fixture
pytestmark = pytest.mark.django_db(transaction=True)


@pytest.fixture
def capture_context(org_a, make_member, monkeypatch, settings, tmp_path):
    return release_setup(org_a, make_member, monkeypatch, settings, tmp_path)


def producer(context):
    return ProducerContext(
        context.organization,
        context.phone.user,
        EffectiveScope(
            ((frozenset({"field.bootstrap", "field_event.sync", "sample.collect"}), all_scope()),)
        ),
        context.clock["now"],
        "field.bootstrap",
    )


def add_task(context, day):
    task = ScheduledTask.objects.create(
        organization=context.organization,
        created_by=context.actor.user,
        release_point=context.release_point,
        release_point_version=context.release_point.versions.get(),
        action="release",
        due_date=day,
    )
    ReleaseSchedule.objects.create(
        organization=context.organization,
        created_by=context.actor.user,
        task=task,
        permit_version=context.permit_version,
    )
    TaskOwnership.objects.create(
        organization=context.organization,
        created_by=context.actor.user,
        task=task,
        courier=context.phone.user,
        revision=1,
    )
    return task


def task_capture(context):
    prepared = prepare_release_capture(producer(context))
    return prepared.release_capture_payloads[str(context.permit.pk)]["tasks"]


def test_release_capture_query_count_stays_constant_with_many_tasks_and_old_history(
    capture_context,
    record_property,
):
    context = capture_context
    accept_release(context)
    with CaptureQueriesContext(connection) as one:
        first = task_capture(context)
    one_count = len(one)
    assert len(first) == 1
    assert first[0]["is_completed"]
    assert context.phone.sync([]).status_code == 200
    with CaptureQueriesContext(connection) as one_sync:
        first_sync = context.phone.sync([])
    one_sync_count = len(one_sync)
    assert first_sync.status_code == 200, first_sync.data
    start = epi_week_start(
        localdate(context.organization, context.clock["now"]), context.organization.epi_week
    )
    current = [add_task(context, start + timedelta(days=7 + offset)) for offset in range(12)]
    for task in current:
        TaskOwnership.objects.create(
            organization=context.organization,
            created_by=context.actor.user,
            task=task,
            courier=context.actor.user,
            revision=2,
        )
        TaskOwnership.objects.create(
            organization=context.organization,
            created_by=context.actor.user,
            task=task,
            courier=context.phone.user,
            revision=3,
        )
    for offset in range(24):
        add_task(context, start - timedelta(days=7 + offset))
    with CaptureQueriesContext(connection) as many:
        rebuilt = task_capture(context)
    many_count = len(many)
    assert context.phone.sync([]).status_code == 200
    with CaptureQueriesContext(connection) as many_sync:
        rebuilt_sync = context.phone.sync([])
    many_sync_count = len(many_sync)
    assert rebuilt_sync.status_code == 200, rebuilt_sync.data
    record_property("capture_queries_one_task", one_count)
    record_property("capture_queries_many_tasks", many_count)
    record_property("sync_queries_one_task", one_sync_count)
    record_property("sync_queries_many_tasks", many_sync_count)
    assert many_count == one_count, (one_count, many_count)
    assert many_sync_count == one_sync_count, (one_sync_count, many_sync_count)
    assert len(rebuilt) == 13
    assert {row["owner_revision"] for row in rebuilt if row["id"] != first[0]["id"]} == {3}
    assert sum(row["is_completed"] for row in rebuilt) == 1
    assert all(row["due_date"] >= start.isoformat() for row in rebuilt)


def test_sample_sources_exclude_old_release_history_without_extra_queries(capture_context):
    from field_sync.envelope import describe_payload
    from field_sync.models import FieldEvent
    from inventory.transactions import inventory_transaction
    from releases.models import Release
    from releases.stock import ReleaseStock, append_release_stock

    context = capture_context
    release = accept_release(context)
    with CaptureQueriesContext(connection) as one:
        first, _boundaries = capture_sources(producer(context))
    assert any(row["id"] == str(release.pk) for row in first)
    start = epi_week_start(
        localdate(context.organization, context.clock["now"]), context.organization.epi_week
    )
    old_at = local_day_start(context.organization.timezone, start) - timedelta(days=8)
    source = FieldEvent.objects.get(pk=release.declared_event_id)
    for offset in range(24):
        task = add_task(context, start - timedelta(days=7 + offset))
        quantity = Decimal("0.1")
        pin = ReleaseStock(
            context.receipt_line,
            context.device.source_lot_version,
            context.transit_policy,
            quantity,
        )
        payload = {**source.payload, "schedule_task_id": str(task.pk), "quantity": str(quantity)}
        payload_hash = describe_payload(payload).sha256
        old_event = FieldEvent.objects.create(
            organization=context.organization,
            created_by=context.phone.user,
            device=source.device,
            type=source.type,
            schema_version=source.schema_version,
            payload=payload,
            payload_sha256=payload_hash,
            gps_lat=source.gps_lat,
            gps_lng=source.gps_lng,
            device_time=old_at,
            server_received_at=old_at,
            status="accepted",
            status_code="accepted",
        )
        values = {
            field.attname: getattr(release, field.attname)
            for field in release._meta.fields
            if field.name
            not in {
                "id",
                "created_at",
                "declared_event_id",
                "code",
                "schedule_task",
                "device_time",
                "server_received_at",
                "provenance",
                "quantity",
            }
        }
        with inventory_transaction(organization=context.organization):
            retained = Release.objects.create(
                **values,
                code=f"SYNTHETIC-360-{offset}",
                declared_event_id=old_event.pk,
                schedule_task=task,
                device_time=old_at,
                server_received_at=old_at,
                quantity=quantity,
                provenance={
                    **release.provenance,
                    "source_payload_hash": payload_hash,
                    "stock": pin.provenance(),
                    "schedule": {
                        "task_id": str(task.pk),
                        "plan_id": str(task.release_schedule.pk),
                        "capture_owner_id": str(task.ownerships.get().pk),
                        "permit_version_id": str(task.release_schedule.permit_version_id),
                    },
                },
            )
            append_release_stock(retained, pin)
    with CaptureQueriesContext(connection) as many:
        rebuilt, _boundaries = capture_sources(producer(context))
    assert len(many) == len(one), (len(one), len(many))
    assert rebuilt == first


def test_sample_lots_keep_old_live_stock_and_only_current_revision(capture_context):
    context = capture_context
    original = context.lot.versions.order_by("-revision").first()
    observed_at = context.clock["now"]
    context.clock["now"] = observed_at - timedelta(days=90)
    older = Lot.objects.create(
        organization=context.organization,
        created_by=context.actor.user,
        code="SYNTHETIC-360-OLD-LIVE",
        supply=context.lot.supply,
        center=context.lot.center,
        quadrant=context.lot.quadrant,
    )
    values = {
        field.attname: getattr(original, field.attname)
        for field in original._meta.fields
        if field.name not in {"id", "created_at", "revision", "lot"}
    }
    LotVersion.objects.create(**values, lot=older, revision=1)
    context.clock["now"] = observed_at
    for offset in range(20):
        values = {
            field.attname: getattr(original, field.attname)
            for field in original._meta.fields
            if field.name not in {"id", "created_at", "revision"}
        }
        LotVersion.objects.create(**values, revision=original.revision + offset + 1)
    sources, boundaries = capture_sources(producer(context))
    lot = next(row for row in sources if row["id"] == str(context.lot.pk))
    assert lot["lot_version_revision"] == original.revision + 20
    assert str(older.pk) in {row["id"] for row in sources}
    assert original.expires_at not in boundaries
    expired = replace(producer(context), now=original.expires_at)
    sources, _boundaries = capture_sources(expired)
    assert str(context.lot.pk) not in {row["id"] for row in sources}
    future_at = original.expires_at + timedelta(minutes=2)
    context.clock["now"] = future_at
    future = LotVersion.objects.create(
        **{**values, "expires_at": future_at + timedelta(hours=1)},
        revision=original.revision + 21,
    )
    context.clock["now"] = observed_at
    sources, boundaries = capture_sources(producer(context))
    lot = next(row for row in sources if row["id"] == str(context.lot.pk))
    assert lot["lot_version_revision"] == original.revision + 20
    assert future_at in boundaries
    sources, boundaries = capture_sources(expired)
    assert str(context.lot.pk) not in {row["id"] for row in sources}
    assert future_at in boundaries
    activated = replace(producer(context), now=future_at)
    sources, boundaries = capture_sources(activated)
    lot = next(row for row in sources if row["id"] == str(context.lot.pk))
    assert lot["lot_version_id"] == str(future.pk)
    assert future.expires_at not in boundaries


def test_sample_readings_keep_query_count_and_exclude_old_capture_history(samples_context):
    from field_sync.producers import ProducerContext
    from ovitraps.models import OvitrapReading
    from tests.factories import FieldEventFactory

    context = samples_context
    ctx = ProducerContext(
        context.field.batch.organization,
        context.field.batch.user,
        producer_scope(),
        context.clock["now"],
        "field.bootstrap",
    )
    with CaptureQueriesContext(connection) as one:
        first, _boundaries = capture_sources(ctx)
    assert {row["id"] for row in first} == {str(context.reading.pk)}
    values = {
        field.attname: getattr(context.reading, field.attname)
        for field in context.reading._meta.fields
        if field.name not in {"id", "created_at", "event"}
    }
    for offset in range(30):
        source = FieldEventFactory(
            organization=ctx.organization,
            created_by=ctx.user,
            device=context.field.batch.device,
            type="ovitrap.check",
            device_time=ctx.now - timedelta(days=90 + offset),
        )
        OvitrapReading.objects.create(**values, event=source)
    with CaptureQueriesContext(connection) as many:
        rebuilt, boundaries = capture_sources(ctx)
    assert len(many) == len(one), (len(one), len(many))
    assert rebuilt == first
    start = epi_week_start(localdate(ctx.organization, ctx.now), ctx.organization.epi_week)
    next_week = local_day_start(ctx.organization.timezone, start + timedelta(days=7))
    assert next_week not in boundaries
    previous_week, _boundaries = capture_sources(replace(ctx, now=next_week))
    assert previous_week == first
    expired, _boundaries = capture_sources(replace(ctx, now=next_week + timedelta(days=7)))
    assert expired == []


def test_saturday_sample_snapshot_stays_valid_offline_on_monday(samples_context):
    from django.utils.dateparse import parse_datetime

    context = samples_context
    ctx = ProducerContext(
        context.field.batch.organization,
        context.field.batch.user,
        producer_scope(),
        context.clock["now"],
        "field.bootstrap",
    )
    start = epi_week_start(localdate(ctx.organization, ctx.now), ctx.organization.epi_week)
    saturday = local_day_start(ctx.organization.timezone, start + timedelta(days=5))
    monday = local_day_start(ctx.organization.timezone, start + timedelta(days=7))
    downloaded = sample_capture_snapshot(replace(ctx, now=saturday))
    assert downloaded["sources"]
    assert downloaded["methods"]
    valid_until = downloaded["valid_until"]
    assert valid_until is None or parse_datetime(valid_until) > monday


def test_sample_reading_in_flight_outlives_candidate_window_until_received(samples_context):
    from lab.samples.capture_sources import capture_receipts
    from tests.test_lab_samples_b_21 import collect, sample_command

    context = samples_context
    received_sample, _received_capture = collect(context, code="SYNTHETIC-360-RECEIVED")
    sample_command(context, received_sample, "receive")
    sample, _capture = collect(context, code="SYNTHETIC-360-PENDING")
    context.clock["now"] += timedelta(days=28)
    ctx = ProducerContext(
        context.field.batch.organization,
        context.field.batch.user,
        producer_scope(),
        context.clock["now"],
        "field.bootstrap",
    )
    sources, _boundaries = capture_sources(ctx)
    assert {row["id"] for row in sources} == {str(context.reading.pk)}
    assert [row["sample_id"] for row in capture_receipts(ctx)] == [str(received_sample.pk)]
    sample_command(context, sample, "receive")
    received, _boundaries = capture_sources(ctx)
    assert received == []
    with CaptureQueriesContext(connection) as queries:
        receipts = capture_receipts(ctx)
    assert len(queries) == 1
    assert {row["sample_id"] for row in receipts} == {str(received_sample.pk), str(sample.pk)}
    assert capture_receipts(replace(ctx, now=ctx.now + timedelta(days=7))) == receipts
    assert capture_receipts(replace(ctx, now=ctx.now + timedelta(days=14))) == receipts


def producer_scope():
    return EffectiveScope(
        ((frozenset({"field.bootstrap", "field_event.sync", "sample.collect"}), all_scope()),)
    )


def test_old_sample_receipts_use_one_query_for_one_or_many_own_samples(
    samples_context, make_member, record_property
):
    from lab.samples.capture_sources import capture_receipts
    from tests.test_lab_samples_b_21 import collect, sample_command

    context = samples_context
    sample, _capture = collect(context)
    receiver, member = make_member(sample.organization, ("sample.receive",))
    member.scope = all_scope()
    member.save(update_fields=["scope"])
    profile = member.profiles.get()
    profile.scope = all_scope()
    profile.save(update_fields=["scope"])
    context.actor = replace(context.actor, user=receiver)
    sample_command(context, sample, "receive")
    ctx = ProducerContext(
        sample.organization,
        sample.created_by,
        producer_scope(),
        context.clock["now"] + timedelta(weeks=4),
        "field.bootstrap",
    )
    with CaptureQueriesContext(connection) as one:
        first = capture_receipts(ctx)
    assert [row["sample_id"] for row in first] == [str(sample.pk)]
    own_ids = {str(sample.pk)}
    for offset in range(24):
        retained, _capture = collect(context, code=f"SYNTHETIC-360-OLD-RECEIPT-{offset}")
        sample_command(context, retained, "receive")
        own_ids.add(str(retained.pk))
    with CaptureQueriesContext(connection) as many:
        receipts = capture_receipts(ctx)
    record_property("old_receipt_queries_one", len(one))
    record_property("old_receipt_queries_many", len(many))
    assert len(one) == len(many) == 1
    assert {row["sample_id"] for row in receipts} == own_ids
    assert capture_receipts(replace(ctx, user=receiver)) == []
