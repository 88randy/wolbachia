"""#462 S3 expand: generic national ID envelope next to the legacy RFC fields (nothing dropped).

Columns are nullable or carry a database default, so code that predates them keeps inserting.
The guard now validates both envelopes, keeps MX-RFC mirrored into `rfc_*` until the contract
step, ties a stored type to the organization's country and lets the 0013 backfill copy the
legacy envelope without a revision bump (the only revision-neutral update it allows).
"""

import django.db.models.deletion
from django.db import migrations, models

LOCK_TIMEOUT = "DO $$ BEGIN SET LOCAL lock_timeout = '2s'; END $$;"

GUARD_SQL = r"""
CREATE OR REPLACE FUNCTION accounts_personnel_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    copied accounts_personnel;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Personnel records cannot be deleted' USING ERRCODE='23514';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.national_id_type_id IS NULL
      AND octet_length(OLD.rfc_ciphertext) > 0 THEN
        copied := OLD;
        copied.national_id_type_id := 'MX-RFC';
        copied.national_id_ciphertext := OLD.rfc_ciphertext;
        copied.national_id_nonce := OLD.rfc_nonce;
        copied.national_id_wrapped_key := OLD.rfc_wrapped_key;
        copied.national_id_key_version := OLD.rfc_key_version;
        copied.national_id_fingerprint := OLD.rfc_fingerprint;
        IF ROW(NEW.*) IS NOT DISTINCT FROM ROW(copied.*) THEN
            RETURN NEW;  -- #462 backfill: an exact copy of the already validated RFC envelope
        END IF;
    END IF;
    IF TG_OP = 'INSERT' AND NEW.revision <> 1 THEN
        RAISE EXCEPTION 'Personnel initial revision mismatch' USING ERRCODE='23514';
    END IF;
    IF TG_OP = 'UPDATE' AND (
        ROW(NEW.id, NEW.organization_id, NEW.membership_id, NEW.created_by_id, NEW.created_at)
          IS DISTINCT FROM
        ROW(OLD.id, OLD.organization_id, OLD.membership_id, OLD.created_by_id, OLD.created_at)
        OR NEW.revision <> OLD.revision + 1
    ) THEN
        RAISE EXCEPTION 'Personnel identity or revision mismatch' USING ERRCODE='23514';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM organizations_membership
        WHERE id=NEW.membership_id AND organization_id=NEW.organization_id
    ) OR NOT EXISTS (
        SELECT 1 FROM organizations_membership
        WHERE user_id=NEW.created_by_id AND organization_id=NEW.organization_id
    ) THEN
        RAISE EXCEPTION 'Personnel membership tenant mismatch' USING ERRCODE='23514';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM organizations_center
        WHERE id=NEW.center_id AND organization_id=NEW.organization_id
    ) OR (NEW.quadrant_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM geography_quadrant
        WHERE id=NEW.quadrant_id AND organization_id=NEW.organization_id
          AND center_id=NEW.center_id
    )) THEN
        RAISE EXCEPTION 'Personnel context mismatch' USING ERRCODE='23514';
    END IF;
    IF NOT (
        (octet_length(NEW.rfc_ciphertext)=0 AND octet_length(NEW.rfc_nonce)=0
          AND octet_length(NEW.rfc_wrapped_key)=0 AND NEW.rfc_key_version=''
          AND NEW.rfc_fingerprint='')
        OR
        (octet_length(NEW.rfc_ciphertext)>=16 AND octet_length(NEW.rfc_nonce)=12
          AND octet_length(NEW.rfc_wrapped_key)>0 AND btrim(NEW.rfc_key_version)<>''
          AND NEW.rfc_fingerprint ~ '^[0-9a-f]{64}$')
    ) THEN
        RAISE EXCEPTION 'Personnel RFC envelope incomplete' USING ERRCODE='23514';
    END IF;
    IF NOT (
        (NEW.national_id_type_id IS NULL AND octet_length(NEW.national_id_ciphertext)=0
          AND octet_length(NEW.national_id_nonce)=0
          AND octet_length(NEW.national_id_wrapped_key)=0 AND NEW.national_id_key_version=''
          AND NEW.national_id_fingerprint='')
        OR
        (NEW.national_id_type_id IS NOT NULL AND octet_length(NEW.national_id_ciphertext)>=16
          AND octet_length(NEW.national_id_nonce)=12
          AND octet_length(NEW.national_id_wrapped_key)>0
          AND btrim(NEW.national_id_key_version)<>''
          AND NEW.national_id_fingerprint ~ '^[0-9a-f]{64}$')
    ) THEN
        RAISE EXCEPTION 'Personnel national ID envelope incomplete' USING ERRCODE='23514';
    END IF;
    IF (NEW.national_id_type_id = 'MX-RFC' AND ROW(
            NEW.rfc_ciphertext, NEW.rfc_nonce, NEW.rfc_wrapped_key, NEW.rfc_key_version,
            NEW.rfc_fingerprint
        ) IS DISTINCT FROM ROW(
            NEW.national_id_ciphertext, NEW.national_id_nonce, NEW.national_id_wrapped_key,
            NEW.national_id_key_version, NEW.national_id_fingerprint
        ))
      OR (NEW.national_id_type_id <> 'MX-RFC' AND octet_length(NEW.rfc_ciphertext) > 0)
    THEN
        RAISE EXCEPTION 'Personnel RFC mirror mismatch' USING ERRCODE='23514';
    END IF;
    IF NEW.national_id_type_id IS NOT NULL
      AND (TG_OP = 'INSERT' OR ROW(NEW.national_id_type_id, NEW.national_id_fingerprint)
           IS DISTINCT FROM ROW(OLD.national_id_type_id, OLD.national_id_fingerprint))
      AND NOT EXISTS (
        SELECT 1 FROM accounts_nationalidtype t
        JOIN organizations_organization o ON o.id = NEW.organization_id
        WHERE t.code = NEW.national_id_type_id AND t.country = o.country
      )
    THEN
        RAISE EXCEPTION 'Personnel national ID country mismatch' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END; $$;

CREATE FUNCTION organizations_organization_country_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.country IS DISTINCT FROM OLD.country AND EXISTS (
        SELECT 1 FROM accounts_personnel p
        LEFT JOIN accounts_nationalidtype t ON t.code = p.national_id_type_id
        WHERE p.organization_id = NEW.id
          AND (t.country IS DISTINCT FROM NEW.country)
          AND (p.national_id_type_id IS NOT NULL OR octet_length(p.rfc_ciphertext) > 0)
    ) THEN
        RAISE EXCEPTION 'Organization country locked by national IDs' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END; $$;
CREATE TRIGGER organizations_organization_country_guard
BEFORE UPDATE OF country ON organizations_organization
FOR EACH ROW EXECUTE FUNCTION organizations_organization_country_guard();
"""

# The previous guard body (0005); restoring it is safe only once the new columns are unused.
REVERSE_SQL = r"""
DROP TRIGGER organizations_organization_country_guard ON organizations_organization;
DROP FUNCTION organizations_organization_country_guard();
CREATE OR REPLACE FUNCTION accounts_personnel_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Personnel records cannot be deleted' USING ERRCODE='23514';
    END IF;
    IF TG_OP = 'INSERT' AND NEW.revision <> 1 THEN
        RAISE EXCEPTION 'Personnel initial revision mismatch' USING ERRCODE='23514';
    END IF;
    IF TG_OP = 'UPDATE' AND (
        ROW(NEW.id, NEW.organization_id, NEW.membership_id, NEW.created_by_id, NEW.created_at)
          IS DISTINCT FROM
        ROW(OLD.id, OLD.organization_id, OLD.membership_id, OLD.created_by_id, OLD.created_at)
        OR NEW.revision <> OLD.revision + 1
    ) THEN
        RAISE EXCEPTION 'Personnel identity or revision mismatch' USING ERRCODE='23514';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM organizations_membership
        WHERE id=NEW.membership_id AND organization_id=NEW.organization_id
    ) OR NOT EXISTS (
        SELECT 1 FROM organizations_membership
        WHERE user_id=NEW.created_by_id AND organization_id=NEW.organization_id
    ) THEN
        RAISE EXCEPTION 'Personnel membership tenant mismatch' USING ERRCODE='23514';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM organizations_center
        WHERE id=NEW.center_id AND organization_id=NEW.organization_id
    ) OR (NEW.quadrant_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM geography_quadrant
        WHERE id=NEW.quadrant_id AND organization_id=NEW.organization_id
          AND center_id=NEW.center_id
    )) THEN
        RAISE EXCEPTION 'Personnel context mismatch' USING ERRCODE='23514';
    END IF;
    IF NOT (
        (octet_length(NEW.rfc_ciphertext)=0 AND octet_length(NEW.rfc_nonce)=0
          AND octet_length(NEW.rfc_wrapped_key)=0 AND NEW.rfc_key_version=''
          AND NEW.rfc_fingerprint='')
        OR
        (octet_length(NEW.rfc_ciphertext)>=16 AND octet_length(NEW.rfc_nonce)=12
          AND octet_length(NEW.rfc_wrapped_key)>0 AND btrim(NEW.rfc_key_version)<>''
          AND NEW.rfc_fingerprint ~ '^[0-9a-f]{64}$')
    ) THEN
        RAISE EXCEPTION 'Personnel RFC envelope incomplete' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END; $$;
"""


def _binary(name: str) -> migrations.AddField:
    return migrations.AddField(
        model_name="personnel",
        name=name,
        field=models.BinaryField(blank=True, db_default=b"", default=bytes),
    )


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0011_nationalidtype"),
        ("organizations", "0010_organization_call_phones"),
    ]

    operations = [
        migrations.RunSQL(LOCK_TIMEOUT, migrations.RunSQL.noop),
        _binary("national_id_ciphertext"),
        _binary("national_id_nonce"),
        _binary("national_id_wrapped_key"),
        migrations.AddField(
            model_name="personnel",
            name="national_id_key_version",
            field=models.CharField(blank=True, db_default="", max_length=2048),
        ),
        migrations.AddField(
            model_name="personnel",
            name="national_id_fingerprint",
            field=models.CharField(blank=True, db_default="", max_length=64),
        ),
        migrations.AddField(
            model_name="personnel",
            name="national_id_type",
            field=models.ForeignKey(
                blank=True,
                db_index=False,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="+",
                to="accounts.nationalidtype",
            ),
        ),
        migrations.RunSQL(GUARD_SQL, REVERSE_SQL),
    ]
