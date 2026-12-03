"""Opaque per-request correlation id (decision 204): server-generated, never taken from the client.

It rides in the `X-Correlation-ID` response header and in the unhandled-error log line, so support
can search logs by the reference the user reads out. It carries no payload, token or personal data.
"""

import uuid
from collections.abc import Callable

from django.http import HttpRequest, HttpResponse

CORRELATION_HEADER = "X-Correlation-ID"


class CorrelationIdMiddleware:
    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        correlation_id = uuid.uuid4().hex
        request.correlation_id = correlation_id  # type: ignore[attr-defined]
        response = self.get_response(request)
        response[CORRELATION_HEADER] = correlation_id
        return response
