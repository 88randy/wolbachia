"""#125 auth policy gaps: absolute refresh cap, fixed web lifetime, correlation id, privacy notice."""

import threading
import uuid
from datetime import timedelta

import pytest
from django.conf import settings
from django.contrib.sessions.models import Session
from django.db import DatabaseError, connection, transaction
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.exceptions import TokenExpiredError
from accounts.models import DeviceSession, TokenPair, User
from accounts.services import DeviceInfo, start_device_session
from accounts.token_pairs import IssuedTokens, rotate_refresh_token
from organizations.models import Organization
from privacy import notice as notice_module
from privacy.models import NoticeReceipt, NoticeVersion
from privacy.notice import Acknowledgment
from tests.conftest import MemberFactory
from tests.factories import MembershipFactory, UserFactory
from tests.test_login import ME, member, web_login

pytestmark = pytest.mark.django_db

NOTICE = "/api/v1/privacy-notice/"
ACK = "/api/v1/privacy-notice/acknowledgments/"


# --- absolute device-session lifetime ------------------------------------------------------------


def _login(org: Organization) -> IssuedTokens:
    user = UserFactory()
    MembershipFactory(user=user, organization=org)
    return start_device_session(user, org, DeviceInfo(device_id=uuid.uuid4()))


def _age_session(issued: IssuedTokens, days: int) -> DeviceSession:
    DeviceSession.objects.filter(pk=issued.session.pk).update(
        created_at=timezone.now() - timedelta(days=days)
    )
    return DeviceSession.objects.get(pk=issued.session.pk)


def test_rotation_never_extends_the_refresh_past_the_absolute_maximum(org_a: Organization) -> None:
    issued = _login(org_a)
    session = _age_session(issued, 80)
    limit = session.created_at + timedelta(days=settings.AUTH_REFRESH_ABSOLUTE_TTL_DAYS)

    for _ in range(3):
        issued = rotate_refresh_token(issued.refresh, issued.session.device_id)
        assert TokenPair.objects.get(pk=issued.pair.pk).refresh_expires_at == limit


def test_refresh_after_the_absolute_maximum_is_refused_even_if_used_recently(
    org_a: Organization,
) -> None:
    issued = _login(org_a)
    session = _age_session(issued, 80)
    issued = rotate_refresh_token(issued.refresh, issued.session.device_id)  # capped pair
    DeviceSession.objects.filter(pk=session.pk).update(
        created_at=timezone.now() - timedelta(days=91),
        last_used_at=timezone.now(),
    )
    TokenPair.objects.filter(pk=issued.pair.pk).update(
        refresh_expires_at=timezone.now() - timedelta(seconds=1)
    )

    with pytest.raises(TokenExpiredError):
        rotate_refresh_token(issued.refresh, issued.session.device_id)


def _clock_at(monkeypatch: pytest.MonkeyPatch, issued: IssuedTokens, offset: timedelta):
    """Fake clock `offset` from the session's absolute end; returns that end."""
    limit = issued.session.created_at + timedelta(days=settings.AUTH_REFRESH_ABSOLUTE_TTL_DAYS)
    monkeypatch.setattr("accounts.token_pairs.server_now", lambda: limit + offset)
    # The idle window of the login pair has not run out: only the absolute cap is under test.
    TokenPair.objects.filter(pk=issued.pair.pk).update(refresh_expires_at=limit + timedelta(days=1))
    return limit


def test_refresh_just_before_the_cap_caps_access_and_refresh_at_the_cap(
    org_a: Organization, monkeypatch: pytest.MonkeyPatch
) -> None:
    issued = _login(org_a)
    limit = _clock_at(monkeypatch, issued, -timedelta(minutes=5))

    rotated = rotate_refresh_token(issued.refresh, issued.session.device_id)

    pair = TokenPair.objects.get(pk=rotated.pair.pk)
    assert (pair.access_expires_at, pair.refresh_expires_at) == (limit, limit)


@pytest.mark.parametrize("offset", [timedelta(0), timedelta(seconds=1), timedelta(days=3)])
def test_refresh_at_or_past_the_cap_is_refused_and_issues_nothing(
    org_a: Organization, monkeypatch: pytest.MonkeyPatch, offset: timedelta
) -> None:
    issued = _login(org_a)
    _clock_at(monkeypatch, issued, offset)
    pairs = TokenPair.objects.count()

    with pytest.raises(TokenExpiredError):
        rotate_refresh_token(issued.refresh, issued.session.device_id)

    assert TokenPair.objects.count() == pairs
    assert TokenPair.objects.get(pk=issued.pair.pk).consumed_at is None


def test_one_microsecond_before_the_cap_still_refreshes(
    org_a: Organization, monkeypatch: pytest.MonkeyPatch
) -> None:
    issued = _login(org_a)
    limit = _clock_at(monkeypatch, issued, -timedelta(microseconds=1))

    rotated = rotate_refresh_token(issued.refresh, issued.session.device_id)

    assert TokenPair.objects.get(pk=rotated.pair.pk).access_expires_at == limit


def test_a_young_session_keeps_the_idle_window(org_a: Organization) -> None:
    issued = _login(org_a)

    rotated = rotate_refresh_token(issued.refresh, issued.session.device_id)

    remaining = TokenPair.objects.get(pk=rotated.pair.pk).refresh_expires_at - timezone.now()
    assert timedelta(days=settings.AUTH_REFRESH_TOKEN_TTL_DAYS - 1) < remaining


# --- fixed web lifetime --------------------------------------------------------------------------


def test_web_session_is_fixed_12h_and_requests_never_extend_it(
    org_a: Organization, make_member: MemberFactory
) -> None:
    user = member(make_member, org_a)
    client = APIClient(enforce_csrf_checks=True)
    assert web_login(client, user).status_code == 200
    key = client.cookies["sessionid"].value
    first = Session.objects.get(session_key=key).expire_date

    for _ in range(3):
        assert client.get(ME).status_code == 200

    assert Session.objects.get(session_key=key).expire_date == first
    assert settings.AUTH_WEB_SESSION_AGE_SECONDS == 43_200
    assert settings.SESSION_SAVE_EVERY_REQUEST is False


def test_there_is_no_keep_alive_endpoint(client_a: APIClient) -> None:
    for path in ("/api/v1/auth/keep-alive/", "/api/v1/auth/extend/", "/api/v1/auth/session/"):
        assert client_a.post(path).status_code == 404


# --- correlation id ------------------------------------------------------------------------------


def test_every_response_carries_a_fresh_opaque_correlation_id(client_a: APIClient) -> None:
    ok = client_a.get(ME)
    missing = client_a.get("/api/v1/nope/")
    again = client_a.get(ME)

    ids = {r.headers["X-Correlation-ID"] for r in (ok, missing, again)}
    assert len(ids) == 3
    assert all(len(value) == 32 and value.isalnum() for value in ids)
    assert ok.headers["X-Correlation-ID"] not in str(missing.content)


def test_error_responses_have_the_header_and_no_extra_payload(api_client: APIClient) -> None:
    response = api_client.get(ME)

    assert response.status_code in {401, 403}
    assert response.headers["X-Correlation-ID"]
    assert set(response.json()) == {"code", "detail"}


def test_a_client_supplied_correlation_id_is_ignored(client_a: APIClient) -> None:
    response = client_a.get(ME, headers={"X-Correlation-ID": "attacker\nvalue"})

    assert response.headers["X-Correlation-ID"] != "attacker\nvalue"


# --- privacy notice ------------------------------------------------------------------------------


def _notice(org: Organization, version: str = "v1", **fields: object) -> NoticeVersion:
    return NoticeVersion.objects.create(
        organization=org,
        version=version,
        locale="es-MX",
        effective_from=timezone.now() - timedelta(days=1),
        body="notice body",
        purposes=["research_contact"],
        **fields,
    )


def _ack(client: APIClient, **extra: object):
    body = {"version": "v1", "channel": "web", **extra}
    return client.post(ACK, body, format="json")


def test_notice_without_configuration_is_a_coded_404_and_me_has_no_notice(
    client_a: APIClient,
) -> None:
    assert client_a.get(NOTICE).json()["code"] == "privacy_notice_not_configured"
    assert client_a.get(ME).json()["notice"] is None


def test_receipt_and_optional_consent_are_separate_and_refusal_keeps_access(
    org_a: Organization, client_a: APIClient, member_a: User
) -> None:
    _notice(org_a)
    assert client_a.get(NOTICE).json()["acknowledged"] is False
    assert client_a.get(ME).json()["notice"] == {"version": "v1", "acknowledged": False}

    response = _ack(client_a, optional_purpose_consents={"research_contact": False})

    assert response.status_code == 200
    receipt = NoticeReceipt.objects.get(user=member_a)
    assert receipt.consents == {"research_contact": False}
    assert client_a.get(ME).json()["notice"] == {"version": "v1", "acknowledged": True}
    assert client_a.get(ME).status_code == 200  # work access never depends on consent


def test_acknowledging_twice_keeps_one_receipt(org_a: Organization, client_a: APIClient) -> None:
    _notice(org_a)

    first = _ack(client_a).json()
    second = _ack(client_a, optional_purpose_consents={"research_contact": True}).json()

    assert NoticeReceipt.objects.count() == 1
    assert second == first  # the stored receipt, never rewritten


def test_a_new_version_requires_a_new_receipt(org_a: Organization, client_a: APIClient) -> None:
    _notice(org_a)
    _ack(client_a)
    NoticeVersion.objects.create(
        organization=org_a,
        version="v2",
        locale="es-MX",
        effective_from=timezone.now() - timedelta(minutes=1),
        body="new",
        purposes=[],
    )

    assert client_a.get(ME).json()["notice"] == {"version": "v2", "acknowledged": False}
    assert _ack(client_a).status_code == 409
    assert _ack(client_a, version="v2").status_code == 200


def test_unknown_purpose_and_future_versions_are_refused(
    org_a: Organization, client_a: APIClient
) -> None:
    _notice(org_a)
    NoticeVersion.objects.create(
        organization=org_a,
        version="v3",
        locale="es-MX",
        effective_from=timezone.now() + timedelta(days=5),
        body="future",
        purposes=[],
    )

    unknown = _ack(client_a, optional_purpose_consents={"marketing": True})
    future = _ack(client_a, version="v3")

    assert unknown.json()["code"] == "privacy_notice_purpose_unknown"
    assert future.json()["code"] == "privacy_notice_outdated"
    assert not NoticeReceipt.objects.exists()


def test_foreign_organization_notice_is_not_reachable(
    org_a: Organization, org_b: Organization, client_a: APIClient, make_member: MemberFactory
) -> None:
    _notice(org_b)

    assert client_a.get(NOTICE, headers={"X-Organization": "org-b"}).status_code == 403
    assert client_a.get(NOTICE).json()["code"] == "privacy_notice_not_configured"
    foreign = client_a.post(
        ACK,
        {"version": "v1", "channel": "web"},
        format="json",
        headers={"X-Organization": "org-b"},
    )
    assert foreign.status_code == 403
    assert not NoticeReceipt.objects.exists()


def test_me_exposes_support_contact_and_session_policy(
    org_a: Organization, client_a: APIClient
) -> None:
    Organization.objects.filter(pk=org_a.pk).update(support_contact="Coordinator desk")

    body = client_a.get(ME).json()

    assert body["support"]["contact"] == "Coordinator desk"
    assert body["auth_policy"] == {"web_session_seconds": 43_200}


def test_notice_and_receipts_are_insert_only(org_a: Organization, member_a: User) -> None:
    notice = _notice(org_a)
    receipt = NoticeReceipt.objects.create(
        organization=org_a,
        user=member_a,
        created_by=member_a,
        notice=notice,
        version=notice.version,
        channel="web",
    )

    for table, pk in (("privacy_noticereceipt", receipt.pk), ("privacy_noticeversion", notice.pk)):
        with pytest.raises(DatabaseError), transaction.atomic():
            connection.cursor().execute(f"DELETE FROM {table} WHERE id = %s", [pk])  # noqa: S608


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("first", [0, 1])
def test_concurrent_acknowledgments_leave_one_receipt_in_either_winner_order(
    org_a: Organization, member_a: User, monkeypatch: pytest.MonkeyPatch, first: int
) -> None:
    """Both callers read "no receipt" before either inserts; the later insert hits the unique
    constraint and returns the winner's receipt. `first` picks which caller wins."""
    _notice(org_a)
    real = notice_module._stored_receipt
    both_checked = threading.Barrier(2)
    winner_done = threading.Event()
    results: dict[int, object] = {}

    def run(index: int) -> None:
        try:
            ack = Acknowledgment("v1", "web" if index == 0 else "mobile", {})
            results[index] = notice_module.acknowledge(member_a, org_a, ack)
        except BaseException as error:  # noqa: BLE001 -- surfaced by the assertion below
            results[index] = error
        finally:
            if index == first:
                winner_done.set()
            connection.close()

    def checked(*args: object) -> object:
        found = real(*args)  # type: ignore[arg-type]
        both_checked.wait(timeout=10)
        if threading.current_thread().name != f"ack-{first}":
            assert winner_done.wait(timeout=10)
        return found

    monkeypatch.setattr(notice_module, "_stored_receipt", checked)
    threads = [threading.Thread(target=run, args=(i,), name=f"ack-{i}") for i in (0, 1)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=30)

    assert not any(isinstance(value, BaseException) for value in results.values()), results
    assert NoticeReceipt.objects.count() == 1
    stored = NoticeReceipt.objects.get()
    assert stored.channel == ("web" if first == 0 else "mobile")
    assert {r.pk for r in results.values()} == {stored.pk}  # type: ignore[attr-defined]
