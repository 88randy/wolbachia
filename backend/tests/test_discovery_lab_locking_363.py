"""An opaque discovery miss must never arbitrate an authorized Lab writer."""

from concurrent.futures import ThreadPoolExecutor
from threading import Event
from uuid import uuid4

import pytest
from django.db import close_old_connections
from rest_framework.test import APIClient

from discovery import selectors
from tests.lab_support import capture_bag
from tests.test_discovery_lab_363 import (
    discovery_bag_context as discovery_bag_context,
)
from tests.test_discovery_lab_363 import history_url, make_reader

pytestmark = pytest.mark.django_db(transaction=True)


@pytest.mark.parametrize("has_permission", [False, True], ids=["unauthorized", "unknown"])
def test_unresolved_bag_history_never_blocks_authorized_reception(
    discovery_bag_context, make_member, monkeypatch, has_permission
):
    context = discovery_bag_context
    bag = capture_bag(context, "DISCOVERY-CONCURRENT-363")
    codes = ("home.read", "egg_count.read") if has_permission else ("home.read",)
    reader, _member, _profile = make_reader(context, make_member, codes=codes)
    code = "UNKNOWN-BAG-363" if has_permission else bag.code
    entered, release = Event(), Event()
    resolve_record = selectors.resolve_record

    def paused_resolution(*args):
        entered.set()
        assert release.wait(10)
        return resolve_record(*args)

    monkeypatch.setattr("discovery.views.selectors.resolve_record", paused_resolution)

    def request_history():
        close_old_connections()
        try:
            client = APIClient()
            client.force_authenticate(reader)
            return client.get(history_url(code, "bag"))
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=1) as pool:
        pending = pool.submit(request_history)
        try:
            assert entered.wait(10)
            receiver = APIClient()
            receiver.force_authenticate(context.actor.user)
            response = receiver.post(
                "/api/v1/bags/receive/",
                {"code": bag.code, "command_id": str(uuid4())},
                format="json",
            )
            assert response.status_code == 200, response.content
        finally:
            release.set()
        assert pending.result(timeout=10).status_code == 404
