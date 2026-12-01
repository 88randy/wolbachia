"""Widen the retained outcome without rewriting or discarding delivery history."""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("notifications", "0004_fieldnotificationgeneration_notificationcontext_and_more"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[
                migrations.RunSQL(
                    "SET LOCAL lock_timeout = '2s'; "
                    "ALTER TABLE notifications_emaildeliveryattempt "
                    "ALTER COLUMN status TYPE varchar(16);",
                    "SET LOCAL lock_timeout = '2s'; "
                    "ALTER TABLE notifications_emaildeliveryattempt "
                    "ALTER COLUMN status TYPE varchar(8);",
                ),
            ],
            state_operations=[
                migrations.AlterField(
                    model_name="emaildeliveryattempt",
                    name="status",
                    field=models.CharField(
                        max_length=16,
                        choices=[
                            ("sent", "Sent"),
                            ("failed", "Failed"),
                            ("skipped", "Skipped"),
                            ("failed_final", "Failed final"),
                        ],
                    ),
                ),
            ],
        ),
    ]
