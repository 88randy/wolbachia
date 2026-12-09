"""#457: MetricSnapshot freezes a weekly figure through the live selector; revisions are append-only.

All numbers are synthetic worked fixtures. Approved scientific (official) figures are not
available here: they need the owner's source and are not invented.
"""

import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import pytest
from django.db import DatabaseError, close_old_connections, connection, transaction

from analytics import permissions as analytics_permissions
from analytics import services
from analytics.models import MetricSnapshot
from core.exceptions import ImmutableRecordError
from core.time import epi_week_start_of, server_now
from lab.larval.permissions import ADMIN_CODES as LARVAL_ADMIN_CODES
from lab.permissions import SAMPLE_READ
from organizations.exceptions import AdministrationBusyError
from organizations.models import Membership
from tests.test_analytics_prevalence_122 import assay
from tests.test_core_b_27 import member_with, selected
from tests.test_lab_larval_119 import ALL_METRICS, SURVEYS, create, enable, make_quadrant
from tests.test_lab_samples_b_21 import samples_context as sample_context_fixture

samples_context = sample_context_fixture
pytestmark = pytest.mark.django_db

URL = "/api/v1/metric-snapshots/"
LARVAL_DASHBOARD = "/api/v1/dashboards/larval/"
CODES = (*LARVAL_ADMIN_CODES, *analytics_permissions.ADMIN_CODES, SAMPLE_READ)
# Second survey of the worked example: 60 houses, 9 positive; 45 containers, 9 positive; 23 pupae.
SECOND = {
    "surveyed_on": "2026-01-28",
    "houses_inspected": 60,
    "houses_positive": 9,
    "containers_inspected": 45,
    "containers_positive": 9,
    "total_pupae": 23,
    "houses_positive_pupae": 7,
}
WEEK = {"epi_year": 2026, "epi_week": 5}  # 2026-01-26 .. 2026-02-01 (ISO)


@pytest.fixture
def setup(api_client, org_a, make_member):
    user = member_with(make_member, org_a, CODES)
    api_client.force_authenticate(user)
    center, quadrant = make_quadrant(org_a, "a")
    enable(api_client, ALL_METRICS)
    create(api_client, quadrant)  # 2026-01-26: 40 houses, 17 pupae
    create(api_client, quadrant, **SECOND)
    return api_client, org_a, center, quadrant, user


def freeze(client, metric="ipp", **values):
    return client.post(URL, {"metric": metric, **WEEK, **values}, format="json")


def test_epi_week_start_of_handles_year_boundaries_and_missing_weeks():
    assert epi_week_start_of(2026, 1, "iso") == date(2025, 12, 29)
    assert epi_week_start_of(2025, 53, "iso") is None  # 2025 has 52 ISO weeks
    assert epi_week_start_of(2020, 53, "iso") == date(2020, 12, 28)
    assert epi_week_start_of(2026, 1, "mmwr") == date(2026, 1, 4)
    assert epi_week_start_of(2025, 53, "mmwr") == date(2025, 12, 28)
    assert epi_week_start_of(2026, 54, "iso") is None


def test_freeze_stores_exact_sums_from_the_live_selector(setup):
    client, org, _, quadrant, user = setup

    response = freeze(client, quadrant=str(quadrant.pk))

    assert response.status_code == 201, response.content
    body = response.json()
    # IPP = 100 * (17 + 23) / (40 + 60) = 40.0 (sums, never an average of indices).
    assert (body["numerator"], body["denominator"], body["value"]) == (40, 100, 40.0)
    assert (body["metric"], body["epi_year"], body["epi_week"], body["revision"]) == (
        "ipp",
        2026,
        5,
        1,
    )
    assert body["exclusions"] == {"voided": 0}
    assert body["reason"] == ""
    assert body["center"] == str(quadrant.center_id)  # a lone quadrant stores its own center
    assert body["protocol_version"] == "op08-historical-v1"
    assert body["epi_convention"] == org.epi_week
    assert body["quadrant"] == str(quadrant.pk)
    assert body["created_by"] == str(user.pk)
    assert body["partial"] is False


def test_zero_denominator_stores_null_value_never_zero(setup):
    client, *_ = setup

    body = freeze(client, "breteau", epi_year=2026, epi_week=10).json()

    assert (body["numerator"], body["denominator"], body["value"]) == (0, 0, None)
    assert body["reason"] == "zero_denominator"


def test_an_unadopted_metric_keeps_its_counts_and_explains_the_null_value(setup):
    client, *_ = setup
    enable(client, ["ipp"])  # icp is no longer adopted

    body = freeze(client, "icp").json()

    assert (body["numerator"], body["denominator"], body["value"]) == (15, 100, None)
    assert body["reason"] == "protocol_not_verified"


def test_a_week_across_the_epi_year_boundary_is_one_snapshot(setup):
    client, _, _, quadrant, _ = setup
    for day in ("2025-12-31", "2026-01-02"):  # both in ISO 2026-W01 (2025-12-29 .. 2026-01-04)
        create(client, quadrant, surveyed_on=day, houses_inspected=10, houses_positive=1)

    body = freeze(client, "icp", epi_year=2026, epi_week=1).json()

    assert (body["numerator"], body["denominator"], body["value"]) == (2, 20, 10.0)


def test_unknown_week_and_metric_are_coded_validation_errors(setup):
    client, *_ = setup

    week = freeze(client, epi_year=2025, epi_week=53).json()
    metric = freeze(client, "nope").json()
    end_of_calendar = freeze(client, epi_year=9999, epi_week=52)

    assert week["fields"]["epi_week"][0]["code"] == "invalid_epi_week"
    assert end_of_calendar.status_code == 400
    assert end_of_calendar.json()["fields"]["epi_week"][0]["code"] == "invalid_epi_week"
    assert metric["fields"]["metric"][0]["code"] == "invalid_choice"


def test_voiding_a_source_after_freeze_leaves_the_snapshot_and_refreeze_appends(setup):
    client, _, _, quadrant, _ = setup
    first = freeze(client).json()
    survey = client.get(SURVEYS, {"date_from": "2026-01-28", "date_to": "2026-01-28"}).json()
    survey_id = survey["results"][0]["id"]
    assert (
        client.post(
            f"{SURVEYS}{survey_id}/void/", {"reason": "entered twice by mistake"}, format="json"
        ).status_code
        == 204
    )

    live = client.get(
        LARVAL_DASHBOARD,
        {"date_from": "2026-01-26", "date_to": "2026-02-01", "granularity": "week"},
    ).json()["figures"]["ipp"]
    listed = client.get(URL, {"metric": "ipp", **WEEK}).json()["results"]
    second = freeze(client).json()

    assert (live["numerator"], live["denominator"], live["value"]) == (17, 40, 42.5)
    assert [(row["revision"], row["numerator"], row["value"]) for row in listed] == [(1, 40, 40.0)]
    assert listed[0]["id"] == first["id"]
    assert (second["revision"], second["numerator"], second["value"]) == (2, 17, 42.5)
    assert second["exclusions"] == {"voided": 1}
    again = client.get(URL, {"metric": "ipp", **WEEK}).json()["results"]
    assert [(row["revision"], row["numerator"]) for row in again] == [(2, 17), (1, 40)]


def test_list_filters_by_area_week_and_metric(setup):
    client, _, center, quadrant, _ = setup
    freeze(client, quadrant=str(quadrant.pk))
    freeze(client, "icpp")
    freeze(client, epi_year=2026, epi_week=6)

    def names(**query):
        return [row["metric"] for row in client.get(URL, query).json()["results"]]

    assert sorted(names()) == ["icpp", "ipp", "ipp"]
    assert names(epi_week=6) == ["ipp"]
    assert names(metric="icpp") == ["icpp"]
    assert names(quadrant=str(quadrant.pk)) == ["ipp"]
    assert names(center=str(center.pk)) == ["ipp"]  # only the quadrant row; org-wide has no center


def test_snapshot_rows_cannot_be_updated_or_deleted(setup):
    client, *_ = setup
    row = MetricSnapshot.objects.get(pk=freeze(client).json()["id"])

    row.numerator = 1
    with pytest.raises(ImmutableRecordError):
        row.save()
    with pytest.raises(ImmutableRecordError):
        MetricSnapshot.objects.filter(pk=row.pk).update(numerator=1)
    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute("DELETE FROM analytics_metricsnapshot")


# --- Isolation and permissions ------------------------------------------------------------


def test_a_foreign_organization_cannot_list_or_freeze(setup, org_b, make_member, api_client):
    client, _, _, quadrant, _ = setup
    freeze(client)
    outsider = member_with(make_member, org_b, CODES)
    api_client.force_authenticate(outsider)

    assert api_client.get(URL).json()["results"] == []
    assert freeze(api_client, quadrant=str(quadrant.pk)).status_code == 404


def test_missing_permissions_are_forbidden(setup, org_a, make_member, api_client):
    read_only = member_with(
        make_member, org_a, (*LARVAL_ADMIN_CODES, analytics_permissions.SNAPSHOT_READ)
    )
    no_source = member_with(make_member, org_a, analytics_permissions.ADMIN_CODES)
    api_client.force_authenticate(read_only)
    assert freeze(api_client).status_code == 403
    assert api_client.get(URL).status_code == 200
    api_client.force_authenticate(no_source)
    assert freeze(api_client).status_code == 403
    assert freeze(api_client, "prevalence").status_code == 403  # no sample.read


def test_a_scoped_grant_cannot_freeze_the_whole_organization(setup, org_a, make_member, api_client):
    _, _, center, quadrant, _ = setup
    scope = selected(centers=[center.pk], quadrants=[quadrant.pk])
    scoped_user = member_with(make_member, org_a, CODES, scope=scope)
    api_client.force_authenticate(scoped_user)

    whole = freeze(api_client)
    own = freeze(api_client, center=str(center.pk), quadrant=str(quadrant.pk))

    assert whole.status_code == 403
    assert own.status_code == 201, own.content


def test_prevalence_without_samples_freezes_a_null_value(setup):
    client, *_ = setup

    body = freeze(client, "prevalence", epi_year=2026, epi_week=10).json()

    assert (body["numerator"], body["denominator"], body["value"]) == (0, 0, None)
    assert body["protocol_version"] == "OP10-v1"
    assert set(body["exclusions"]) >= {"unreceived", "invalid"}
    assert body["reason"] == "zero_denominator"


def test_the_list_hides_a_metric_whose_source_dashboard_the_reader_cannot_see(
    setup, org_a, make_member, api_client
):
    client, *_ = setup
    freeze(client)
    freeze(client, "prevalence")
    supervisor = member_with(
        make_member, org_a, (*analytics_permissions.SUPERVISOR_CODES, *LARVAL_ADMIN_CODES)
    )
    api_client.force_authenticate(supervisor)

    rows = api_client.get(URL).json()["results"]

    assert [row["metric"] for row in rows] == ["ipp"]  # no analytics.wolbachia.read
    assert api_client.get("/api/v1/dashboards/prevalence/").status_code == 403


def test_a_center_scoped_reader_lists_only_its_own_area(setup, org_a, make_member, api_client):
    client, _, center, quadrant, _ = setup
    _, other = make_quadrant(org_a, "b")
    freeze(client, quadrant=str(quadrant.pk))
    freeze(client, quadrant=str(other.pk))
    freeze(client)  # whole organization
    scope = selected(centers=[center.pk], quadrants=[quadrant.pk])
    api_client.force_authenticate(member_with(make_member, org_a, CODES, scope=scope))

    rows = api_client.get(URL).json()["results"]

    assert [(row["center"], row["quadrant"]) for row in rows] == [
        (str(center.pk), str(quadrant.pk))
    ]


def test_a_lone_quadrant_uses_its_center_and_a_mismatch_is_refused(setup, org_a):
    client, _, center, quadrant, _ = setup
    other_center, _ = make_quadrant(org_a, "b")

    first = freeze(client, quadrant=str(quadrant.pk)).json()
    again = freeze(client, quadrant=str(quadrant.pk), center=str(center.pk)).json()
    mismatch = freeze(client, quadrant=str(quadrant.pk), center=str(other_center.pk))

    assert (first["center"], first["revision"]) == (str(center.pk), 1)
    assert again["revision"] == 2  # one chain for the area, however it was addressed
    assert mismatch.status_code == 400
    assert mismatch.json()["fields"]["quadrant"][0]["code"] == "center_mismatch"
    with pytest.raises(DatabaseError), transaction.atomic():
        MetricSnapshot.objects.create(
            organization=org_a,
            created_by=Membership.objects.filter(organization=org_a).first().user,
            metric="ipp",
            quadrant=quadrant,
            epi_year=2026,
            epi_week=5,
            epi_convention="iso",
            numerator=0,
            denominator=0,
            protocol_version="x",
            partial=False,
            cutoff=server_now(),
            revision=9,
        )


def test_prevalence_freezes_a_real_numerator_with_its_exclusions(
    samples_context, make_member, api_client
):
    context = samples_context
    positive = assay(context, "SNAPSHOT-POSITIVE", "positive")
    assay(context, "SNAPSHOT-NEGATIVE", "negative")
    assay(context, "SNAPSHOT-INVALID", "invalid")
    assay(context, "SNAPSHOT-UNRECEIVED", "unreceived")
    user = member_with(
        make_member,
        context.actor.organization,
        (*analytics_permissions.ADMIN_CODES, SAMPLE_READ),
    )
    api_client.force_authenticate(user)

    body = freeze(
        api_client, "prevalence", epi_year=2026, epi_week=6, quadrant=str(positive.quadrant_id)
    )

    assert body.status_code == 201, body.content
    row = body.json()
    assert (row["numerator"], row["denominator"], row["value"], row["reason"]) == (1, 2, 50.0, "")
    assert row["exclusions"]["invalid"] == 1
    assert row["exclusions"]["unreceived"] == 1
    assert row["center"] == str(positive.center_id)


# --- Concurrency --------------------------------------------------------------------------


@pytest.mark.django_db(transaction=True)
def test_contending_freezes_never_share_a_revision(setup, monkeypatch):
    client, org, _, _, user = setup
    membership = Membership.objects.get(user=user, organization=org)
    reached, release = threading.Event(), threading.Event()
    original = services._figure

    def parked(*args):
        result = original(*args)
        if threading.current_thread().name.startswith("freeze-winner"):
            reached.set()
            assert release.wait(timeout=10)
        return result

    monkeypatch.setattr(services, "_figure", parked)

    def winner():
        close_old_connections()
        try:
            return services.freeze_metric(membership, "ipp", 2026, 5).revision
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=1, thread_name_prefix="freeze-winner") as pool:
        future = pool.submit(winner)
        try:
            assert reached.wait(timeout=10)
            with pytest.raises(AdministrationBusyError):
                services.freeze_metric(membership, "ipp", 2026, 5)
            busy = freeze(client)
            assert busy.status_code == 429
            assert busy.json()["code"] == "administration_in_progress"
        finally:
            release.set()
        assert future.result(timeout=10) == 1
    assert services.freeze_metric(membership, "ipp", 2026, 5).revision == 2
    revisions = MetricSnapshot.objects.filter(metric="ipp").values_list("revision", flat=True)
    assert sorted(revisions) == [1, 2]
