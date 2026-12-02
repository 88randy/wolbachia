"""Validate existing lifecycle rows outside the metadata transaction."""

from django.db import migrations


class Migration(migrations.Migration):
    atomic = False
    dependencies = [("privacy", "0004_institution_access_audit")]
    operations = [
        migrations.RunSQL(
            "ALTER TABLE privacy_apikeyevent VALIDATE CONSTRAINT privacy_apikeyevent_kind;",
            reverse_sql=migrations.RunSQL.noop,
        ),
        migrations.RunSQL(
            "ALTER TABLE privacy_apikeyevent VALIDATE CONSTRAINT privacy_apikeyevent_context;",
            reverse_sql=migrations.RunSQL.noop,
        ),
    ]
