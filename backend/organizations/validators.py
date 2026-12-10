import json
import re
from functools import cache
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.core.exceptions import ValidationError

from organizations.registries import country_codes

COUNTRY_CODE_PATTERN = re.compile(r"^[A-Z]{2}$")
PERMISSION_CODE_PATTERN = re.compile(r"^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$")
# ITU-T E.164: "+", a nonzero country code digit, at most 15 digits in total.
E164_PATTERN = re.compile(r"^\+[1-9][0-9]{1,14}$")


def validate_country_code(value: str) -> None:
    """An officially assigned ISO 3166-1 alpha-2 code (vetted IANA list, see `registries`)."""
    if not COUNTRY_CODE_PATTERN.fullmatch(value) or value not in country_codes():
        raise ValidationError("Use a two-letter uppercase ISO 3166-1 code.", code="invalid_country")


def validate_timezone(value: str) -> None:
    try:
        ZoneInfo(value)
    except (ZoneInfoNotFoundError, ValueError) as error:
        raise ValidationError("Unknown IANA time zone.", code="invalid_timezone") from error


def validate_permission_code(value: str) -> None:
    """Permission codes look like `<resource>.<action>` (e.g. `ovitrap.read`)."""
    if not PERMISSION_CODE_PATTERN.fullmatch(value):
        raise ValidationError("Use the form <resource>.<action>.", code="invalid_permission_code")


def validate_e164(value: str) -> None:
    """A dialable international number such as +525555550100; blank means not configured."""
    if value and not E164_PATTERN.fullmatch(value):
        raise ValidationError("Use an E.164 number such as +525555550100.", code="invalid_e164")


@cache
def iso4217_codes() -> frozenset[str]:
    """ISO 4217 List One alphabetic codes from the committed data file (see data/README.md)."""
    data = json.loads((Path(__file__).parent / "data" / "iso4217.json").read_text("utf-8"))
    return frozenset(data["codes"])


def validate_currency_code(value: str) -> None:
    if value not in iso4217_codes():
        raise ValidationError("Use an ISO 4217 alphabetic code.", code="invalid_currency")
