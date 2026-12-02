"""The institution's bearer key is separate from courier device authentication."""

from typing import Any

from drf_spectacular.extensions import OpenApiAuthenticationExtension
from drf_spectacular.openapi import AutoSchema


class InstitutionBearerAuthenticationScheme(OpenApiAuthenticationExtension):
    target_class = "privacy.institution_authentication.InstitutionBearerAuthentication"
    name = "institutionBearerAuth"

    def get_security_definition(self, auto_schema: AutoSchema) -> dict[str, Any]:
        return {
            "type": "http",
            "scheme": "bearer",
            "description": "W66 institution key: cq_live_<prefix>.<secret>. Never use a session cookie.",
        }
