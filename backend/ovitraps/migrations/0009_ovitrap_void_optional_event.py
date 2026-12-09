"""A supervisor voids a reading from the web: that void has no phone event (#431).

DROP NOT NULL is a catalog-only change; the lock timeout makes it fail fast. Reverse needs every
row to have an event again.
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("field_sync", "0008_notification_changes"),
        ("ovitraps", "0008_bag_labels"),
    ]

    operations = [
        migrations.RunSQL("SET LOCAL lock_timeout = '2s'", migrations.RunSQL.noop),
        migrations.AlterField(
            model_name="ovitrapvoid",
            name="event",
            field=models.OneToOneField(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="+",
                to="field_sync.fieldevent",
            ),
        ),
    ]
