"""Bulk quadrant import (#462 S2): two new insert-only tables; no existing row changes."""

import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

GUARD_SQL = """
CREATE TRIGGER geography_quadrantimport_guard BEFORE UPDATE OR DELETE ON geography_quadrantimport
FOR EACH ROW EXECUTE FUNCTION geography_insert_only_guard();
CREATE FUNCTION geography_quadrantimportapplication_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'quadrant import applications are insert-only';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM geography_quadrantimport i
    WHERE i.id = NEW.quadrant_import_id AND i.organization_id = NEW.organization_id) THEN
    RAISE EXCEPTION 'an import application must belong to its own organization import';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER geography_quadrantimportapplication_guard
BEFORE INSERT OR UPDATE OR DELETE ON geography_quadrantimportapplication
FOR EACH ROW EXECUTE FUNCTION geography_quadrantimportapplication_guard();
"""
GUARD_REVERSE_SQL = """
DROP TRIGGER geography_quadrantimportapplication_guard ON geography_quadrantimportapplication;
DROP FUNCTION geography_quadrantimportapplication_guard();
DROP TRIGGER geography_quadrantimport_guard ON geography_quadrantimport;
"""


class Migration(migrations.Migration):
    dependencies = [
        ("geography", "0010_register_bundled_extract"),
        ("organizations", "0010_organization_call_phones"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="QuadrantImport",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "status",
                    models.CharField(
                        choices=[("validated", "validated"), ("failed", "failed")],
                        max_length=10,
                    ),
                ),
                ("base_revision", models.PositiveIntegerField()),
                ("source_name", models.CharField(max_length=255)),
                ("source_sha256", models.CharField(max_length=64)),
                ("source_size_bytes", models.PositiveIntegerField()),
                ("feature_results", models.JSONField()),
                (
                    "center",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="quadrant_imports",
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
            },
        ),
        migrations.CreateModel(
            name="QuadrantImportApplication",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("quadrant_version_ids", models.JSONField()),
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
                (
                    "quadrant_import",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="application",
                        to="geography.quadrantimport",
                    ),
                ),
            ],
            options={
                "abstract": False,
                "base_manager_name": "objects",
            },
        ),
        migrations.RunSQL(GUARD_SQL, GUARD_REVERSE_SQL),
    ]
