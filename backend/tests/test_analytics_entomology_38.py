"""W53: laboratory arithmetic, honest drill-down and numeric visibility."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from lab.commands import execute_lab_command
from lab.models import EggCountAttempt, LabNumericDisclosure
from organizations.models import Profile, all_scope
from tests.lab_support import (
    AT,
    actor_with_codes,
    capture_bag,
    count_input,
    lab_context,
    receive,
)
from tests.ovitrap_support import envelope, ingest
from tests.test_core_b_27 import make_center, make_point, member_with, selected

URL = "/api/v1/dashboards/entomology/"
READ = "analytics.entomology.read"


def count_bag(context, code, value, **values):
    bag = capture_bag(context, code, new_source=True, **values)
    receive(context, bag)
    outcome = execute_lab_command(context.actor, count_input(context, bag, value))
    assert outcome.status == 201, outcome.body
    return bag


def authenticate(api_client, context, monkeypatch):
    context.field.profile.permission_codes.append(READ)
    context.field.profile.save(update_fields=["permission_codes"])
    monkeypatch.setattr("analytics.entomology_views.server_now", lambda: AT)
    api_client.force_authenticate(context.actor.user)


@pytest.mark.django_db
def test_lab_arithmetic_exclusions_and_human_block_links(api_client, monkeypatch):
    context = lab_context(monkeypatch)
    zero = count_bag(context, "W53-ZERO", 0, has_eggs=True)
    positive = count_bag(context, "B-4471", 6, has_eggs=False)
    count_bag(context, "W53-LAGGED", 100, is_lagged=True)
    capture_bag(context, "W53-MISSING", new_source=True)
    voided = capture_bag(context, "W53-VOIDED", new_source=True)
    void = envelope(
        context.field,
        "record.void",
        voids_event_id=voided.event_id,
        payload={"reason_code": "other", "reason": "Synthetic voided observation"},
    )
    assert ingest(context.field, void).status == "accepted"
    authenticate(api_client, context, monkeypatch)

    response = api_client.get(URL, {"week": "2026-W06"})

    assert response.status_code == 200
    body = response.json()
    assert body["bands"] == []
    assert body["previous_totals"] is None
    assert body["totals"] == {
        "counted": 2,
        "positive": 1,
        "eggs": 6,
        "excluded": 1,
        "missing_count": 1,
        "eggs_per_counted": {
            "value": 3.0,
            "numerator": 6,
            "denominator": 2,
            "reason": None,
        },
        "link_filters": {"week": "2026-W06"},
    }
    by_code = {row["block_code"]: row for row in body["blocks"]["results"]}
    row = by_code[positive.reading.ovitrap.sampling_point.block.code]
    assert (row["counted"], row["positive"], row["eggs"]) == (1, 1, 6)
    assert row["quadrant_code"] == context.field.point.block.quadrant.code
    assert row["link_filters"] == {"week": "2026-W06"}
    assert by_code[zero.reading.ovitrap.sampling_point.block.code]["positive"] == 0
    missing = next(row for row in by_code.values() if row["missing_count"] == 1)
    assert missing["eggs_per_counted"] == {
        "value": None,
        "numerator": 0,
        "denominator": 0,
        "reason": "zero_denominator",
    }


@pytest.mark.django_db
def test_block_paging_keeps_full_filtered_totals(api_client, monkeypatch):
    context = lab_context(monkeypatch)
    count_bag(context, "W53-PAGE-A", 4)
    count_bag(context, "W53-PAGE-B", 8)
    for index in range(4):
        count_bag(context, f"W53-PAGE-EXTRA-{index}", 6)
    authenticate(api_client, context, monkeypatch)
    api_client.get(URL, {"week": "2026-W06", "page_size": 1})
    api_client.get(URL, {"week": "2026-W06", "page_size": 6})

    with CaptureQueriesContext(connection) as one_block_queries:
        first = api_client.get(URL, {"week": "2026-W06", "page_size": 1}).json()
    second = api_client.get(first["blocks"]["next"]).json()
    with CaptureQueriesContext(connection) as several_block_queries:
        full_page = api_client.get(URL, {"week": "2026-W06", "page_size": 6}).json()

    assert first["blocks"]["count"] == 6
    assert len(first["blocks"]["results"]) == len(second["blocks"]["results"]) == 1
    assert first["blocks"]["results"][0]["block_id"] != second["blocks"]["results"][0]["block_id"]
    assert first["totals"] == second["totals"]
    assert first["totals"]["eggs_per_counted"]["value"] == 6.0
    assert len(full_page["blocks"]["results"]) == 6
    assert len(several_block_queries) == len(one_block_queries)


@pytest.mark.django_db
def test_previous_week_totals_preserve_zero_counts_exclusions_and_area(api_client, monkeypatch):
    context = lab_context(monkeypatch)
    current = count_bag(context, "W53-CURRENT", 10)
    monkeypatch.setattr("tests.ovitrap_support.CAPTURED", AT - timedelta(weeks=1, hours=1))
    count_bag(context, "W53-PREVIOUS-POSITIVE", 4)
    count_bag(context, "W53-PREVIOUS-ZERO", 0)
    count_bag(context, "W53-PREVIOUS-EXCLUDED", 99, is_lagged=True)
    capture_bag(context, "W53-PREVIOUS-MISSING", new_source=True)
    quadrant = current.reading.ovitrap.sampling_point.block.quadrant
    _other, context.field.point = make_point(
        context.actor.organization,
        make_center(context.actor.organization, "W53-PREVIOUS-OTHER"),
        "W53-PREVIOUS-OTHER",
    )
    count_bag(context, "W53-PREVIOUS-OUTSIDE", 900)
    authenticate(api_client, context, monkeypatch)

    body = api_client.get(URL, {"week": "2026-W06", "quadrant": str(quadrant.pk)}).json()

    assert body["totals"]["eggs"] == 10
    assert body["previous_totals"] == {
        "counted": 2,
        "positive": 1,
        "eggs": 4,
        "excluded": 1,
        "missing_count": 1,
        "eggs_per_counted": {"value": 2.0, "numerator": 4, "denominator": 2, "reason": None},
        "link_filters": {"week": "2026-W05", "quadrant": str(quadrant.pk)},
    }
    assert body["blocks"]["results"][0]["link_filters"] == {
        "week": "2026-W06",
        "quadrant": str(quadrant.pk),
    }


@pytest.mark.django_db
def test_blind_counts_are_absent_before_aggregation_and_disclosures_are_durable(
    api_client, monkeypatch, make_member
):
    context = lab_context(monkeypatch)
    count_bag(context, "W53-BLIND", 12)
    monkeypatch.setattr("analytics.entomology_views.server_now", lambda: AT)
    blind = actor_with_codes(context, make_member, (READ, "recount.create"))
    api_client.force_authenticate(blind.user)

    hidden = api_client.get(URL, {"week": "2026-W06"}).json()

    assert hidden["blocks"]["count"] == 0
    assert hidden["totals"]["counted"] == hidden["totals"]["missing_count"] == 0
    assert api_client.get(URL, {"week": "2026-W07"}).json()["previous_totals"] is None
    assert not LabNumericDisclosure.objects.filter(created_by=blind.user).exists()
    reader = actor_with_codes(context, make_member, (READ,))
    api_client.force_authenticate(reader.user)
    assert api_client.get(URL, {"week": "2026-W07"}).json()["previous_totals"]["eggs"] == 12
    count = EggCountAttempt.objects.get()
    assert LabNumericDisclosure.objects.filter(created_by=reader.user, count=count).exists()
    assert api_client.get(URL, {"week": "2026-W06"}).json()["totals"]["eggs"] == 12
    profile = Profile.objects.get(memberships__user=reader.user)
    profile.permission_codes.append("recount.create")
    profile.save(update_fields=["permission_codes"])
    assert api_client.get(URL, {"week": "2026-W06"}).json()["totals"]["eggs"] == 12


@pytest.mark.django_db
def test_permission_scope_and_foreign_filters_do_not_borrow_other_grants(
    api_client, monkeypatch, make_member, org_b
):
    context = lab_context(monkeypatch)
    bag = count_bag(context, "W53-SCOPED", 5)
    quadrant = bag.reading.ovitrap.sampling_point.block.quadrant
    _other_quadrant, other_point = make_point(
        context.actor.organization,
        make_center(context.actor.organization, "W53-OTHER-CENTER"),
        "W53-OTHER-POINT",
    )
    context.field.point = other_point
    count_bag(context, "W53-OUTSIDE-ANALYTICS", 900)
    reader = actor_with_codes(context, make_member, (READ,))
    profile = Profile.objects.get(memberships__user=reader.user)
    profile.scope = selected(centers=(quadrant.center_id,), quadrants=(quadrant.pk,))
    profile.save(update_fields=["scope"])
    reader.user.memberships.get().profiles.add(
        Profile.objects.create(
            organization=context.actor.organization,
            slug="unrelated-wide-grant",
            scope=all_scope(),
            permission_codes=["egg_count.read"],
        )
    )
    foreign, _point = make_point(org_b, make_center(org_b, "W53-FOREIGN"), "W53-P")
    monkeypatch.setattr("analytics.entomology_views.server_now", lambda: AT)
    api_client.force_authenticate(reader.user)
    assert api_client.get(URL, {"week": "2026-W06", "quadrant": str(foreign.pk)}).status_code == 404
    response = api_client.get(URL, {"week": "2026-W06", "quadrant": str(quadrant.pk)})
    assert response.status_code == 200
    assert response.json()["totals"]["counted"] == 1
    assert response.json()["totals"]["link_filters"]["quadrant"] == str(quadrant.pk)
    profile.permission_codes = []
    profile.save(update_fields=["permission_codes"])
    assert api_client.get(URL).status_code == 403


@pytest.mark.django_db
def test_empty_week_has_explicit_null_average_and_private_response(
    api_client, monkeypatch, make_member, org_a
):
    api_client.force_authenticate(member_with(make_member, org_a, (READ,)))
    monkeypatch.setattr("analytics.entomology_views.server_now", lambda: AT)

    response = api_client.get(URL, {"week": "2025-W52"})

    assert response.status_code == 200
    assert response["Cache-Control"] == "private, no-store"
    assert response.json()["partial_week"] is False
    assert response.json()["previous_totals"] is None
    assert response.json()["blocks"] == {
        "count": 0,
        "next": None,
        "previous": None,
        "results": [],
    }
    assert response.json()["totals"]["eggs_per_counted"] == {
        "value": None,
        "numerator": 0,
        "denominator": 0,
        "reason": "zero_denominator",
    }


@pytest.mark.django_db
def test_changed_org_calendar_preserves_retained_week_and_reachable_sources(
    api_client, monkeypatch
):
    monday = datetime(2026, 2, 2, 6, 30, tzinfo=UTC)
    monkeypatch.setattr("tests.ovitrap_support.CAPTURED", monday)
    context = lab_context(monkeypatch)
    bag = count_bag(context, "W53-RETAINED-WEEK", 13)
    assert bag.reading.epi_week == "2026-W06"
    assert bag.event.device_time == monday
    organization = context.actor.organization
    organization.epi_week = "mmwr"
    organization.timezone = "Pacific/Honolulu"
    organization.save(update_fields=["epi_week", "timezone"])
    authenticate(api_client, context, monkeypatch)

    rebucketed = api_client.get(URL, {"week": "2026-W05"})
    retained = api_client.get(URL, {"week": "2026-W06"})

    assert rebucketed.status_code == retained.status_code == 200
    assert rebucketed.json()["totals"]["counted"] == 0
    assert retained.json()["totals"]["eggs"] == 13
    assert retained.json()["blocks"]["results"][0]["link_filters"]["week"] == "2026-W06"
    readings = api_client.get(
        "/api/v1/readings/",
        {"point": str(bag.reading.ovitrap.sampling_point_id), "week": "2026-W06"},
    )
    counts = api_client.get("/api/v1/egg-counts/", {"code": bag.code, "week": "2026-W06"})
    assert readings.status_code == counts.status_code == 200
    assert [row["bag_code"] for row in readings.json()["results"]] == [bag.code]
    assert [row["value"] for row in counts.json()["results"]] == [13]


@pytest.mark.parametrize(
    ("convention", "requested", "expected_week", "partial"),
    [
        ("iso", None, "2026-W01", True),
        ("iso", "2025-W52", "2025-W52", False),
        ("iso", "2026-W02", "2026-W02", True),
        ("mmwr", None, "2026-W01", True),
        ("mmwr", "2026-W53", "2026-W53", True),
    ],
)
def test_epi_week_uses_org_local_date_and_future_week_is_unfinished(
    convention, requested, expected_week, partial
):
    from analytics.entomology_selectors import parse_w53_filters

    organization = SimpleNamespace(timezone="America/Mexico_City", epi_week=convention)
    filters = parse_w53_filters(
        {"week": requested}, organization, datetime(2026, 1, 5, 0, 30, tzinfo=UTC)
    )
    assert filters.week == expected_week
    assert filters.partial_week is partial


def test_nonexistent_epi_week_is_rejected():
    from analytics.entomology_selectors import parse_w53_filters
    from core.exceptions import FieldValidationError

    organization = SimpleNamespace(timezone="America/Mexico_City", epi_week="iso")
    with pytest.raises(FieldValidationError) as failure:
        parse_w53_filters({"week": "2024-W53"}, organization, datetime(2026, 1, 5, tzinfo=UTC))
    assert failure.value.fields == {"week": [{"code": "invalid_epi_week", "params": {}}]}


@pytest.mark.parametrize(
    ("convention", "requested", "expected"),
    [
        ("iso", "2026-W01", "2025-W52"),
        ("mmwr", "2027-W01", "2026-W52"),
        ("mmwr", "2026-W01", "2025-W53"),
        ("iso", "2025-W53", "2025-W52"),
    ],
)
def test_previous_epi_week_rolls_over_using_the_selected_convention(
    convention, requested, expected
):
    from analytics.entomology_selectors import _previous_filters, parse_w53_filters

    organization = SimpleNamespace(timezone="America/Mexico_City", epi_week=convention)
    filters = parse_w53_filters({"week": requested}, organization, AT)

    assert _previous_filters(filters).week == expected
