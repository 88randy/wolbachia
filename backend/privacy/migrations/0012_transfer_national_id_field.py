"""#462 S3: a transfer grant names `national_id`; `rfc` stays valid as its Mexican alias.

The new check is a superset of the old one, so existing rows already satisfy it. The swap holds
ACCESS EXCLUSIVE on a small table for a moment; the lock timeout makes it fail fast.
"""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("privacy", "0011_copy_portal_settings_into_revision_1")]

    operations = [
        migrations.RunSQL(
            "DO $$ BEGIN SET LOCAL lock_timeout = '2s'; END $$;", migrations.RunSQL.noop
        ),
        migrations.RemoveConstraint(
            model_name="datatransferauthorization",
            name="privacy_transfer_supported_fields",
        ),
        migrations.AddConstraint(
            model_name="datatransferauthorization",
            constraint=models.CheckConstraint(
                condition=models.Q(
                    ("purpose", "uieb_shipment"),
                    models.Q(
                        ("fields", ["rfc"]),
                        ("fields", ["national_id"]),
                        _connector="OR",
                    ),
                ),
                name="privacy_transfer_supported_fields",
            ),
        ),
    ]
