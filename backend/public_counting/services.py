"""Public egg counting (#458): links, anonymous uploads, submissions and their review.

Anonymous paths never trust the caller: every write re-resolves the link under a row lock, and
private file I/O runs outside every transaction (uploads.storage refuses it inside one).
"""

import hashlib
import hmac
import re
from datetime import datetime, timedelta
from typing import Any, BinaryIO
from uuid import UUID

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count, Exists, OuterRef, QuerySet
from django.http import Http404

from accounts.tokens import generate_token, hash_token
from core.exceptions import AlreadyVoidedError, FieldValidationError
from core.time import server_now
from core.void_reason import resolve_void_reason, validate_void_reason
from lab.annotations import validate_mark_bounds
from organizations.exceptions import StaleRevisionError
from organizations.models import Organization
from public_counting.exceptions import (
    ContributionLicenceOutdatedError,
    ContributionLicenceRequiredError,
    ContributionLinkUnavailableError,
    ContributionQuotaExceededError,
    ContributionReviewBacklogError,
    ContributionSubmissionConflictError,
    PublicDecisionStateError,
)
from public_counting.models import (
    REJECTION_REASONS,
    ContributionLicenceVersion,
    ContributionLink,
    ContributionLinkRevocation,
    ContributionUpload,
    PublicCountingSettings,
    PublicEggSubmission,
    PublicSubmissionDecision,
    PublicSubmissionDecisionVoid,
)
from uploads.access import UploadActor
from uploads.images import sanitize_image
from uploads.limits import MAX_IMAGE_PIXELS, PUBLIC_EGG_ANNOTATION, max_upload_bytes
from uploads.models import Upload, UploadLease, UploadSource, UploadVerification
from uploads.storage import discard_candidate, store_verified

DEFAULT_LOCALE = "es-MX"
# [ASSUMPTION] #458: submissions per link when the settings name no other default.
DEFAULT_LINK_QUOTA = 200
MAX_MARKS = 5000
IMAGE_TYPES = ("image/jpeg", "image/png", "image/webp")
TOKEN_PATTERN = re.compile(r"[A-Za-z0-9_-]{43}", re.ASCII)


# --- Settings and licence -------------------------------------------------------------------


def current_settings(organization: Organization) -> PublicCountingSettings | None:
    return (
        PublicCountingSettings.objects.filter(organization=organization)
        .order_by("-created_at", "-id")
        .first()
    )


def settings_projection(organization: Organization) -> dict[str, Any]:
    row = current_settings(organization)
    licence = current_licence(organization)
    return {
        "enabled": bool(row and row.enabled),
        "default_link_quota": row.default_link_quota if row else DEFAULT_LINK_QUOTA,
        "licence_version": licence.version if licence else None,
        "updated_at": row.created_at if row else None,
    }


def update_settings(actor: UploadActor, enabled: bool, default_link_quota: int) -> None:
    with transaction.atomic():
        Organization.objects.select_for_update(no_key=True).get(pk=actor.organization.pk)
        if enabled and current_licence(actor.organization) is None:
            raise ContributionLicenceRequiredError
        PublicCountingSettings.objects.create(
            organization=actor.organization,
            created_by=actor.user,
            enabled=enabled,
            default_link_quota=default_link_quota,
        )


def current_licence(
    organization: Organization, locale: str = DEFAULT_LOCALE
) -> ContributionLicenceVersion | None:
    """Newest effective version, in `locale` when published, else es-MX."""
    latest = (
        ContributionLicenceVersion.objects.filter(
            organization=organization, effective_from__lte=server_now()
        )
        .order_by("-effective_from", "-created_at")
        .first()
    )
    if latest is None:
        return None
    rows = {
        row.locale: row
        for row in ContributionLicenceVersion.objects.filter(
            organization=organization, version=latest.version
        )
    }
    return rows.get(locale) or rows.get(DEFAULT_LOCALE)


def publish_licence(actor: UploadActor, version: str, bodies: dict[str, str]) -> None:
    if not bodies.get(DEFAULT_LOCALE, "").strip():
        raise FieldValidationError("bodies", "contribution_licence_locale_required")
    now = server_now()
    try:
        with transaction.atomic():
            for locale, body in bodies.items():
                ContributionLicenceVersion.objects.create(
                    organization=actor.organization,
                    created_by=actor.user,
                    version=version,
                    locale=locale,
                    body=body,
                    effective_from=now,
                )
    except IntegrityError:
        raise FieldValidationError("version", "unique") from None


# --- Links ----------------------------------------------------------------------------------


def link_rows(organization: Organization) -> QuerySet[ContributionLink]:
    return (
        ContributionLink.objects.filter(organization=organization)
        .select_related("revocation")
        .annotate(submission_count=Count("submissions", distinct=True))
        .order_by("-created_at", "-id")
    )


def create_link(actor: UploadActor, values: dict[str, Any]) -> tuple[ContributionLink, str]:
    """The clear token leaves the server once, in this answer; only its hash is stored."""
    expires_at: datetime = values["expires_at"]
    if expires_at <= server_now():
        raise FieldValidationError("expires_at", "contribution_link_expiry_past")
    token = generate_token()
    with transaction.atomic():
        Organization.objects.select_for_update(no_key=True).get(pk=actor.organization.pk)
        number = ContributionLink.objects.filter(organization=actor.organization).count() + 1
        row = current_settings(actor.organization)
        link = ContributionLink.objects.create(
            organization=actor.organization,
            created_by=actor.user,
            code=f"CL-{number:04d}",
            token_hash=hash_token(token),
            label=values.get("label", ""),
            expires_at=expires_at,
            max_submissions=values.get("max_submissions")
            or (row.default_link_quota if row else DEFAULT_LINK_QUOTA),
        )
    return link, token


def revoke_link(actor: UploadActor, identifier: UUID, values: dict[str, Any]) -> None:
    resolved = resolve_void_reason(actor.organization.pk, values["reason"], values["reason_code"])
    with transaction.atomic():
        link = (
            ContributionLink.objects.select_for_update(no_key=True)
            .filter(organization=actor.organization, pk=identifier)
            .first()
        )
        if link is None:
            raise Http404
        if ContributionLinkRevocation.objects.filter(link=link).exists():
            raise AlreadyVoidedError
        ContributionLinkRevocation.objects.create(
            organization=actor.organization,
            created_by=actor.user,
            link=link,
            reason_code=resolved.code,
            reason=resolved.reason,
        )


# --- Public (anonymous) paths ---------------------------------------------------------------


def resolve_link(slug: str, token: str, *, lock: bool = False) -> ContributionLink:
    """One uniform 404 whatever failed, so nothing reveals whether the organization exists."""
    candidate = token if TOKEN_PATTERN.fullmatch(token or "") else ""
    digest = hash_token(candidate)
    rows = ContributionLink.objects.filter(
        token_hash=digest, organization__slug=slug, organization__is_active=True
    )
    if lock:
        rows = rows.select_for_update(no_key=True, of=("self",))
    link = rows.select_related("organization").first()
    if (
        not candidate
        or link is None
        or not hmac.compare_digest(link.token_hash, digest)
        or link.expires_at <= server_now()
        or ContributionLinkRevocation.objects.filter(link=link).exists()
    ):
        raise ContributionLinkUnavailableError
    row = current_settings(link.organization)
    if row is None or not row.enabled:
        raise ContributionLinkUnavailableError
    return link


def public_page(slug: str, token: str, locale: str) -> dict[str, Any]:
    link = resolve_link(slug, token)
    licence = current_licence(link.organization, locale)
    if licence is None or link.submissions.count() >= link.max_submissions:
        raise ContributionLinkUnavailableError
    return {
        "organization": {"name": link.organization.name},
        "licence": {"version": licence.version, "locale": licence.locale, "body": licence.body},
        "limits": {
            "max_bytes": max_upload_bytes(),
            "max_pixels": MAX_IMAGE_PIXELS,
            "max_marks": MAX_MARKS,
        },
    }


def _check_upload_caps(link: ContributionLink) -> None:
    now = server_now()
    uploads = ContributionUpload.objects.filter(link=link)
    # Bounded storage: at most two photos per remaining submission, and a daily ceiling.
    if (
        uploads.filter(created_at__gte=now - timedelta(days=1)).count()
        >= settings.PUBLIC_COUNTING_LINK_DAILY_CAP
        or uploads.count() >= 2 * link.max_submissions
    ):
        raise ContributionQuotaExceededError


def _read_bounded(stream: BinaryIO) -> bytes:
    limit = max_upload_bytes()
    content = stream.read(limit + 1)
    if len(content) > limit:
        raise FieldValidationError("file", "upload_too_large", {"max_bytes": limit})
    if not content:
        raise FieldValidationError("file", "upload_incomplete")
    return content


def accept_public_upload(slug: str, token: str, photo: tuple[str, BinaryIO]) -> dict[str, Any]:
    """Validate, sanitize and store one photo; the original bytes (EXIF, GPS) are never kept."""
    content_type, stream = photo
    link = resolve_link(slug, token)
    if content_type not in IMAGE_TYPES:
        raise FieldValidationError("file", "upload_type_not_allowed")
    _check_upload_caps(link)
    original = _read_bounded(stream)
    cleaned = sanitize_image(original, content_type, allow_webp=True)
    stored = store_verified(cleaned.content)
    retained = False
    try:
        with transaction.atomic():
            link = resolve_link(slug, token, lock=True)
            _check_upload_caps(link)
            organization = link.organization
            upload = Upload.objects.create(
                organization=organization,
                purpose=PUBLIC_EGG_ANNOTATION,
                content_type=content_type,
                size_bytes=len(original),
                sha256=hashlib.sha256(original).hexdigest(),
            )
            # No PUT ticket is ever issued: the lease is born expired.
            lease = UploadLease.objects.create(
                organization=organization, upload=upload, revision=1, expires_at=server_now()
            )
            # The sanitized object is the only stored copy, so it is also the source receipt.
            source = UploadSource.objects.create(
                organization=organization,
                upload=upload,
                lease=lease,
                object_key=stored.key,
                size_bytes=stored.size_bytes,
                sha256=stored.sha256,
            )
            UploadVerification.objects.create(
                organization=organization,
                upload=upload,
                source=source,
                object_key=stored.key,
                size_bytes=stored.size_bytes,
                sha256=stored.sha256,
                content_type=cleaned.content_type,
                width=cleaned.width,
                height=cleaned.height,
            )
            ContributionUpload.objects.create(organization=organization, link=link, upload=upload)
            # COMMIT can persist while its acknowledgement is lost: never delete a possible fact.
            retained = True
    finally:
        if not retained:
            discard_candidate(stored.key)
    return {
        "upload_id": upload.public_id,
        "image_width": cleaned.width,
        "image_height": cleaned.height,
    }


def submission_answer(submission: PublicEggSubmission) -> dict[str, Any]:
    return {"public_id": submission.public_id, "status": "pending_review"}


def _replay(link: ContributionLink, values: dict[str, Any]) -> dict[str, Any] | None:
    stored = (
        PublicEggSubmission.objects.filter(
            link=link, client_submission_id=values["client_submission_id"]
        )
        .select_related("upload")
        .first()
    )
    if stored is None:
        return None
    if stored.upload.public_id != values["upload_id"]:
        raise ContributionSubmissionConflictError
    return submission_answer(stored)


def pending_rows(organization: Organization) -> QuerySet[PublicEggSubmission]:
    active = PublicSubmissionDecision.objects.filter(submission=OuterRef("pk"), void__isnull=True)
    return PublicEggSubmission.objects.filter(organization=organization).filter(~Exists(active))


def _current_licence_version(
    link: ContributionLink, values: dict[str, Any]
) -> ContributionLicenceVersion:
    licence = current_licence(link.organization)
    if licence is None:
        raise ContributionLinkUnavailableError
    if licence.version != values["licence_version"]:
        raise ContributionLicenceOutdatedError(licence.version)
    return licence


def _unused_link_upload(link: ContributionLink, values: dict[str, Any]) -> Upload:
    """Only a verified photo this same link admitted, never used by another submission."""
    upload = (
        Upload.objects.filter(
            organization=link.organization,
            public_id=values["upload_id"],
            purpose=PUBLIC_EGG_ANNOTATION,
            contribution__link=link,
        )
        .select_related("verification")
        .first()
    )
    if upload is None:
        raise FieldValidationError("upload_id", "does_not_exist")
    if PublicEggSubmission.objects.filter(upload=upload).exists():
        raise ContributionSubmissionConflictError
    verified = upload.verification
    if (values["image_width"], values["image_height"]) != (verified.width, verified.height):
        raise FieldValidationError(
            "image_width",
            "contribution_image_mismatch",
            {"width": verified.width, "height": verified.height},
        )
    return upload


def submit(slug: str, token: str, values: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    """Returns (body, created). A repeated `client_submission_id` returns the stored body."""
    link = resolve_link(slug, token)
    if (replayed := _replay(link, values)) is not None:
        return replayed, False
    if values.get("licence_accepted") is not True:
        raise FieldValidationError("licence_accepted", "contribution_licence_not_accepted")
    with transaction.atomic():
        link = resolve_link(slug, token, lock=True)
        if (replayed := _replay(link, values)) is not None:
            return replayed, False
        licence = _current_licence_version(link, values)
        upload = _unused_link_upload(link, values)
        verified = upload.verification
        marks = values["marks"]
        validate_mark_bounds(marks, (verified.width, verified.height))
        if link.submissions.count() >= link.max_submissions:
            raise ContributionQuotaExceededError
        # shortcut: concurrent links may overshoot the ceiling by one each; a cap, not a quota.
        if pending_rows(link.organization).count() >= settings.PUBLIC_COUNTING_PENDING_CEILING:
            raise ContributionReviewBacklogError
        boxes = sum(mark["kind"] == "box" for mark in marks)
        submission = PublicEggSubmission.objects.create(
            organization=link.organization,
            link=link,
            upload=upload,
            image_width=verified.width,
            image_height=verified.height,
            marks=marks,
            box_count=boxes,
            point_count=len(marks) - boxes,
            tool_version=values["tool_version"],
            elapsed_seconds=values.get("elapsed_seconds"),
            licence_version=licence.version,
            client_submission_id=values["client_submission_id"],
        )
    return submission_answer(submission), True


# --- Review ---------------------------------------------------------------------------------


def _locked_submission(actor: UploadActor, public_id: UUID) -> PublicEggSubmission:
    submission = (
        PublicEggSubmission.objects.select_for_update(no_key=True)
        .filter(organization=actor.organization, public_id=public_id)
        .first()
    )
    if submission is None:
        raise Http404
    return submission


def submission_revision(submission: PublicEggSubmission) -> int:
    decisions = PublicSubmissionDecision.objects.filter(submission=submission)
    return (
        decisions.count()
        + PublicSubmissionDecisionVoid.objects.filter(decision__in=decisions).count()
    )


def active_decision(submission: PublicEggSubmission) -> PublicSubmissionDecision | None:
    return (
        PublicSubmissionDecision.objects.filter(submission=submission, void__isnull=True)
        .order_by("-revision")
        .first()
    )


def decide(actor: UploadActor, public_id: UUID, values: dict[str, Any]) -> None:
    outcome, code = values["outcome"], values["reason_code"]
    allowed = ("valid_annotation",) if outcome == "accepted" else (*REJECTION_REASONS, "other")
    if code not in allowed:
        raise FieldValidationError("reason_code", "invalid_choice")
    reason = validate_void_reason(
        values.get("reason", ""), "reason", enforce_minimum=code == "other"
    )
    with transaction.atomic():
        submission = _locked_submission(actor, public_id)
        revision = submission_revision(submission)
        if revision != values["expected_revision"]:
            raise StaleRevisionError
        if active_decision(submission) is not None:
            raise PublicDecisionStateError
        PublicSubmissionDecision.objects.create(
            organization=actor.organization,
            created_by=actor.user,
            submission=submission,
            revision=revision + 1,
            outcome=outcome,
            reason_code=code,
            reason=reason,
        )


def void_decision(actor: UploadActor, public_id: UUID, values: dict[str, Any]) -> None:
    resolved = resolve_void_reason(actor.organization.pk, values["reason"], values["reason_code"])
    with transaction.atomic():
        submission = _locked_submission(actor, public_id)
        revision = submission_revision(submission)
        if revision != values["expected_revision"]:
            raise StaleRevisionError
        decision = active_decision(submission)
        if decision is None:
            raise PublicDecisionStateError
        PublicSubmissionDecisionVoid.objects.create(
            organization=actor.organization,
            created_by=actor.user,
            decision=decision,
            revision=revision + 1,
            reason_code=resolved.code,
            reason=resolved.reason,
        )
