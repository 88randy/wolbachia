"""Organization currency (#462 S4): one ISO 4217 code, changed only with a logged reason."""

from dataclasses import dataclass
from datetime import datetime

from django.core.exceptions import ValidationError

from accounts.models import User
from core.exceptions import FieldValidationError
from organizations.models import CurrencyChange, Organization
from organizations.validators import validate_currency_code

CURRENCY_REASON_MIN_LENGTH = 5
CURRENCY_REASON_MAX_LENGTH = 500


@dataclass(frozen=True)
class CurrencyChangeRequest:
    actor: User
    expected_revision: int
    currency: str
    reason: str


def change_currency(organization: Organization, change: CurrencyChangeRequest) -> Organization:
    """Version the setting and append a CurrencyChange; past fuel events keep their currency."""
    from organizations.services import (
        _actor_scope,
        _append_revision,
        _check_revision,
        _ensure_original_revision,
        _organization_snapshot,
        lock_organization_configuration,
    )

    try:
        validate_currency_code(change.currency)
    except ValidationError as error:
        raise FieldValidationError("currency", "invalid_currency") from error
    with lock_organization_configuration(organization.pk) as locked:
        _actor_scope(change.actor, locked, "organization.update")
        _check_revision(locked.revision, change.expected_revision)
        if locked.currency == change.currency:
            raise FieldValidationError("currency", "currency_unchanged")
        _ensure_original_revision(locked, "organization", _organization_snapshot(locked))
        CurrencyChange.objects.create(
            organization=locked,
            created_by=change.actor,
            previous_currency=locked.currency,
            currency=change.currency,
            reason=change.reason,
        )
        locked.currency = change.currency
        locked.revision += 1
        locked.save(update_fields=["currency", "revision"])
        _append_revision(locked, "organization", _organization_snapshot(locked), change.actor)
    return locked


def currency_at(organization: Organization, instant: datetime) -> str:
    """The currency in effect at `instant`: the previous one of the first later change, if any."""
    later = (
        CurrencyChange.objects.filter(organization=organization, created_at__gt=instant)
        .order_by("created_at", "id")
        .values_list("previous_currency", flat=True)
        .first()
    )
    return later or organization.currency
