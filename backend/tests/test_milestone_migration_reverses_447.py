"""#447: rejected downgrades retain release planning and bound audit table locks."""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from django.db import DatabaseError, connection, connections, transaction
from django.db.migrations.exceptions import IrreversibleError
from django.db.migrations.executor import MigrationExecutor
from psycopg import sql

from releases.planning import schedule_release
from tests.releases_support import release_setup

pytestmark = pytest.mark.django_db(transaction=True)


@pytest.fixture
def release_context(request, org_a, make_member, monkeypatch, settings, tmp_path):
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    try:
        if request.param:
            executor.migrate([("geography", "0006_org_id_unique_targets")])
        else:
            # The preflight (geography 0007) must be the first step of the rejected plan: a
            # later independent leaf such as larval surveys would otherwise be reversed first.
            executor.migrate([("lab", "0021_immutable_guard_names")])
        yield release_setup(org_a, make_member, monkeypatch, settings, tmp_path)
    finally:
        MigrationExecutor(connection).migrate(latest)


@pytest.mark.parametrize(
    ("release_context", "target"),
    [
        (True, ("scheduling", "0004_remove_task_action")),
        (True, ("releases", "0007_readable_codes")),
        (False, ("scheduling", "0004_remove_task_action")),
    ],
    indirect=["release_context"],
    ids=["release-point-columns", "release-point-trigger", "integrity-preflight"],
)
def test_rejected_release_point_downgrade_keeps_valid_release_planning(release_context, target):
    executor = MigrationExecutor(connection)
    applied = set(executor.recorder.applied_migrations())
    context = release_context
    with pytest.raises((DatabaseError, IrreversibleError)):
        executor.migrate([target])

    planned = schedule_release(
        context.actor,
        context.permit.pk,
        {
            "release_point_id": context.release_point.pk,
            "courier_id": context.phone.user.pk,
            "due_date": context.task["due_date"] + timedelta(days=1),
            "expected_revision": 1,
        },
    )
    assert planned["release_point_id"] == context.release_point.pk
    assert set(executor.recorder.applied_migrations()) == applied


def reverse_with_watchdog(target):
    worker = connections["default"]
    try:
        with worker.cursor() as cursor:
            cursor.execute("SET statement_timeout = '3s'")
        MigrationExecutor(worker).migrate([target])
    except DatabaseError as error:
        return error.__cause__.sqlstate
    finally:
        worker.close()
    return None


@pytest.mark.parametrize(
    ("target", "table"),
    [
        (("reviews", "0006_motorcycle_change_safety"), "reviews_shiftobservationreply"),
        (
            ("notifications", "0006_field_notification_cutoff"),
            "notifications_operationnotification",
        ),
    ],
    ids=["shift-observation-replies", "operation-notifications"],
)
def test_audit_downgrade_lock_timeout_precedes_statement_watchdog(target, table):
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    applied = set(executor.recorder.applied_migrations())
    try:
        with transaction.atomic(), ThreadPoolExecutor(max_workers=1) as pool:
            with connection.cursor() as cursor:
                cursor.execute(
                    sql.SQL("LOCK TABLE {} IN ACCESS SHARE MODE").format(sql.Identifier(table))
                )
            sqlstate = pool.submit(reverse_with_watchdog, target).result(timeout=10)

        assert sqlstate == "55P03"
        assert set(executor.recorder.applied_migrations()) == applied
        assert table in connection.introspection.table_names()
    finally:
        MigrationExecutor(connection).migrate(latest)
