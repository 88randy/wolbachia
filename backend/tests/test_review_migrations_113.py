"""Real PostgreSQL upgrade, raw guards and downgrade protection; never SQLite substitutes."""

from datetime import UTC, datetime, timedelta

import pytest
from django.db import DatabaseError, connection, transaction
from django.db.migrations.exceptions import IrreversibleError
from django.db.migrations.executor import MigrationExecutor

from shifts.models import MotorcycleCheck, ShiftMotorcycleUse
from tests.factories import (
    DeviceFactory,
    FieldEventFactory,
    MotorcycleFactory,
    ShiftFactory,
    UserFactory,
)
from tests.shift_support import make_check_items


@pytest.mark.django_db(transaction=True)
def test_reviews_upgrade_preserves_legacy_source_and_binding_and_guards_new_audit(
    org_a, make_member, monkeypatch
):
    from field_sync.models import FieldEvent
    from reviews.models import ReviewDecision, ReviewSourceSnapshot
    from tests.factories import FieldEventFactory
    from tests.review_support import reviewed_open
    from tests.uploads_support import verified_upload
    from uploads.models import AttachmentLink

    monkeypatch.setattr("incidents.tasks.publish_incident_notices.delay", lambda *_args: None)
    legacy = FieldEventFactory(organization=org_a, status="in_review", status_code="clock_skew")
    upload = verified_upload(org_a, legacy.created_by, device=legacy.device)
    binding = AttachmentLink.objects.create(
        organization=org_a, created_by=legacy.created_by, upload=upload, field_event=legacy
    )
    original = (
        legacy.payload,
        legacy.payload_sha256,
        legacy.status,
        legacy.status_code,
        legacy.device_time,
        legacy.server_received_at,
        binding.pk,
        binding.upload_id,
    )
    executor = MigrationExecutor(connection)
    leaves = executor.loader.graph.leaf_nodes()
    previous = [("reviews", "0001_initial"), ("uploads", "0002_incident_attachment_parent")]
    head_state = None
    try:
        legacy_state = executor.migrate(previous)
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT field_event_id, upload_id FROM uploads_attachmentlink WHERE id=%s",
                [binding.pk],
            )
            assert cursor.fetchone() == (legacy.pk, upload.pk)
        executor = MigrationExecutor(connection)
        head_state = executor.migrate(leaves, state=legacy_state)
        legacy.refresh_from_db()
        binding.refresh_from_db()
        assert original == (
            legacy.payload,
            legacy.payload_sha256,
            legacy.status,
            legacy.status_code,
            legacy.device_time,
            legacy.server_received_at,
            binding.pk,
            binding.upload_id,
        )
        assert binding.review_item_id is None
        assert not ReviewSourceSnapshot.objects.filter(source_event=legacy).exists()
        _phone, _motorcycle, item, _capture = reviewed_open(org_a, make_member)
        source = item.field_event
        with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
            cursor.execute(
                "UPDATE reviews_reviewsourcesnapshot SET facts='{}'::jsonb WHERE source_event_id=%s",
                [source.pk],
            )
        with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
            cursor.execute(
                "DELETE FROM reviews_reviewsourcesnapshot WHERE source_event_id=%s", [source.pk]
            )
        with pytest.raises(DatabaseError), transaction.atomic():  # noqa: PT012 -- insert and bounded deferred flush exercise the same SQL constraint
            ReviewDecision.objects.create(
                organization=org_a,
                created_by=item.courier,
                review_item=item,
                kind="void",
                is_terminal=True,
                revision=1,
                expected_revision=0,
                reason="A raw generic void cannot clear an unresolved severe hold",
            )
            connection.check_constraints()
        assert not ReviewDecision.objects.filter(review_item=item).exists()
        executor = MigrationExecutor(connection)
        # Unwind #357's concurrent index before the owner's rollback-only transaction.
        executor.migrate([("inventory", "0015_allocation_followups")])
        executor = MigrationExecutor(connection)
        applied = set(executor.recorder.applied_migrations())
        # The real rejected reverse must roll back dependent DDL and its recorder too.
        with pytest.raises(IrreversibleError), transaction.atomic():
            executor.migrate(previous)
        assert set(executor.recorder.applied_migrations()) == applied
        assert FieldEvent.objects.filter(pk=source.pk, status="in_review").exists()
        assert ReviewSourceSnapshot.objects.filter(source_event=source).exists()
    finally:
        executor = MigrationExecutor(connection)
        plan = executor.migration_plan(leaves)
        executor.migrate(leaves, plan=plan, state=head_state if not plan else None)


# Motorcycle-use backfill, retained provenance and protected reversal (#389).

PREVIOUS = [("shifts", "0005_readable_codes")]
CURRENT = ("shifts", "0006_shift_motorcycle_use")
AT = datetime(2026, 11, 30, 18, tzinfo=UTC)
GUARDS_SQL = """
    SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid)
    FROM pg_constraint WHERE conrelid IN (
        'shifts_motorcycle'::regclass, 'shifts_shift'::regclass,
        'shifts_shiftmotorcycleuse'::regclass, 'shifts_motorcyclecheck'::regclass
    )
    UNION ALL
    SELECT tgrelid::regclass::text, tgname, pg_get_triggerdef(oid)
    FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN (
        'shifts_motorcycle'::regclass, 'shifts_shift'::regclass,
        'shifts_shiftmotorcycleuse'::regclass, 'shifts_motorcyclecheck'::regclass
    )
    ORDER BY 1, 2, 3
"""


@pytest.fixture
def _isolate_use_migration_head(transactional_db):
    """Keep the 0006 roundtrip isolated from later guard-only migrations, then restore head."""
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    try:
        executor.migrate([CURRENT, ("reviews", "0005_supply_source_dependency")])
        yield
    finally:
        MigrationExecutor(connection).migrate(latest)


def legacy_shift(old_apps, organization, *, is_closed):
    actor = UserFactory()
    device = DeviceFactory(organization=organization, created_by=actor)
    motorcycle = MotorcycleFactory(organization=organization)
    common = {"organization": organization, "created_by": actor, "device": device}
    opening = FieldEventFactory(**common, type="shift.open", device_time=AT)
    closing = (
        FieldEventFactory(**common, type="shift.close", device_time=AT + timedelta(hours=8))
        if is_closed
        else None
    )
    shift_model = old_apps.get_model("shifts", "Shift")
    return shift_model.objects.create(
        organization_id=organization.pk,
        created_by_id=actor.pk,
        courier_id=actor.pk,
        device_id=device.pk,
        motorcycle_id=motorcycle.pk,
        code="JOR-CLOSED-389" if is_closed else "JOR-OPEN-389",
        status="closed" if is_closed else "open",
        opened_event_id=opening.pk,
        opened_at_device=AT,
        odometer_open_km=12_000,
        open_note="Retained original opening note",
        closed_event_id=closing.pk if closing else None,
        closed_at_device=closing.device_time if closing else None,
        odometer_close_km=12_080 if closing else None,
        close_note="Retained original closing note" if closing else "",
    )


@pytest.mark.django_db(transaction=True)
@pytest.mark.usefixtures("_isolate_use_migration_head")
def test_migration_backfills_open_and_closed_shifts_and_roundtrip_retains_original_provenance(
    org_a, monkeypatch
):
    monkeypatch.setattr("django.utils.timezone.now", lambda: AT)
    item = make_check_items(org_a)["tires"]
    executor = MigrationExecutor(connection)
    migration = executor.loader.get_migration(*CURRENT)
    applied = set(executor.recorder.applied_migrations())
    assert [
        (step.app_label, step.name, backwards)
        for step, backwards in executor.migration_plan(PREVIOUS)
    ] == [(*CURRENT, True)]
    prior_targets = [
        leaf for leaf in executor.loader.graph.leaf_nodes() if leaf != CURRENT and leaf in applied
    ]
    prior_state = executor.loader.project_state([*prior_targets, *PREVIOUS])
    try:
        legacy_state = executor.unapply_migration(prior_state.clone(), migration)
        old_apps = legacy_state.apps
        shift_model = old_apps.get_model("shifts", "Shift")
        check_model = old_apps.get_model("shifts", "MotorcycleCheck")
        shifts = [legacy_shift(old_apps, org_a, is_closed=closed) for closed in (False, True)]
        for shift in shifts:
            check_model.objects.create(
                organization_id=org_a.pk,
                created_by_id=shift.created_by_id,
                shift_id=shift.pk,
                item_id=item.pk,
                result="minor",
                note="Retained original checklist observation",
            )
        retained_shifts = list(shift_model.objects.order_by("pk").values())
        retained_checks = list(check_model.objects.order_by("pk").values())

        executor.apply_migration(prior_state.clone(), migration)

        assert ShiftMotorcycleUse.objects.count() == len(shifts)
        for shift in shifts:
            use = ShiftMotorcycleUse.objects.get(shift_id=shift.pk)
            assert (
                use.organization_id,
                use.created_by_id,
                use.created_at,
                use.motorcycle_id,
                use.sequence,
                use.started_event_id,
                use.started_at_device,
                use.start_km,
                use.reason_code,
                use.note,
                use.ended_event_id,
                use.ended_at_device,
                use.end_km,
            ) == (
                org_a.pk,
                shift.created_by_id,
                shift.created_at,
                shift.motorcycle_id,
                1,
                shift.opened_event_id,
                shift.opened_at_device,
                shift.odometer_open_km,
                "",
                shift.open_note,
                shift.closed_event_id,
                shift.closed_at_device,
                shift.odometer_close_km,
            )
        assert list(MotorcycleCheck.objects.order_by("pk").values()) == [
            {**check, "use_id": None} for check in retained_checks
        ]

        reversed_state = executor.unapply_migration(prior_state.clone(), migration)
        assert set(executor.recorder.applied_migrations()) == applied - {CURRENT}
        restored_shifts = reversed_state.apps.get_model("shifts", "Shift")
        restored_checks = reversed_state.apps.get_model("shifts", "MotorcycleCheck")
        assert list(restored_shifts.objects.order_by("pk").values()) == retained_shifts
        assert list(restored_checks.objects.order_by("pk").values()) == retained_checks
        executor.apply_migration(prior_state.clone(), migration)
        assert ShiftMotorcycleUse.objects.count() == len(shifts)
        assert set(executor.recorder.applied_migrations()) == applied
    finally:
        if CURRENT not in executor.recorder.applied_migrations():
            executor.apply_migration(prior_state.clone(), migration)


@pytest.mark.parametrize("new_fact", ["second_use", "attributed_check"])
@pytest.mark.django_db(transaction=True)
def test_migration_reverse_refuses_discarding_new_use_facts(org_a, new_fact):
    shift = ShiftFactory(organization=org_a)
    first = shift.motorcycle_uses.get()
    if new_fact == "second_use":
        changed = FieldEventFactory(
            organization=org_a,
            created_by=shift.courier,
            device=shift.device,
            type="shift.motorcycle_change",
            device_time=shift.opened_at_device,
        )
        first.ended_event = changed
        first.ended_at_device = changed.device_time
        first.end_km = first.start_km
        first.save(update_fields=["ended_event", "ended_at_device", "end_km"])
        ShiftMotorcycleUse.objects.create(
            organization=org_a,
            created_by=shift.created_by,
            shift=shift,
            motorcycle=MotorcycleFactory(organization=org_a),
            sequence=2,
            started_event=changed,
            started_at_device=changed.device_time,
            start_km=5_000,
            reason_code="flat_tire",
            note="Retained second use",
        )
    else:
        MotorcycleCheck.objects.create(
            organization=org_a,
            created_by=shift.created_by,
            shift=shift,
            use=first,
            item=make_check_items(org_a)["tires"],
            result="ok",
        )
    retained_uses = list(ShiftMotorcycleUse.objects.order_by("pk").values())
    retained_checks = list(MotorcycleCheck.objects.order_by("pk").values())
    executor = MigrationExecutor(connection)
    applied = set(executor.recorder.applied_migrations())
    with connection.cursor() as cursor:
        cursor.execute(GUARDS_SQL)
        retained_guards = cursor.fetchall()
    prior_targets = [leaf for leaf in executor.loader.graph.leaf_nodes() if leaf != CURRENT]
    prior_state = executor.loader.project_state([*prior_targets, *PREVIOUS])
    migration = executor.loader.get_migration(*CURRENT)

    # The roundtrip owns recorder and DDL integration; these cases own the real reverse guard.
    with (
        transaction.atomic(),
        pytest.raises(IrreversibleError),
        connection.schema_editor(atomic=migration.atomic) as schema_editor,
    ):
        migration.unapply(prior_state, schema_editor)

    assert set(executor.recorder.applied_migrations()) == applied
    assert list(ShiftMotorcycleUse.objects.order_by("pk").values()) == retained_uses
    assert list(MotorcycleCheck.objects.order_by("pk").values()) == retained_checks
    with connection.cursor() as cursor:
        cursor.execute(GUARDS_SQL)
        assert cursor.fetchall() == retained_guards


def append_changed_use(shift, motorcycle, at):
    current = shift.motorcycle_uses.get(ended_event__isnull=True)
    changed = FieldEventFactory(
        organization=shift.organization,
        created_by=shift.courier,
        device=shift.device,
        type="shift.motorcycle_change",
        shift_id=shift.pk,
        device_time=at,
    )
    current.ended_event = changed
    current.ended_at_device = at
    current.end_km = current.start_km + 1
    current.save(update_fields=["ended_event", "ended_at_device", "end_km"])
    ShiftMotorcycleUse.objects.create(
        organization=shift.organization,
        created_by=shift.courier,
        shift=shift,
        motorcycle=motorcycle,
        sequence=current.sequence + 1,
        started_event=changed,
        started_at_device=at,
        start_km=12_100,
        reason_code="flat_tire",
    )
    shift.motorcycle = motorcycle
    shift.save(update_fields=["motorcycle"])
    return changed


def refuse_reverse(target, message):
    executor = MigrationExecutor(connection)
    migration = executor.loader.get_migration(*target)
    prior_state = executor.loader.project_state(migration.dependencies)
    with (
        transaction.atomic(),
        pytest.raises(IrreversibleError, match=message),
        connection.schema_editor(atomic=migration.atomic) as schema_editor,
    ):
        migration.unapply(prior_state, schema_editor)


@pytest.mark.django_db(transaction=True)
def test_current_motorcycle_guard_reverse_refuses_return_to_the_opening_motorcycle(org_a):
    shift = ShiftFactory(organization=org_a, opened_at_device=AT)
    opening_motorcycle = shift.motorcycle
    replacement = MotorcycleFactory(organization=org_a)
    append_changed_use(shift, replacement, AT + timedelta(hours=1))
    append_changed_use(shift, opening_motorcycle, AT + timedelta(hours=2))
    shift.refresh_from_db()
    assert shift.motorcycle_id == opening_motorcycle.pk
    retained_uses = list(shift.motorcycle_uses.order_by("sequence").values())

    refuse_reverse(("shifts", "0007_current_motorcycle_guard"), "Motorcycle changes require")

    assert list(shift.motorcycle_uses.order_by("sequence").values()) == retained_uses


@pytest.mark.django_db(transaction=True)
def test_motorcycle_change_review_guard_reverse_retains_change_dependency(org_a):
    from reviews.models import ReviewDependency

    shift = ShiftFactory(organization=org_a, opened_at_device=AT)
    parent = append_changed_use(
        shift, MotorcycleFactory(organization=org_a), AT + timedelta(hours=1)
    )
    child = FieldEventFactory(
        organization=org_a,
        created_by=shift.courier,
        device=shift.device,
        shift_id=shift.pk,
        device_time=AT + timedelta(hours=2),
        status="in_review",
    )
    dependency = ReviewDependency.objects.create(
        organization=org_a,
        created_by=shift.courier,
        source_event=child,
        kind="shift",
        declared_id=shift.pk,
        candidate_source_id=parent.pk,
    )

    refuse_reverse(("reviews", "0006_motorcycle_change_safety"), "causal dependencies")

    assert ReviewDependency.objects.filter(pk=dependency.pk, candidate_source_id=parent.pk).exists()


@pytest.mark.django_db(transaction=True)
def test_motorcycle_change_review_guard_reverse_retains_real_safety_disposition(
    org_a, make_member, monkeypatch
):
    from django.utils import timezone

    from catalogs.seeds import seed_default_catalogs
    from fleet.services import append_service
    from reviews.actions import ReviewDecisionRequest, decide_review
    from reviews.contracts import SafetyDispositionRequest
    from reviews.models import ReviewItem, ReviewSafetyDisposition
    from tests.fleet_support import grant_fleet_scope
    from tests.review_support import audit_current_membership, reviewer
    from tests.shift_support import all_ok_checks, open_event
    from tests.sync_support import event, make_phone
    from tests.uploads_support import verified_upload

    monkeypatch.setattr("incidents.tasks.publish_incident_notices.delay", lambda *_args: None)
    monkeypatch.setattr(timezone, "now", lambda: AT - timedelta(hours=1))
    user, member = grant_fleet_scope(make_member(org_a, ("field_event.sync", "field.upload")))
    audit_current_membership(member)
    monkeypatch.setattr(timezone, "now", lambda: AT + timedelta(hours=2))
    phone = make_phone(lambda *_args, **_kwargs: (user, member), org_a)
    seed_default_catalogs(org_a)
    make_check_items(org_a)
    original, replacement = [MotorcycleFactory(organization=org_a) for _ in range(2)]
    opening = open_event(original.code, device_time=AT.isoformat())
    assert phone.sync([opening]).data["results"][0]["status"] == "accepted"
    checks = all_ok_checks()
    checks[0]["result"] = "severe"
    changed = event(
        type="shift.motorcycle_change",
        shift_id=opening["shift_id"],
        device_time=(AT + timedelta(hours=1)).isoformat(),
        payload={
            "from_motorcycle_code": original.code,
            "from_odometer_km": 12_020,
            "reason_code": "flat_tire",
            "to_motorcycle_code": replacement.code,
            "to_odometer_km": 5_000,
            "to_checks": checks,
        },
    )
    assert phone.sync([changed]).data["results"][0]["code"] == "severe_check"
    item = ReviewItem.objects.get(field_event_id=changed["id"])
    actor = reviewer(org_a, make_member)
    profile = actor.user.memberships.get(organization=org_a).profiles.get()
    profile.permission_codes += ["motorcycle.service_clear", "motorcycle.manage"]
    profile.save(update_fields=["permission_codes"])
    inspection = append_service(
        replacement,
        actor.user,
        {
            "kind": "inspection",
            "performed_at": AT.date(),
            "odometer_km": 5_000,
            "notes": "Current replacement inspection",
        },
    )
    upload = verified_upload(org_a, actor.user)
    decision = decide_review(
        actor,
        item.pk,
        ReviewDecisionRequest(
            "void",
            0,
            "Replacement inspected and found safe",
            [upload.public_id],
            SafetyDispositionRequest(inspection.pk, True),
        ),
    )
    disposition = ReviewSafetyDisposition.objects.get(decision=decision)

    refuse_reverse(("reviews", "0006_motorcycle_change_safety"), "safety dispositions")

    assert ReviewSafetyDisposition.objects.filter(
        pk=disposition.pk, source_event_id=changed["id"], motorcycle=replacement
    ).exists()
