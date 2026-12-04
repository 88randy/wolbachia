"""Add early-capture reasons (#391) without overwriting administrator configuration."""

from django.apps.registry import Apps
from django.db import migrations, transaction
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.models import F

# Frozen copy of catalogs.seeds at #391: migrations never import live seed code.
ITEMS = (
    ("damaged", "Dañada", "Damaged", 10, False),
    ("not_found", "No encontrada", "Not found", 20, False),
    ("flooded", "Inundada", "Flooded", 30, False),
    ("other", "Otro (especificar)", "Other (specify)", 0, True),
)


def seed_early_capture_reasons(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    Organization = apps.get_model("organizations", "Organization")
    Catalog = apps.get_model("catalogs", "Catalog")
    CatalogItem = apps.get_model("catalogs", "CatalogItem")
    alias = schema_editor.connection.alias
    organization_ids = Organization.objects.using(alias).order_by("pk").values_list("pk", flat=True)
    for organization_id in organization_ids.iterator():
        # Match request/seed lock order, releasing each organization's locks before the next.
        with transaction.atomic(using=alias):
            Organization.objects.using(alias).select_for_update(no_key=True).get(pk=organization_id)
            catalog, _ = Catalog.objects.using(alias).get_or_create(
                organization_id=organization_id,
                slug="early-capture-reason",
                defaults={
                    "label_es": "Motivo de captura anticipada",
                    "label_en": "Early capture reason",
                    "is_open": True,
                },
            )
            Catalog.objects.using(alias).select_for_update().get(pk=catalog.pk)
            added = 0
            for code, label_es, label_en, sort, is_other in ITEMS:
                _, is_created = CatalogItem.objects.using(alias).get_or_create(
                    catalog_id=catalog.pk,
                    code=code,
                    defaults={
                        "organization_id": organization_id,
                        "label_es": label_es,
                        "label_en": label_en,
                        "sort": sort,
                        "is_other": is_other,
                    },
                )
                added += int(is_created)
            if added:
                Catalog.objects.using(alias).filter(pk=catalog.pk).update(
                    revision=F("revision") + added
                )


class Migration(migrations.Migration):
    atomic = False

    dependencies = [("catalogs", "0007_motorcycle_change_reason_catalog")]
    # Retain choices on reversal: existing events may already refer to their codes.
    operations = [
        migrations.RunPython(seed_early_capture_reasons, migrations.RunPython.noop),
    ]
