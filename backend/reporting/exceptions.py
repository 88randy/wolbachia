"""Only the identity (QR and human code) is mandatory on a label."""

from http import HTTPStatus

from core.exceptions import DomainError


class LabelIdentityTooLargeError(DomainError):
    """`409`: the QR and its human code cannot fit the fixed physical label size."""

    code = "label_identity_too_large"
    status_code = HTTPStatus.CONFLICT
    default_detail = "The label identity does not fit the label size."

    def __init__(self) -> None:
        self.blocked_by = [{"reason": self.code, "unblocked_by_role": "admin", "link": ""}]
        super().__init__()


class LabelIdentityUnsupportedGlyphError(LabelIdentityTooLargeError):
    """`409`: the human code has a glyph the embedded font cannot draw; it is never replaced."""

    code = "label_identity_unsupported_glyph"
    default_detail = "The label identity has a character the label font cannot draw."


class LabelReprintReasonRequiredError(DomainError):
    """`400`: an earlier receipt exists for this record, so the reprint needs its reason."""

    code = "label_reprint_reason_required"
    status_code = HTTPStatus.BAD_REQUEST
    default_detail = "A reprint requires a reason."


class LabelNotPrintedError(DomainError):
    """`409`: a scan cannot confirm a label that has no print receipt."""

    code = "label_not_printed"
    status_code = HTTPStatus.CONFLICT
    default_detail = "The label has no print receipt to confirm."
