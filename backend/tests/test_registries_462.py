"""#462 S6: countries and organization languages are validated against the generated registries."""

import pytest
from django.core.exceptions import ValidationError
from rest_framework.test import APIClient

from accounts.models import User
from organizations import registries
from organizations.models import Organization
from organizations.validators import validate_country_code
from platform_admin.services import grant_platform_admin
from tests.factories import UserFactory
from tests.test_platform_admin import BASE, _payload


def test_the_registries_load_the_generated_files() -> None:
    assert len(registries.country_codes()) == 249
    assert {"es-MX", "en"} <= set(registries.locale_codes())


@pytest.mark.parametrize("code", ["MX", "PA", "BV", "KY"])
def test_an_assigned_iso_code_is_a_country(code: str) -> None:
    validate_country_code(code)


@pytest.mark.parametrize("code", ["XX", "ZZ", "UK", "mx", "MEX"])
def test_an_unassigned_or_malformed_code_is_refused(code: str) -> None:
    with pytest.raises(ValidationError) as error:
        validate_country_code(code)

    assert error.value.code == "invalid_country"


@pytest.fixture
def platform_client(api_client: APIClient) -> APIClient:
    user: User = UserFactory()
    grant_platform_admin(user)
    api_client.force_login(user)
    return api_client


@pytest.mark.django_db
def test_the_wizard_refuses_country_xx(platform_client: APIClient) -> None:
    response = platform_client.post(BASE, _payload(country="XX"), format="json")

    assert response.status_code == 400
    assert response.data["fields"]["country"][0]["code"] == "invalid_country"
    assert not Organization.objects.filter(slug="norte").exists()


@pytest.mark.django_db
def test_the_wizard_accepts_a_country_outside_the_old_list(platform_client: APIClient) -> None:
    response = platform_client.post(
        BASE, _payload(country="PA", timezone="America/Panama"), format="json"
    )

    assert response.status_code == 201
    assert Organization.objects.get(slug="norte").country == "PA"


@pytest.mark.django_db
def test_a_locale_added_to_the_registry_is_accepted_end_to_end(
    platform_client: APIClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    refused = platform_client.post(BASE, _payload(languages=["xx-TEST"]), format="json")
    assert refused.status_code == 400

    monkeypatch.setattr(registries, "locale_codes", lambda: ["en", "es-MX", "xx-TEST"])
    response = platform_client.post(BASE, _payload(languages=["es-MX", "xx-TEST"]), format="json")

    assert response.status_code == 201
    assert Organization.objects.get(slug="norte").languages == ["es-MX", "xx-TEST"]
