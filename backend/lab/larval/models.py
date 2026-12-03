"""Append-only larval survey facts; the module flag is a history, never an overwritten column."""

from django.contrib.postgres.fields import ArrayField
from django.db import models

from lab.models import LabFact

COUNT_FIELDS = (
    "houses_inspected",
    "houses_positive",
    "containers_inspected",
    "containers_positive",
    "total_pupae",
    "houses_positive_pupae",
)


class LarvalModuleSetting(LabFact):
    """The latest row per organization wins; no row means disabled with default adoption."""

    enabled = models.BooleanField()
    adopted_metrics = ArrayField(models.CharField(max_length=16), default=list)

    class Meta(LabFact.Meta):
        indexes = [models.Index(fields=["organization", "-created_at", "-id"])]


class LarvalSurvey(LabFact):
    scope_center_lookup = "center_id"
    scope_quadrant_lookup = "quadrant_id"
    code = models.CharField(max_length=50)
    center = models.ForeignKey("organizations.Center", on_delete=models.PROTECT)
    quadrant = models.ForeignKey("geography.Quadrant", on_delete=models.PROTECT)
    surveyed_on = models.DateField()
    species = models.CharField(max_length=32)
    protocol = models.CharField(max_length=64)
    houses_inspected = models.PositiveIntegerField()
    houses_positive = models.PositiveIntegerField()
    containers_inspected = models.PositiveIntegerField()
    containers_positive = models.PositiveIntegerField()
    total_pupae = models.PositiveIntegerField()
    houses_positive_pupae = models.PositiveIntegerField()

    class Meta(LabFact.Meta):
        constraints = [
            *LabFact.Meta.constraints,
            models.UniqueConstraint(fields=["organization", "code"], name="larval_survey_org_code"),
            models.CheckConstraint(
                condition=models.Q(houses_positive__lte=models.F("houses_inspected"))
                & models.Q(containers_positive__lte=models.F("containers_inspected"))
                & models.Q(houses_positive_pupae__lte=models.F("houses_inspected"))
                & models.Q(houses_positive_pupae__lte=models.F("total_pupae")),
                name="larval_survey_possible_counts",
            ),
        ]
        indexes = [models.Index(fields=["organization", "-surveyed_on", "id"])]


class LarvalSurveyVoid(LabFact):
    survey = models.OneToOneField(LarvalSurvey, on_delete=models.PROTECT, related_name="void")
    reason = models.TextField()
