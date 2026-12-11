"""Privacy notice delivery and receipt (decision 204).

Receipt is not consent: optional purposes are recorded separately, and refusing them never blocks
legitimate work access. A notice change is a new version, so the next sign-in shows it again.
"""

from dataclasses import dataclass
from datetime import datetime
from http import HTTPStatus
from typing import Any

from django.db import IntegrityError, transaction

from accounts.models import User
from core.exceptions import DomainError, FieldValidationError
from core.time import server_now
from organizations.models import Organization
from privacy.models import NoticeReceipt, NoticeVersion
from privacy.names import with_actor_name

DEFAULT_LOCALE = "es-MX"


class NoticeNotConfiguredError(DomainError):
    code = "privacy_notice_not_configured"
    status_code = HTTPStatus.NOT_FOUND
    default_detail = "The organization has no effective privacy notice."


class NoticeVersionExistsError(DomainError):
    code = "privacy_notice_version_exists"
    status_code = HTTPStatus.CONFLICT
    default_detail = "The organization already published a notice with that version."


class NoticeOutdatedError(DomainError):
    code = "privacy_notice_outdated"
    status_code = HTTPStatus.CONFLICT
    default_detail = "The acknowledged version is not the current one."


class NoticePurposeUnknownError(DomainError):
    code = "privacy_notice_purpose_unknown"
    default_detail = "A consent names a purpose the notice does not list."


def current_notice(
    organization: Organization, locale: str = DEFAULT_LOCALE
) -> NoticeVersion | None:
    """The newest effective version, in `locale` (falling back to the default locale)."""
    latest = (
        NoticeVersion.objects.filter(organization=organization, effective_from__lte=server_now())
        .order_by("-effective_from", "-created_at")
        .first()
    )
    if latest is None:
        return None
    rows = {
        row.locale: row
        for row in NoticeVersion.objects.filter(organization=organization, version=latest.version)
    }
    return rows.get(locale) or rows.get(DEFAULT_LOCALE) or latest


def has_receipt(user: User, notice: NoticeVersion) -> bool:
    return NoticeReceipt.objects.filter(
        organization_id=notice.organization_id,
        user=user,
        version=notice.version,
    ).exists()


@dataclass(frozen=True)
class NoticeStatus:
    version: str
    acknowledged: bool


def notice_status(user: User, organization: Organization) -> NoticeStatus | None:
    notice = current_notice(organization)
    return None if notice is None else NoticeStatus(notice.version, has_receipt(user, notice))


def _stored_receipt(user: User, organization: Organization, version: str) -> NoticeReceipt | None:
    return NoticeReceipt.objects.filter(
        organization=organization, user=user, version=version
    ).first()


@dataclass(frozen=True)
class Acknowledgment:
    version: str
    channel: str
    consents: dict[str, bool]
    locale: str = DEFAULT_LOCALE


def acknowledge(user: User, organization: Organization, ack: Acknowledgment) -> NoticeReceipt:
    """Record the receipt of the current version once; a repeat returns the stored receipt."""
    version, consents = ack.version, ack.consents
    notice = current_notice(organization, ack.locale)
    if notice is None:
        raise NoticeNotConfiguredError
    if notice.version != version:
        raise NoticeOutdatedError
    if not set(consents) <= set(notice.purposes):
        raise NoticePurposeUnknownError
    existing = _stored_receipt(user, organization, version)
    if existing is not None:
        return existing
    try:
        with transaction.atomic():
            return NoticeReceipt.objects.create(
                organization=organization,
                user=user,
                created_by=user,
                notice=notice,
                version=version,
                channel=ack.channel,
                consents=consents,
            )
    except IntegrityError:
        # A concurrent acknowledgment won (unique organization+user+version): same receipt.
        return NoticeReceipt.objects.get(organization=organization, user=user, version=version)


@dataclass(frozen=True)
class NoticePublication:
    version: str
    body_es_mx: str
    body_en: str = ""
    purposes: tuple[str, ...] = ()
    effective_from: datetime | None = None


def publish_notice_version(
    author: User, organization: Organization, data: NoticePublication
) -> list[NoticeVersion]:
    """Insert a new version: an es-MX row and, when given, an English row (insert-only).

    A version is never edited: the next change is a new `version`. It cannot take effect before
    the newest published one (that would silently reorder what the users already saw).
    """
    from organizations.services import lock_organization_configuration

    effective_from = data.effective_from or server_now()
    bodies = {DEFAULT_LOCALE: data.body_es_mx, **({"en": data.body_en} if data.body_en else {})}
    # The organization try-lock serializes publishers (429 `administration_in_progress`), so the
    # newest-version and duplicate checks below cannot race.
    with lock_organization_configuration(organization.pk):
        versions = NoticeVersion.objects.filter(organization=organization)
        newest = versions.order_by("-effective_from").first()
        if newest is not None and effective_from < newest.effective_from:
            raise FieldValidationError("effective_from", "before_current_version")
        if versions.filter(version=data.version).exists():
            raise NoticeVersionExistsError
        return [
            NoticeVersion.objects.create(
                organization=organization,
                created_by=author,
                version=data.version,
                locale=locale,
                effective_from=effective_from,
                body=body,
                purposes=list(data.purposes),
            )
            for locale, body in bodies.items()
        ]


def notice_history(organization: Organization) -> list[dict[str, Any]]:
    """Every published version, newest first: one entry per version with its locale bodies."""
    grouped: dict[str, dict[str, Any]] = {}
    rows = with_actor_name(NoticeVersion.objects.filter(organization=organization)).order_by(
        "-effective_from", "-created_at", "locale"
    )
    for row in rows:
        entry = grouped.setdefault(
            row.version,
            {
                "version": row.version,
                "effective_from": row.effective_from,
                "purposes": row.purposes,
                "created_by_id": row.created_by_id,
                "created_by_name": row.actor_name,
                "created_at": row.created_at,
                "bodies": [],
            },
        )
        entry["bodies"].append({"locale": row.locale, "body": row.body})
    return list(grouped.values())
