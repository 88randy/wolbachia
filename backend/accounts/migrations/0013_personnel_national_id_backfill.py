"""#462 S3 backfill: existing RFC envelopes become type MX-RFC, copied byte for byte.

Nothing is decrypted: ciphertext, nonce, wrapped key, KeyId and fingerprint are copied as-is,
so the old purpose string still authenticates them. Batches commit separately (atomic=False) to
keep row locks short; the copy is idempotent, so a rerun after a failure resumes safely.
Reversing leaves the copies in place: the legacy fields were never changed.
"""

from django.apps.registry import Apps
from django.db import migrations, transaction
from django.db.backends.base.schema import BaseDatabaseSchemaEditor

BATCH_SIZE = 500

COPY_SQL = """
UPDATE accounts_personnel
SET national_id_type_id = 'MX-RFC',
    national_id_ciphertext = rfc_ciphertext,
    national_id_nonce = rfc_nonce,
    national_id_wrapped_key = rfc_wrapped_key,
    national_id_key_version = rfc_key_version,
    national_id_fingerprint = rfc_fingerprint
WHERE id IN (
    SELECT id FROM accounts_personnel
    WHERE national_id_type_id IS NULL AND octet_length(rfc_ciphertext) > 0
    ORDER BY id
    LIMIT %s
    FOR UPDATE SKIP LOCKED
)
"""


def backfill(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    connection = schema_editor.connection
    while True:
        with transaction.atomic(using=connection.alias), connection.cursor() as cursor:
            cursor.execute("SET LOCAL lock_timeout = '2s'")
            cursor.execute(COPY_SQL, [BATCH_SIZE])
            if cursor.rowcount == 0:
                break
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT count(*) FROM accounts_personnel "
            "WHERE national_id_type_id IS NULL AND octet_length(rfc_ciphertext) > 0"
        )
        (remaining,) = cursor.fetchone()
    if remaining:
        # Rows locked by a concurrent writer were skipped: fail loudly and rerun the migration.
        raise RuntimeError(f"{remaining} RFC rows were locked; rerun the migration.")


class Migration(migrations.Migration):
    atomic = False
    dependencies = [("accounts", "0012_personnel_national_id_expand")]

    operations = [migrations.RunPython(backfill, migrations.RunPython.noop, elidable=False)]
