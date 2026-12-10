"""#462 S3: same-organization duplicate guard for every national ID type, built concurrently."""

from django.db import migrations, models

CREATE_SQL = """
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS personnel_unique_org_national_id
ON accounts_personnel (organization_id, national_id_type_id, national_id_fingerprint)
WHERE NOT (national_id_fingerprint = '')
"""

DROP_SQL = "DROP INDEX CONCURRENTLY IF EXISTS personnel_unique_org_national_id"


class Migration(migrations.Migration):
    atomic = False
    dependencies = [("accounts", "0013_personnel_national_id_backfill")]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[migrations.RunSQL(CREATE_SQL, DROP_SQL)],
            state_operations=[
                migrations.AddConstraint(
                    model_name="personnel",
                    constraint=models.UniqueConstraint(
                        condition=models.Q(("national_id_fingerprint", ""), _negated=True),
                        fields=("organization", "national_id_type", "national_id_fingerprint"),
                        name="personnel_unique_org_national_id",
                    ),
                )
            ],
        )
    ]
