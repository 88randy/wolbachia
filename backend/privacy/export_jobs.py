"""W57 exports above one response (#121): a Celery job whose artifact stays private.

The task only orchestrates `build_export`; storage I/O happens outside every transaction. Each
download re-checks the requester's current `export.run` authority (the artifact is never a link
or token), so losing the permission, the membership or the account denies it at once.
"""

import hashlib
import io
import logging
from datetime import timedelta
from typing import BinaryIO, cast
from uuid import UUID

from django.db import transaction
from django.db.models import Q, QuerySet
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied

from accounts.models import User
from core.exceptions import FieldValidationError
from core.time import server_now
from privacy.exceptions import (
    ExportExpiredError,
    ExportFailedError,
    ExportNotReadyError,
    ExportNotRevisableError,
)
from privacy.exports import EXPORT_MAX_ROWS, ExportRequest, build_export, to_csv, to_xlsx
from privacy.models import (
    NATIONAL_ID_GRANT,
    DataTransferAuthorization,
    ExportJob,
    ReportRevision,
)
from privacy.permissions import EXPORT_RUN
from uploads.access import UploadActor, current_scope
from uploads.exceptions import UploadStorageError
from uploads.storage import discard_dataset_export, open_dataset_export, store_dataset_export

logger = logging.getLogger(__name__)

ARTIFACT_RETENTION = timedelta(hours=24)  # WE14
STALE_AFTER = timedelta(minutes=45)  # queued/running beyond the task time limit plus margin
TASK_TIME_LIMIT_SECONDS = 1800
BATCH = 100


def job_rows(actor: UploadActor) -> QuerySet[ExportJob]:
    """Only the requester's own jobs: another organization's or user's job is a 404."""
    return ExportJob.objects.filter(organization=actor.organization, created_by=actor.user)


def require_export_authority(actor: UploadActor) -> None:
    if not actor.user.is_active or not current_scope(actor).allows(EXPORT_RUN):
        raise PermissionDenied


def create_export_job(actor: UploadActor, request: ExportRequest, file_format: str) -> ExportJob:
    """Idempotent while queued/running; a ready artifact is never reused (its grant may be gone)."""
    filters = {
        "dataset": request.dataset,
        "file_format": file_format,
        "date_from": request.date_from,
        "date_to": request.date_to,
        "recipient_institution": request.recipient_institution.strip(),
        "purpose": request.purpose,
        "include_voided": request.include_voided,
    }
    with transaction.atomic():
        live = (
            job_rows(actor)
            .select_for_update()
            .filter(**filters, status__in=["queued", "running"])
            .filter(created_at__gt=server_now() - ARTIFACT_RETENTION)
            .first()
        )
        if live is not None:
            return live
        job = ExportJob.objects.create(
            organization=actor.organization, created_by=actor.user, **filters
        )
        transaction.on_commit(lambda: _enqueue(job.pk))
    return job


def original_of(actor: UploadActor, identifier: UUID) -> ExportJob:
    """The requester's own job; a revision resolves to the original it revises (else 404)."""
    job = get_object_or_404(job_rows(actor), pk=identifier)
    link = ReportRevision.objects.filter(export_job=job).select_related("original").first()
    return job if link is None else link.original


def revision_history(actor: UploadActor, identifier: UUID) -> list[tuple[int, str, ExportJob]]:
    """`(revision, reason, job)` oldest first; revision 1 is the original with no reason."""
    root = original_of(actor, identifier)
    links = ReportRevision.objects.filter(original=root).select_related("export_job")
    return [(1, "", root), *((link.revision, link.reason, link.export_job) for link in links)]


def revise_export(actor: UploadActor, identifier: UUID, reason: str) -> ExportJob:
    """Re-run the original request as a new job linked by an insert-only `ReportRevision`.

    The original job is only read (locked to serialize numbering); it keeps its retained facts.
    """
    require_export_authority(actor)
    with transaction.atomic():
        root = original_of(actor, identifier)
        root = job_rows(actor).select_for_update().get(pk=root.pk)
        if root.status not in ("ready", "expired"):
            raise ExportNotRevisableError
        number = ReportRevision.objects.filter(original=root).count() + 2
        job = ExportJob.objects.create(
            organization=actor.organization,
            created_by=actor.user,
            dataset=root.dataset,
            file_format=root.file_format,
            date_from=root.date_from,
            date_to=root.date_to,
            recipient_institution=root.recipient_institution,
            purpose=root.purpose,
            include_voided=root.include_voided,
        )
        ReportRevision.objects.create(
            organization=actor.organization,
            created_by=actor.user,
            original=root,
            export_job=job,
            revision=number,
            reason=reason,
        )
        transaction.on_commit(lambda: _enqueue(job.pk))
    return job


def _enqueue(identifier: UUID) -> None:
    from privacy.tasks import run_export_job

    try:
        run_export_job.delay(str(identifier))
    except Exception:  # noqa: BLE001 -- keep the retained request visible when the broker is down.
        _fail(identifier, "export_dispatch_failed")
        logger.exception("Export job dispatch failed.", extra={"job_id": str(identifier)})


def _claim(identifier: UUID) -> ExportJob | None:
    with transaction.atomic():
        job = (
            ExportJob.objects.select_for_update(of=("self",))
            .select_related("organization", "created_by")
            .get(pk=identifier)
        )
        if job.status != "queued":
            return None
        job.status = "running"
        job.save(update_fields=["status"])
        return job


def _fail(identifier: UUID, code: str) -> None:
    failed = ExportJob.objects.filter(pk=identifier, status__in=["queued", "running"]).update(
        status="failed", error_code=code, finished_at=server_now()
    )
    if failed:
        _notify(identifier)


def _notify(identifier: UUID) -> None:
    """The requester notice never changes the outcome: a failed delivery is only logged."""
    from notifications.operations import notify_export_finished

    try:
        job = ExportJob.objects.select_related("organization").get(pk=identifier)
        notify_export_finished(job)
    except Exception:  # noqa: BLE001 -- the job row, not the notice, owns the outcome.
        logger.exception("Export notice failed.", extra={"job_id": str(identifier)})


def run_export_job(identifier: UUID) -> None:
    job = _claim(identifier)
    if job is None:
        return
    stored = None
    try:
        actor = UploadActor(cast(User, job.created_by), job.organization)
        require_export_authority(actor)
        request = ExportRequest(
            job.dataset,
            job.date_from,
            job.date_to,
            job.recipient_institution,
            include_voided=job.include_voided,
            purpose=job.purpose,
            max_rows=EXPORT_MAX_ROWS,
        )
        header, table = build_export(actor, request)
        render = to_xlsx if job.file_format == "xlsx" else to_csv
        stored = store_dataset_export(io.BytesIO(render(header, table)), job.file_format)
        done = ExportJob.objects.filter(pk=identifier, status="running").update(
            status="ready",
            row_count=len(table),
            object_key=stored.key,
            size_bytes=stored.size_bytes,
            sha256=stored.sha256,
            finished_at=server_now(),
        )
        if done:
            stored = None
            _notify(identifier)
    except PermissionDenied:
        _fail(identifier, "export_requester_unauthorized")
    except FieldValidationError:
        _fail(identifier, "too_many_rows")
    except Exception:  # noqa: BLE001 -- every failure is a machine code, never exception text.
        _fail(identifier, "export_failed")
        logger.exception("Export job failed.", extra={"job_id": str(identifier)})
    finally:
        if stored is not None:
            discard_dataset_export(stored.key)


def _expired(job: ExportJob) -> bool:
    return job.status == "expired" or (
        job.status == "ready"
        and job.finished_at is not None
        and job.finished_at <= server_now() - ARTIFACT_RETENTION
    )


def _transfer_ended_since_ready(job: ExportJob) -> bool:
    """A grant for the job's recipient was revoked or ran out after the artifact was built.

    shortcut: any job naming a recipient may hold decrypted RFC (rows released are not stored on
    the job); add a released-rows column if expiring RFC-free jobs becomes a nuisance.
    """
    if not job.recipient_institution or job.finished_at is None:
        return False
    return (
        DataTransferAuthorization.objects.filter(
            organization_id=job.organization_id,
            recipient_institution=job.recipient_institution,
            purpose=job.purpose,
        )
        .filter(NATIONAL_ID_GRANT)
        .filter(
            Q(revocation__created_at__gt=job.finished_at)
            | Q(valid_until__gt=job.finished_at, valid_until__lte=server_now())
        )
        .exists()
    )


def _expire_artifact(job: ExportJob) -> None:
    try:
        discard_dataset_export(job.object_key)
    except UploadStorageError:
        logger.exception("Export artifact expiry failed.", extra={"job_id": str(job.pk)})
        return
    ExportJob.objects.filter(pk=job.pk, status="ready").update(status="expired")


def open_export_artifact(actor: UploadActor, identifier: UUID) -> tuple[ExportJob, BinaryIO]:
    require_export_authority(actor)
    job = get_object_or_404(job_rows(actor), pk=identifier)
    if _expired(job):
        raise ExportExpiredError
    if job.status == "failed":
        raise ExportFailedError
    if job.status != "ready":
        raise ExportNotReadyError
    if _transfer_ended_since_ready(job):
        _expire_artifact(job)
        raise ExportExpiredError
    try:
        stream = open_dataset_export(job.object_key)
    except UploadStorageError as error:
        raise ExportExpiredError from error
    digest = hashlib.sha256()
    while chunk := stream.read(1 << 20):
        digest.update(chunk)
    stream.seek(0)
    if digest.hexdigest() != job.sha256:
        stream.close()
        raise ExportFailedError
    return job, stream


def expire_due_export_jobs() -> int:
    due = list(
        ExportJob.objects.filter(
            status="ready", finished_at__lte=server_now() - ARTIFACT_RETENTION
        ).order_by("pk")[:BATCH]
    )
    expired = 0
    for job in due:
        try:
            discard_dataset_export(job.object_key)
        except UploadStorageError:
            logger.exception("Export artifact expiry failed.", extra={"job_id": str(job.pk)})
            continue
        expired += ExportJob.objects.filter(pk=job.pk, status="ready").update(status="expired")
    return expired


def fail_stale_export_jobs() -> int:
    stale = list(
        ExportJob.objects.filter(
            status__in=["queued", "running"], created_at__lt=server_now() - STALE_AFTER
        ).values_list("pk", flat=True)[:BATCH]
    )
    for identifier in stale:
        _fail(identifier, "export_timed_out")
    return len(stale)
