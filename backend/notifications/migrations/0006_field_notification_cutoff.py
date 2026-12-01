"""Persist an O(1), reversible deployment boundary without rewriting business history."""

from django.db import migrations

CREATE_CUTOFF = """
CREATE TABLE notifications_field_notification_cutoff (
    singleton boolean PRIMARY KEY CHECK (singleton),
    started_at timestamptz NOT NULL
);
INSERT INTO notifications_field_notification_cutoff (singleton, started_at)
VALUES (TRUE, clock_timestamp());
CREATE FUNCTION notifications_guard_field_cutoff() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'Field notification cutoff is immutable' USING ERRCODE = '23514';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER notifications_field_notification_cutoff_guard
BEFORE UPDATE OR DELETE ON notifications_field_notification_cutoff
FOR EACH ROW EXECUTE FUNCTION notifications_guard_field_cutoff();
"""

REMOVE_CUTOFF = """
SET LOCAL lock_timeout = '2s';
DROP TABLE notifications_field_notification_cutoff;
DROP FUNCTION notifications_guard_field_cutoff();
"""


class Migration(migrations.Migration):
    dependencies = [("notifications", "0005_email_delivery_failed_final")]

    operations = [migrations.RunSQL(CREATE_CUTOFF, REMOVE_CUTOFF)]
