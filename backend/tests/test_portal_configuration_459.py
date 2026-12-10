"""Per-organization portal configuration (#459): one versioned policy for every public surface."""

import csv
import importlib
import io
from datetime import UTC, datetime, timedelta

import pytest
from django.apps import apps
from django.conf import settings
from django.db import DatabaseError, connection, transaction
from rest_framework.test import APIClient

from accounts.models import AccessLog
from organizations.models import all_scope
from privacy import portal
from privacy.models import PortalConfigurationVersion, PortalSettings
from privacy.portal_config import PortalPolicy, current_policy
from privacy.suppression import Cell, suppressed_cells
from tests.lab_support import AT, capture_bag, lab_context
from tests.ovitrap_support import envelope, ingest
from tests.portal_support import configuration, configure_portal
from tests.test_core_b_27 import make_center, make_point
from tests.test_institution_api_440 import issue

pytestmark = pytest.mark.django_db
NOW = datetime(2026, 6, 1, 12, tzinfo=UTC)
SETTINGS_URL = "/api/v1/portal-settings/"
ALL_DOWNLOADS = [
    {"report": "releases_by_week", "formats": ["csv", "pdf"], "audience": "public"},
    {"report": "coverage", "formats": ["csv"], "audience": "signed_in"},
]


def member_client(organization, make_member, codes):
    user, membership = make_member(organization, codes)
    membership.scope = all_scope()
    membership.save()
    for profile in membership.profiles.all():
        profile.scope = all_scope()
        profile.save()
    client = APIClient()
    client.force_authenticate(user)
    return client, user


def fixture_cells(organization, center, contributors_by_cell):
    """Classified week x quadrant cells; the source SQL is covered by the #439 tests."""
    quadrants = {}
    cells = []
    for (week, area), contributors in contributors_by_cell.items():
        if area not in quadrants:
            quadrants[area] = make_point(organization, center, f"P459-{area}")[0]
        start = NOW - timedelta(weeks=week)
        cells.append(
            {
                "period": start.date().isoformat(),
                "area_id": quadrants[area].pk,
                "area_code": quadrants[area].code,
                "center_id": center.pk,
                "contributors": contributors,
                "releases": contributors,
                "quantity": contributors * 3,
                "latest": start,
            }
        )
    return cells


def windowed(cells):
    """A `_release_cells` stand-in that honors the period window like the SQL filter does."""

    def release_cells(_organization, window):
        start, end = window
        return [
            cell
            for cell in cells
            if (start is None or cell["latest"] >= start) and (end is None or cell["latest"] < end)
        ]

    return release_cells


MATRIX = {(0, "A"): 3, (0, "B"): 12, (1, "A"): 14, (1, "B"): 6, (2, "C"): 20}


def test_two_organizations_publish_the_mask_of_their_own_threshold(
    api_client, org_a, org_b, monkeypatch
):
    cells = {
        org_a.pk: fixture_cells(org_a, make_center(org_a, "P459-A"), MATRIX),
        org_b.pk: fixture_cells(org_b, make_center(org_b, "P459-B"), MATRIX),
    }
    monkeypatch.setattr(
        "privacy.portal._release_cells", lambda organization, _window: cells[organization.pk]
    )
    configure_portal(org_a, indicators=["releases_by_week"], min_cell=2)
    configure_portal(org_b, indicators=["releases_by_week"], min_cell=10)

    published = {}
    for organization, k in ((org_a, 2), (org_b, 10)):
        body = api_client.get(f"/api/v1/portal/{organization.slug}/releases-by-week/").json()
        hidden = {
            (row["week_start"], row["area_code"]) for row in body["rows"] if row["suppressed"]
        }
        expected = suppressed_cells(
            [Cell(c["period"], c["area_code"], c["contributors"]) for c in cells[organization.pk]],
            k,
        )
        assert hidden == expected
        assert body["suppression_policy_version"].endswith(f":k{k}:openqa1:c1")
        published[organization.pk] = {code for _week, code in hidden}
    assert published[org_a.pk] == set()
    assert published[org_b.pk]


def test_none_mode_publishes_every_effective_cell_and_still_excludes_voided_sources(
    api_client, monkeypatch
):
    context = lab_context(monkeypatch)
    organization = context.actor.organization
    capture_bag(context, "P459-ONE")
    voided = capture_bag(context, "P459-VOID", new_source=True)
    configure_portal(
        organization,
        indicators=["readings_total"],
        suppression_mode="none",
        min_cell=None,
        show_everything_ack=True,
    )
    url = f"/api/v1/portal/{organization.slug}/"
    body = api_client.get(url).json()
    assert body["indicators"]["values"] == {"readings_total": 2}
    assert body["indicators"]["suppressed"] == {"readings_total": False}
    assert ":none:openqa1:c1" in body["suppression_policy_version"]
    sent = envelope(
        context.field,
        "record.void",
        voids_event_id=voided.event_id,
        payload={"reason_code": "other", "reason": "Synthetic portal none-mode correction"},
    )
    assert ingest(context.field, sent).status == "accepted"
    assert api_client.get(url).json()["indicators"]["values"] == {"readings_total": 1}


def test_none_mode_rows_are_never_marked_suppressed(api_client, org_a, monkeypatch):
    cells = fixture_cells(org_a, make_center(org_a, "P459-NONE"), MATRIX)
    monkeypatch.setattr("privacy.portal._release_cells", windowed(cells))
    configure_portal(
        org_a,
        indicators=["releases_total", "releases_by_week"],
        suppression_mode="none",
        min_cell=None,
        show_everything_ack=True,
    )
    prefix = f"/api/v1/portal/{org_a.slug}/"
    rows = api_client.get(prefix + "releases-by-week/").json()["rows"]
    assert len(rows) == len(MATRIX)
    assert all(row["suppressed"] is False and row["releases"] is not None for row in rows)
    assert api_client.get(prefix).json()["indicators"]["values"]["releases_total"] == sum(
        MATRIX.values()
    )


def test_last_weeks_totals_ignore_an_older_small_cell(api_client, org_a, monkeypatch):
    """Regression for POR-01-G1: one small past cell no longer withholds the home totals."""
    monkeypatch.setattr("django.utils.timezone.now", lambda: NOW)
    cells = fixture_cells(
        org_a, make_center(org_a, "P459-WIN"), {(0, "A"): 12, (1, "B"): 15, (10, "A"): 1}
    )
    monkeypatch.setattr("privacy.portal._release_cells", windowed(cells))
    indicators = ["releases_total", "quadrants_covered"]
    configure_portal(org_a, indicators=indicators)
    url = f"/api/v1/portal/{org_a.slug}/"
    everything = api_client.get(url).json()["indicators"]
    assert everything["values"] == {"releases_total": None, "quadrants_covered": None}
    assert everything["period"] == {"kind": "all_time", "from": None, "to": None}

    configure_portal(org_a, indicators=indicators, totals_period="last_weeks", totals_weeks=4)
    recent = api_client.get(url).json()["indicators"]
    assert recent["values"] == {"releases_total": 27, "quadrants_covered": 2}
    assert recent["suppressed"] == {"releases_total": False, "quadrants_covered": False}
    assert recent["period"] == {"kind": "last_weeks", "from": "2026-05-11", "to": "2026-06-01"}


def test_last_weeks_window_filters_readings_in_sql(api_client, monkeypatch):
    context = lab_context(monkeypatch)
    organization = context.actor.organization
    capture_bag(context, "P459-OLD")
    configure_portal(organization, indicators=["readings_total"])
    url = f"/api/v1/portal/{organization.slug}/"
    assert api_client.get(url).json()["indicators"]["values"] == {"readings_total": None}
    monkeypatch.setattr("django.utils.timezone.now", lambda: AT + timedelta(weeks=10))
    configure_portal(
        organization, indicators=["readings_total"], totals_period="last_weeks", totals_weeks=4
    )
    body = api_client.get(url).json()["indicators"]
    assert body["values"] == {"readings_total": 0}
    assert body["suppressed"] == {"readings_total": False}


def test_put_requires_every_field_and_versions_each_save_with_its_author(org_a, make_member):
    admin, user = member_client(org_a, make_member, ("portal.manage",))
    assert admin.get(SETTINGS_URL).json()["revision"] == 0
    incomplete = configuration(expected_revision=0)
    del incomplete["enabled"]
    response = admin.put(SETTINGS_URL + "update/", incomplete, format="json")
    assert response.status_code == 400
    assert response.json()["code"] == "validation_error"
    assert "enabled" in response.json()["fields"]

    first = admin.put(
        SETTINGS_URL + "update/",
        configuration(indicators=["coverage"], expected_revision=0),
        format="json",
    )
    second = admin.put(
        SETTINGS_URL + "update/",
        configuration(indicators=["coverage"], min_cell=5, expected_revision=1),
        format="json",
    )
    assert first.status_code == second.status_code == 200, second.content
    assert second.json()["revision"] == 2
    assert second.json()["min_cell"] == 5
    stale = admin.put(SETTINGS_URL + "update/", configuration(expected_revision=1), format="json")
    assert stale.status_code == 409
    assert stale.json()["code"] == "portal_configuration_conflict"
    history = admin.get(SETTINGS_URL + "history/").json()["results"]
    assert [row["revision"] for row in history] == [2, 1]
    assert (
        PortalConfigurationVersion.objects.filter(organization=org_a, created_by=user).count() == 2
    )
    receipts = AccessLog.objects.filter(organization=org_a, action="portal.configured")
    assert sorted(receipts.values_list("revision", flat=True)) == [1, 2]
    assert set(receipts.values_list("center_id", flat=True)) == {None}


@pytest.mark.parametrize(
    ("changes", "field", "code"),
    [
        (
            {"suppression_mode": "none", "min_cell": None},
            "show_everything_ack",
            "portal_show_everything_ack_required",
        ),
        ({"min_cell": 1}, "min_cell", "portal_min_cell_invalid"),
        ({"min_cell": None}, "min_cell", "portal_min_cell_invalid"),
        (
            {"totals_period": "date_range", "totals_from": "2026-03-01", "totals_to": "2026-02-01"},
            "totals_period",
            "portal_period_invalid",
        ),
        (
            {
                "coverage_period": "date_range",
                "coverage_from": "2026-01-01",
                "coverage_to": "2999-01-01",
            },
            "coverage_period",
            "portal_period_invalid",
        ),
        (
            {"totals_period": "last_weeks", "totals_weeks": 0},
            "totals_weeks",
            "portal_period_invalid",
        ),
        ({"trends_weeks": 521}, "trends_weeks", "portal_period_invalid"),
        (
            {"indicators": ["coverage"], "downloads": ALL_DOWNLOADS},
            "downloads",
            "portal_download_indicator_disabled",
        ),
    ],
)
def test_invalid_configurations_are_coded_400s(org_a, make_member, changes, field, code):
    admin, _user = member_client(org_a, make_member, ("portal.manage",))
    response = admin.put(
        SETTINGS_URL + "update/", configuration(expected_revision=0) | changes, format="json"
    )
    assert response.status_code == 400, response.content
    assert response.json()["fields"][field][0]["code"] == code
    if code == "portal_min_cell_invalid":
        assert response.json()["fields"][field][0]["params"] == {"min": 2}
    assert not PortalConfigurationVersion.objects.filter(organization=org_a).exists()


def test_settings_need_portal_manage_and_stay_in_their_organization(org_a, org_b, make_member):
    reader, _user = member_client(org_a, make_member, ("portal.read",))
    assert reader.get(SETTINGS_URL).status_code == 403
    configure_portal(org_b, indicators=["coverage"])
    admin, _user = member_client(org_a, make_member, ("portal.manage",))
    assert admin.get(SETTINGS_URL).json()["revision"] == 0
    assert admin.get(SETTINGS_URL + "history/").json()["results"] == []


def downloads_setup(org_a, monkeypatch):
    center = make_center(org_a, "P459-DL")
    cells = fixture_cells(org_a, center, MATRIX)
    monkeypatch.setattr("privacy.portal._release_cells", windowed(cells))
    configure_portal(org_a, indicators=["releases_by_week", "coverage"], downloads=ALL_DOWNLOADS)
    return f"/api/v1/portal/{org_a.slug}/"


def csv_body(content):
    lines = list(csv.reader(io.StringIO(content.decode("utf-8-sig"))))
    blank = lines.index([])
    return dict((line[0], line[1:]) for line in lines[:blank]), lines[blank + 1], lines[blank + 2 :]


def test_csv_download_carries_the_same_values_period_cutoff_and_policy_as_the_screen(
    api_client, org_a, monkeypatch
):
    prefix = downloads_setup(org_a, monkeypatch)
    screen = api_client.get(prefix + "releases-by-week/").json()
    response = api_client.get(prefix + "downloads/releases_by_week.csv")
    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/csv")
    assert "attachment" in response["Content-Disposition"]
    head, columns, rows = csv_body(response.content)
    assert head["cutoff"] == ["protected"] if screen["cutoff"] is None else [screen["cutoff"]]
    assert head["period"] == ["all_time", "", ""]
    assert head["policy"] == [screen["suppression_policy_version"]]
    assert columns == ["week_start", "area_code", "releases", "quantity", "suppressed"]
    expected = [
        [
            row["week_start"],
            row["area_code"],
            "protected" if row["releases"] is None else str(row["releases"]),
            "protected" if row["quantity"] is None else str(row["quantity"]),
            "true" if row["suppressed"] else "false",
        ]
        for row in screen["rows"]
    ]
    assert rows == expected
    assert any(row[2] == "protected" for row in rows)
    pdf = api_client.get(prefix + "downloads/releases_by_week.pdf")
    assert pdf.status_code == 200
    assert pdf.content.startswith(b"%PDF")


def test_download_catalog_lists_only_configured_reports_for_this_caller(
    api_client, org_a, org_b, make_member, monkeypatch
):
    prefix = downloads_setup(org_a, monkeypatch)
    anonymous = api_client.get(prefix + "downloads/").json()
    assert [entry["report"] for entry in anonymous["reports"]] == ["releases_by_week"]
    assert anonymous["signed_in"] is False
    assert anonymous["api_docs_url"] is None
    government, _user = member_client(org_a, make_member, ("portal.read",))
    signed = government.get(prefix + "downloads/").json()
    assert sorted(entry["report"] for entry in signed["reports"]) == [
        "coverage",
        "releases_by_week",
    ]
    assert signed["signed_in"] is True
    foreign, _user = member_client(org_b, make_member, ("portal.read",))
    assert [e["report"] for e in foreign.get(prefix + "downloads/").json()["reports"]] == [
        "releases_by_week"
    ]
    # Configured format only; never a report whose indicator is off.
    assert api_client.get(prefix + "downloads/coverage.pdf").status_code == 404
    configure_portal(org_a, indicators=["coverage"], downloads=[])
    assert api_client.get(prefix + "downloads/releases_by_week.csv").status_code == 404
    configure_portal(
        org_a, enabled=False, indicators=["releases_by_week"], downloads=ALL_DOWNLOADS[:1]
    )
    assert api_client.get(prefix + "downloads/").status_code == 404
    assert api_client.get(prefix + "downloads/releases_by_week.csv").status_code == 404


def test_signed_in_report_is_404_for_anonymous_and_other_organizations_and_logged_for_holders(
    api_client, org_a, org_b, make_member, monkeypatch
):
    prefix = downloads_setup(org_a, monkeypatch)
    url = prefix + "downloads/coverage.csv"
    assert api_client.get(url).status_code == 404
    foreign, _user = member_client(org_b, make_member, ("portal.read",))
    assert foreign.get(url).status_code == 404
    government, user = member_client(org_a, make_member, ("portal.read",))
    response = government.get(url)
    assert response.status_code == 200
    _head, columns, rows = csv_body(response.content)
    assert columns == ["area_code", "releases", "suppressed"]
    receipt = AccessLog.objects.get(organization=org_a, action="portal.downloaded")
    assert (receipt.created_by_id, receipt.revision) == (user.pk, 1)
    assert receipt.reason == "coverage:csv:all_time::"
    assert (receipt.center_id, receipt.quadrant_id, receipt.target_id) == (None, None, None)
    # Anonymous public downloads are throttled, not logged per person.
    assert api_client.get(prefix + "downloads/releases_by_week.csv").status_code == 200
    assert AccessLog.objects.filter(action="portal.downloaded").count() == 1


def test_preview_shows_the_saved_configuration_only_to_portal_managers(
    api_client, org_a, make_member, monkeypatch
):
    cells = fixture_cells(org_a, make_center(org_a, "P459-PRE"), MATRIX)
    monkeypatch.setattr("privacy.portal._release_cells", windowed(cells))
    configure_portal(org_a, enabled=False, indicators=["releases_total"])
    url = f"/api/v1/portal/{org_a.slug}/?preview=1"
    assert api_client.get(url).status_code == 404
    reader, _user = member_client(org_a, make_member, ("portal.read",))
    assert reader.get(url).status_code == 404
    admin, _user = member_client(org_a, make_member, ("portal.manage",))
    assert admin.get(url).status_code == 200
    assert admin.get(f"/api/v1/portal/{org_a.slug}/").status_code == 404
    assert not AccessLog.objects.filter(organization=org_a).exists()


def test_institution_reads_follow_the_organization_configuration(
    api_client, org_a, make_member, monkeypatch
):
    monkeypatch.setattr("privacy.api_keys.server_now", lambda: NOW)
    user, _membership = make_member(org_a, ())
    context = type("Context", (), {"organization": org_a, "user": user})()
    context.center = make_center(org_a, "P459-INST")
    cells = fixture_cells(org_a, context.center, {(0, "A"): 4})
    monkeypatch.setattr("privacy.portal._release_cells", windowed(cells))
    _key, token = issue(context)
    headers = {"HTTP_AUTHORIZATION": f"Bearer {token}"}

    configure_portal(org_a, indicators=["releases_total"], min_cell=10)
    masked = api_client.get("/api/v1/institution/releases_total/", **headers).json()
    configure_portal(org_a, indicators=["releases_total"], min_cell=3)
    lower = api_client.get("/api/v1/institution/releases_total/", **headers).json()
    configure_portal(
        org_a,
        indicators=["releases_total"],
        suppression_mode="none",
        min_cell=None,
        show_everything_ack=True,
    )
    everything = api_client.get("/api/v1/institution/releases_by_week/", **headers).json()

    assert masked["values"] == {"releases_total": None}
    assert lower["values"] == {"releases_total": 4}
    assert lower["suppression_policy_version"].endswith(":k3:openqa1:c2")
    assert everything["rows"][0]["releases"] == 4
    assert everything["rows"][0]["suppressed"] is False


def test_migration_copies_settings_into_revision_1_with_todays_output(
    api_client, org_a, org_b, monkeypatch
):
    cells = fixture_cells(org_a, make_center(org_a, "P459-MIG"), MATRIX)
    monkeypatch.setattr("privacy.portal._release_cells", windowed(cells))
    indicators = ["coverage", "releases_by_week", "releases_total"]
    PortalSettings.objects.create(organization=org_a, enabled=True, indicators=indicators)
    PortalSettings.objects.create(organization=org_b, enabled=False, indicators=[])
    legacy = PortalPolicy(
        enabled=True,
        indicators=tuple(indicators),
        min_cell=settings.PORTAL_MIN_CELL,
        exclude_open_blind_counts=settings.PORTAL_EXCLUDE_OPEN_BLIND_COUNTS,
    )
    before = {
        "home": portal.indicators(org_a, legacy, ["releases_total"]),
        "weeks": portal.releases_by_week(org_a, legacy),
        "map": portal.coverage(org_a, legacy),
    }
    migration = importlib.import_module(
        "privacy.migrations.0011_copy_portal_settings_into_revision_1"
    )
    with connection.schema_editor() as editor:
        migration.copy_settings(apps, editor)

    first = PortalConfigurationVersion.objects.get(organization=org_a)
    assert (first.revision, first.enabled, first.indicators, first.created_by_id) == (
        1,
        True,
        indicators,
        None,
    )
    assert (first.suppression_mode, first.min_cell, first.downloads) == (
        "threshold",
        settings.PORTAL_MIN_CELL,
        [],
    )
    assert current_policy(org_b).enabled is False
    prefix = f"/api/v1/portal/{org_a.slug}/"
    after = {
        "home": api_client.get(prefix).json()["indicators"],
        "weeks": api_client.get(prefix + "releases-by-week/").json(),
        "map": api_client.get(prefix + "coverage/").json(),
    }

    def legacy_shape(payload):
        """Drop the two additive #459 fields: `period` and the `:c<revision>` policy suffix."""
        body = {key: value for key, value in payload.items() if key != "period"}
        body["suppression_policy_version"] = body["suppression_policy_version"].rsplit(":c", 1)[0]
        return body

    for name in before:
        assert legacy_shape(after[name]) == legacy_shape(before[name])
    assert after["weeks"]["suppression_policy_version"].endswith(
        f":k{settings.PORTAL_MIN_CELL}:openqa{int(settings.PORTAL_EXCLUDE_OPEN_BLIND_COUNTS)}:c1"
    )
    assert api_client.get(f"/api/v1/portal/{org_b.slug}/").status_code == 404


def test_versions_and_portal_receipts_are_guarded_in_the_database(org_a, make_member):
    configure_portal(org_a, indicators=["coverage"])
    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute(
            "UPDATE privacy_portalconfigurationversion SET enabled = false"
            " WHERE organization_id = %s",
            [org_a.pk],
        )
    user, _membership = make_member(org_a, ("portal.manage",))
    center = make_center(org_a, "P459-GUARD")
    bad = [
        {"action": "portal.configured", "center": center},
        {"action": "user.update", "center": None},
    ]
    for fields in bad:
        with pytest.raises(DatabaseError), transaction.atomic():
            AccessLog.objects.create(
                organization=org_a, created_by=user, origin="web", revision=1, **fields
            )
