"""B-26 prevalence: traceable valid assays under intersected current read authority."""

from dataclasses import replace
from datetime import UTC, date, datetime
from uuid import uuid4

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from analytics.charts import wilson_interval
from core.time import epi_week_label
from lab.samples.models import WolbachiaSample
from organizations.models import Profile, all_scope, default_scope
from tests.ovitrap_support import envelope, ingest
from tests.releases_support import accept_release, grant_release_codes, release_setup
from tests.sync_support import event
from tests.test_core_b_27 import make_center, make_point, member_with, selected
from tests.test_lab_samples_b_21 import collect, result_values, sample_command
from tests.test_lab_samples_b_21 import samples_context as sample_context_fixture

samples_context = sample_context_fixture

URL = "/api/v1/dashboards/prevalence/"
READ = "analytics.wolbachia.read"
SOURCE_READ = "sample.read"
WINDOW = {"date_from": "2026-02-04", "date_to": "2026-02-04", "granularity": "day"}
NOW = datetime(2026, 2, 5, 18, tzinfo=UTC)


def assay(context, code, outcome):
    sample, _capture = collect(context, code=code)
    if outcome == "unreceived":
        return sample
    sample_command(context, sample, "receive")
    if outcome != "missing":
        status = "valid" if outcome in {"positive", "negative"} else outcome
        result = outcome if status == "valid" else None
        sample_command(context, sample, "results", **result_values(context, status, result))
    return sample


def authenticate_reader(api_client, context, make_member):
    user = member_with(make_member, context.actor.organization, (READ, SOURCE_READ))
    api_client.force_authenticate(user)
    return user


@pytest.mark.django_db
def test_empty_prevalence_is_unknown_with_complete_figure_contract(
    api_client, org_a, make_member, monkeypatch
):
    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    api_client.force_authenticate(member_with(make_member, org_a, (READ, SOURCE_READ)))

    response = api_client.get(URL, WINDOW)

    assert response.status_code == 200
    assert response["Cache-Control"] == "private, no-store"
    metric = response.json()["metric"]
    assert metric["value"] is None
    assert metric["numerator"] == metric["denominator"] == metric["n"] == 0
    assert metric["unit"] == "percent"
    assert metric["reason"] == "zero_denominator"
    assert metric["confidence_interval"] == {
        "method": "wilson",
        "level": 0.95,
        "lower": None,
        "upper": None,
    }
    assert metric["bands"] == []
    assert metric["partial"] is False
    assert metric["internal_target"] == {
        "value": 80,
        "unit": "percent",
        "informational": True,
        "version": "OP10-v1",
    }
    assert metric["cutoff"] == response.json()["cutoff"]
    assert response.json()["series"][0]["metric"]["value"] is None


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("day", "convention", "expected"),
    [
        ("0001-01-01", "iso", 400),
        ("0001-01-08", "mmwr", 200),
        ("9999-12-30", "iso", 200),
        ("9999-12-30", "mmwr", 200),
    ],
)
def test_calendar_limits_do_not_overflow_into_server_errors(
    api_client, org_a, make_member, day, convention, expected
):
    org_a.epi_week = convention
    org_a.save(update_fields=["epi_week"])
    api_client.force_authenticate(member_with(make_member, org_a, (READ, SOURCE_READ)))

    response = api_client.get(URL, {"date_from": day, "date_to": day, "granularity": "week"})

    assert response.status_code == expected
    if expected == 400:
        assert response.json()["fields"]["date_from"][0]["code"] == "out_of_range"


@pytest.mark.django_db
def test_valid_assays_exclusions_and_source_links_describe_the_same_cohort(
    api_client, samples_context, make_member
):
    context = samples_context
    positive = assay(context, "PREVALENCE-POSITIVE", "invalid")
    sample_command(
        context,
        positive,
        "results",
        **result_values(context, "valid", "positive", positive.attempts.get().pk),
    )
    negative = assay(context, "PREVALENCE-NEGATIVE", "negative")
    assay(context, "PREVALENCE-INVALID", "invalid")
    assay(context, "PREVALENCE-DISPUTED", "disputed")
    assay(context, "PREVALENCE-UNRECEIVED", "unreceived")
    assay(context, "PREVALENCE-MISSING", "missing")
    voided, capture = collect(context, code="PREVALENCE-VOIDED")
    correction = envelope(
        context.field,
        "record.void",
        voids_event_id=capture.id,
        device_time=context.clock["now"],
        payload={"reason_code": "other", "reason": "Void synthetic unreceived sample"},
    )
    assert ingest(context.field, correction).status == "accepted"
    authenticate_reader(api_client, context, make_member)
    query = {**WINDOW, "center": str(positive.center_id), "quadrant": str(positive.quadrant_id)}

    response = api_client.get(URL, query)

    assert response.status_code == 200
    metric = response.json()["metric"]
    assert (metric["value"], metric["numerator"], metric["denominator"], metric["n"]) == (
        50.0,
        1,
        2,
        2,
    )
    assert metric["reason"] is None
    assert metric["exclusions"] == {
        "invalid": 1,
        "disputed": 1,
        "unreceived": 1,
        "missing_result": 1,
        "voided": 1,
        "unapplied": 0,
    }
    assert metric["confidence_interval"] == {
        "method": "wilson",
        "level": 0.95,
        "lower": 9.5,
        "upper": 90.5,
    }
    assert metric["link_filters"] == {
        "dashboard": "prevalence",
        "date_from": "2026-02-04",
        "date_to": "2026-02-04",
        "center": str(positive.center_id),
        "quadrant": str(positive.quadrant_id),
        "cohort_status": "valid",
    }
    assert metric["numerator_link_filters"] == {
        **metric["link_filters"],
        "cohort_status": "positive",
    }
    listed = api_client.get("/api/v1/wolbachia-samples/", metric["link_filters"])
    numerator = api_client.get("/api/v1/wolbachia-samples/", metric["numerator_link_filters"])
    assert listed.status_code == numerator.status_code == 200
    assert {row["id"]: row["result_status"] for row in listed.json()["results"]} == {
        str(positive.pk): "positive",
        str(negative.pk): "negative",
    }
    assert [row["id"] for row in numerator.json()["results"]] == [str(positive.pk)]
    assert listed.json()["count"] == metric["denominator"]
    assert numerator.json()["count"] == metric["numerator"]
    assert str(voided.pk) not in {row["id"] for row in listed.json()["results"]}
    cohort_filters = {
        key: value for key, value in metric["link_filters"].items() if key != "cohort_status"
    }
    cohort = api_client.get("/api/v1/wolbachia-samples/", cohort_filters)
    assert cohort.status_code == 200
    assert cohort.json()["count"] == 7
    assert str(voided.pk) in {row["id"] for row in cohort.json()["results"]}


@pytest.mark.django_db
def test_measured_negative_is_zero_and_missing_time_bucket_is_unknown(
    api_client, samples_context, make_member
):
    context = samples_context
    context.clock["now"] = datetime(2026, 2, 5, 3, tzinfo=UTC)
    context.field.batch = replace(
        context.field.batch, sent_at=context.clock["now"], received_at=context.clock["now"]
    )
    assay(context, "PREVALENCE-ZERO", "negative")
    authenticate_reader(api_client, context, make_member)

    response = api_client.get(URL, {**WINDOW, "date_to": "2026-02-05"})

    assert response.status_code == 200
    body = response.json()
    assert body["metric"]["value"] == 0.0
    assert (body["metric"]["numerator"], body["metric"]["denominator"]) == (0, 1)
    assert [row["period"] for row in body["series"]] == ["2026-02-04", "2026-02-05"]
    measured, missing = [row["metric"] for row in body["series"]]
    assert set(measured) == set(missing) == set(body["metric"])
    assert measured["value"] == 0.0
    assert measured["reason"] is None
    assert missing["value"] is None
    assert missing["denominator"] == 0
    assert missing["confidence_interval"]["lower"] is None
    assert measured["link_filters"]["date_to"] == "2026-02-04"
    assert missing["link_filters"]["date_from"] == "2026-02-05"


@pytest.mark.django_db
def test_each_permission_scope_intersects_without_cross_combining_paired_grants(
    api_client, samples_context, make_member, org_b
):
    context = samples_context
    sample = assay(context, "PREVALENCE-SCOPED", "positive")
    assay(context, "PREVALENCE-SCOPED-INVALID", "invalid")
    organization = context.actor.organization
    other_center = make_center(organization, "PREVALENCE-OTHER")
    other_quadrant, _point = make_point(organization, other_center, "PREVALENCE-OTHER")
    quadrant = sample.quadrant
    blocked_scopes = (
        (org_b, all_scope()),
        (organization, {**all_scope(), "centers": selected((other_center.pk,))["centers"]}),
        (
            organization,
            {**all_scope(), "quadrants": selected(quadrants=(other_quadrant.pk,))["quadrants"]},
        ),
        (organization, default_scope()),
        (organization, {**all_scope(), "centers": {"mode": "selected", "ids": []}}),
    )
    for tenant, scope in blocked_scopes:
        user = member_with(make_member, tenant, (READ, SOURCE_READ), scope)
        api_client.force_authenticate(user)
        response = api_client.get(URL, WINDOW)
        assert response.status_code == 200
        assert response.json()["metric"]["denominator"] == 0
        assert response.json()["metric"]["exclusions"]["invalid"] == 0

    split = member_with(
        make_member,
        organization,
        (READ, SOURCE_READ),
        selected((sample.center_id,), (other_quadrant.pk,)),
    )
    membership = split.memberships.get()
    membership.scope = all_scope()
    membership.save(update_fields=["scope"])
    membership.profiles.add(
        Profile.objects.create(
            organization=organization,
            slug="prevalence-incompatible-pair",
            permission_codes=[READ, SOURCE_READ],
            scope=selected((other_center.pk,), (quadrant.pk,)),
        )
    )
    api_client.force_authenticate(split)
    assert api_client.get(URL, WINDOW).json()["metric"]["denominator"] == 0

    independent = member_with(make_member, organization, (READ,), all_scope())
    independent.memberships.get().profiles.add(
        Profile.objects.create(
            organization=organization,
            slug="prevalence-denied-source",
            permission_codes=[SOURCE_READ],
            scope=selected((other_center.pk,), (other_quadrant.pk,)),
        )
    )
    api_client.force_authenticate(independent)
    assert api_client.get(URL, WINDOW).json()["metric"]["denominator"] == 0
    authenticate_reader(api_client, context, make_member)
    visible = api_client.get(URL, WINDOW).json()["metric"]
    assert visible["denominator"] == 1
    assert visible["exclusions"]["invalid"] == 1
    foreign_quadrant, _point = make_point(
        org_b, make_center(org_b, "PREVALENCE-FOREIGN"), "PREVALENCE-F"
    )
    assert (
        api_client.get(URL, {**WINDOW, "center": str(foreign_quadrant.center_id)}).status_code
        == 404
    )
    assert api_client.get(URL, {**WINDOW, "quadrant": str(foreign_quadrant.pk)}).status_code == 404


# Release setup writes private evidence, which refuses pytest's outer transaction.
@pytest.mark.django_db(transaction=True)
def test_reading_lot_and_release_samples_keep_their_actual_source_scope(
    api_client, samples_context, make_member, monkeypatch, settings, tmp_path
):
    context = samples_context
    reading_sample = assay(context, "PREVALENCE-SOURCE-READING", "positive")
    release_context = release_setup(
        context.actor.organization, make_member, monkeypatch, settings, tmp_path
    )
    released = accept_release(release_context)
    grant_release_codes(release_context.people.subject, ("sample.collect",))
    for kind, source in (("lot", release_context.lot), ("release", released)):
        capture = event(
            type="sample.collect",
            device_time=release_context.clock["now"].isoformat(),
            catalog_version=context.field.catalog_version,
            gps={"lat": 19.0, "lng": -99.0, "accuracy_m": 3},
            payload={
                "sample_id": str(uuid4()),
                "code": f"PREVALENCE-SOURCE-{kind.upper()}",
                "origin_code": "other",
                "other_text": "Synthetic source-scope assay sample",
                "method_version": str(context.method.pk),
                "source_ref": {"kind": kind, "id": str(source.pk)},
                "evidence_ids": [],
            },
        )
        collected = release_context.phone.sync([capture])
        assert collected.status_code == 200
        assert collected.json()["results"][0]["status"] == "accepted", collected.json()
        sample = WolbachiaSample.objects.get(event_id=capture["id"])
        sample_command(context, sample, "receive")
        sample_command(context, sample, "results", **result_values(context, "valid", "positive"))

    query = {"date_from": "2026-02-04", "date_to": "2026-11-06"}
    for center, quadrant, expected in (
        (reading_sample.center_id, reading_sample.quadrant_id, 1),
        (release_context.center.pk, release_context.quadrant.pk, 2),
    ):
        reader = member_with(
            make_member,
            context.actor.organization,
            (READ, SOURCE_READ),
            selected((center,), (quadrant,)),
        )
        api_client.force_authenticate(reader)
        response = api_client.get(URL, query)
        assert response.status_code == 200
        assert response.json()["metric"]["denominator"] == expected
    authenticate_reader(api_client, context, make_member)
    assert api_client.get(URL, query).json()["metric"]["denominator"] == 3


@pytest.mark.django_db
@pytest.mark.parametrize("codes", [(READ,), (SOURCE_READ,)])
def test_prevalence_requires_both_dashboard_and_source_read_permissions(
    api_client, org_a, make_member, codes
):
    api_client.force_authenticate(member_with(make_member, org_a, codes))

    assert api_client.get(URL, WINDOW).status_code == 403


@pytest.mark.django_db
def test_partial_week_and_epi_year_buckets_use_organization_local_clock(
    api_client, org_a, make_member, monkeypatch
):
    instant = datetime(2026, 1, 5, 0, 30, tzinfo=UTC)
    monkeypatch.setattr("django.utils.timezone.now", lambda: instant)
    org_a.timezone = "America/Mexico_City"
    org_a.save(update_fields=["timezone"])
    api_client.force_authenticate(member_with(make_member, org_a, (READ, SOURCE_READ)))
    query = {"date_from": "2025-12-28", "date_to": "2026-01-04", "granularity": "week"}

    iso = api_client.get(URL, query)

    assert iso.status_code == 200
    iso_series = iso.json()["series"]
    assert [row["period"] for row in iso_series] == ["2025-12-22", "2025-12-29"]
    assert [row["epi_week"] for row in iso_series] == [
        epi_week_label(date(2025, 12, 22), "iso"),
        epi_week_label(date(2025, 12, 29), "iso"),
    ]
    assert iso_series[-1]["epi_week"] == "2026-W01"
    assert [row["metric"]["partial"] for row in iso_series] == [True, True]
    assert iso.json()["metric"]["partial"] is True
    org_a.epi_week = "mmwr"
    org_a.save(update_fields=["epi_week"])
    mmwr = api_client.get(URL, query)
    assert mmwr.status_code == 200
    mmwr_series = mmwr.json()["series"]
    assert [row["period"] for row in mmwr_series] == ["2025-12-28", "2026-01-04"]
    assert [row["epi_week"] for row in mmwr_series] == [
        epi_week_label(date(2025, 12, 28), "mmwr"),
        epi_week_label(date(2026, 1, 4), "mmwr"),
    ]
    assert mmwr_series[0]["epi_week"] == "2025-W53"
    assert mmwr_series[0]["metric"]["link_filters"]["date_to"] == "2026-01-03"
    assert mmwr.json()["metric"]["partial"] is True
    org_a.timezone = "UTC"
    org_a.save(update_fields=["timezone"])
    utc = api_client.get(URL, query)
    assert utc.status_code == 200
    assert utc.json()["metric"]["partial"] is False


@pytest.mark.django_db
def test_prevalence_query_budget_does_not_grow_with_samples(
    api_client, samples_context, make_member
):
    context = samples_context
    assay(context, "PREVALENCE-QUERY-FIRST", "positive")
    authenticate_reader(api_client, context, make_member)
    api_client.get(URL, WINDOW)
    with CaptureQueriesContext(connection) as one_sample:
        first = api_client.get(URL, WINDOW)
    for index in range(4):
        assay(context, f"PREVALENCE-QUERY-{index}", "negative")
    api_client.get(URL, WINDOW)
    with CaptureQueriesContext(connection) as several_samples:
        several = api_client.get(URL, WINDOW)

    assert first.status_code == several.status_code == 200
    assert several.json()["metric"]["denominator"] == 5
    assert len(several_samples) == len(one_sample)
    assert len(several_samples) <= 16


@pytest.mark.parametrize(
    ("positive", "tested", "expected"),
    [(0, 0, None), (0, 10, (0.0, 27.8)), (5, 10, (23.7, 76.3)), (10, 10, (72.2, 100.0))],
)
def test_wilson_95_interval_matches_reference_values(positive, tested, expected):
    assert wilson_interval(positive, tested) == expected
