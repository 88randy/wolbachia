"""#411: band migration parent locks fail fast without leaving a partial schema."""

from concurrent.futures import ThreadPoolExecutor

import pytest
from django.db import DatabaseError, connection, connections, transaction
from django.db.migrations.executor import MigrationExecutor
from psycopg import sql

from rules.models import BandVersion
from tests.test_entomology_bands_411 import stored_version


def _migrate_bands_with_watchdog():
    worker = connections["default"]
    try:
        with worker.cursor() as cursor:
            cursor.execute("SET statement_timeout = '3s'")
        MigrationExecutor(worker).migrate([("rules", "0005_bandversion")])
    except DatabaseError as error:
        return error.__cause__.sqlstate
    finally:
        worker.close()
    return None


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("parent", ["accounts_user", "organizations_organization"])
def test_band_migration_parent_locks_fail_fast_and_leave_no_partial_schema(parent, org_a):
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    executor.migrate([("rules", "0004_void_reason_code")])
    try:
        with transaction.atomic(), ThreadPoolExecutor(max_workers=1) as pool:
            with connection.cursor() as cursor:
                cursor.execute(
                    sql.SQL("LOCK TABLE {} IN ROW EXCLUSIVE MODE").format(sql.Identifier(parent))
                )
            sqlstate = pool.submit(_migrate_bands_with_watchdog).result(timeout=10)
        assert sqlstate == "55P03"
        assert "rules_bandversion" not in connection.introspection.table_names()
    finally:
        MigrationExecutor(connection).migrate(latest)
    version = stored_version(org_a)
    MigrationExecutor(connection).migrate(latest)
    assert BandVersion.objects.get(pk=version.pk).protocol == version.protocol
