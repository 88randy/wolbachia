"""National ID per country (#462 S3, ADR 234): definition lookup, validation and encryption.

The organization's country selects its `NationalIdType`. MX-RFC reuses the RFC rule and its
original KMS purpose; every other type gets its own purpose, hence its own fingerprint space.
"""

import re
import unicodedata
from uuid import UUID

from django.views.decorators.debug import sensitive_variables

from accounts.models import NationalIdType
from accounts.rfc_crypto import (
    PURPOSE,
    RFC_PATTERN,
    RfcEnvelope,
    decrypt_envelope,
    encrypt_normalized,
)
from core.exceptions import FieldValidationError

MX_RFC = "MX-RFC"
FIELD = "national_id"

BUILTIN_TYPES = {
    MX_RFC: {
        "country": "MX",
        "pattern": RFC_PATTERN.pattern,
        "normalization": NationalIdType.Normalization.NFKC_UPPER_STRIP,
        "label_key": "users.nationalId.mxRfc",
    }
}


def type_for_country(country: str) -> NationalIdType | None:
    """The definition of `country`, or None: the field is hidden and exports leave it empty."""
    found = NationalIdType.objects.filter(country=country).first()
    if found is None and country == BUILTIN_TYPES[MX_RFC]["country"]:
        # Migration 0011 seeds it; recreating it keeps MX working after a test-database flush.
        found, _ = NationalIdType.objects.get_or_create(code=MX_RFC, defaults=BUILTIN_TYPES[MX_RFC])
    return found


def purpose(code: str) -> str:
    return PURPOSE if code == MX_RFC else f"personnel-national-id-v1:{code}"


@sensitive_variables()
def normalize(definition: NationalIdType, value: str) -> str:
    """Canonicalize by the type's rule; errors name the type, never the value."""
    normalized = re.sub(r"[\s-]", "", unicodedata.normalize("NFKC", value).upper())
    if re.fullmatch(definition.pattern, normalized) is None:
        raise FieldValidationError(FIELD, "national_id_invalid", {"type": definition.code})
    return normalized


@sensitive_variables()
def encrypt(  # noqa: PLR0913 -- the KMS context fields bind the envelope
    definition: NationalIdType, organization_id: UUID, personnel_id: UUID, value: str
) -> RfcEnvelope:
    normalized = normalize(definition, value)
    return encrypt_normalized(purpose(definition.code), organization_id, personnel_id, normalized)


@sensitive_variables()
def decrypt(  # noqa: PLR0913 -- the KMS context fields bind the envelope
    code: str, organization_id: UUID, personnel_id: UUID, envelope: RfcEnvelope
) -> str:
    return decrypt_envelope(purpose(code), organization_id, personnel_id, envelope)
