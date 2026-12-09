"""#457: export completion notice, report revision history and artifact preview."""

from uuid import UUID

import pytest
from django.db import DatabaseError, connection, transaction

from core.exceptions import ImmutableRecordError
from notifications.models import Notification
from organizations.models import Membership
from privacy.export_jobs import run_export_job
from privacy.models import ExportJob, ReportRevision
from privacy.permissions import EXPORT_RUN
from tests.export_support import export_client, export_context
from tests.factories import OrganizationFactory
from tests.lab_support import actor_with_codes
from tests.test_export_jobs_121 import _large_export, _readings, private_root, small_sync_limit
from uploads.access import UploadActor

__all__ = ["private_root", "small_sync_limit"]
pytestmark = pytest.mark.django_db(transaction=True)
INBOX = "/api/v1/notifications/"
REASON = "Corrected two readings after the review"


def _ready(monkeypatch, make_member, rows=3):
    """A ready job of the requester, who can also read the inbox."""
    context = export_context(monkeypatch)
    codes = context.field.profile.permission_codes
    context.field.profile.permission_codes = [*codes, "notification.read"]
    context.field.profile.save(update_fields=["permission_codes"])
    _readings(context, rows)
    client, response, _queued = _large_export(context, monkeypatch)
    run_export_job(UUID(response.json()["job_id"]))
    return context, client, response.json()


def _inbox(client):
    response = client.get(INBOX)
    assert response.status_code == 200, response.content
    return response.json()["results"]


def test_the_requester_gets_one_ready_notice_with_code_and_params_only(
    monkeypatch, make_member, small_sync_limit, private_root
):
    context, client, accepted = _ready(monkeypatch, make_member)

    [notice] = _inbox(client)

    assert (notice["code"], notice["kind"], notice["params"]) == (
        "export.ready",
        "system",
        {"job_id": accepted["job_id"]},
    )
    assert notice["object_ref"] == {
        "kind": "export_job",
        "available": True,
        "id": accepted["job_id"],
        "code": None,
        "is_voided": None,
    }
    run_export_job(UUID(accepted["job_id"]))  # a replay publishes nothing
    assert Notification.objects.filter(code__startswith="export.").count() == 1


def test_a_failed_job_notifies_with_its_own_code(
    monkeypatch, make_member, small_sync_limit, private_root
):
    context = export_context(monkeypatch)
    context.field.profile.permission_codes.append("notification.read")
    context.field.profile.save(update_fields=["permission_codes"])
    _readings(context, 3)
    client, response, _queued = _large_export(context, monkeypatch)

    def boom(*_args, **_kwargs):
        raise RuntimeError("synthetic failure")

    monkeypatch.setattr("privacy.export_jobs.build_export", boom)
    run_export_job(UUID(response.json()["job_id"]))

    assert [row["code"] for row in _inbox(client)] == ["export.failed"]
    assert ExportJob.objects.get().error_code == "export_failed"


def test_only_the_requester_is_notified_and_losing_export_run_hides_the_object(
    monkeypatch, make_member, small_sync_limit, private_root
):
    context, client, accepted = _ready(monkeypatch, make_member)
    colleague = actor_with_codes(context, make_member, (EXPORT_RUN, "notification.read"))
    stranger_org = OrganizationFactory()
    stranger_user, _ = make_member(stranger_org, (EXPORT_RUN, "notification.read"))

    assert _inbox(export_client(colleague)) == []
    assert not Notification.objects.filter(organization=stranger_org).exists()
    assert stranger_user.pk != context.actor.user.pk

    profile = context.field.profile
    profile.permission_codes = [code for code in profile.permission_codes if code != EXPORT_RUN]
    profile.save(update_fields=["permission_codes"])
    [notice] = _inbox(client)
    assert notice["params"] == {}
    assert notice["object_ref"]["available"] is False
    assert notice["object_ref"]["id"] is None


def test_no_notice_when_the_requester_lost_export_run_before_the_job_ends(
    monkeypatch, make_member, small_sync_limit, private_root
):
    context = export_context(monkeypatch)
    _readings(context, 3)
    _client, response, _queued = _large_export(context, monkeypatch)
    profile = context.field.profile
    profile.permission_codes = [code for code in profile.permission_codes if code != EXPORT_RUN]
    profile.save(update_fields=["permission_codes"])

    run_export_job(UUID(response.json()["job_id"]))

    assert ExportJob.objects.get().error_code == "export_requester_unauthorized"
    assert not Notification.objects.filter(code__startswith="export.").exists()


def test_no_notice_when_the_requester_left_the_organization(
    monkeypatch, make_member, small_sync_limit, private_root
):
    context = export_context(monkeypatch)
    _readings(context, 3)
    _client, response, _queued = _large_export(context, monkeypatch)
    Membership.objects.filter(
        organization=context.actor.organization, user=context.actor.user
    ).update(is_active=False)

    run_export_job(UUID(response.json()["job_id"]))

    assert not Notification.objects.filter(code__startswith="export.").exists()


def test_revision_history_keeps_the_original_and_numbers_revisions(
    monkeypatch, make_member, small_sync_limit, private_root, django_capture_on_commit_callbacks
):
    context, client, accepted = _ready(monkeypatch, make_member)
    original = ExportJob.objects.get(pk=accepted["job_id"])
    url = f"{accepted['status_url']}revisions/"
    queued: list[str] = []
    monkeypatch.setattr("privacy.tasks.run_export_job.delay", queued.append)

    with django_capture_on_commit_callbacks(execute=True):
        first = client.post(url, {"reason": REASON}, format="json")
    assert first.status_code == 202, first.content
    revised = ExportJob.objects.get(pk=first.json()["job_id"])
    assert queued == [str(revised.pk)]
    run_export_job(revised.pk)
    # Revising the revision resolves to the same original: numbering continues.
    with django_capture_on_commit_callbacks(execute=True):
        second = client.post(
            f"/api/v1/export-jobs/{revised.pk}/revisions/",
            {"reason": REASON + " again"},
            format="json",
        )
    assert second.status_code == 202

    history = client.get(url).json()
    assert [(row["revision"], row["reason"], row["job"]["id"]) for row in history] == [
        (1, None, accepted["job_id"]),
        (2, REASON, str(revised.pk)),
        (3, REASON + " again", second.json()["job_id"]),
    ]
    assert history[0]["sha256"] == original.sha256 != ""
    assert history[1]["job"]["status"] == "ready"
    assert history[2]["job"]["status"] == "queued"
    after = ExportJob.objects.get(pk=original.pk)
    assert (after.status, after.sha256, after.row_count) == ("ready", original.sha256, 3)
    assert client.get(f"/api/v1/export-jobs/{revised.pk}/revisions/").json() == history


def test_revision_edges_reason_state_isolation_and_insert_only(
    monkeypatch, make_member, small_sync_limit, private_root
):
    context, client, accepted = _ready(monkeypatch, make_member)
    url = f"{accepted['status_url']}revisions/"
    original = ExportJob.objects.get(pk=accepted["job_id"])

    assert client.post(url, {"reason": "short"}, format="json").status_code == 400
    assert client.post(url, {}, format="json").status_code == 400
    queued = ExportJob.objects.create(
        organization=context.actor.organization,
        created_by=context.actor.user,
        dataset="readings",
        file_format="csv",
        date_from=original.date_from,
        date_to=original.date_to,
    )
    blocked = client.post(
        f"/api/v1/export-jobs/{queued.pk}/revisions/", {"reason": REASON}, format="json"
    )
    assert (blocked.status_code, blocked.json()["code"]) == (409, "export_not_revisable")

    colleague = export_client(actor_with_codes(context, make_member, (EXPORT_RUN,)))
    stranger_org = OrganizationFactory()
    stranger_user, _ = make_member(stranger_org, (EXPORT_RUN,))
    stranger = export_client(UploadActor(stranger_user, stranger_org))
    for other in (colleague, stranger):
        assert other.get(url).status_code == 404
        assert other.post(url, {"reason": REASON}, format="json").status_code == 404

    assert client.post(url, {"reason": REASON}, format="json").status_code == 202
    revision = ReportRevision.objects.get()
    revision.reason = "rewritten"
    with pytest.raises(ImmutableRecordError):
        revision.save()
    with pytest.raises(DatabaseError), transaction.atomic(), connection.cursor() as cursor:
        cursor.execute("UPDATE privacy_reportrevision SET reason = 'rewritten by raw SQL'")
    with pytest.raises(DatabaseError), transaction.atomic():
        ReportRevision.objects.create(
            organization=OrganizationFactory(),
            created_by=context.actor.user,
            original=revision.original,
            export_job=queued,
            revision=9,
            reason=REASON,
        )


@pytest.mark.parametrize("file_format", ["csv", "xlsx"])
def test_preview_returns_the_first_rows_and_a_pdf_under_the_same_authority(
    monkeypatch, make_member, small_sync_limit, private_root, file_format
):
    context = export_context(monkeypatch)
    _readings(context, 3)
    client, response, _queued = _large_export(context, monkeypatch, file_format)
    url = response.json()["status_url"]
    assert client.get(f"{url}preview/").json()["code"] == "export_not_ready"
    run_export_job(UUID(response.json()["job_id"]))

    body = client.get(f"{url}preview/").json()
    assert body["job_id"] == response.json()["job_id"]
    assert (body["row_count"], len(body["rows"]), body["truncated"]) == (3, 3, False)
    assert body["columns"][-2:] == ["operator_rfc", "note"]
    assert all(len(row) == len(body["columns"]) for row in body["rows"])
    pdf = client.get(f"{url}preview-pdf/")
    assert pdf.status_code == 200
    assert pdf.content.startswith(b"%PDF")
    assert "no-store" in pdf["Cache-Control"]

    colleague = export_client(actor_with_codes(context, make_member, (EXPORT_RUN,)))
    assert colleague.get(f"{url}preview/").status_code == 404
    assert colleague.get(f"{url}preview-pdf/").status_code == 404
    profile = context.field.profile
    profile.permission_codes = [code for code in profile.permission_codes if code != EXPORT_RUN]
    profile.save(update_fields=["permission_codes"])
    assert client.get(f"{url}preview/").status_code == 403
    assert client.get(f"{url}preview-pdf/").status_code == 403
