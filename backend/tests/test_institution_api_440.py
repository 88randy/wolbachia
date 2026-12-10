"""Institution keys authorize only their scoped aggregates and retain every access outcome."""

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from django.db import DatabaseError, transaction

from geography.models import QuadrantVersion
from privacy import portal
from privacy.api_keys import ApiKeyInput, issue_api_key, revoke_api_key
from privacy.models import ApiKey, ApiKeyEvent
from tests.portal_support import configure_portal
from tests.releases_support import GEOMETRY
from tests.test_core_b_27 import make_center, make_point

NOW = datetime(2026, 6, 1, 12, tzinfo=UTC)
BASE = "/api/v1/institution/"


@pytest.fixture
def institution(org_a, make_member, monkeypatch):
    monkeypatch.setattr("privacy.api_keys.server_now", lambda: NOW)
    user, _membership = make_member(org_a, ())
    center = make_center(org_a, "INST-A")
    return SimpleNamespace(organization=org_a, user=user, center=center)


def issue(context, **changes):
    attributes = {
        "institution": secrets.token_hex(6),
        "center_id": context.center.pk,
        "quadrant_id": None,
        "endpoints": tuple(portal.PORTAL_INDICATORS),
        "rate_limit_per_day": 20,
        "valid_from": NOW - timedelta(days=1),
        "valid_until": NOW + timedelta(days=1),
    }
    return issue_api_key(context.organization, context.user, ApiKeyInput(**(attributes | changes)))


def area(organization, center, code):
    quadrant, _point = make_point(organization, center, code)
    QuadrantVersion.objects.create(
        organization=organization,
        quadrant=quadrant,
        revision=1,
        geometry=GEOMETRY,
        effective_from=NOW,
    )
    return quadrant


def get(client, token, indicator="coverage", **headers):
    return client.get(f"{BASE}{indicator}/", HTTP_AUTHORIZATION=f"Bearer {token}", **headers)


@pytest.mark.django_db
@pytest.mark.parametrize("quadrant_only", [False, True])
def test_key_scopes_coverage_to_its_organization_center_and_optional_quadrant(
    api_client, institution, org_b, quadrant_only
):
    context = institution
    first = area(context.organization, context.center, "INST-FIRST")
    second = area(context.organization, context.center, "INST-SECOND")
    area(context.organization, make_center(context.organization, "INST-OTHER"), "INST-OUTSIDE")
    area(org_b, make_center(org_b, "INST-FOREIGN"), "INST-FOREIGN")
    key, token = issue(context, quadrant_id=first.pk if quadrant_only else None)

    response = get(api_client, token, HTTP_X_ORGANIZATION=org_b.slug)

    assert response.status_code == 200, response.content
    assert [item["area_code"] for item in response.json()["areas"]] == (
        [first.code] if quadrant_only else [first.code, second.code]
    )
    assert "no-store" in response["Cache-Control"]
    assert ApiKeyEvent.objects.filter(key=key, kind="used", detail="coverage").count() == 1


@pytest.mark.django_db
def test_institution_uses_the_public_disclosure_mask_before_narrowing_scope(
    api_client, institution, monkeypatch
):
    context = institution
    quadrant = area(context.organization, context.center, "INST-HIDDEN")
    cells = [
        {
            "period": "2026-06-01",
            "area_id": quadrant.pk,
            "area_code": quadrant.code,
            "center_id": context.center.pk,
            "contributors": 9,
            "releases": 9,
            "quantity": 90,
            "latest": NOW,
        }
    ]
    monkeypatch.setattr("privacy.portal._release_cells", lambda _organization, _window: cells)
    key, token = issue(context, quadrant_id=quadrant.pk)

    summary = get(api_client, token, "releases_total").json()
    weekly = get(api_client, token, "releases_by_week").json()
    coverage = get(api_client, token).json()

    assert summary["values"] == {"releases_total": None}
    assert summary["suppressed"] == {"releases_total": True}
    assert weekly["rows"][0]["releases"] is coverage["areas"][0]["releases"] is None
    assert weekly["rows"][0]["suppressed"] is coverage["areas"][0]["suppressed"] is True
    assert summary["suppression_policy_version"] == coverage["suppression_policy_version"]
    assert ApiKeyEvent.objects.filter(key=key, kind="used").count() == 3


@pytest.mark.django_db
def test_retained_key_with_a_quadrant_outside_its_center_returns_empty_data(
    api_client, institution
):
    context = institution
    area(context.organization, context.center, "INST-AVAILABLE")
    moved = area(
        context.organization, make_center(context.organization, "INST-MOVED"), "INST-MOVED"
    )
    secret = secrets.token_urlsafe(32)
    # Simulate a retained inconsistent key without rewriting immutable geography or key facts.
    key = ApiKey.objects.create(
        organization=context.organization,
        created_by=context.user,
        institution="Synthetic retained institution",
        prefix=secrets.token_hex(6),
        secret_digest=hashlib.sha256(secret.encode()).hexdigest(),
        center=context.center,
        quadrant=moved,
        endpoints=["coverage", "releases_total"],
        rate_limit_per_day=20,
        valid_from=NOW - timedelta(days=1),
        valid_until=NOW + timedelta(days=1),
    )
    token = f"cq_live_{key.prefix}.{secret}"

    response = get(api_client, token)

    assert response.status_code == 200
    assert response.json()["areas"] == []
    assert get(api_client, token, "releases_total").json()["values"] == {"releases_total": 0}


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("case", "status", "code"),
    [
        ("wrong_secret", 401, "invalid_key"),
        ("revoked", 401, "revoked_key"),
        ("expired", 401, "key_not_valid_now"),
        ("endpoint", 403, "endpoint_not_allowed"),
        ("limited", 429, "rate_limited"),
    ],
)
def test_key_refusals_are_coded_logged_once_and_never_echo_credentials(
    api_client, institution, caplog, case, status, code
):
    changes = {"endpoints": ("coverage",), "rate_limit_per_day": 1}
    if case == "expired":
        changes |= {"valid_from": NOW - timedelta(days=2), "valid_until": NOW - timedelta(days=1)}
    key, token = issue(institution, **changes)
    supplied = token
    if case == "wrong_secret":
        supplied = token.split(".")[0] + "." + secrets.token_urlsafe(32)
    elif case == "revoked":
        revoke_api_key(key, institution.user, "Synthetic institution revocation")
    elif case == "limited":
        assert get(api_client, token).status_code == 200
    before = ApiKeyEvent.objects.count()

    response = get(api_client, supplied, "releases_total" if case == "endpoint" else "coverage")

    assert response.status_code == status, response.content
    assert response.json() == {"code": code, "detail": code}
    if status == 401:
        assert response["WWW-Authenticate"] == "Bearer"
    if status == 429:
        assert response["Retry-After"] == "43200"
    assert ApiKeyEvent.objects.count() == before + 1
    event = ApiKeyEvent.objects.first()
    assert (event.key_id, event.organization_id, event.kind) == (
        key.pk,
        institution.organization.pk,
        "refused",
    )
    assert event.detail == f"{'releases_total' if case == 'endpoint' else 'coverage'}:{code}"
    stored = " ".join(ApiKeyEvent.objects.values_list("detail", flat=True))
    for credential in (supplied, token, token.split(".")[1]):
        assert credential not in response.content.decode() + caplog.text + stored


@pytest.mark.django_db
def test_unknown_malformed_and_cookie_credentials_have_identical_anonymous_audit(
    api_client, institution
):
    api_client.force_login(institution.user)
    tokens = [None, "malformed", f"cq_live_{secrets.token_hex(6)}.{secrets.token_urlsafe(32)}"]
    bodies = []
    for token in tokens:
        before = ApiKeyEvent.objects.count()
        response = api_client.get(BASE + "coverage/") if token is None else get(api_client, token)
        assert response.status_code == 401
        bodies.append(response.json())
        assert ApiKeyEvent.objects.count() == before + 1
    assert bodies == [{"code": "invalid_key", "detail": "invalid_key"}] * 3
    assert (
        ApiKeyEvent.objects.filter(
            kind="refused", key__isnull=True, organization__isnull=True, created_by__isnull=True
        ).count()
        == 3
    )


@pytest.mark.django_db
def test_endpoint_refusal_does_not_spend_the_daily_quota(api_client, institution):
    _key, token = issue(institution, endpoints=("coverage",), rate_limit_per_day=1)
    assert get(api_client, token, "readings_total").status_code == 403
    assert get(api_client, token).status_code == 200
    assert get(api_client, token).status_code == 429


@pytest.mark.django_db
@pytest.mark.parametrize("inactive", [False, True])
def test_portal_activation_policy_is_configurable_and_refusal_does_not_spend_quota(
    api_client, institution, settings, inactive
):
    context = institution
    if inactive:
        context.organization.is_active = False
        context.organization.save(update_fields=["is_active"])
    configure_portal(context.organization, enabled=False)
    _key, token = issue(context, rate_limit_per_day=2)
    settings.INSTITUTION_ALLOW_DISABLED_PORTAL = True
    assert get(api_client, token).status_code == 200
    settings.INSTITUTION_ALLOW_DISABLED_PORTAL = False
    assert get(api_client, token).json()["code"] == "portal_disabled"
    settings.INSTITUTION_ALLOW_DISABLED_PORTAL = True
    assert get(api_client, token).status_code == 200


@pytest.mark.django_db
def test_api_key_audit_constraints_refuse_fake_tenants_and_nonrefusal_anonymous_rows(
    institution, org_b
):
    key, _token = issue(institution)
    invalid = [
        {"key": key, "organization": org_b, "kind": "used"},
        {"key": None, "organization": None, "kind": "used"},
        {"key": None, "organization": institution.organization, "kind": "refused"},
        {"key": key, "organization": institution.organization, "kind": "unknown"},
    ]
    for attributes in invalid:
        with pytest.raises(DatabaseError), transaction.atomic():
            ApiKeyEvent.objects.create(**attributes)
