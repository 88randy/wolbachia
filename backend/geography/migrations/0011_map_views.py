"""Map extracts per center and insert-only map views (#462 S1): one nullable column, one new table.

`center_id` is added nullable to the tiny `geography_mapextract` (no rewrite; existing rows stay
organization-wide). Both center columns get a composite same-organization FK (backend/README.md):
`NOT VALID` then `VALIDATE` is instant because no row has a center yet. MATCH SIMPLE skips NULL.
"""

import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

SAME_ORG_SQL = """
DO $$ BEGIN
SET LOCAL lock_timeout = '2s';
ALTER TABLE geography_mapextract ADD CONSTRAINT geography_mapextract_center_same_org
  FOREIGN KEY (organization_id, center_id) REFERENCES organizations_center (organization_id, id)
  DEFERRABLE INITIALLY DEFERRED NOT VALID;
ALTER TABLE geography_mapextract VALIDATE CONSTRAINT geography_mapextract_center_same_org;
ALTER TABLE geography_mapviewversion ADD CONSTRAINT geography_mapviewversion_center_same_org
  FOREIGN KEY (organization_id, center_id) REFERENCES organizations_center (organization_id, id)
  DEFERRABLE INITIALLY DEFERRED NOT VALID;
ALTER TABLE geography_mapviewversion VALIDATE CONSTRAINT geography_mapviewversion_center_same_org;
END $$;
"""
SAME_ORG_REVERSE_SQL = """
ALTER TABLE geography_mapviewversion DROP CONSTRAINT geography_mapviewversion_center_same_org;
ALTER TABLE geography_mapextract DROP CONSTRAINT geography_mapextract_center_same_org;
"""
GUARD_SQL = """
CREATE TRIGGER geography_mapviewversion_guard BEFORE UPDATE OR DELETE ON geography_mapviewversion
FOR EACH ROW EXECUTE FUNCTION geography_insert_only_guard();
"""
GUARD_REVERSE_SQL = "DROP TRIGGER geography_mapviewversion_guard ON geography_mapviewversion;"


class Migration(migrations.Migration):
    dependencies = [
        ("geography", "0010_register_bundled_extract"),
        ("organizations", "0010_organization_call_phones"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # The FK of AddField locks geography_mapextract and organizations_center briefly (tiny
        # tables, all-NULL column): fail fast instead of queuing behind a long transaction.
        migrations.RunSQL("SET LOCAL lock_timeout = '2s';", migrations.RunSQL.noop),
        migrations.AddField(
            model_name="mapextract",
            name="center",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="map_extracts",
                to="organizations.center",
            ),
        ),
        migrations.CreateModel(
            name="MapViewVersion",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("longitude", models.FloatField()),
                ("latitude", models.FloatField()),
                ("zoom", models.FloatField()),
                ("bounds", models.JSONField(blank=True, null=True)),
                (
                    "center",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="map_views",
                        to="organizations.center",
                    ),
                ),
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
            options={
                "abstract": False,
                "base_manager_name": "objects",
                "indexes": [
                    models.Index(
                        fields=["organization", "center", "-created_at"],
                        name="geography_m_organiz_335832_idx",
                    )
                ],
                "constraints": [
                    models.CheckConstraint(
                        condition=models.Q(
                            ("longitude__gte", -180),
                            ("longitude__lte", 180),
                            ("latitude__gte", -90),
                            ("latitude__lte", 90),
                            ("zoom__gte", 0),
                            ("zoom__lte", 22),
                        ),
                        name="geography_mapviewversion_ranges",
                    )
                ],
            },
        ),
        migrations.RunSQL(SAME_ORG_SQL, SAME_ORG_REVERSE_SQL),
        migrations.RunSQL(GUARD_SQL, GUARD_REVERSE_SQL),
    ]
