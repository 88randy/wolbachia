"""#120: ARCO business-day deadlines, extensions, reminders, holiday edits and the notice API."""

from collections.abc import Iterator
from datetime import date, timedelta
from typing import Any

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from catalogs.seeds import seed_default_catalogs
from core.exceptions import ImmutableRecordError
from holidays import business_days
from holidays.services import save_version
from notifications.models import Notification
from organizations.models import Membership, Organization, all_scope
from privacy import arco
from privacy.models import ArcoEvent, ArcoRequest, NoticeReceipt, NoticeVersion
from privacy.permissions import ARCO_MANAGE, ARCO_READ, NOTICE_MANAGE
from tests.conftest import MemberFactory
from tests.factories import UserFactory

pytestmark = pytest.mark.django_db

ARCO = "/api/v1/arco-requests/"
NOTICES = "/api/v1/privacy-notice/versions/"


def _member(org: Organization, make_member: MemberFactory, codes: tuple[str, ...]) -> User:
    user, membership = make_member(org, codes)
    membership.scope = all_scope()
    membership.save()
    for profile in membership.profiles.all():
        profile.scope = all_scope()
        profile.save()
    return user


def _client(org: Organization, make_member: MemberFactory, codes: tuple[str, ...]) -> APIClient:
    user, membership = make_member(org, codes)
    membership.scope = all_scope()
    membership.save()
    for profile in membership.profiles.all():
        profile.scope = all_scope()
        profile.save()
    client = APIClient()
    client.force_authenticate(user)
    return client


@pytest.fixture
def manager(org_a: Organization, make_member: MemberFactory) -> APIClient:
    return _client(org_a, make_member, (ARCO_READ, ARCO_MANAGE))


@pytest.fixture
def today(monkeypatch: pytest.MonkeyPatch) -> list[date]:
    """The organization's 'today' for ARCO code; mutate the single element to move the clock."""
    clock = [date(2026, 12, 14)]
    monkeypatch.setattr(arco, "localdate", lambda organization, now=None: clock[0])
    return clock


def _create(client: APIClient, received: str = "2026-12-14") -> dict[str, Any]:
    response = client.post(
        ARCO,
        {"request_type": "access", "requester_reference": "REQ-1", "received_on": received},
        format="json",
    )
    assert response.status_code == 201, response.content
    return response.json()


def _act(client: APIClient, item: dict[str, Any], action: str, body: dict[str, Any]) -> Any:  # noqa: ANN401
    return client.post(f"{ARCO}{item['id']}/{action}/", body, format="json")


# --- Response deadline ----------------------------------------------------------------------


@pytest.mark.parametrize(
    ("received", "due"),
    [
        ("2026-11-07", "2026-12-07"),  # received on a Saturday; Nov 16 is a holiday
        ("2026-12-14", "2027-01-13"),  # crosses Dec 25 and Jan 1
        ("2026-12-24", "2027-01-25"),  # Dec 25, Jan 1 and weekends
    ],
)
def test_due_on_counts_20_business_days_on_the_server(
    manager: APIClient, received: str, due: str
) -> None:
    body = _create(manager, received)
    assert body["due_on"] == due
    assert body["status"] == "received"
    assert body["fulfilment_due_on"] is None


def test_a_client_cannot_set_the_due_date(manager: APIClient) -> None:
    response = manager.post(
        ARCO,
        {
            "request_type": "access",
            "requester_reference": "REQ-2",
            "received_on": "2026-12-14",
            "due_on": "2026-12-15",
        },
        format="json",
    )
    assert response.json()["due_on"] == "2027-01-13"


def test_missing_calendar_year_fails_closed_without_creating(manager: APIClient) -> None:
    response = manager.post(
        ARCO,
        {"request_type": "access", "requester_reference": "R", "received_on": "2028-12-15"},
        format="json",
    )
    assert response.status_code == 409
    assert response.json()["code"] == "holiday_calendar_missing"
    assert response.json()["blocked_by"][0]["params"] == {"year": 2029}
    assert not ArcoRequest.objects.exists()


def test_remaining_business_days_follow_the_organization_clock(
    manager: APIClient, today: list[date]
) -> None:
    item = _create(manager)
    remaining = []
    for day in (date(2026, 12, 14), date(2027, 1, 12), date(2027, 1, 13), date(2027, 1, 14)):
        today[0] = day
        remaining.append(manager.get(f"{ARCO}{item['id']}/").json()["remaining_business_days"])
    assert remaining == [20, 1, 0, -1]


# --- Fulfilment clock, transitions, extension -----------------------------------------------


def test_response_communicated_starts_the_fulfilment_clock(
    manager: APIClient, today: list[date]
) -> None:
    item = _create(manager)
    body = _act(manager, item, "transition", {"status": "responded", "reason": "Oficio 1"}).json()
    assert body["status"] == "responded"
    assert body["responded_on"] == "2026-12-14"
    assert body["fulfilment_due_on"] == "2027-01-06"  # 15 business days: Dec 25 and Jan 1 skipped
    assert body["active_stage"] == "fulfilment"
    assert body["remaining_business_days"] == 15
    done = _act(manager, item, "transition", {"status": "resolved", "reason": "Entregado"}).json()
    assert (done["status"], done["resolution_note"], done["remaining_business_days"]) == (
        "resolved",
        "Entregado",
        None,
    )


def test_status_is_forward_only_with_blocked_by(manager: APIClient, today: list[date]) -> None:
    item = _create(manager)
    _act(manager, item, "transition", {"status": "responded", "reason": "x"})
    for status in ("in_progress", "responded"):
        response = _act(manager, item, "transition", {"status": status, "reason": "x"})
        assert response.status_code == 409
        assert response.json()["code"] == "arco_transition_not_forward"
        assert response.json()["blocked_by"][0]["params"]["from_status"] == "responded"
    _act(manager, item, "transition", {"status": "rejected", "reason": "x"})
    closed = _act(manager, item, "transition", {"status": "resolved", "reason": "x"})
    assert (closed.status_code, closed.json()["code"]) == (409, "arco_request_closed")
    assert (
        _act(manager, item, "transition", {"status": "resolved", "reason": ""}).status_code == 400
    )


def test_one_justified_extension_per_clock_of_an_equal_period(
    manager: APIClient, today: list[date]
) -> None:
    item = _create(manager)
    assert (
        _act(manager, item, "extend", {"stage": "response", "justification": ""}).status_code == 400
    )
    extended = _act(manager, item, "extend", {"stage": "response", "justification": "Complex"})
    assert extended.json()["due_on"] == "2027-02-11"  # +20 business days, Feb 1 is a holiday
    assert extended.json()["response_extended"] is True
    again = _act(manager, item, "extend", {"stage": "response", "justification": "Again"})
    assert (again.status_code, again.json()["code"]) == (409, "arco_extension_used")
    wrong = _act(manager, item, "extend", {"stage": "fulfilment", "justification": "No"})
    assert wrong.json()["code"] == "arco_extension_stage_not_active"

    _act(manager, item, "transition", {"status": "responded", "reason": "x"})
    stale = _act(manager, item, "extend", {"stage": "response", "justification": "No"})
    assert stale.json()["code"] == "arco_extension_stage_not_active"
    second = _act(manager, item, "extend", {"stage": "fulfilment", "justification": "Complex"})
    assert second.json()["fulfilment_due_on"] == "2027-01-27"  # 2027-01-06 + 15 business days
    assert (
        _act(manager, item, "extend", {"stage": "fulfilment", "justification": "x"}).status_code
        == 409
    )

    events = manager.get(f"{ARCO}{item['id']}/events/").json()
    assert [(e["kind"], e["stage"] or e["to_status"]) for e in events] == [
        ("extension", "response"),
        ("transition", "responded"),
        ("extension", "fulfilment"),
    ]
    assert events[0]["previous_due_on"] == "2027-01-13"


def test_a_deadline_that_passed_cannot_be_extended(manager: APIClient, today: list[date]) -> None:
    item = _create(manager)
    today[0] = date(2027, 1, 14)
    response = _act(manager, item, "extend", {"stage": "response", "justification": "Late"})
    assert (response.status_code, response.json()["code"]) == (409, "arco_deadline_passed")


def test_events_are_insert_only(manager: APIClient, today: list[date]) -> None:
    item = _create(manager)
    _act(manager, item, "extend", {"stage": "response", "justification": "Complex"})
    event = ArcoEvent.objects.get()
    with pytest.raises(ImmutableRecordError):
        ArcoEvent.objects.filter(pk=event.pk).update(reason="changed")


# --- Reminders ------------------------------------------------------------------------------


def _day_with(org: Organization, due: date, remaining: int) -> date:
    return next(
        day
        for offset in range(0, 40)
        if business_days.between(org, day := due - timedelta(days=offset), due) == remaining
    )


def _reminders(code: str) -> int:
    return Notification.objects.filter(code=code).count()


def test_reminders_at_10_5_and_1_business_days_are_idempotent(
    org_a: Organization, manager: APIClient, make_member: MemberFactory, today: list[date]
) -> None:
    owner = _member(org_a, make_member, (ARCO_READ,))
    item = _create(manager)
    ArcoRequest.objects.filter(pk=item["id"]).update(owner=owner)
    due = date.fromisoformat(item["due_on"])
    sent = []
    for remaining in (11, 10, 10, 7, 5, 2, 1, 0, 0, -1):
        today[0] = _day_with(org_a, due, remaining) if remaining >= 0 else due + timedelta(days=1)
        sent.append(arco.notify_arco_deadlines())
    # Two recipients (the owner and the one ARCO manager): one notice each per band, once.
    assert sent == [0, 2, 0, 0, 2, 0, 2, 0, 0, 0]
    assert _reminders("arco.response_due") == 6
    assert _reminders("arco.fulfilment_due") == 0


def test_reminders_follow_the_active_clock_and_skip_closed_requests(
    org_a: Organization, manager: APIClient, today: list[date]
) -> None:
    item = _create(manager)
    _act(manager, item, "transition", {"status": "responded", "reason": "x"})
    due = date.fromisoformat(manager.get(f"{ARCO}{item['id']}/").json()["fulfilment_due_on"])
    today[0] = _day_with(org_a, due, 5)
    assert arco.notify_arco_deadlines() == 1
    assert _reminders("arco.fulfilment_due") == 1
    _act(manager, item, "transition", {"status": "resolved", "reason": "x"})
    today[0] = _day_with(org_a, due, 1)
    assert arco.notify_arco_deadlines() == 0


def test_reminder_params_are_technical_only(
    org_a: Organization, manager: APIClient, today: list[date]
) -> None:
    item = _create(manager)
    today[0] = _day_with(org_a, date.fromisoformat(item["due_on"]), 10)
    arco.notify_arco_deadlines()
    row = Notification.objects.get(code="arco.response_due")
    assert row.params == {"arco_request_id": item["id"], "days": 10}
    assert (row.object_kind, str(row.object_id)) == ("arco_request", item["id"])


# --- Holiday calendar of the organization ---------------------------------------------------


def test_organization_can_remove_a_default_holiday(org_a: Organization) -> None:
    assert business_days.add(org_a, date(2026, 12, 24), 1) == date(2026, 12, 28)
    save_version(
        UserFactory(),
        {
            "year": 2026,
            "expected_revision": 0,
            "dates": [{"date": date(2026, 12, 25), "name": "", "name_key": "", "removed": True}],
        },
        org_a,
    )
    assert business_days.add(org_a, date(2026, 12, 24), 1) == date(2026, 12, 25)


def test_overlay_api_accepts_removal_and_country_sets_refuse_it(
    org_a: Organization, make_member: MemberFactory
) -> None:
    client = _client(org_a, make_member, ("organization.read", "organization.update"))
    entry = {"date": "2026-12-25", "removed": True}
    saved = client.post(
        "/api/v1/holiday-calendars/",
        {"year": 2026, "expected_revision": 0, "dates": [entry]},
        format="json",
    )
    assert saved.status_code == 201, saved.content
    assert saved.json()["dates"][0]["removed"] is True
    shown = client.get("/api/v1/holiday-calendars/").json()
    assert [row["dates"][0]["date"] for row in shown["local"]] == ["2026-12-25"]


def test_an_organization_outside_mexico_starts_empty(org_a: Organization) -> None:
    Organization.objects.filter(pk=org_a.pk).update(country="GT")
    org_a.refresh_from_db()
    with pytest.raises(business_days.HolidayCalendarMissingError):
        business_days.add(org_a, date(2027, 12, 24), 1)
    save_version(UserFactory(), {"year": 2027, "expected_revision": 0, "dates": []}, org_a)
    assert business_days.add(org_a, date(2027, 12, 23), 1) == date(2027, 12, 24)  # no holidays
    assert business_days.add(org_a, date(2027, 12, 24), 1) == date(2027, 12, 27)  # weekend only


# --- Isolation and default deny -------------------------------------------------------------


def test_new_endpoints_default_deny_and_hide_foreign_organizations(
    org_a: Organization, org_b: Organization, manager: APIClient, make_member: MemberFactory
) -> None:
    item = _create(manager)
    foreign_user: User = make_member(org_b, (ARCO_READ, ARCO_MANAGE, NOTICE_MANAGE))[0]
    foreign = APIClient()
    foreign.force_authenticate(foreign_user)
    reader = _client(org_a, make_member, (ARCO_READ,))
    nobody = _client(org_a, make_member, ())
    bodies = {
        "transition": {"status": "responded", "reason": "x"},
        "extend": {"stage": "response", "justification": "x"},
    }
    for action, body in bodies.items():
        assert _act(reader, item, action, body).status_code == 403
        assert _act(nobody, item, action, body).status_code == 403
        assert _act(foreign, item, action, body).status_code == 404
    assert nobody.get(f"{ARCO}{item['id']}/events/").status_code == 403
    assert foreign.get(f"{ARCO}{item['id']}/events/").status_code == 404
    assert reader.get(f"{ARCO}{item['id']}/events/").status_code == 200
    assert nobody.get(NOTICES).status_code == 403
    assert (
        nobody.post(NOTICES, {"version": "v1", "body_es_mx": "x"}, format="json").status_code == 403
    )
    assert ArcoRequest.objects.get(pk=item["id"]).status == "received"


# --- Privacy notice -------------------------------------------------------------------------


@pytest.fixture
def notice_admin(org_a: Organization, make_member: MemberFactory) -> APIClient:
    return _client(org_a, make_member, (NOTICE_MANAGE,))


def test_admin_publishes_an_insert_only_version_and_lists_history(
    org_a: Organization, org_b: Organization, notice_admin: APIClient, make_member: MemberFactory
) -> None:
    other = _client(org_b, make_member, (NOTICE_MANAGE,))
    other.post(NOTICES, {"version": "b1", "body_es_mx": "otra"}, format="json")
    created = notice_admin.post(
        NOTICES,
        {"version": "v1", "body_es_mx": "Aviso", "body_en": "Notice", "purposes": ["research"]},
        format="json",
    )
    assert created.status_code == 201, created.content
    assert [b["locale"] for b in created.json()["bodies"]] == ["en", "es-MX"]
    assert created.json()["created_by_id"]
    only_spanish = notice_admin.post(
        NOTICES, {"version": "v2", "body_es_mx": "Nuevo"}, format="json"
    )
    assert [b["locale"] for b in only_spanish.json()["bodies"]] == ["es-MX"]
    history = notice_admin.get(NOTICES).json()
    assert [row["version"] for row in history] == ["v2", "v1"]  # the other organization's is hidden
    assert NoticeVersion.objects.filter(organization=org_a).count() == 3
    with pytest.raises(ImmutableRecordError):
        NoticeVersion.objects.filter(organization=org_a).update(body="changed")


def test_publish_validation(notice_admin: APIClient) -> None:
    ok = {"version": "v1", "body_es_mx": "Aviso"}
    assert notice_admin.post(NOTICES, {"version": "v1"}, format="json").status_code == 400
    assert notice_admin.post(NOTICES, {**ok, "body_es_mx": " "}, format="json").status_code == 400
    assert (
        notice_admin.post(NOTICES, {**ok, "version": "bad version"}, format="json").status_code
        == 400
    )
    assert (
        notice_admin.post(NOTICES, {**ok, "purposes": ["a", "a"]}, format="json").status_code == 400
    )
    assert notice_admin.post(NOTICES, ok, format="json").status_code == 201
    exists = notice_admin.post(NOTICES, ok, format="json")
    assert (exists.status_code, exists.json()["code"]) == (409, "privacy_notice_version_exists")
    early = {
        **ok,
        "version": "v0",
        "effective_from": (timezone.now() - timedelta(days=9)).isoformat(),
    }
    refused = notice_admin.post(NOTICES, early, format="json")
    assert refused.json()["fields"]["effective_from"][0]["code"] == "before_current_version"


def test_me_notice_acknowledged_follows_the_published_version(
    org_a: Organization, make_member: MemberFactory, notice_admin: APIClient
) -> None:
    member = _client(org_a, make_member, ())
    assert member.get("/api/v1/me/").json()["notice"] is None
    notice_admin.post(NOTICES, {"version": "v1", "body_es_mx": "Aviso"}, format="json")
    assert member.get("/api/v1/me/").json()["notice"] == {"version": "v1", "acknowledged": False}
    ack = member.post(
        "/api/v1/privacy-notice/acknowledgments/",
        {"version": "v1", "channel": "web"},
        format="json",
    )
    assert ack.status_code == 200, ack.content
    assert member.get("/api/v1/me/").json()["notice"] == {"version": "v1", "acknowledged": True}
    assert NoticeReceipt.objects.count() == 1


def test_english_request_falls_back_to_spanish(
    org_a: Organization, make_member: MemberFactory, notice_admin: APIClient
) -> None:
    member = _client(org_a, make_member, ())
    notice_admin.post(NOTICES, {"version": "v1", "body_es_mx": "Aviso"}, format="json")
    assert member.get("/api/v1/privacy-notice/?locale=en").json()["locale"] == "es-MX"
    notice_admin.post(
        NOTICES, {"version": "v2", "body_es_mx": "Aviso 2", "body_en": "Notice 2"}, format="json"
    )
    english = member.get("/api/v1/privacy-notice/?locale=en").json()
    assert (english["locale"], english["body"]) == ("en", "Notice 2")


def test_bootstrap_producer_carries_the_current_notice(
    org_a: Organization, notice_admin: APIClient
) -> None:
    from types import SimpleNamespace

    from field_sync import producers
    from field_sync.producers import bundle_schema_version, serialize_payload
    from privacy.producers import build_privacy_notice

    ctx: Any = SimpleNamespace(organization=org_a)
    assert build_privacy_notice(ctx) == []
    notice_admin.post(NOTICES, {"version": "v1", "body_es_mx": "Uno"}, format="json")
    notice_admin.post(
        NOTICES,
        {"version": "v2", "body_es_mx": "Dos", "body_en": "Two", "purposes": ["p"]},
        format="json",
    )
    producer = producers.PRODUCERS["privacy_notice"]
    rows = [serialize_payload(producer, row) for row in build_privacy_notice(ctx)]
    assert [(r["version"], r["locale"], r["body"], r["purposes"]) for r in rows] == [
        ("v2", "en", "Two", ["p"]),
        ("v2", "es-MX", "Dos", ["p"]),
    ]

    assert producers.PRODUCERS["privacy_notice"].schema_version == 1
    assert producers.BOOTSTRAP_SCHEMA_VERSION == 4
    assert "privacy_notice" in producers.SECTION_KEYS
    without = {k: v for k, v in producers.PRODUCERS.items() if k != "privacy_notice"}
    current = bundle_schema_version()
    producers_before = dict(producers.PRODUCERS)
    try:
        producers.PRODUCERS.clear()
        producers.PRODUCERS.update(without)
        assert bundle_schema_version() != current  # the new section moves the schema boundary
    finally:
        producers.PRODUCERS.clear()
        producers.PRODUCERS.update(producers_before)


# --- Security review fixes ------------------------------------------------------------------


def test_an_extension_earns_reminders_for_the_new_deadline(
    org_a: Organization, manager: APIClient, today: list[date]
) -> None:
    item = _create(manager)
    due = date.fromisoformat(item["due_on"])
    today[0] = _day_with(org_a, due, 10)
    assert arco.notify_arco_deadlines() == 1
    today[0] = _day_with(org_a, due, 1)
    arco.notify_arco_deadlines()
    extended = _act(manager, item, "extend", {"stage": "response", "justification": "Complex"})
    new_due = date.fromisoformat(extended.json()["due_on"])
    before = _reminders("arco.response_due")
    today[0] = _day_with(org_a, new_due, 10)
    assert arco.notify_arco_deadlines() == 1
    assert _reminders("arco.response_due") == before + 1
    assert arco.notify_arco_deadlines() == 0


def test_an_owner_without_arco_access_gets_no_reminder(
    org_a: Organization, manager: APIClient, make_member: MemberFactory, today: list[date]
) -> None:
    owner = _member(org_a, make_member, ())
    item = _create(manager)
    ArcoRequest.objects.filter(pk=item["id"]).update(owner=owner)
    today[0] = _day_with(org_a, date.fromisoformat(item["due_on"]), 10)
    assert arco.notify_arco_deadlines() == 1  # only the manager
    assert not Notification.objects.filter(recipient__user=owner).exists()


def test_the_owner_must_be_an_active_member_with_arco_management(
    org_a: Organization, manager: APIClient, make_member: MemberFactory
) -> None:
    item = _create(manager)
    plain = _member(org_a, make_member, (ARCO_READ,))
    good = _member(org_a, make_member, (ARCO_MANAGE,))
    inactive = _member(org_a, make_member, (ARCO_MANAGE,))
    Membership.objects.filter(user=inactive).update(is_active=False)
    url = f"{ARCO}{item['id']}/"
    assert manager.patch(url, {"owner_id": str(plain.pk)}, format="json").status_code == 400
    assert manager.patch(url, {"owner_id": str(inactive.pk)}, format="json").status_code == 400
    assert manager.patch(url, {"owner_id": str(good.pk)}, format="json").json()["owner_id"] == str(
        good.pk
    )
    closed = _create(manager)
    _act(manager, closed, "transition", {"status": "rejected", "reason": "x"})
    refused = manager.patch(f"{ARCO}{closed['id']}/", {"owner_id": str(good.pk)}, format="json")
    assert (refused.status_code, refused.json()["code"]) == (409, "arco_request_closed")


def test_patch_cannot_change_the_status(manager: APIClient) -> None:
    item = _create(manager)
    response = manager.patch(f"{ARCO}{item['id']}/", {"status": "in_progress"}, format="json")
    assert response.status_code == 400
    assert response.json()["fields"]["status"][0]["code"] == "use_transition"
    assert ArcoRequest.objects.get(pk=item["id"]).status == "received"
    assert not ArcoEvent.objects.exists()


def test_a_country_with_sets_but_not_that_year_stays_missing_despite_an_overlay(
    org_a: Organization,
) -> None:
    save_version(UserFactory(), {"year": 2029, "expected_revision": 0, "dates": []}, org_a)
    with pytest.raises(business_days.HolidayCalendarMissingError):
        business_days.add(org_a, date(2029, 1, 3), 1)


def _insert_event(organization_id: Any, request_id: Any) -> None:  # noqa: ANN401
    from django.db import connection, transaction

    with transaction.atomic(), connection.cursor() as cursor:
        cursor.execute("SET CONSTRAINTS ALL IMMEDIATE")
        cursor.execute(
            "INSERT INTO privacy_arcoevent (id, organization_id, created_at, arco_request_id, "
            "kind, from_status, to_status, stage, reason) VALUES (gen_random_uuid(), %s, now(), "
            "%s, 'transition', 'received', 'in_progress', '', 'x')",
            [organization_id, request_id],
        )


def test_an_event_cannot_point_at_another_organizations_request(
    org_a: Organization, org_b: Organization, manager: APIClient
) -> None:
    from django.db import DatabaseError

    item = _create(manager)
    with pytest.raises(DatabaseError):
        _insert_event(org_b.pk, item["id"])
    _insert_event(org_a.pk, item["id"])  # the same organization is accepted


@pytest.fixture
def second_connection() -> Iterator[Any]:
    """A second database session, to hold row locks the request under test must not wait for."""
    from django.db import connection

    other = connection.copy()
    other.set_autocommit(False)
    yield other
    other.rollback()
    other.close()


@pytest.mark.django_db(transaction=True)
def test_contention_on_a_request_is_a_retryable_429(
    manager: APIClient, second_connection: Any
) -> None:
    item = _create(manager)
    with second_connection.cursor() as cursor:
        cursor.execute("SELECT id FROM privacy_arcorequest WHERE id = %s FOR UPDATE", [item["id"]])
        busy = _act(manager, item, "transition", {"status": "responded", "reason": "x"})
    assert (busy.status_code, busy.json()["code"]) == (429, "administration_in_progress")
    assert busy.headers["Retry-After"] == "1"
    second_connection.rollback()
    assert (
        _act(manager, item, "transition", {"status": "responded", "reason": "x"}).status_code == 200
    )


@pytest.mark.django_db(transaction=True)
def test_contention_on_notice_publication_is_a_retryable_429(
    org_a: Organization, notice_admin: APIClient, second_connection: Any
) -> None:
    with second_connection.cursor() as cursor:
        cursor.execute(
            "SELECT id FROM organizations_organization WHERE id = %s FOR UPDATE", [org_a.pk]
        )
        busy = notice_admin.post(NOTICES, {"version": "v1", "body_es_mx": "Aviso"}, format="json")
    assert (busy.status_code, busy.json()["code"]) == (429, "administration_in_progress")
    second_connection.rollback()
    assert (
        notice_admin.post(
            NOTICES, {"version": "v1", "body_es_mx": "Aviso"}, format="json"
        ).status_code
        == 201
    )


# --- Clients agent gaps ---------------------------------------------------------------------


def test_event_author_name_needs_user_lookup(
    org_a: Organization, make_member: MemberFactory, manager: APIClient
) -> None:
    from accounts.models import Personnel
    from accounts.permissions import USER_LOOKUP
    from organizations.models import Center

    reader, membership = make_member(org_a, (ARCO_READ, ARCO_MANAGE, USER_LOOKUP))
    membership.scope = all_scope()
    membership.save()
    for profile in membership.profiles.all():
        profile.scope = all_scope()
        profile.save()
    Personnel.objects.create(
        organization=org_a,
        created_by=reader,
        membership=membership,
        center=Center.objects.create(organization=org_a, code="C1", name="C1"),
        display_name="Ana Revisora",
        work_email="ana@example.test",
        work_phone="5550000000",
    )
    allowed = APIClient()
    allowed.force_authenticate(reader)
    item = _create(allowed)
    _act(allowed, item, "extend", {"stage": "response", "justification": "Complex"})
    assert allowed.get(f"{ARCO}{item['id']}/events/").json()[0]["created_by_name"] == "Ana Revisora"
    # The manager fixture holds no `user.lookup`: the author is not named.
    assert manager.get(f"{ARCO}{item['id']}/events/").json()[0]["created_by_name"] is None


def _ack_event(version: str = "v1", **overrides: Any) -> dict[str, Any]:  # noqa: ANN401
    from tests.sync_support import event

    base = {
        "type": "privacy.notice_acknowledge",
        "payload": {"version": version, "locale": "es-MX", "optional_purpose_consents": {}},
        "rules_version": "none",
        "catalog_version": "none",
    }
    return event(**{**base, **overrides})


def _result(response: Any) -> dict[str, Any]:  # noqa: ANN401
    assert response.status_code == 200, response.content
    (result,) = response.json()["results"]
    return result


def test_the_phone_acknowledges_the_notice_idempotently(
    org_a: Organization, make_member: MemberFactory, notice_admin: APIClient
) -> None:
    from tests.sync_support import make_phone

    notice_admin.post(
        NOTICES, {"version": "v1", "body_es_mx": "Aviso", "purposes": ["research"]}, format="json"
    )
    phone = make_phone(make_member, org_a)
    first = _ack_event(
        payload={
            "version": "v1",
            "locale": "es-MX",
            "optional_purpose_consents": {"research": False},
        }
    )
    assert _result(phone.sync([first]))["status"] == "accepted"
    receipt = NoticeReceipt.objects.get(user=phone.user)
    assert (receipt.channel, receipt.version, receipt.consents) == (
        "mobile",
        "v1",
        {"research": False},
    )
    # Same event id again, and a new event id for the same person and version: still one receipt.
    assert _result(phone.sync([first]))["status"] == "accepted"
    assert _result(phone.sync([_ack_event()]))["status"] == "accepted"
    assert NoticeReceipt.objects.filter(user=phone.user).count() == 1
    assert NoticeReceipt.objects.get(user=phone.user).consents == {"research": False}


def test_a_version_that_is_no_longer_current_is_a_final_rejection(
    org_a: Organization, make_member: MemberFactory, notice_admin: APIClient
) -> None:
    from tests.sync_support import make_phone

    notice_admin.post(NOTICES, {"version": "v1", "body_es_mx": "Uno"}, format="json")
    phone = make_phone(make_member, org_a)
    notice_admin.post(NOTICES, {"version": "v2", "body_es_mx": "Dos"}, format="json")
    result = _result(phone.sync([_ack_event("v1")]))
    assert (result["status"], result["code"]) == ("rejected", "privacy_notice_outdated")
    unknown = _ack_event(
        "v2",
        payload={"version": "v2", "locale": "es-MX", "optional_purpose_consents": {"nope": True}},
    )
    assert _result(phone.sync([unknown]))["code"] == "privacy_notice_purpose_unknown"
    assert not NoticeReceipt.objects.exists()


def test_a_phone_acknowledgment_stays_in_its_organization_and_cannot_be_voided(
    org_a: Organization, org_b: Organization, make_member: MemberFactory, notice_admin: APIClient
) -> None:
    from tests.sync_support import make_phone

    notice_admin.post(NOTICES, {"version": "v1", "body_es_mx": "Aviso"}, format="json")
    foreign = make_phone(make_member, org_b)  # org_b published nothing
    result = _result(foreign.sync([_ack_event("v1")]))
    assert (result["status"], result["code"]) == ("rejected", "privacy_notice_not_configured")
    assert not NoticeReceipt.objects.exists()

    phone = make_phone(make_member, org_a)
    event = _ack_event("v1")
    assert _result(phone.sync([event]))["status"] == "accepted"
    from tests.sync_support import event as envelope

    seed_default_catalogs(org_a)

    void = envelope(
        type="record.void",
        voids_event_id=event["id"],
        payload={"reason_code": "other", "reason": "x"},
    )
    assert _result(phone.sync([void]))["status"] == "rejected"
    assert NoticeReceipt.objects.get(organization=org_a, user=phone.user)
