"""Closed message catalog: params carry typed technical values, never prose."""

from uuid import UUID

from core.exceptions import FieldValidationError

CODE_KINDS = {
    "field.event_rejected": "system",
    "field.event_in_review": "system",
    "field.critical_event": "critical",
    "incident.created": "incident",
    "incident.comment": "incident",
    "incident.reassigned": "incident",
    "incident.severity_changed": "incident",
    "incident.closed": "incident",
    "incident.escalated": "incident",
    "incident.critical_source": "critical",
    "incident.critical_review": "critical",
    "incident.severe_fault": "critical",
    "training.certification_expired": "training",
    "training.third_adverse": "training",
    "notification.system": "system",
    # Operation notices (#444). Plain "system" kind: the owner of a returned shift must always see it.
    "shift.observed": "system",
    "shift.approved": "system",
    "shift.reply_received": "system",
    "relocation.pending": "system",
    "relocation.decided": "system",
    "permit.suspended": "system",
    "device.not_uploading": "system",
    # Server export finished (#457): only the requester receives it.
    "export.ready": "system",
    "export.failed": "system",
    # ARCO deadline reminders (#120): 10, 5 and 1 business days before a due date.
    "arco.response_due": "system",
    "arco.fulfilment_due": "system",
}
MESSAGE_CODES = tuple(CODE_KINDS)
INTEGER_PARAMS = {"revision", "days"}
PARAMS_BY_CODE = {
    "field.event_rejected": {"review_item_id"},
    "field.event_in_review": {"review_item_id"},
    "field.critical_event": {"review_item_id"},
    **{
        code: {"incident_id", "event_id", "revision"}
        for code in CODE_KINDS
        if CODE_KINDS[code] == "incident"
    },
    "incident.critical_source": {"event_id"},
    "incident.critical_review": {"review_item_id", "event_id"},
    "incident.severe_fault": {"fault_id"},
    "training.certification_expired": {"certification_id"},
    "training.third_adverse": {"evaluation_id"},
    "notification.system": set(),
    "shift.observed": {"shift_id", "decision_id"},
    "shift.approved": {"shift_id", "decision_id"},
    "shift.reply_received": {"shift_id", "decision_id"},
    "relocation.pending": {"proposal_id"},
    "relocation.decided": {"proposal_id"},
    "permit.suspended": {"permit_id"},
    "device.not_uploading": {"device_id"},
    "export.ready": {"job_id"},
    "export.failed": {"job_id"},
    "arco.response_due": {"arco_request_id", "days"},
    "arco.fulfilment_due": {"arco_request_id", "days"},
}


def validate_message(code: str, params: dict[str, object]) -> str:
    """Reject unregistered codes/keys and nontechnical values before publication."""
    if code not in CODE_KINDS:
        raise FieldValidationError("code", "unknown_code")
    if set(params) - PARAMS_BY_CODE[code]:
        raise FieldValidationError("params", "unknown_param")
    for key, value in params.items():
        if key in INTEGER_PARAMS:
            if type(value) is not int or value < 1:
                raise FieldValidationError("params", "invalid_param")
        elif not _is_uuid(value):
            raise FieldValidationError("params", "invalid_param")
    return CODE_KINDS[code]


def _is_uuid(value: object) -> bool:
    try:
        return isinstance(value, str) and str(UUID(value)) == value
    except ValueError:
        return False
