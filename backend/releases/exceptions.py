"""State conflicts expose only already-authorized regulatory blockers."""

from http import HTTPStatus
from typing import Any

from core.exceptions import DomainError


class ReleaseConflictError(DomainError):
    code = "release_state_conflict"
    status_code = HTTPStatus.CONFLICT
    default_detail = "The command conflicts with retained release facts."

    def __init__(self, reason: str, params: dict[str, int | str] | None = None) -> None:
        super().__init__()
        item: dict[str, Any] = {"reason": reason, "unblocked_by_role": "admin", "link": ""}
        if params:
            item["params"] = params
        self.blocked_by = [item]
