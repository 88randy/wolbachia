"""W57 exports above one response (#121): 202 job path, private artifact, current authority."""

from datetime import timedelta
from pathlib import Path
from uuid import UUID

import pytest
from django.db import connection
from django.http import HttpResponse
from django.test.utils import CaptureQueriesContext

from core.exceptions import FieldValidationError
from privacy.export_jobs import (
    ARTIFACT_RETENTION,
    expire_due_export_jobs,
    fail_stale_export_jobs,
    run_export_job,
)
from privacy.exports import (
    DATASETS,
    SYNC_MAX_ROWS,
    Dataset,
    ExportRequest,
    ExportTooLargeError,
    build_export,
    to_csv,
    to_xlsx,
)
from privacy.models import DataTransferRevocation, ExportJob
from privacy.permissions import EXPORT_RUN
from tests.export_support import (
    decoded_export,
    export_client,
    export_context,
    export_query,
    protected_rfc,
    transfer_grant,
)
from tests.factories import OrganizationFactory
from tests.lab_support import AT, actor_with_codes, capture_bag
from tests.test_rfc_crypto import SYNTHETIC_RFC
from uploads.access import UploadActor


@pytest.fixture
def private_root(settings, tmp_path: Path) -> Path:
    settings.UPLOADS_PRIVATE_ROOT = tmp_path / "private"
    return settings.UPLOADS_PRIVATE_ROOT


@pytest.fixture
def small_sync_limit(monkeypatch):
    """Two readings fit one response; a third turns the request into a job."""
    monkeypatch.setattr("privacy.views.SYNC_MAX_ROWS", 2)


def _decoded(download):
    """A FileResponse streams; decode it like the buffered synchronous response."""
    assert download.status_code == 200
    body = HttpResponse(b"".join(download.streaming_content), content_type=download["Content-Type"])
    return decoded_export(body)


def _readings(context, count):
    for number in range(count):
        capture_bag(context, f"JOB-{number}", new_source=number > 0)


def _large_export(context, monkeypatch, file_format="csv", **changes):
    """Run the HTTP request that overflows, then the task body the broker would have run."""
    queued: list[str] = []
    monkeypatch.setattr("privacy.tasks.run_export_job.delay", queued.append)
    client = export_client(context.actor)
    response = client.get("/api/v1/export/", export_query("readings", file_format, **changes))
    return client, response, queued


def test_the_synchronous_ceiling_is_ten_thousand_rows():
    assert SYNC_MAX_ROWS == 10_000
    assert ExportRequest("readings", AT.date(), AT.date()).max_rows == 10_000


@pytest.mark.django_db
def test_exactly_the_ceiling_is_a_file_and_one_more_row_is_a_202_job(
    monkeypatch, small_sync_limit, django_capture_on_commit_callbacks
):
    context = export_context(monkeypatch)
    _readings(context, 2)
    client = export_client(context.actor)
    _header, rows = decoded_export(client.get("/api/v1/export/", export_query("readings")))
    assert len(rows) == 2

    capture_bag(context, "JOB-EXTRA", new_source=True)
    queued: list[str] = []
    monkeypatch.setattr("privacy.tasks.run_export_job.delay", queued.append)
    with django_capture_on_commit_callbacks(execute=True):
        response = client.get("/api/v1/export/", export_query("readings"))

    assert response.status_code == 202, response.content
    body = response.json()
    job = ExportJob.objects.get()
    assert body == {"job_id": str(job.pk), "status_url": f"/api/v1/export-jobs/{job.pk}/"}
    assert queued == [str(job.pk)]
    status = client.get(body["status_url"]).json()
    assert (status["status"], status["row_count"]) == ("queued", None)
    # Identical retry returns the same job instead of a duplicate.
    with django_capture_on_commit_callbacks(execute=True):
        again = client.get("/api/v1/export/", export_query("readings"))
    assert again.json()["job_id"] == body["job_id"]
    assert ExportJob.objects.count() == 1
    assert len(queued) == 1


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("file_format", ["csv", "xlsx"])
def test_the_job_builds_a_private_artifact_that_only_its_requester_downloads(
    monkeypatch, small_sync_limit, private_root, file_format
):
    context = export_context(monkeypatch)
    _readings(context, 3)
    client, response, _queued = _large_export(context, monkeypatch, file_format)
    assert response.status_code == 202
    run_export_job(UUID(response.json()["job_id"]))

    status = client.get(response.json()["status_url"]).json()
    assert (status["status"], status["row_count"]) == ("ready", 3)
    assert status["expires_at"] is not None
    download = client.get(f"{response.json()['status_url']}download/")
    header, rows = _decoded(download)
    assert len(rows) == 3
    assert header[-2:] == ["operator_rfc", "note"]
    assert "no-store" in download["Cache-Control"]
    assert "attachment" in download["Content-Disposition"]
    job = ExportJob.objects.get()
    assert (private_root / job.object_key).is_file()


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("granted", [False, True])
def test_the_job_artifact_keeps_the_rfc_omission_unless_a_live_grant_covers_it(
    monkeypatch, settings, small_sync_limit, private_root, granted
):
    context = export_context(monkeypatch)
    _readings(context, 3)
    protected_rfc(context, monkeypatch, settings)
    if granted:
        transfer_grant(context)
    client, response, _queued = _large_export(
        context,
        monkeypatch,
        recipient_institution="Synthetic recipient",
        purpose="uieb_shipment",
    )
    run_export_job(UUID(response.json()["job_id"]))

    _header, rows = _decoded(client.get(f"{response.json()['status_url']}download/"))
    assert {row["operator_rfc"] for row in rows} == ({SYNTHETIC_RFC} if granted else {""})
    assert {row["note"] for row in rows} == ({""} if granted else {"rfc_not_authorized"})


@pytest.mark.django_db(transaction=True)
def test_download_and_run_recheck_the_requesters_current_authority(
    monkeypatch, small_sync_limit, private_root
):
    context = export_context(monkeypatch)
    _readings(context, 3)
    client, response, _queued = _large_export(context, monkeypatch)
    url = response.json()["status_url"]
    profile = context.field.profile

    def drop_permission():
        profile.permission_codes = [c for c in profile.permission_codes if c != EXPORT_RUN]
        profile.save(update_fields=["permission_codes"])

    drop_permission()  # lost before the task runs: nothing is generated
    run_export_job(UUID(response.json()["job_id"]))
    failed = ExportJob.objects.get()
    assert (failed.status, failed.error_code, failed.object_key) == (
        "failed",
        "export_requester_unauthorized",
        "",
    )
    assert client.get(url).status_code == 403
    assert client.get(f"{url}download/").status_code == 403


@pytest.mark.django_db(transaction=True)
def test_losing_the_permission_after_the_artifact_is_ready_denies_the_download(
    monkeypatch, small_sync_limit, private_root
):
    context = export_context(monkeypatch)
    _readings(context, 3)
    client, response, _queued = _large_export(context, monkeypatch)
    run_export_job(UUID(response.json()["job_id"]))
    url = f"{response.json()['status_url']}download/"
    assert client.get(url).status_code == 200

    profile = context.field.profile
    profile.permission_codes = [c for c in profile.permission_codes if c != EXPORT_RUN]
    profile.save(update_fields=["permission_codes"])

    assert client.get(url).status_code == 403


@pytest.mark.django_db(transaction=True)
def test_another_user_or_organization_gets_a_404_and_not_ready_is_a_coded_409(
    monkeypatch, make_member, small_sync_limit, private_root
):
    context = export_context(monkeypatch)
    _readings(context, 3)
    client, response, _queued = _large_export(context, monkeypatch)
    url = response.json()["status_url"]
    assert client.get(f"{url}download/").json()["code"] == "export_not_ready"

    run_export_job(UUID(response.json()["job_id"]))
    colleague = actor_with_codes(context, make_member, (EXPORT_RUN,))
    stranger_org = OrganizationFactory()
    stranger_user, _member = make_member(stranger_org, (EXPORT_RUN,))
    stranger = export_client(UploadActor(stranger_user, stranger_org))
    for other in (export_client(colleague), stranger):
        assert other.get(url).status_code == 404
        assert other.get(f"{url}download/").status_code == 404


@pytest.mark.django_db(transaction=True)
def test_artifacts_expire_after_24_hours_and_a_new_request_regenerates_them(
    monkeypatch, small_sync_limit, private_root
):
    context = export_context(monkeypatch)
    _readings(context, 3)
    client, response, _queued = _large_export(context, monkeypatch)
    run_export_job(UUID(response.json()["job_id"]))
    job = ExportJob.objects.get()
    assert timedelta(hours=24) == ARTIFACT_RETENTION

    later = AT + ARTIFACT_RETENTION + timedelta(minutes=1)
    monkeypatch.setattr("django.utils.timezone.now", lambda: later)
    expired = client.get(f"{response.json()['status_url']}download/")
    assert (expired.status_code, expired.json()["code"]) == (409, "export_expired")
    assert expire_due_export_jobs() == 1
    job.refresh_from_db()
    assert job.status == "expired"
    assert not (private_root / job.object_key).exists()

    again = client.get("/api/v1/export/", export_query("readings"))
    assert again.status_code == 202
    assert again.json()["job_id"] != response.json()["job_id"]


@pytest.mark.django_db(transaction=True)
def test_a_failed_or_stuck_job_is_visible_and_a_retry_creates_a_new_one(
    monkeypatch, small_sync_limit, private_root
):
    context = export_context(monkeypatch)
    _readings(context, 3)
    client, response, _queued = _large_export(context, monkeypatch)
    monkeypatch.setattr("privacy.export_jobs.build_export", _boom)

    run_export_job(UUID(response.json()["job_id"]))

    status = client.get(response.json()["status_url"]).json()
    assert (status["status"], status["error_code"]) == ("failed", "export_failed")
    assert client.get(f"{response.json()['status_url']}download/").json()["code"] == "export_failed"
    retry = client.get("/api/v1/export/", export_query("readings"))
    assert retry.status_code == 202
    assert retry.json()["job_id"] != response.json()["job_id"]

    monkeypatch.setattr(
        "django.utils.timezone.now", lambda: AT + timedelta(hours=1)
    )  # the retry never ran
    assert fail_stale_export_jobs() == 1
    assert ExportJob.objects.get(pk=retry.json()["job_id"]).error_code == "export_timed_out"


def _boom(*_args, **_kwargs):
    raise RuntimeError("synthetic failure")


@pytest.mark.django_db
def test_overflow_is_a_job_candidate_below_the_ceiling_and_a_plain_400_at_it(monkeypatch):
    context = export_context(monkeypatch)
    _readings(context, 2)
    request = ExportRequest("readings", AT.date(), AT.date(), max_rows=1)
    with pytest.raises(ExportTooLargeError):
        build_export(context.actor, request)

    monkeypatch.setattr("privacy.exports.EXPORT_MAX_ROWS", 1)  # a job's own ceiling
    with pytest.raises(FieldValidationError) as raised:
        build_export(context.actor, request)
    assert not isinstance(raised.value, ExportTooLargeError)
    assert raised.value.fields["date_to"][0]["code"] == "too_many_rows"


@pytest.mark.django_db
@pytest.mark.parametrize("render", [to_csv, to_xlsx])
def test_formula_leading_cells_are_neutralized_in_every_text_column(monkeypatch, render):
    context = export_context(monkeypatch)
    hostile = ["=cmd|' /C calc'!A0", "+1", "-1", "@SUM(A1)", "\t=1", "\r=1"]
    rows = [{"id": text, "_user": None, "_center": None, "_quadrant": None} for text in hostile]
    monkeypatch.setitem(DATASETS, "readings", Dataset(("id",), lambda *_args: rows))

    header, table = build_export(
        context.actor, ExportRequest("readings", AT.date(), AT.date(), max_rows=100)
    )

    assert [row[0] for row in table] == ["'" + text for text in hostile]
    assert render(header, table)


@pytest.mark.django_db
def test_the_query_count_of_an_export_does_not_grow_with_its_rows(monkeypatch):
    context = export_context(monkeypatch)
    client = export_client(context.actor)
    _readings(context, 2)
    client.get("/api/v1/export/", export_query("readings"))  # warm permission/content-type caches

    def queries():
        with CaptureQueriesContext(connection) as captured:
            response = client.get("/api/v1/export/", export_query("readings"))
        _header, rows = decoded_export(response)
        return len(captured), len(rows)

    few_queries, few_rows = queries()
    for number in range(2, 8):
        capture_bag(context, f"JOB-{number}", new_source=True)
    many_queries, many_rows = queries()

    assert (few_rows, many_rows) == (2, 8)
    assert many_queries == few_queries


def _ready_rfc_job(context, monkeypatch, settings):
    """A ready job whose artifact holds decrypted RFC under a live grant."""
    _readings(context, 3)
    protected_rfc(context, monkeypatch, settings)
    grant = transfer_grant(context)
    client, response, _queued = _large_export(
        context, monkeypatch, recipient_institution="Synthetic recipient", purpose="uieb_shipment"
    )
    run_export_job(UUID(response.json()["job_id"]))
    job = ExportJob.objects.get()
    assert job.status == "ready"
    return client, response.json(), job, grant


def _revoke_after_ready(context, job, grant):
    DataTransferRevocation.objects.create(
        organization=context.actor.organization,
        created_by=context.actor.user,
        authorization=grant,
        reason="Synthetic withdrawal after the artifact was built",
    )
    # Pin the order: the artifact was built before the withdrawal.
    ExportJob.objects.filter(pk=job.pk).update(finished_at=job.finished_at - timedelta(minutes=1))


@pytest.mark.django_db(transaction=True)
def test_a_revoked_grant_expires_the_ready_artifact_on_download(
    monkeypatch, settings, small_sync_limit, private_root, make_member
):
    context = export_context(monkeypatch)
    client, body, job, grant = _ready_rfc_job(context, monkeypatch, settings)
    url = f"{body['status_url']}download/"
    assert client.get(url).status_code == 200
    _revoke_after_ready(context, job, grant)

    denied = client.get(url)
    assert (denied.status_code, denied.json()["code"]) == (409, "export_expired")
    job.refresh_from_db()
    assert job.status == "expired"
    assert not (private_root / job.object_key).exists()


@pytest.mark.django_db(transaction=True)
def test_a_revoked_grant_never_reuses_the_ready_job_for_an_identical_request(
    monkeypatch, settings, small_sync_limit, private_root
):
    context = export_context(monkeypatch)
    client, body, job, grant = _ready_rfc_job(context, monkeypatch, settings)
    _revoke_after_ready(context, job, grant)
    again = client.get(
        "/api/v1/export/",
        export_query(
            "readings", recipient_institution="Synthetic recipient", purpose="uieb_shipment"
        ),
    )
    assert again.status_code == 202
    assert again.json()["job_id"] != body["job_id"]


@pytest.mark.django_db(transaction=True)
def test_a_grant_that_ran_out_after_ready_expires_the_artifact(
    monkeypatch, settings, small_sync_limit, private_root
):
    context = export_context(monkeypatch)
    client, body, job, grant = _ready_rfc_job(context, monkeypatch, settings)
    monkeypatch.setattr("privacy.export_jobs.server_now", lambda: grant.valid_until)
    ExportJob.objects.filter(pk=job.pk).update(finished_at=grant.valid_until - timedelta(hours=1))
    denied = client.get(f"{body['status_url']}download/")
    assert (denied.status_code, denied.json()["code"]) == (409, "export_expired")


@pytest.mark.django_db(transaction=True)
def test_another_organization_is_a_404_after_a_revocation_and_cannot_expire_the_job(
    monkeypatch, settings, small_sync_limit, private_root, make_member
):
    context = export_context(monkeypatch)
    _client, body, job, grant = _ready_rfc_job(context, monkeypatch, settings)
    _revoke_after_ready(context, job, grant)
    other = OrganizationFactory()
    other_user, _member = make_member(other, (EXPORT_RUN,))
    stranger = export_client(UploadActor(other_user, other))
    assert stranger.get(f"{body['status_url']}download/").status_code == 404
    job.refresh_from_db()
    assert job.status == "ready"
