"""Admit the `remove` task action (quadrant close) by widening the action check constraint."""

from django.apps.registry import Apps
from django.db import migrations, models
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.exceptions import IrreversibleError

# One DO block is one statement: atomic and lock-bounded, and it never issues BEGIN/COMMIT.
# Widening cannot reject existing rows, so NOT VALID is only a lock-time optimization;
# the VALIDATE statement that follows takes no write-blocking lock.
EXPAND_SQL = """
DO $$ BEGIN
  SET LOCAL lock_timeout = '2s';
  ALTER TABLE scheduling_scheduledtask DROP CONSTRAINT scheduling_task_action;
  ALTER TABLE scheduling_scheduledtask ADD CONSTRAINT scheduling_task_action
    CHECK (action IN ('place','check','release','remove')) NOT VALID;
END $$;
"""
VALIDATE_SQL = "ALTER TABLE scheduling_scheduledtask VALIDATE CONSTRAINT scheduling_task_action;"
REVERSE_SQL = """
DO $$ BEGIN
  SET LOCAL lock_timeout = '2s';
  ALTER TABLE scheduling_scheduledtask DROP CONSTRAINT scheduling_task_action;
  ALTER TABLE scheduling_scheduledtask ADD CONSTRAINT scheduling_task_action
    CHECK (action IN ('place','check','release')) NOT VALID;
END $$;
"""


def protect_reverse(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    if apps.get_model("scheduling", "ScheduledTask").objects.filter(action="remove").exists():
        raise IrreversibleError("Retain immutable remove tasks.")


class Migration(migrations.Migration):
    atomic = False
    dependencies = [("scheduling", "0003_release_task_action")]
    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[
                migrations.RunSQL(EXPAND_SQL, REVERSE_SQL),
                migrations.RunSQL(VALIDATE_SQL, migrations.RunSQL.noop),
            ],
            state_operations=[
                migrations.RemoveConstraint(
                    model_name="scheduledtask", name="scheduling_task_action"
                ),
                migrations.AlterField(
                    model_name="scheduledtask",
                    name="action",
                    field=models.CharField(
                        choices=[
                            ("place", "place"),
                            ("check", "check"),
                            ("release", "release"),
                            ("remove", "remove"),
                        ],
                        max_length=7,
                    ),
                ),
                migrations.AddConstraint(
                    model_name="scheduledtask",
                    constraint=models.CheckConstraint(
                        condition=models.Q(("action__in", ["place", "check", "release", "remove"])),
                        name="scheduling_task_action",
                    ),
                ),
            ],
        ),
        # Listed last so a reverse run checks for remove tasks before narrowing the constraint.
        migrations.RunPython(migrations.RunPython.noop, protect_reverse),
    ]
