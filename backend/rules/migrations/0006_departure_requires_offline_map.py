"""Owner decision 2026-12-08 (#461): departure requires the verified offline map.

Existing organizations whose value in force is not 1 get a new version 1 effective now (author
null, migration reason). Insert-only: the reverse adds nothing and removes nothing.
"""

from datetime import datetime
from zoneinfo import ZoneInfo

from django.apps.registry import Apps
from django.db import migrations
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.utils import timezone

KEY = "departure_requires_offline_map"
REASON = "migration: departure requires the offline map (#461)"


def require_offline_map(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    RuleParameter = apps.get_model("rules", "RuleParameter")
    RuleParameterVersion = apps.get_model("rules", "RuleParameterVersion")
    now: datetime = timezone.now()
    for parameter in RuleParameter.objects.filter(key=KEY).select_related("organization"):
        current = (
            RuleParameterVersion.objects.filter(
                parameter=parameter, voided_at__isnull=True, effective_from__lte=now
            )
            .order_by("-effective_from", "-created_at")
            .first()
        )
        if current is not None and current.value == 1:
            continue
        RuleParameterVersion.objects.create(
            organization_id=parameter.organization_id,
            parameter=parameter,
            value=1,
            effective_from=now,
            effective_date=now.astimezone(ZoneInfo(parameter.organization.timezone)).date(),
            reason=REASON,
        )


class Migration(migrations.Migration):
    dependencies = [("rules", "0005_bandversion")]

    operations = [migrations.RunPython(require_offline_map, migrations.RunPython.noop)]
