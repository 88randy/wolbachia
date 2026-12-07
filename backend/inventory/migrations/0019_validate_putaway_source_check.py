"""Validate the exact-source CHECK added NOT VALID in 0018 (SHARE UPDATE EXCLUSIVE only)."""

from django.db import migrations


class Migration(migrations.Migration):
    atomic = False

    dependencies = [("inventory", "0018_putaway_and_location_counts")]
    operations = [
        migrations.RunSQL(
            "ALTER TABLE inventory_stockoperation VALIDATE CONSTRAINT stock_exact_source_branch",
            migrations.RunSQL.noop,
        )
    ]
