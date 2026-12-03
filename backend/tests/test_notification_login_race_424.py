"""#424: a notice generated while the recipient logs in is never lost between the two.

Generation holds the courier try-lock while it checks for an active session; login takes the
same lock, so the two orders are the only outcomes: login first (the notice is published as a
phone change) or generation first (the login is refused with `sync_in_progress` and, once it
succeeds, its bootstrap reads the committed notice).
"""

import uuid
from concurrent.futures import ThreadPoolExecutor
from threading import Event

import pytest
from django.db import close_old_connections, transaction
from django.utils import timezone

from accounts.models import DeviceSession
from accounts.services import DeviceInfo, start_device_session
from field_sync.envelope import CourierContext
from field_sync.exceptions import SyncInProgressError
from field_sync.models import CourierChange
from field_sync.services import bootstrap_bundle, lock_courier_batches
from tests.factories import DeviceSessionFactory
from tests.ovitrap_support import setup_field
from tests.test_notification_sync_49 import publish

pytestmark = pytest.mark.django_db(transaction=True)


@pytest.fixture
def field():
    field = setup_field()
    field.profile.permission_codes += ["field.bootstrap", "notification.read"]
    field.profile.save(update_fields=["permission_codes"])
    return field


def _login(field):
    return start_device_session(
        field.batch.user, field.batch.organization, DeviceInfo(device_id=uuid.uuid4())
    )


def test_generation_first_refuses_the_login_and_the_bootstrap_carries_the_notice(field):
    locked, release = Event(), Event()

    def generate():
        close_old_connections()
        try:
            with transaction.atomic():
                lock_courier_batches(CourierContext(field.batch.organization, field.batch.user))
                locked.set()
                assert release.wait(10)
                return publish(field.membership)
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=1) as executor:
        generation = executor.submit(generate)
        assert locked.wait(10)
        try:
            with pytest.raises(SyncInProgressError):
                _login(field)
        finally:
            release.set()
        row = generation.result(timeout=10)

    assert not CourierChange.objects.filter(resource_id=str(row.pk)).exists()
    _login(field)
    bootstrap = bootstrap_bundle(field.batch)
    assert [item["id"] for item in bootstrap["notifications"]] == [str(row.pk)]


def test_login_first_publishes_the_notice_as_a_phone_change(field):
    _login(field)

    row = publish(field.membership)

    assert CourierChange.objects.filter(resource_id=str(row.pk), kind="notifications").exists()


def test_a_session_that_ended_without_revocation_is_not_an_active_phone(field):
    session = DeviceSessionFactory(
        organization=field.batch.organization, user=field.batch.user, device=field.batch.device
    )
    DeviceSession.objects.filter(pk=session.pk).update(
        end_basis="legacy_empty", end_reason="unknown", retention_anchor=timezone.now()
    )

    row = publish(field.membership)

    assert not CourierChange.objects.filter(resource_id=str(row.pk)).exists()
