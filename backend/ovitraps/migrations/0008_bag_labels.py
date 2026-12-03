"""Pool of pre-registered bag labels (`B-0001`) and the nullable link from a bag to its label.

Safe-migration notes (assumed `lock_timeout` 2s, the default of the skill):
- `bag.label_id` is added nullable without a default (catalog-only change); every existing row
  stays NULL, so the FK, its index and the unique constraint only ever see NULLs. Each statement
  takes a short lock on `ovitraps_bag` (small table) and fails fast after 2s instead of queueing.
- The same-organization composite FK is added `NOT VALID` and validated in the same migration; it
  is cheap because no row has a label yet (rule: backend/README.md, same organization at the DB).
- `BagLabel` is a new table, with the same insert-only trigger as the other ovitrap records.
Reverse drops the constraint, the guard, the column and the table.
"""

import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

SAME_ORG_SQL = (
    "ALTER TABLE ovitraps_bag ADD CONSTRAINT ovitraps_bag_label_same_org "
    "FOREIGN KEY (organization_id, label_id) REFERENCES ovitraps_baglabel (organization_id, id) "
    "DEFERRABLE INITIALLY DEFERRED NOT VALID;"
    "ALTER TABLE ovitraps_bag VALIDATE CONSTRAINT ovitraps_bag_label_same_org"
)
SAME_ORG_REVERSE_SQL = "ALTER TABLE ovitraps_bag DROP CONSTRAINT ovitraps_bag_label_same_org"
GUARD_SQL = (
    "CREATE TRIGGER ovitraps_baglabel_guard BEFORE UPDATE OR DELETE ON ovitraps_baglabel "
    "FOR EACH ROW EXECUTE FUNCTION ovitrap_insert_only_guard()"
)
GUARD_REVERSE_SQL = "DROP TRIGGER ovitraps_baglabel_guard ON ovitraps_baglabel"


class Migration(migrations.Migration):
    dependencies = [
        ("organizations", "0009_org_id_unique_targets"),
        ("ovitraps", "0007_org_id_unique_targets"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="BagLabel",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("code", models.CharField(editable=False, max_length=50)),
                (
                    "created_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="+",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="+",
                        to="organizations.organization",
                    ),
                ),
            ],
            options={"abstract": False, "base_manager_name": "objects"},
        ),
        migrations.AddConstraint(
            model_name="baglabel",
            constraint=models.UniqueConstraint(
                fields=("organization", "id"), name="ovitraps_baglabel_org_id_uniq"
            ),
        ),
        migrations.AddConstraint(
            model_name="baglabel",
            constraint=models.UniqueConstraint(
                fields=("organization", "code"), name="ovitraps_baglabel_code"
            ),
        ),
        migrations.RunSQL(GUARD_SQL, GUARD_REVERSE_SQL),
        migrations.RunSQL("SET LOCAL lock_timeout = '2s'", migrations.RunSQL.noop),
        migrations.AddField(
            model_name="bag",
            name="label",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="+",
                to="ovitraps.baglabel",
            ),
        ),
        migrations.AddConstraint(
            model_name="bag",
            constraint=models.UniqueConstraint(fields=("label",), name="ovitrap_bag_label_uniq"),
        ),
        migrations.RunSQL(SAME_ORG_SQL, SAME_ORG_REVERSE_SQL),
    ]
