"""#462 S3: platform catalog of national ID types, seeded with today's RFC rule as MX-RFC."""

from django.apps.registry import Apps
from django.db import migrations, models
from django.db.backends.base.schema import BaseDatabaseSchemaEditor

# Frozen copy of accounts.national_ids.BUILTIN_TYPES["MX-RFC"]; a migration never imports app code.
MX_RFC = {
    "code": "MX-RFC",
    "country": "MX",
    "pattern": "[A-Z&Ñ]{3,4}[0-9]{6}[A-Z0-9]{3}",
    "normalization": "nfkc_upper_strip",
    "label_key": "users.nationalId.mxRfc",
}


def seed(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    model = apps.get_model("accounts", "NationalIdType")
    model.objects.using(schema_editor.connection.alias).get_or_create(
        code=MX_RFC["code"], defaults=MX_RFC
    )


class Migration(migrations.Migration):
    dependencies = [("accounts", "0010_accesslog_portal_receipts")]

    operations = [
        migrations.CreateModel(
            name="NationalIdType",
            fields=[
                ("code", models.CharField(max_length=32, primary_key=True, serialize=False)),
                ("country", models.CharField(max_length=2, unique=True)),
                ("pattern", models.CharField(max_length=200)),
                (
                    "normalization",
                    models.CharField(
                        choices=[("nfkc_upper_strip", "Nfkc Upper Strip")], max_length=32
                    ),
                ),
                ("label_key", models.CharField(max_length=100)),
            ],
        ),
        migrations.RunPython(seed, migrations.RunPython.noop),
    ]
