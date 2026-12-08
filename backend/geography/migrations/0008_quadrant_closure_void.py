"""Reopening a closed quadrant is a voided closure; one epoch may be closed more than once (#431).

The closure table has one row per closed quadrant, so the unique-to-plain index swap is metadata
sized; the lock timeout makes it fail fast instead of queueing behind a long transaction.
No historical row is rewritten. Reverse is only possible while no epoch has two closures.
"""

import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

GUARD_SQL = """
CREATE FUNCTION geography_closure_void_identity_guard() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM geography_quadrantclosure c
    WHERE c.id = NEW.closure_id AND c.organization_id = NEW.organization_id) THEN
    RAISE EXCEPTION 'closure void must belong to its own organization closure';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER geography_quadrantclosurevoid_identity BEFORE INSERT ON geography_quadrantclosurevoid FOR EACH ROW EXECUTE FUNCTION geography_closure_void_identity_guard();
CREATE TRIGGER geography_quadrantclosurevoid_guard BEFORE UPDATE OR DELETE ON geography_quadrantclosurevoid FOR EACH ROW EXECUTE FUNCTION geography_insert_only_guard();
"""
GUARD_REVERSE_SQL = """
DROP TRIGGER geography_quadrantclosurevoid_guard ON geography_quadrantclosurevoid;
DROP TRIGGER geography_quadrantclosurevoid_identity ON geography_quadrantclosurevoid;
DROP FUNCTION geography_closure_void_identity_guard();
"""


class Migration(migrations.Migration):
    dependencies = [
        ("geography", "0007_release_point_version_integrity"),
        ("organizations", "0010_organization_call_phones"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.RunSQL("SET LOCAL lock_timeout = '2s'", migrations.RunSQL.noop),
        migrations.AlterField(
            model_name="quadrantclosure",
            name="quadrant_version",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="closures",
                to="geography.quadrantversion",
            ),
        ),
        migrations.CreateModel(
            name="QuadrantClosureVoid",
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
                ("reason", models.TextField()),
                (
                    "closure",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="void",
                        to="geography.quadrantclosure",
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
                "constraints": [
                    models.CheckConstraint(
                        condition=models.Q(("created_by__isnull", False)),
                        name="geography_quadrantclosurevoid_author",
                    )
                ],
            },
        ),
        migrations.RunSQL(GUARD_SQL, GUARD_REVERSE_SQL),
    ]
