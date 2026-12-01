"""Expand the feed kind without scanning history under an exclusive lock."""

from django.db import migrations, models

KINDS = [
    "assignments",
    "supplies",
    "permits",
    "eligibility",
    "history",
    "map_manifests",
    "notifications",
    "quadrants",
    "sampling_points",
    "ovitraps",
]

ADD = """
DO $$ BEGIN
    SET LOCAL lock_timeout = '2s';
    ALTER TABLE field_sync_courierchange ADD CONSTRAINT courier_change_kind_49
    CHECK (kind IN ('assignments', 'supplies', 'permits', 'eligibility', 'history',
    'map_manifests', 'quadrants', 'sampling_points', 'ovitraps', 'notifications')) NOT VALID;
END $$;
"""
DROP_TEMPORARY = """
DO $$ BEGIN
    SET LOCAL lock_timeout = '2s';
    ALTER TABLE field_sync_courierchange DROP CONSTRAINT courier_change_kind_49;
END $$;
"""
SWAP = """
DO $$ BEGIN
    SET LOCAL lock_timeout = '2s';
    ALTER TABLE field_sync_courierchange DROP CONSTRAINT courier_change_kind_valid;
    ALTER TABLE field_sync_courierchange RENAME CONSTRAINT courier_change_kind_49 TO courier_change_kind_valid;
END $$;
"""
RESTORE = """
DO $$ BEGIN
    SET LOCAL lock_timeout = '2s';
    IF EXISTS (SELECT 1 FROM field_sync_courierchange WHERE kind = 'notifications') THEN
        RAISE EXCEPTION 'Cannot downgrade while immutable notification changes exist';
    END IF;
    ALTER TABLE field_sync_courierchange RENAME CONSTRAINT courier_change_kind_valid TO courier_change_kind_49;
    ALTER TABLE field_sync_courierchange ADD CONSTRAINT courier_change_kind_valid
    CHECK (kind IN ('assignments', 'supplies', 'permits', 'eligibility', 'history',
    'map_manifests', 'quadrants', 'sampling_points', 'ovitraps')) NOT VALID;
END $$;
ALTER TABLE field_sync_courierchange VALIDATE CONSTRAINT courier_change_kind_valid;
"""


class Migration(migrations.Migration):
    atomic = False
    dependencies = [("field_sync", "0007_org_id_unique_targets")]
    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[
                migrations.RunSQL(ADD, DROP_TEMPORARY),
                migrations.RunSQL(
                    "ALTER TABLE field_sync_courierchange VALIDATE CONSTRAINT courier_change_kind_49;",
                    migrations.RunSQL.noop,
                ),
                migrations.RunSQL(SWAP, RESTORE),
            ],
            state_operations=[
                migrations.RemoveConstraint(
                    model_name="courierchange", name="courier_change_kind_valid"
                ),
                migrations.AddConstraint(
                    model_name="courierchange",
                    constraint=models.CheckConstraint(
                        condition=models.Q(kind__in=KINDS), name="courier_change_kind_valid"
                    ),
                ),
            ],
        ),
    ]
