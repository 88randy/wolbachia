"""B-26 comparison figures keep the exact dashboard source cohort."""

from datetime import UTC, date, datetime

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from organizations.models import Membership, Profile, all_scope, default_scope
from tests.test_analytics_prevalence_122 import assay
from tests.test_core_b_27 import make_center, make_point, member_with, selected
from tests.test_lab_samples_b_21 import samples_context as samples_context_fixture

samples_context = samples_context_fixture
URL = "/api/v1/dashboards/compare/"
READ = "analytics.wolbachia.read"
SOURCE_READ = "sample.read"
WINDOW = {"date_from": "2026-02-04", "date_to": "2026-02-04"}
NOW = datetime(2026, 2, 5, 18, tzinfo=UTC)


@pytest.mark.django_db
def test_prevalence_comparison_matches_figures_and_linked_lists(
    api_client, samples_context, make_member
):
    context = samples_context
    assay(context, "COMPARE-POS", "positive")
    assay(context, "COMPARE-NEG", "negative")
    assay(context, "COMPARE-INVALID", "invalid")
    user = member_with(make_member, context.actor.organization, (READ, SOURCE_READ))
    api_client.force_authenticate(user)

    for group_by in ("center", "quadrant"):
        response = api_client.get(URL, {**WINDOW, "metric": "prevalence", "group_by": group_by})
        assert response.status_code == 200
        assert response["Cache-Control"] == "private, no-store"
        rows = response.json()["results"]
        measured = next(row for row in rows if row["figure"]["denominator"])
        figure = measured["figure"]
        assert (figure["numerator"], figure["denominator"], figure["value"]) == (1, 2, 50.0)
        assert figure["exclusions"]["invalid"] == 1
        dashboard = api_client.get("/api/v1/dashboards/prevalence/", figure["link_filters"]).json()
        assert dashboard["metric"]["exclusions"] == figure["exclusions"]
        assert dashboard["metric"]["value"] == figure["value"]
        assert (
            api_client.get("/api/v1/wolbachia-samples/", figure["link_filters"]).json()["count"]
            == 2
        )
        assert (
            api_client.get("/api/v1/wolbachia-samples/", figure["numerator_link_filters"]).json()[
                "count"
            ]
            == 1
        )
        assert measured["previous_figure"]["value"] is None
        assert measured["previous_figure"]["reason"] == "zero_denominator"


@pytest.mark.django_db
@pytest.mark.parametrize("metric", ["prevalence", "coverage"])
def test_comparison_pages_groups_without_changing_source_query_budget(
    api_client, org_a, make_member, monkeypatch, metric
):
    from scheduling.models import ScheduledTask

    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    for index in range(6):
        _quadrant, point = make_point(
            org_a, make_center(org_a, f"COMPARE-{index}"), f"CMP-P-{index}"
        )
        ScheduledTask.objects.create(
            organization=org_a, point=point, due_date=date(2026, 2, 4), action="check"
        )
    api_client.force_authenticate(
        member_with(
            make_member, org_a, (READ, SOURCE_READ, "analytics.operations.read", "schedule.read")
        )
    )
    query = {**WINDOW, "metric": metric, "group_by": "quadrant"}
    assert api_client.get(URL, {**query, "page": 0}).status_code == 400
    assert api_client.get(URL, {**query, "page_size": 201}).status_code == 400
    api_client.get(URL, {**query, "page_size": 1})
    with CaptureQueriesContext(connection) as small:
        first = api_client.get(URL, {**query, "page_size": 1})
    with CaptureQueriesContext(connection) as large:
        whole = api_client.get(URL, {**query, "page_size": 6})
    assert first.status_code == whole.status_code == 200
    assert first.json()["count"] == 6
    assert len(first.json()["results"]) == 1
    assert len(whole.json()["results"]) == 6
    assert len(small) == len(large)
    assert len(large) <= 24
    next_page = api_client.get(first.json()["next"]).json()
    assert next_page["results"][0]["id"] != first.json()["results"][0]["id"]
    figure = whole.json()["results"][0]["figure"]
    assert figure["value"] == (0 if metric == "coverage" else None)
    assert figure["bands"] == []
    assert figure["partial"] is False


@pytest.mark.django_db
def test_comparison_intersects_source_scope_and_hides_foreign_filters(
    api_client, org_a, org_b, make_member
):
    center = make_center(org_a, "CMP-ALLOWED")
    quadrant, _point = make_point(org_a, center, "CMP-ALLOWED")
    other, _point = make_point(org_b, make_center(org_b, "CMP-FOREIGN"), "CMP-FOREIGN")
    user = member_with(make_member, org_a, (READ, SOURCE_READ))
    membership = Membership.objects.get(user=user, organization=org_a)
    api_client.force_authenticate(user)
    query = {**WINDOW, "metric": "prevalence", "group_by": "quadrant"}
    assert api_client.get(URL, {**query, "quadrant": str(other.pk)}).status_code == 404
    profile = membership.profiles.get()
    profile.scope = selected([center.pk], [quadrant.pk])
    profile.save(update_fields=["scope"])
    assert api_client.get(URL, query).json()["count"] == 1
    membership.scope = default_scope()
    membership.save(update_fields=["scope"])
    assert api_client.get(URL, query).json()["count"] == 0
    membership.scope = all_scope()
    membership.save(update_fields=["scope"])
    profile.permission_codes = [READ]
    profile.save(update_fields=["permission_codes"])
    assert api_client.get(URL, query).status_code == 403


@pytest.mark.django_db
@pytest.mark.parametrize("day", ["0001-01-08", "9999-12-31"])
def test_comparison_calendar_limits_return_coded_error(api_client, org_a, make_member, day):
    api_client.force_authenticate(member_with(make_member, org_a, (READ, SOURCE_READ)))
    response = api_client.get(URL, {"metric": "prevalence", "date_from": day, "date_to": day})
    assert response.status_code == 400
    assert response.json()["code"] == "validation_error"


@pytest.mark.django_db
@pytest.mark.parametrize("group_by", ["center", "quadrant"])
def test_every_operation_comparison_reuses_its_dashboard_figure(
    api_client, org_a, make_member, monkeypatch, group_by
):
    from analytics.operations_selectors import METRICS
    from scheduling.models import ScheduledTask

    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    center = make_center(org_a, "CMP-OPS")
    quadrant, point = make_point(org_a, center, "CMP-OPS")
    ScheduledTask.objects.create(
        organization=org_a, point=point, due_date=date(2026, 2, 4), action="check"
    )
    api_client.force_authenticate(
        member_with(
            make_member,
            org_a,
            (
                "analytics.operations.read",
                "schedule.read",
                "shift.read",
                "motorcycle.read",
                "incident.read",
            ),
        )
    )
    area = {
        "center": str(center.pk),
        **({"quadrant": str(quadrant.pk)} if group_by == "quadrant" else {}),
    }
    dashboard = api_client.get("/api/v1/dashboards/operations/", {**WINDOW, **area}).json()[
        "figures"
    ]
    previous = api_client.get(
        "/api/v1/dashboards/operations/",
        {"date_from": "2026-02-03", "date_to": "2026-02-03", **area},
    ).json()["figures"]
    for metric in METRICS:
        response = api_client.get(URL, {**WINDOW, **area, "metric": metric, "group_by": group_by})
        assert response.status_code == 200, response.content
        row = response.json()["results"][0]
        figure = row["figure"]
        assert figure == dashboard[metric]
        if figure.get("temporal_basis") != "current":
            assert row["previous_figure"] == previous[metric]
            assert row["previous_value"] == previous[metric]["value"]


@pytest.mark.django_db
def test_current_state_comparison_has_no_historical_observation(
    api_client, org_a, make_member, monkeypatch
):
    from tests.factories import MotorcycleFactory, ShiftFactory

    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    center = make_center(org_a, "CMP-CURRENT")
    ShiftFactory(
        organization=org_a,
        motorcycle=MotorcycleFactory(organization=org_a, center=center),
        opened_at_device=NOW,
    )
    api_client.force_authenticate(
        member_with(
            make_member, org_a, ("analytics.operations.read", "shift.read", "incident.read")
        )
    )
    query = {
        "date_from": "2026-02-05",
        "date_to": "2026-02-05",
        "center": str(center.pk),
        "group_by": "center",
    }

    for metric, current_value in (("couriers_in_field", 1), ("incidents_open", 0)):
        response = api_client.get(URL, {**query, "metric": metric})

        assert response.status_code == 200, response.content
        row = response.json()["results"][0]
        assert row["figure"]["value"] == current_value
        assert row["figure"]["temporal_basis"] == "current"
        assert row["previous_value"] is None
        assert row["delta"] is None
        previous = row["previous_figure"]
        assert previous["value"] is previous["numerator"] is previous["denominator"] is None
        assert previous["reason"] == "historical_snapshot_unavailable"
        assert previous["link_filters"] == {}
        assert previous["source_endpoint"] is None


@pytest.mark.django_db
def test_comparison_split_grants_never_create_a_center_quadrant_pair(
    api_client, org_a, make_member
):
    center_a = make_center(org_a, "CMP-SPLIT-A")
    center_b = make_center(org_a, "CMP-SPLIT-B")
    quadrant_a, _point = make_point(org_a, center_a, "CMP-SPLIT-A")
    quadrant_b, _point = make_point(org_a, center_b, "CMP-SPLIT-B")
    user = member_with(make_member, org_a, (READ, SOURCE_READ))
    member = Membership.objects.get(user=user, organization=org_a)
    profile = member.profiles.get()
    profile.scope = selected([center_a.pk], [quadrant_b.pk])
    profile.save(update_fields=["scope"])
    second = Profile.objects.create(
        organization=org_a,
        slug="compare-split",
        label_es="Compare split",
        permission_codes=[READ, SOURCE_READ],
        scope=selected([center_b.pk], [quadrant_a.pk]),
    )
    member.profiles.add(second)
    api_client.force_authenticate(user)

    response = api_client.get(URL, {**WINDOW, "metric": "prevalence", "group_by": "quadrant"})

    assert response.status_code == 200
    assert response.json()["count"] == 0


@pytest.mark.django_db
@pytest.mark.parametrize("group_by", ["center", "quadrant"])
def test_operation_comparison_intersects_groups_with_source_read_scope(
    api_client, org_a, make_member, group_by
):
    center = make_center(org_a, "CMP-SOURCE-ALLOWED")
    quadrant, _point = make_point(org_a, center, "CMP-SOURCE-ALLOWED")
    other_center = make_center(org_a, "CMP-SOURCE-OTHER")
    other, _point = make_point(org_a, other_center, "CMP-SOURCE-OTHER")
    user = member_with(make_member, org_a, ("analytics.operations.read",))
    member = Membership.objects.get(user=user, organization=org_a)
    member.profiles.add(
        Profile.objects.create(
            organization=org_a,
            slug="compare-limited-source",
            permission_codes=["schedule.read"],
            scope=selected([center.pk], [quadrant.pk]),
        )
    )
    api_client.force_authenticate(user)
    query = {**WINDOW, "metric": "tasks_planned", "group_by": group_by}

    response = api_client.get(URL, query)

    assert response.status_code == 200
    assert response.json()["count"] == 1
    figure = response.json()["results"][0]["figure"]
    assert (
        api_client.get(figure["source_endpoint"], figure["link_filters"]).json()["count"]
        == figure["value"]
    )
    assert api_client.get(URL, {**query, "center": str(other_center.pk)}).status_code == 404
    assert api_client.get(URL, {**query, "quadrant": str(other.pk)}).status_code == 404
