"""Bearer-only institutional authentication and credential-free, exactly-once access audit."""

import logging
from dataclasses import dataclass
from http import HTTPStatus
from uuid import UUID

from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.request import Request

from core.exceptions import DomainError
from privacy.api_keys import ApiKeyRefused, authenticate_api_key
from privacy.models import ApiKey, ApiKeyEvent
from privacy.portal import PORTAL_INDICATORS

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class InstitutionPrincipal:
    """A key principal is not its issuer and receives no user's session or permissions."""

    pk: UUID
    is_authenticated: bool = True
    is_anonymous: bool = False


class InstitutionAccessError(DomainError):
    challenge = "Bearer"

    def __init__(self, refusal: ApiKeyRefused) -> None:
        self.code = refusal.code
        self.status_code = {
            "endpoint_not_allowed": HTTPStatus.FORBIDDEN,
            "rate_limited": HTTPStatus.TOO_MANY_REQUESTS,
        }.get(refusal.code, HTTPStatus.UNAUTHORIZED)
        self.retry_after = refusal.retry_after
        super().__init__(refusal.code)

    def response_headers(self) -> dict[str, str]:
        headers = {"Cache-Control": "private, no-store"}
        if self.retry_after is not None:
            headers["Retry-After"] = str(self.retry_after)
        return headers


def _token(request: Request) -> str:
    parts = get_authorization_header(request).split()
    if len(parts) != 2 or parts[0].lower() != b"bearer":  # noqa: PLR2004
        return ""
    try:
        return parts[1].decode("ascii")
    except UnicodeDecodeError:
        return ""


def record_access(key: ApiKey | None, endpoint: str, refusal: str | None = None) -> None:
    """Record no credential text, including when no organization can truthfully be identified."""
    endpoint = endpoint if endpoint in PORTAL_INDICATORS else "unknown"
    kind = "refused" if refusal is not None else "used"
    ApiKeyEvent.objects.create(
        organization_id=key.organization_id if key else None,
        key=key,
        kind=kind,
        detail=f"{endpoint}:{refusal}" if refusal else endpoint,
    )
    logger.info(
        "institution_key_access prefix=%s endpoint=%s outcome=%s code=%s",
        key.prefix if key else "-",
        endpoint,
        kind,
        refusal or "accepted",
    )


class InstitutionBearerAuthentication(BaseAuthentication):
    def authenticate_header(self, request: Request) -> str:
        return "Bearer"

    def authenticate(self, request: Request) -> tuple[InstitutionPrincipal, ApiKey]:
        endpoint = (request.parser_context or {}).get("kwargs", {}).get("indicator", "")
        try:
            key = authenticate_api_key(_token(request), endpoint)
        except ApiKeyRefused as refusal:
            record_access(refusal.key, endpoint, refusal.code)
            raise InstitutionAccessError(refusal) from refusal
        record_access(key, endpoint)
        return InstitutionPrincipal(key.pk), key
