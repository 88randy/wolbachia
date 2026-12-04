"""W53 full design: weekly trend, center/quadrant breakdown, isolation and bounded queries."""

from datetime import timedelta

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from organizations.models import Profile
from tests.lab_support import AT, actor_with_codes, lab_context
from tests.test_analytics_entomology_38 import READ, URL, authenticate, count_bag
from tests.test_core_b_27 import make_center, make_point, member_with, selected


def capture_weeks_ago(monkeypatch, weeks):
    monkeypatch.setattr("tests.ovitrap_support.CAPTURED", AT - timedelta(weeks=weeks, hours=1))


def move_to_new_center(context, code):
    quadrant, context.field.point = make_point(
        context.actor.organization, make_center(context.actor.organization, code), code
    )
    return quadrant


@pytest.mark.django_db
def test_trend_ends_at_selected_week_with_gaps_and_partial_marker(api_client, monkeypatch):
    context = lab_context(monkeypatch)
    count_bag(context, "W414-CURRENT-A", 6)
    count_bag(context, "W414-CURRENT-B", 0)
    capture_weeks_ago(monkeypatch, 2)
    count_bag(context, "W414-OLDER", 9)
    authenticate(api_client, context, monkeypatch)

    body = api_client.get(URL, {"week": "2026-W06", "weeks": 4}).json()

    trend = {item["week"]: item for item in body["trend"]}
    assert list(trend) == ["2026-W03", "2026-W04", "2026-W05", "2026-W06"]
    for gap in ("2026-W03", "2026-W05"):
        assert trend[gap]["readings"] == 0
        assert trend[gap]["eggs_per_counted"]["value"] is None
        assert trend[gap]["partial_week"] is False
    assert trend["2026-W04"]["eggs_per_counted"]["value"] == 9.0
    assert trend["2026-W04"]["link_filters"] == {"week": "2026-W04"}
    current = trend["2026-W06"]
    assert current["partial_week"] is True
    assert {key: current[key] for key in body["totals"]} == body["totals"]
    assert current["readings"] == 2


@pytest.mark.django_db
def test_breakdown_groups_by_quadrant_or_center_and_links_to_the_group(api_client, monkeypatch):
    context = lab_context(monkeypatch)
    first = count_bag(context, "W414-FIRST", 4).reading.ovitrap.sampling_point.block.quadrant
    second = move_to_new_center(context, "W414-SECOND")
    count_bag(context, "W414-SECOND-A", 10)
    count_bag(context, "W414-SECOND-B", 20)
    authenticate(api_client, context, monkeypatch)

    by_quadrant = api_client.get(URL, {"week": "2026-W06"}).json()["breakdown"]
    by_center = api_client.get(URL, {"week": "2026-W06", "group_by": "center"}).json()

    assert by_quadrant["group_by"] == "quadrant"
    rows = {row["group_id"]: row for row in by_quadrant["results"]}
    assert rows[str(first.pk)]["eggs"] == 4
    assert rows[str(second.pk)]["eggs_per_counted"]["value"] == 15.0
    assert rows[str(second.pk)]["link_filters"] == {
        "week": "2026-W06",
        "quadrant": str(second.pk),
    }
    centers = {row["group_code"]: row for row in by_center["breakdown"]["results"]}
    assert centers["W414-SECOND"]["counted"] == 2
    assert centers["W414-SECOND"]["link_filters"]["center"] == str(second.center_id)
    assert sum(row["eggs"] for row in centers.values()) == by_center["totals"]["eggs"]
    assert api_client.get(URL, {"group_by": "block"}).status_code == 400


@pytest.mark.django_db
def test_trend_and_breakdown_never_leave_the_grant_or_the_organization(
    api_client, monkeypatch, make_member, org_a, org_b
):
    context = lab_context(monkeypatch)
    inside = count_bag(context, "W414-INSIDE", 5).reading.ovitrap.sampling_point.block.quadrant
    move_to_new_center(context, "W414-OUTSIDE")
    count_bag(context, "W414-OUTSIDE-BAG", 900)
    reader = actor_with_codes(context, make_member, (READ,))
    profile = Profile.objects.get(memberships__user=reader.user)
    profile.scope = selected(centers=(inside.center_id,), quadrants=(inside.pk,))
    profile.save(update_fields=["scope"])
    monkeypatch.setattr("analytics.entomology_views.server_now", lambda: AT)
    api_client.force_authenticate(reader.user)

    body = api_client.get(URL, {"week": "2026-W06", "group_by": "center"}).json()

    assert [row["group_id"] for row in body["breakdown"]["results"]] == [str(inside.center_id)]
    assert body["trend"][-1]["eggs"] == 5
    other = org_b if context.actor.organization == org_a else org_a
    api_client.force_authenticate(member_with(make_member, other, (READ,)))
    foreign = api_client.get(URL, {"week": "2026-W06", "group_by": "center"}).json()
    assert foreign["breakdown"]["count"] == 0
    assert all(item["readings"] == 0 for item in foreign["trend"])
    profile.permission_codes = []
    profile.save(update_fields=["permission_codes"])
    api_client.force_authenticate(reader.user)
    assert api_client.get(URL, {"group_by": "center"}).status_code == 403


@pytest.mark.django_db
def test_trend_weeks_and_breakdown_groups_do_not_add_queries(api_client, monkeypatch):
    context = lab_context(monkeypatch)
    count_bag(context, "W414-QUERIES-0", 3)
    for index in range(1, 4):
        move_to_new_center(context, f"W414-QUERIES-{index}")
        count_bag(context, f"W414-QUERIES-BAG-{index}", index)
        capture_weeks_ago(monkeypatch, index)
    authenticate(api_client, context, monkeypatch)
    small = {"week": "2026-W06", "weeks": 1, "page_size": 1, "group_by": "center"}
    large = {**small, "weeks": 8, "page_size": 10}
    api_client.get(URL, small)
    api_client.get(URL, large)

    with CaptureQueriesContext(connection) as small_queries:
        first = api_client.get(URL, small).json()
    with CaptureQueriesContext(connection) as large_queries:
        full = api_client.get(URL, large).json()

    assert len(first["breakdown"]["results"]) == 1
    assert first["breakdown"]["next"] is not None
    assert "breakdown_page=2" in first["breakdown"]["next"]
    assert len(full["breakdown"]["results"]) == 2
    assert len(full["trend"]) == 8
    assert [item["readings"] for item in full["trend"][-4:]] == [0, 1, 1, 2]
    assert len(large_queries) == len(small_queries)
