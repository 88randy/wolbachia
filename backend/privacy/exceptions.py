from http import HTTPStatus

from core.exceptions import DomainError


class ExportNotReadyError(DomainError):
    code = "export_not_ready"
    status_code = HTTPStatus.CONFLICT


class ExportFailedError(DomainError):
    code = "export_failed"
    status_code = HTTPStatus.CONFLICT


class ExportExpiredError(DomainError):
    code = "export_expired"
    status_code = HTTPStatus.CONFLICT
