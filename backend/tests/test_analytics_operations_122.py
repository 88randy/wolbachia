"""Operations figures round-trip their exact independently authorized source cohorts."""

from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from analytics.filters import DashboardFilters
from tests.test_core_b_27 import make_center, make_point, member_with

WINDOW = {"date_from": "2026-02-04", "date_to": "2026-02-04", "granularity": "day"}
NOW = datetime(2026, 2, 5, 18, tzinfo=UTC)
READ = "analytics.operations.read"
URL = "/api/v1/dashboards/operations/"


@pytest.mark.django_db
@pytest.mark.parametrize("day", ["0001-01-01", "9999-12-31"])
def test_operation_and_source_ranges_reject_unsafe_calendar_limits(
    api_client, org_a, make_member, day
):
    api_client.force_authenticate(
        member_with(make_member, org_a, (READ, "schedule.read", "incident.read", "shift.read"))
    )
    query = {"date_from": day, "date_to": day, "granularity": "day"}
    response = api_client.get(URL, query)
    assert response.status_code == 400
    source = api_client.get(
        "/api/v1/schedule/", {**query, "dashboard": "operations", "cohort": "planned"}
    )
    assert source.status_code == 400
    assert source.json()["fields"] == response.json()["fields"]


@pytest.mark.django_db
def test_fuel_source_rejects_a_quadrant_instead_of_ignoring_it(api_client, org_a, make_member):
    quadrant, _point = make_point(org_a, make_center(org_a, "FUEL-Q-C"), "FUEL-Q-P")
    api_client.force_authenticate(
        member_with(make_member, org_a, (READ, "shift.read", "motorcycle.read"))
    )
    response = api_client.get(
        "/api/v1/fuel-loads/",
        {**WINDOW, "dashboard": "operations", "cohort": "fuel", "quadrant": str(quadrant.pk)},
    )
    assert response.status_code == 400
    assert response.json()["fields"]["quadrant"][0]["code"] == "not_applicable"


@pytest.mark.django_db
def test_operations_figures_use_exact_task_list_and_unknown_coverage(
    api_client, org_a, make_member, monkeypatch
):
    from scheduling.models import ScheduledTask

    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    user = member_with(make_member, org_a, (READ, "schedule.read"))
    quadrant, point = make_point(org_a, make_center(org_a, "OPS-C"), "OPS-P")
    api_client.force_authenticate(user)
    empty = api_client.get(URL, WINDOW)
    assert empty.status_code == 200
    assert empty.json()["figures"]["coverage"]["reason"] == "zero_denominator"
    ScheduledTask.objects.create(
        organization=org_a, point=point, due_date=date(2026, 2, 4), action="check"
    )
    figures = api_client.get(URL, {**WINDOW, "quadrant": str(quadrant.pk)}).json()["figures"]
    assert figures["coverage"]["value"] == 0
    assert figures["coverage"]["numerator"] == 0
    assert figures["coverage"]["denominator"] == 1
    for key in ("tasks_planned", "tasks_done", "coverage"):
        figure = figures[key]
        linked = api_client.get(figure["source_endpoint"], figure["link_filters"])
        assert linked.status_code == 200, linked.content
        expected = figure["denominator"] if key == "coverage" else figure["numerator"]
        assert linked.json()["count"] == expected
    assert figures["supply"]["reason"] == "missing_source_endpoint"
    assert figures["sync"]["reason"] == "missing_source_endpoint"
    assert figures["fuel_litres_per_km"]["reason"] == "quadrant_not_applicable"


@pytest.mark.django_db
@pytest.mark.parametrize("area", ["center", "quadrant"])
def test_operations_area_filters_include_release_point_tasks(
    api_client, org_a, make_member, monkeypatch, area
):
    from geography.models import ReleasePoint, ReleasePointVersion
    from scheduling.models import ScheduledTask

    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    api_client.force_authenticate(member_with(make_member, org_a, (READ, "schedule.read")))
    places = []
    for code in ("RELEASE-A", "RELEASE-B"):
        center = make_center(org_a, code)
        quadrant, _point = make_point(org_a, center, f"{code}-P")
        release_point = ReleasePoint.objects.create(
            organization=org_a, quadrant=quadrant, code=f"{code}-RP"
        )
        version = ReleasePointVersion.objects.create(
            organization=org_a,
            point=release_point,
            location=[-99.0, 19.0],
            version=1,
            effective_from=NOW - timedelta(days=2),
        )
        task = ScheduledTask.objects.create(
            organization=org_a,
            release_point=release_point,
            release_point_version=version,
            due_date=date(2026, 2, 4),
            action="release",
        )
        places.append((center, quadrant, task))
    assert api_client.get(URL, WINDOW).json()["figures"]["tasks_planned"]["numerator"] == 2
    center, quadrant, task = places[0]

    response = api_client.get(
        URL, {**WINDOW, area: str(center.pk if area == "center" else quadrant.pk)}
    )

    assert response.status_code == 200, response.content
    figure = response.json()["figures"]["tasks_planned"]
    assert figure["numerator"] == 1
    source = api_client.get(figure["source_endpoint"], figure["link_filters"])
    assert source.status_code == 200, source.content
    assert source.json()["count"] == 1
    assert [row["id"] for row in source.json()["dashboard_sources"]] == [str(task.pk)]


@pytest.mark.django_db
def test_source_read_permission_is_independent_and_foreign_filters_are_hidden(
    api_client, org_a, org_b, make_member
):
    from analytics.operations_selectors import operations_dashboard
    from organizations.models import Membership

    user = member_with(make_member, org_a, (READ,))
    member = Membership.objects.get(user=user, organization=org_a)
    filters = DashboardFilters(date(2026, 2, 4), date(2026, 2, 4), "day", None, None)
    figures = operations_dashboard(member, filters, NOW)["figures"]
    assert figures["coverage"]["reason"] == "source_permission_denied"
    foreign = make_center(org_b, "OPS-FOREIGN")
    api_client.force_authenticate(user)
    assert api_client.get(URL, {**WINDOW, "center": str(foreign.pk)}).status_code == 404


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("permission", "metrics", "endpoint", "cohort", "area"),
    [
        (
            "schedule.read",
            ("tasks_planned", "tasks_done", "coverage"),
            "/schedule/",
            "planned",
            "center",
        ),
        (
            "schedule.read",
            ("tasks_planned", "tasks_done", "coverage"),
            "/schedule/",
            "planned",
            "quadrant",
        ),
        ("incident.read", ("incidents_open", "incidents_closed"), "/incidents/", "open", "center"),
        (
            "incident.read",
            ("incidents_open", "incidents_closed"),
            "/incidents/",
            "open",
            "quadrant",
        ),
        ("shift.read", ("couriers_in_field", "fuel_litres_per_km"), "/shifts/", "open", "center"),
        ("motorcycle.read", ("fuel_litres_per_km",), "/fuel-loads/", "fuel", "center"),
    ],
)
def test_source_scope_denies_only_its_figures_and_keeps_list_area_hidden(
    api_client, org_a, make_member, permission, metrics, endpoint, cohort, area
):
    from organizations.models import Membership, Profile
    from tests.test_core_b_27 import selected

    first, second = [make_center(org_a, code) for code in ("SOURCE-A", "SOURCE-B")]
    qa, _ = make_point(org_a, first, "SOURCE-PA")
    qb, _ = make_point(org_a, second, "SOURCE-PB")
    codes = {READ, "schedule.read", "incident.read", "shift.read", "motorcycle.read"}
    user = member_with(make_member, org_a, codes - {permission})
    member = Membership.objects.get(user=user, organization=org_a)
    member.profiles.add(
        Profile.objects.create(
            organization=org_a,
            slug="restricted-source",
            permission_codes=[permission],
            scope=selected((first.pk,), (qa.pk,)),
        )
    )
    api_client.force_authenticate(user)
    query = {**WINDOW, area: str(second.pk if area == "center" else qb.pk)}

    response = api_client.get(URL, query)

    assert response.status_code == 200, response.content
    figures = response.json()["figures"]
    for key in metrics:
        figure = figures[key]
        assert figure["reason"] == "source_permission_denied"
        assert figure["value"] is figure["numerator"] is figure["denominator"] is None
        assert figure["link_filters"] == {}
        assert figure["source_endpoint"] is None
        assert "numerator_link_filters" not in figure
        assert "denominator_link_filters" not in figure
    independent = "incidents_open" if permission == "schedule.read" else "tasks_planned"
    assert figures[independent]["value"] == 0
    assert figures[independent]["reason"] is None
    source_query = {**query, "dashboard": "operations", "cohort": cohort, "kind": "reported"}
    assert api_client.get(f"/api/v1{endpoint}", source_query).status_code == 404


@pytest.mark.django_db
def test_completed_task_figures_reuse_the_schedule_completion_projection(
    api_client, make_member, monkeypatch
):
    from scheduling.models import ScheduledTask
    from tests.ovitrap_support import envelope, ingest, setup_field

    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    field = setup_field()
    for day in (4, 5):
        ScheduledTask.objects.create(
            organization=field.batch.organization,
            point=field.point,
            due_date=date(2026, 2, day),
            action="place",
        )
    assert ingest(field, envelope(field)).status == "accepted"
    api_client.force_authenticate(
        member_with(make_member, field.batch.organization, (READ, "schedule.read"))
    )
    figures = api_client.get(URL, {**WINDOW, "date_to": "2026-02-05"}).json()["figures"]
    assert (figures["tasks_planned"]["value"], figures["tasks_done"]["value"]) == (2, 1)
    assert figures["tasks_planned"]["denominator"] is None
    assert figures["coverage"]["value"] == 50
    source = api_client.get(
        figures["coverage"]["source_endpoint"], figures["coverage"]["numerator_link_filters"]
    )
    assert source.status_code == 200
    assert source.json()["count"] == 1
    assert source.json()["results"] == []
    assert source.json()["dashboard_sources"][0]["is_completed"] is True


def fuel_fixture(shift, litres, *, provisional=False, **event_changes):
    from fleet.models import FuelLoad
    from tests.factories import FieldEventFactory

    source = FieldEventFactory(
        organization=shift.organization,
        created_by=shift.courier,
        device=shift.device,
        type="fuel.load",
        device_time=NOW + timedelta(days=3),
        **event_changes,
    )
    return FuelLoad.objects.create(
        organization=shift.organization,
        created_by=shift.courier,
        event=source,
        shift=shift,
        motorcycle=shift.motorcycle,
        litres=litres,
        amount="25.00",
        currency="MXN",
        odometer_km=12010,
        receipt_pending=True,
        is_full_refill=False,
        efficiency_status="unavailable",
        provisional=provisional,
    )


@pytest.mark.django_db
def test_fleet_counts_kilometres_and_exclusions_round_trip_exact_shift_open_cohort(
    api_client, org_a, make_member, monkeypatch
):
    from tests.factories import MotorcycleFactory, ShiftFactory

    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    center = make_center(org_a, "FLEET-C")
    at = datetime(2026, 2, 4, 18, tzinfo=UTC)
    bike = MotorcycleFactory(organization=org_a, center=center)
    closed = ShiftFactory(
        organization=org_a,
        motorcycle=bike,
        is_closed=True,
        opened_at_device=at,
        closed_at_device=at + timedelta(hours=8),
    )
    active = ShiftFactory(
        organization=org_a,
        motorcycle=MotorcycleFactory(organization=org_a, center=center),
        opened_at_device=at - timedelta(days=4),
    )
    fuel_fixture(closed, "4.000")
    fuel_fixture(closed, "12.000", provisional=True)
    fuel_fixture(
        closed,
        "20.000",
        voided_at=NOW,
        voided_by=closed.courier,
        void_reason_code="other",
        void_reason="Synthetic voided source",
    )
    fuel_fixture(closed, "30.000", status="in_review", status_code="clock_skew")
    outside = ShiftFactory(
        organization=org_a,
        motorcycle=MotorcycleFactory(organization=org_a, center=center),
        is_closed=True,
        opened_at_device=at - timedelta(days=2),
        closed_at_device=at - timedelta(days=1),
    )
    fuel_fixture(outside, "40.000")
    api_client.force_authenticate(
        member_with(make_member, org_a, (READ, "shift.read", "motorcycle.read"))
    )
    figures = api_client.get(URL, {**WINDOW, "center": str(center.pk)}).json()["figures"]
    in_field, fuel = figures["couriers_in_field"], figures["fuel_litres_per_km"]
    assert (in_field["value"], in_field["denominator"], in_field["temporal_basis"]) == (
        1,
        None,
        "current",
    )
    assert (fuel["numerator"], fuel["denominator"], fuel["value"]) == (4, 50, 0.08)
    assert fuel["exclusions"] == {"voided": 1, "unapplied": 1, "provisional": 1}
    linked = api_client.get(fuel["source_endpoint"], fuel["link_filters"])
    assert linked.status_code == 200, linked.content
    assert linked.json()["count"] == 1
    assert sum(Decimal(row["litres"]) for row in linked.json()["results"]) == fuel["numerator"]
    km = api_client.get(fuel["denominator_source_endpoint"], fuel["denominator_link_filters"])
    assert km.status_code == 200, km.content
    assert sum(row["dashboard_km"] for row in km.json()["dashboard_sources"]) == fuel["denominator"]
    shifts = api_client.get(in_field["source_endpoint"], in_field["link_filters"])
    assert shifts.status_code == 200
    assert shifts.json()["count"] == in_field["value"]
    assert shifts.json()["dashboard_sources"][0]["id"] == str(active.pk)
    for status in ("voided", "unapplied", "provisional"):
        excluded = api_client.get(
            fuel["source_endpoint"], {**fuel["link_filters"], "cohort": status}
        )
        assert excluded.status_code == 200
        assert excluded.json()["count"] == fuel["exclusions"][status]


@pytest.mark.django_db
def test_fleet_center_vector_never_combines_split_grants(
    api_client, org_a, make_member, monkeypatch
):
    from organizations.models import Membership, Profile, all_scope
    from shifts.models import ShiftMotorcycleUse
    from tests.factories import FieldEventFactory, MotorcycleFactory, ShiftFactory
    from tests.test_core_b_27 import selected

    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    centers = [make_center(org_a, code) for code in ("VECTOR-A", "VECTOR-B")]
    bikes = [MotorcycleFactory(organization=org_a, center=center) for center in centers]
    shift = ShiftFactory(
        organization=org_a, motorcycle=bikes[0], opened_at_device=NOW - timedelta(days=1)
    )
    original = shift.motorcycle_uses.get()
    change = FieldEventFactory(organization=org_a, created_by=shift.courier, device=shift.device)
    original.ended_event = change
    original.ended_at_device = NOW
    original.end_km = original.start_km + 10
    original.save(update_fields=["ended_event", "ended_at_device", "end_km"])
    historical = ShiftMotorcycleUse.objects.create(
        organization=org_a,
        shift=shift,
        motorcycle=bikes[1],
        sequence=2,
        started_event=change,
        started_at_device=NOW,
        start_km=12000,
        ended_event=FieldEventFactory(
            organization=org_a, created_by=shift.courier, device=shift.device
        ),
        ended_at_device=NOW,
        end_km=12010,
    )
    ShiftMotorcycleUse.objects.create(
        organization=org_a,
        shift=shift,
        motorcycle=bikes[0],
        sequence=3,
        started_event=historical.ended_event,
        started_at_device=NOW,
        start_km=12010,
    )
    codes = (READ, "shift.read", "motorcycle.read")
    user = member_with(make_member, org_a, codes, selected((centers[0].pk,)))
    member = Membership.objects.get(user=user, organization=org_a)
    member.scope = all_scope()
    member.save(update_fields=["scope"])
    api_client.force_authenticate(user)
    assert api_client.get(URL, WINDOW).json()["figures"]["couriers_in_field"]["value"] == 0
    member.profiles.add(
        Profile.objects.create(
            organization=org_a,
            slug="vector-b",
            label_es="Vector B",
            permission_codes=list(codes),
            scope=selected((centers[1].pk,)),
        )
    )
    assert api_client.get(URL, WINDOW).json()["figures"]["couriers_in_field"]["value"] == 0
    links = {
        "dashboard": "operations",
        "cohort": "open",
        "date_from": "2026-02-04",
        "date_to": "2026-02-04",
    }
    assert api_client.get("/api/v1/shifts/", links).json()["count"] == 0
    profile = member.profiles.first()
    profile.scope = selected(tuple(center.pk for center in centers))
    profile.save(update_fields=["scope"])
    assert api_client.get(URL, WINDOW).json()["figures"]["couriers_in_field"]["value"] == 1


@pytest.mark.django_db
def test_incident_figures_use_current_open_and_creation_window_for_closed(
    api_client, make_member, monkeypatch
):
    from incidents.models import IncidentEvent
    from incidents.services import report
    from tests.ovitrap_support import setup_field
    from tests.test_incidents_b_06 import configured

    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    case = configured(setup_field())
    incidents = []
    for at in (NOW - timedelta(days=10), NOW - timedelta(days=1), NOW - timedelta(days=5)):
        monkeypatch.setattr("incidents.services.server_now", lambda at=at: at)
        incidents.append(report(case.actor, case.data))
    for incident in incidents[1:]:
        previous = incident.events.get()
        IncidentEvent.objects.create(
            organization=case.actor.organization,
            created_by=case.actor.user,
            actor_kind="human",
            incident=incident,
            revision=2,
            action="close",
            state="closed",
            owner=previous.owner,
            stage=previous.stage,
            severity=previous.severity,
            stage_entered_at=NOW,
            deadline=None,
            last_reminder_at=NOW,
        )
    api_client.force_authenticate(
        member_with(make_member, case.actor.organization, (READ, "incident.read"))
    )
    figures = api_client.get(URL, WINDOW).json()["figures"]
    assert figures["incidents_open"]["value"] == 1
    assert figures["incidents_closed"]["value"] == 1
    for key, incident in (("incidents_open", incidents[0]), ("incidents_closed", incidents[1])):
        figure = figures[key]
        assert figure["denominator"] is None
        assert figure["exclusions"] == {}
        page = api_client.get(figure["source_endpoint"], figure["link_filters"])
        assert page.status_code == 200, page.content
        assert page.json()["count"] == figure["numerator"]
        assert page.json()["dashboard_sources"][0]["id"] == str(incident.pk)


@pytest.mark.django_db
def test_task_dashboard_and_source_never_combine_center_and_quadrant_grants(
    api_client, org_a, make_member, monkeypatch
):
    from organizations.models import Membership, Profile, all_scope, default_scope
    from scheduling.models import ScheduledTask
    from tests.test_core_b_27 import selected

    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    first, second = [make_center(org_a, code) for code in ("SCOPE-A", "SCOPE-B")]
    qa, point = make_point(org_a, first, "SCOPE-PA")
    qb, _ = make_point(org_a, second, "SCOPE-PB")
    ScheduledTask.objects.create(
        organization=org_a, point=point, action="check", due_date=date(2026, 2, 4)
    )
    user = member_with(make_member, org_a, (READ, "schedule.read"))
    member = Membership.objects.get(user=user, organization=org_a)
    original = member.profiles.get()
    original.scope = selected((first.pk,), (qb.pk,))
    original.save(update_fields=["scope"])
    member.profiles.add(
        Profile.objects.create(
            organization=org_a,
            slug="scope-split",
            permission_codes=[READ, "schedule.read"],
            scope=selected((second.pk,), (qa.pk,)),
        )
    )
    api_client.force_authenticate(user)
    figure = api_client.get(URL, WINDOW).json()["figures"]["tasks_planned"]
    assert figure["value"] == 0
    assert api_client.get(figure["source_endpoint"], figure["link_filters"]).json()["count"] == 0
    original.scope = selected((first.pk,), (qa.pk,))
    original.save(update_fields=["scope"])
    assert api_client.get(URL, WINDOW).json()["figures"]["tasks_planned"]["value"] == 1
    for scope in (default_scope(), {**all_scope(), "quadrants": {"mode": "selected", "ids": []}}):
        member.scope = scope
        member.save(update_fields=["scope"])
        assert api_client.get(URL, WINDOW).json()["figures"]["tasks_planned"]["value"] == 0


@pytest.mark.django_db
def test_operations_query_count_does_not_grow_with_source_rows_or_page_size(
    api_client, org_a, make_member, monkeypatch
):
    from scheduling.models import ScheduledTask
    from tests.factories import MotorcycleFactory, ShiftFactory
    from tests.test_core_b_27 import selected

    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    center = make_center(org_a, "BUDGET-C")
    quadrant, point = make_point(org_a, center, "BUDGET-P")
    codes = (READ, "schedule.read", "shift.read", "motorcycle.read", "incident.read")
    api_client.force_authenticate(
        member_with(make_member, org_a, codes, selected((center.pk,), (quadrant.pk,)))
    )

    def populate(index):
        ScheduledTask.objects.create(
            organization=org_a, point=point, action="check", due_date=date(2026, 2, 4 + index)
        )
        shift = ShiftFactory(
            organization=org_a,
            motorcycle=MotorcycleFactory(organization=org_a, center=center),
            is_closed=True,
            opened_at_device=NOW - timedelta(days=1),
            closed_at_device=NOW,
        )
        fuel_fixture(shift, "2.000")

    populate(0)
    query = {**WINDOW, "date_to": "2026-02-10", "center": str(center.pk)}
    api_client.get(URL, query)
    with CaptureQueriesContext(connection) as one:
        assert api_client.get(URL, query).status_code == 200
    for index in range(1, 6):
        populate(index)
    with CaptureQueriesContext(connection) as many:
        response = api_client.get(URL, query)
        assert response.status_code == 200
    assert len(one) == len(many)
    assert len(many) <= 25
    for figure_key in ("tasks_planned", "fuel_litres_per_km"):
        figure = response.json()["figures"][figure_key]
        endpoint, filters = figure["source_endpoint"], figure["link_filters"]
        api_client.get(endpoint, {**filters, "page_size": 1})
        with CaptureQueriesContext(connection) as small:
            assert api_client.get(endpoint, {**filters, "page_size": 1}).status_code == 200
        with CaptureQueriesContext(connection) as large:
            assert api_client.get(endpoint, {**filters, "page_size": 10}).status_code == 200
        assert len(small) == len(large)
        assert len(large) <= 20


@pytest.mark.django_db
def test_operations_uses_organization_local_shift_day_and_zero_distance_is_unknown(
    api_client, org_a, make_member, monkeypatch
):
    from tests.factories import MotorcycleFactory, ShiftFactory

    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    center = make_center(org_a, "LOCAL-C")
    org_a.epi_week = "mmwr"
    org_a.save(update_fields=["epi_week"])
    shift = ShiftFactory(
        organization=org_a,
        motorcycle=MotorcycleFactory(organization=org_a, center=center),
        is_closed=True,
        opened_at_device=datetime(2026, 1, 5, 1, tzinfo=UTC),
        closed_at_device=datetime(2026, 1, 5, 3, tzinfo=UTC),
        odometer_close_km=12000,
    )
    fuel_fixture(shift, "3.000")
    api_client.force_authenticate(
        member_with(make_member, org_a, (READ, "shift.read", "motorcycle.read"))
    )
    query = {"date_from": "2026-01-04", "date_to": "2026-01-04", "granularity": "week"}
    metric = api_client.get(URL, query).json()["figures"]["fuel_litres_per_km"]
    assert (metric["numerator"], metric["denominator"], metric["value"], metric["reason"]) == (
        3,
        0,
        None,
        "zero_denominator",
    )
    source = api_client.get(metric["source_endpoint"], metric["link_filters"])
    assert source.status_code == 200
    assert source.json()["count"] == 1
    next_day = api_client.get(
        URL, {**query, "date_from": "2026-01-05", "date_to": "2026-01-05"}
    ).json()["figures"]["fuel_litres_per_km"]
    assert (next_day["numerator"], next_day["denominator"], next_day["reason"]) == (
        0,
        0,
        "zero_denominator",
    )
