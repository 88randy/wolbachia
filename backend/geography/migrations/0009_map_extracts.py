"""Offline map extract registry (#461): new tables only, guarded insert-only (void columns once)."""

import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

GUARD_SQL = """
CREATE TRIGGER geography_mapextract_guard BEFORE UPDATE OR DELETE ON geography_mapextract
FOR EACH ROW EXECUTE FUNCTION geography_insert_only_guard();
CREATE FUNCTION geography_mapextractversion_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (SELECT 1 FROM geography_mapextract e
      WHERE e.id = NEW.extract_id AND e.organization_id = NEW.organization_id) THEN
      RAISE EXCEPTION 'map extract version must belong to its own organization extract';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'map extract versions are never deleted';
  END IF;
  IF OLD.voided_at IS NOT NULL
     OR (to_jsonb(NEW) - 'voided_at' - 'voided_by_id' - 'void_reason' - 'void_reason_code')
        IS DISTINCT FROM
        (to_jsonb(OLD) - 'voided_at' - 'voided_by_id' - 'void_reason' - 'void_reason_code') THEN
    RAISE EXCEPTION 'map extract versions are insert-only (only void them)';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER geography_mapextractversion_guard
BEFORE INSERT OR UPDATE OR DELETE ON geography_mapextractversion
FOR EACH ROW EXECUTE FUNCTION geography_mapextractversion_guard();
"""
GUARD_REVERSE_SQL = """
DROP TRIGGER geography_mapextractversion_guard ON geography_mapextractversion;
DROP FUNCTION geography_mapextractversion_guard();
DROP TRIGGER geography_mapextract_guard ON geography_mapextract;
"""


class Migration(migrations.Migration):
    dependencies = [
        ("geography", "0008_quadrant_closure_void"),
        ("organizations", "0010_organization_call_phones"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="MapExtract",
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
                ("code", models.CharField(max_length=50)),
                ("name", models.CharField(max_length=200)),
                ("licence", models.CharField(blank=True, max_length=200)),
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
            name="MapExtractVersion",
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
                ("voided_at", models.DateTimeField(blank=True, null=True)),
                ("void_reason", models.TextField(blank=True, default="")),
                (
                    "void_reason_code",
                    models.CharField(blank=True, default="", max_length=64),
                ),
                ("version", models.PositiveIntegerField()),
                ("sha256", models.CharField(max_length=64)),
                ("size_bytes", models.PositiveBigIntegerField()),
                ("bounds", models.JSONField()),
                ("min_zoom", models.PositiveSmallIntegerField()),
                ("max_zoom", models.PositiveSmallIntegerField()),
                ("storage_key", models.CharField(max_length=255)),
                ("published_at", models.DateTimeField()),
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
                    "extract",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="versions",
                        to="geography.mapextract",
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
                    "voided_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="+",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "abstract": False,
                "base_manager_name": "objects",
            },
        ),
        migrations.AddConstraint(
            model_name="mapextract",
            constraint=models.UniqueConstraint(
                fields=("organization", "code"), name="geography_mapextract_org_code"
            ),
        ),
        migrations.AddConstraint(
            model_name="mapextractversion",
            constraint=models.CheckConstraint(
                condition=models.Q(
                    models.Q(
                        ("void_reason", ""),
                        ("void_reason_code", ""),
                        ("voided_at__isnull", True),
                        ("voided_by__isnull", True),
                    ),
                    models.Q(
                        ("voided_at__isnull", False),
                        ("voided_by__isnull", False),
                        models.Q(("void_reason_code", ""), _negated=True),
                        models.Q(
                            models.Q(("void_reason", ""), _negated=True),
                            models.Q(("void_reason_code", "other"), _negated=True),
                            _connector="OR",
                        ),
                    ),
                    _connector="OR",
                ),
                name="geography_mapextractversion_void_fields_consistent",
            ),
        ),
        migrations.AddConstraint(
            model_name="mapextractversion",
            constraint=models.UniqueConstraint(
                fields=("extract", "version"),
                name="geography_mapextract_version_unique",
            ),
        ),
        migrations.RunSQL(GUARD_SQL, GUARD_REVERSE_SQL),
    ]
