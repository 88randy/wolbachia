"""Locale and country registries (#462 S6).

`data/locales.json` and `data/countries.json` are generated from `packages/i18n` (its locale
registry and the IANA `iso3166.tab`); `packages/i18n/test/registries.test.ts` fails when they are
stale. Edit the sources there and run `npm run generate`, never these files.
"""

import json
from functools import cache
from pathlib import Path

from rest_framework import serializers

DATA = Path(__file__).resolve().parent / "data"


@cache
def _load(name: str) -> tuple[str, ...]:
    return tuple(json.loads((DATA / name).read_text(encoding="utf-8")))


def locale_codes() -> list[str]:
    """Registered locales (BCP 47 tags), in registry order."""
    return list(_load("locales.json"))


@cache
def country_codes() -> frozenset[str]:
    """Every officially assigned ISO 3166-1 alpha-2 code."""
    return frozenset(_load("countries.json"))


class LocaleField(serializers.ChoiceField):
    """A registered locale. Choices are read per serializer instance (DRF re-runs `__init__` on
    each bound copy), so the OpenAPI enum and validation always follow the registry."""

    def __init__(self, **kwargs: object) -> None:
        super().__init__(choices=locale_codes(), **kwargs)
