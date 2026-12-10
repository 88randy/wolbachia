"""Machine codes of public egg counting; the API never returns user text."""

from http import HTTPStatus

from core.exceptions import DomainError


class ContributionLinkUnavailableError(DomainError):
    """Unknown organization, switch off, bad/expired/revoked token: one answer for all."""

    code = "contribution_link_unavailable"
    status_code = HTTPStatus.NOT_FOUND
    default_detail = "The contribution link is not available."


class ContributionQuotaExceededError(DomainError):
    code = "contribution_quota_exceeded"
    status_code = HTTPStatus.TOO_MANY_REQUESTS
    default_detail = "The contribution link reached its limit."


class ContributionReviewBacklogError(DomainError):
    code = "contribution_review_backlog"
    status_code = HTTPStatus.TOO_MANY_REQUESTS
    default_detail = "Too many submissions are waiting for review."


class ContributionLicenceOutdatedError(DomainError):
    code = "contribution_licence_outdated"
    status_code = HTTPStatus.CONFLICT
    default_detail = "A newer contribution licence was published."

    def __init__(self, version: str) -> None:
        super().__init__()
        self.fields = {"licence_version": [{"code": self.code, "params": {"version": version}}]}


class ContributionLicenceRequiredError(DomainError):
    code = "contribution_licence_required"
    status_code = HTTPStatus.CONFLICT
    default_detail = "Publish a contribution licence before enabling public counting."


class ContributionSubmissionConflictError(DomainError):
    code = "contribution_submission_conflict"
    status_code = HTTPStatus.CONFLICT
    default_detail = "The identifier or upload was already used for another submission."


class PublicDecisionStateError(DomainError):
    code = "public_decision_state"
    status_code = HTTPStatus.CONFLICT
    default_detail = "The submission is not in a state that allows this action."
