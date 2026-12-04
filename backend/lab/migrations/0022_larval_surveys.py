"""Larval surveys (#119): new tables only, insert-only guards and same-organization linkage."""

import uuid

import django.contrib.postgres.fields
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

FORWARD_SQL = """
ALTER TABLE lab_larvalsurvey ADD CONSTRAINT larval_survey_quadrant_org_fk
  FOREIGN KEY(organization_id,quadrant_id) REFERENCES geography_quadrant(organization_id,id)
  DEFERRABLE INITIALLY DEFERRED;
CREATE FUNCTION larval_survey_center_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM geography_quadrant q WHERE q.id=NEW.quadrant_id
      AND q.organization_id=NEW.organization_id AND q.center_id=NEW.center_id) THEN
    RAISE EXCEPTION 'Larval survey center must be its quadrant center' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER larval_survey_center_guard BEFORE INSERT ON lab_larvalsurvey
  FOR EACH ROW EXECUTE FUNCTION larval_survey_center_guard();
CREATE TRIGGER lab_larvalsurvey_guard BEFORE UPDATE OR DELETE ON lab_larvalsurvey
  FOR EACH ROW EXECUTE FUNCTION lab_insert_only_guard();
CREATE TRIGGER lab_larvalsurveyvoid_guard BEFORE UPDATE OR DELETE ON lab_larvalsurveyvoid
  FOR EACH ROW EXECUTE FUNCTION lab_insert_only_guard();
CREATE TRIGGER lab_larvalmodulesetting_guard BEFORE UPDATE OR DELETE ON lab_larvalmodulesetting
  FOR EACH ROW EXECUTE FUNCTION lab_insert_only_guard();
"""

REVERSE_SQL = """
DROP TRIGGER lab_larvalmodulesetting_guard ON lab_larvalmodulesetting;
DROP TRIGGER lab_larvalsurveyvoid_guard ON lab_larvalsurveyvoid;
DROP TRIGGER lab_larvalsurvey_guard ON lab_larvalsurvey;
DROP TRIGGER larval_survey_center_guard ON lab_larvalsurvey;
DROP FUNCTION larval_survey_center_guard();
ALTER TABLE lab_larvalsurvey DROP CONSTRAINT larval_survey_quadrant_org_fk;
"""


class Migration(migrations.Migration):
    dependencies = [
        ("geography", "0007_release_point_version_integrity"),
        ("lab", "0021_immutable_guard_names"),
        ("organizations", "0010_organization_call_phones"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="LarvalSurvey",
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
                ("surveyed_on", models.DateField()),
                ("species", models.CharField(max_length=32)),
                ("protocol", models.CharField(max_length=64)),
                ("houses_inspected", models.PositiveIntegerField()),
                ("houses_positive", models.PositiveIntegerField()),
                ("containers_inspected", models.PositiveIntegerField()),
                ("containers_positive", models.PositiveIntegerField()),
                ("total_pupae", models.PositiveIntegerField()),
                ("houses_positive_pupae", models.PositiveIntegerField()),
                (
                    "center",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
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
                (
                    "quadrant",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        to="geography.quadrant",
                    ),
                ),
            ],
            options={
                "abstract": False,
                "base_manager_name": "objects",
            },
        ),
        migrations.CreateModel(
            name="LarvalSurveyVoid",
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
                    "survey",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="void",
                        to="lab.larvalsurvey",
                    ),
                ),
            ],
            options={
                "abstract": False,
                "base_manager_name": "objects",
            },
        ),
        migrations.CreateModel(
            name="LarvalModuleSetting",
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
                ("enabled", models.BooleanField()),
                (
                    "adopted_metrics",
                    django.contrib.postgres.fields.ArrayField(
                        base_field=models.CharField(max_length=16),
                        default=list,
                        size=None,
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
                        fields=["organization", "-created_at", "-id"],
                        name="lab_larvalm_organiz_b808c4_idx",
                    )
                ],
                "constraints": [
                    models.CheckConstraint(
                        condition=models.Q(("created_by__isnull", False)),
                        name="lab_larvalmodulesetting_author",
                    )
                ],
            },
        ),
        migrations.AddIndex(
            model_name="larvalsurvey",
            index=models.Index(
                fields=["organization", "-surveyed_on", "id"],
                name="lab_larvals_organiz_67ef46_idx",
            ),
        ),
        migrations.AddConstraint(
            model_name="larvalsurvey",
            constraint=models.CheckConstraint(
                condition=models.Q(("created_by__isnull", False)),
                name="lab_larvalsurvey_author",
            ),
        ),
        migrations.AddConstraint(
            model_name="larvalsurvey",
            constraint=models.UniqueConstraint(
                fields=("organization", "code"), name="larval_survey_org_code"
            ),
        ),
        migrations.AddConstraint(
            model_name="larvalsurvey",
            constraint=models.CheckConstraint(
                condition=models.Q(
                    ("houses_positive__lte", models.F("houses_inspected")),
                    ("containers_positive__lte", models.F("containers_inspected")),
                    ("houses_positive_pupae__lte", models.F("houses_inspected")),
                    ("houses_positive_pupae__lte", models.F("total_pupae")),
                ),
                name="larval_survey_possible_counts",
            ),
        ),
        migrations.AddConstraint(
            model_name="larvalsurveyvoid",
            constraint=models.CheckConstraint(
                condition=models.Q(("created_by__isnull", False)),
                name="lab_larvalsurveyvoid_author",
            ),
        ),
        migrations.RunSQL(FORWARD_SQL, REVERSE_SQL),
    ]
