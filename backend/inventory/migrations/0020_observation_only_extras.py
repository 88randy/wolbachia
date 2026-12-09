"""An unidentified extra is an observation: a resolution no longer needs an outcome for it (#454).

Replaces only the body of the deferred completion function from 0004 (CREATE OR REPLACE touches
the function, never a table, so it takes no table lock). Reverse restores the 0004 text.
"""

from importlib import import_module

from django.db import migrations

ORIGINAL = import_module("inventory.migrations.0004_signed_custody_guards").COMPLETE
START = ORIGINAL.index("CREATE FUNCTION inventory_custody_complete()")
END = ORIGINAL.index("END; $$ LANGUAGE plpgsql;", START) + len("END; $$ LANGUAGE plpgsql;")
OLD_FUNCTION = ORIGINAL[START:END]
GUARD = "WHERE l.discrepancy_id=r.discrepancy_id\n            AND l.quantity<>"
if GUARD not in OLD_FUNCTION:
    raise RuntimeError("0004 completion guard text changed; update 0020.")
NEW_FUNCTION = OLD_FUNCTION.replace(
    GUARD,
    "WHERE l.discrepancy_id=r.discrepancy_id AND l.kind<>'unidentified_extra'\n            AND l.quantity<>",
    1,
).replace("CREATE FUNCTION", "CREATE OR REPLACE FUNCTION", 1)


class Migration(migrations.Migration):
    dependencies = [("inventory", "0019_validate_putaway_source_check")]
    operations = [
        migrations.RunSQL(
            NEW_FUNCTION + ";",
            OLD_FUNCTION.replace("CREATE FUNCTION", "CREATE OR REPLACE FUNCTION", 1) + ";",
        )
    ]
