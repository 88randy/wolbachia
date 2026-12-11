from uuid import UUID

from celery import shared_task

from privacy.export_jobs import (
    TASK_TIME_LIMIT_SECONDS,
    expire_due_export_jobs,
    fail_stale_export_jobs,
)
from privacy.export_jobs import run_export_job as run_job


@shared_task(soft_time_limit=TASK_TIME_LIMIT_SECONDS - 60, time_limit=TASK_TIME_LIMIT_SECONDS)  # type: ignore[untyped-decorator]  # Celery has no task decorator stubs.
def run_export_job(job_id: str) -> None:
    """The ExportJob row, not broker state, owns the outcome."""
    run_job(UUID(job_id))


@shared_task  # type: ignore[untyped-decorator]  # Celery has no task decorator stubs.
def expire_export_jobs() -> int:
    return expire_due_export_jobs()


@shared_task  # type: ignore[untyped-decorator]  # Celery has no task decorator stubs.
def notify_arco_deadlines() -> int:
    """Reminders 10, 5 and 1 business days before an ARCO due date; idempotent per band."""
    from privacy.arco import notify_arco_deadlines as run

    return run()


@shared_task  # type: ignore[untyped-decorator]  # Celery has no task decorator stubs.
def recover_export_jobs() -> int:
    return fail_stale_export_jobs()
