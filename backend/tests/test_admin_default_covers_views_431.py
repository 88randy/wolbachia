"""#431 PEO-05-G2: every code a view requires can be granted by the admin default profile."""

from collections.abc import Iterator

from django.urls import URLPattern, URLResolver, get_resolver

from organizations.defaults import DEFAULT_PROFILE_PERMISSIONS


def _view_classes(patterns: list[URLPattern | URLResolver]) -> Iterator[type]:
    for pattern in patterns:
        if isinstance(pattern, URLResolver):
            yield from _view_classes(pattern.url_patterns)
            continue
        cls = getattr(pattern.callback, "cls", None)
        if cls is not None and not cls.__module__.startswith("tests."):
            yield cls


def required_codes() -> set[str]:
    codes: set[str] = set()
    for cls in _view_classes(get_resolver().url_patterns):
        required = getattr(cls, "required_permissions", None)
        if isinstance(required, dict):
            codes.update(value for value in required.values() if isinstance(value, str))
    return codes


def test_walk_finds_the_known_views() -> None:
    codes = required_codes()
    assert {"shipment.create", "material_request.deliver", "quadrant.close"} <= codes


def test_admin_default_holds_every_code_a_view_requires() -> None:
    missing = required_codes() - set(DEFAULT_PROFILE_PERMISSIONS["admin"])
    assert not missing, sorted(missing)


def test_warehouse_and_entomologist_hold_their_lab_write_codes() -> None:
    warehouse = set(DEFAULT_PROFILE_PERMISSIONS["warehouse"])
    entomologist = set(DEFAULT_PROFILE_PERMISSIONS["entomologist"])
    assert {
        "material_request.create",
        "material_request.notify",
        "material_request.deliver",
        "material_request.void",
    } <= warehouse
    assert {"shipment.create", "shipment.void"} <= entomologist
