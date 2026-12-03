"""Short human codes (`P-0001`, `SD-0001`) on every piece and supply discrepancy.

Same pattern as `ovitraps` 0006: the insert-only guard trigger of each table is disabled only
around the backfill, inside the migration transaction, and only `code` is written. Rows are
numbered per organization by creation time in one set-based UPDATE (no per-row loop). Reverse
drops the columns; the counters stay harmlessly, so a code is never reused.
"""

from django.apps.registry import Apps
from django.db import migrations, models
from django.db.backends.base.schema import BaseDatabaseSchemaEditor

from organizations.code_backfill import BackfillTarget, backfill_codes
from organizations.codes import CodeKind

# Frozen copies: a migration must not change when the live constants do.
PIECE_CODE = CodeKind("piece", "P")
SUPPLY_DISCREPANCY_CODE = CodeKind("supply_discrepancy", "SD")


def backfill(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    backfill_codes(
        schema_editor, BackfillTarget("inventory_piece", "inventory_piece_guard", PIECE_CODE)
    )
    backfill_codes(
        schema_editor,
        BackfillTarget(
            "inventory_supplydiscrepancy",
            "inventory_supplydiscrepancy_guard",
            SUPPLY_DISCREPANCY_CODE,
        ),
    )


class Migration(migrations.Migration):
    dependencies = [
        ("organizations", "0008_readable_codes"),
        ("inventory", "0016_allocation_followup_guards"),
    ]
    operations = [
        migrations.AddField(
            model_name="piece",
            name="code",
            field=models.CharField(default="", editable=False, max_length=50),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="supplydiscrepancy",
            name="code",
            field=models.CharField(default="", editable=False, max_length=50),
            preserve_default=False,
        ),
        migrations.RunPython(backfill, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="piece",
            constraint=models.UniqueConstraint(fields=("organization", "code"), name="piece_code"),
        ),
        migrations.AddConstraint(
            model_name="supplydiscrepancy",
            constraint=models.UniqueConstraint(
                fields=("organization", "code"), name="supply_discrepancy_code"
            ),
        ),
    ]
