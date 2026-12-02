"""Permit truthful anonymous refusals without inventing a key or tenant."""

import django.db.models.deletion
from django.db import migrations, models
from django.db.migrations.exceptions import IrreversibleError


FORWARD = """
SET LOCAL lock_timeout = '2s';
ALTER TABLE privacy_apikeyevent
    ALTER COLUMN key_id DROP NOT NULL,
    ALTER COLUMN organization_id DROP NOT NULL,
    ADD CONSTRAINT privacy_apikeyevent_kind
        CHECK (kind IN ('created', 'revoked', 'used', 'refused')) NOT VALID,
    ADD CONSTRAINT privacy_apikeyevent_context
        CHECK ((key_id IS NOT NULL AND organization_id IS NOT NULL)
            OR (kind='refused' AND key_id IS NULL AND organization_id IS NULL
                AND created_by_id IS NULL)) NOT VALID;
CREATE FUNCTION privacy_api_key_event_context_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.key_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM privacy_apikey k
        WHERE k.id=NEW.key_id AND k.organization_id=NEW.organization_id
    ) THEN
        RAISE EXCEPTION 'API key event organization mismatch' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END; $$;
CREATE TRIGGER privacy_apikeyevent_context_guard BEFORE INSERT ON privacy_apikeyevent
    FOR EACH ROW EXECUTE FUNCTION privacy_api_key_event_context_guard();
"""

REVERSE = """
SET LOCAL lock_timeout = '2s';
DROP TRIGGER privacy_apikeyevent_context_guard ON privacy_apikeyevent;
DROP FUNCTION privacy_api_key_event_context_guard();
ALTER TABLE privacy_apikeyevent
    DROP CONSTRAINT privacy_apikeyevent_kind,
    DROP CONSTRAINT privacy_apikeyevent_context,
    ALTER COLUMN key_id SET NOT NULL,
    ALTER COLUMN organization_id SET NOT NULL;
"""


def protect_reverse(apps, schema_editor):
    with schema_editor.connection.cursor() as cursor:
        cursor.execute(
            "SELECT EXISTS (SELECT 1 FROM privacy_apikeyevent WHERE kind IN ('used', 'refused'))"
        )
        if cursor.fetchone()[0]:
            raise IrreversibleError("Institution access audit facts must be retained.")


class Migration(migrations.Migration):
    dependencies = [("privacy", "0003_api_keys")]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[migrations.RunSQL(FORWARD, REVERSE)],
            state_operations=[
                migrations.AlterField(
                    model_name="apikeyevent",
                    name="organization",
                    field=models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="+",
                        to="organizations.organization",
                    ),
                ),
                migrations.AlterField(
                    model_name="apikeyevent",
                    name="key",
                    field=models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="events",
                        to="privacy.apikey",
                    ),
                ),
                migrations.AlterField(
                    model_name="apikeyevent",
                    name="kind",
                    field=models.CharField(
                        choices=[
                            ("created", "created"),
                            ("revoked", "revoked"),
                            ("used", "used"),
                            ("refused", "refused"),
                        ],
                        max_length=16,
                    ),
                ),
                migrations.AddConstraint(
                    model_name="apikeyevent",
                    constraint=models.CheckConstraint(
                        condition=models.Q(kind__in=["created", "revoked", "used", "refused"]),
                        name="privacy_apikeyevent_kind",
                    ),
                ),
                migrations.AddConstraint(
                    model_name="apikeyevent",
                    constraint=models.CheckConstraint(
                        condition=(
                            models.Q(key__isnull=False, organization__isnull=False)
                            | models.Q(
                                kind="refused",
                                key__isnull=True,
                                organization__isnull=True,
                                created_by__isnull=True,
                            )
                        ),
                        name="privacy_apikeyevent_context",
                    ),
                ),
            ],
        ),
        migrations.RunPython(migrations.RunPython.noop, protect_reverse),
    ]
