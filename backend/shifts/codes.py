"""Event types and result codes of the shift lifecycle (documented in docs/sync.md).

The phone translates each code with `packages/i18n` (`sync.result.*`); the API returns codes and
params, never user-facing text.
"""

SHIFT_OPEN_EVENT_TYPE = "shift.open"
SHIFT_CLOSE_EVENT_TYPE = "shift.close"
SHIFT_MOTORCYCLE_CHANGE_EVENT_TYPE = "shift.motorcycle_change"
SHIFT_OBSERVATION_REPLY_EVENT_TYPE = "shift.observation_reply"
MOTORCYCLE_CHECK_CATALOG_SLUG = "motorcycle-check-item"
MOTORCYCLE_CHANGE_REASON_CATALOG_SLUG = "motorcycle-change-reason"

# `rejected`
SHIFT_ALREADY_OPEN = "shift_already_open"
MOTORCYCLE_UNKNOWN = "motorcycle_unknown"
MOTORCYCLE_BLOCKED = "motorcycle_blocked"
ODOMETER_OUT_OF_RANGE = "odometer_out_of_range"
SHIFT_NOT_OPEN = "shift_not_open"
MOTORCYCLE_IN_USE = "motorcycle_in_use"
CENTER_INACTIVE = "center_inactive"
SHIFT_EVENT_NOT_VOIDABLE = "shift_event_not_voidable"
SHIFT_NOT_OBSERVED = "shift_not_observed"
OBSERVATION_SUPERSEDED = "observation_superseded"

# `in_review`
CAPTURED_AFTER_SHIFT_CLOSE = "captured_after_shift_close"
ODOMETER_DECREASED = "odometer_decreased"
SEVERE_CHECK = "severe_check"

OPEN_CODES = (
    SHIFT_ALREADY_OPEN,
    MOTORCYCLE_UNKNOWN,
    MOTORCYCLE_BLOCKED,
    MOTORCYCLE_IN_USE,
    CENTER_INACTIVE,
    ODOMETER_OUT_OF_RANGE,
    ODOMETER_DECREASED,
    SEVERE_CHECK,
    SHIFT_EVENT_NOT_VOIDABLE,
)
# `captured_after_shift_close` is emitted by the envelope check (`guard.py`), not by a handler; it is
# declared here because the registry contract test only reads the codes handlers declare.
CLOSE_CODES = (
    SHIFT_NOT_OPEN,
    CAPTURED_AFTER_SHIFT_CLOSE,
    ODOMETER_OUT_OF_RANGE,
    ODOMETER_DECREASED,
    SHIFT_EVENT_NOT_VOIDABLE,
)
CHANGE_CODES = (
    SHIFT_NOT_OPEN,
    MOTORCYCLE_UNKNOWN,
    MOTORCYCLE_BLOCKED,
    MOTORCYCLE_IN_USE,
    CENTER_INACTIVE,
    ODOMETER_OUT_OF_RANGE,
    ODOMETER_DECREASED,
    SEVERE_CHECK,
    SHIFT_EVENT_NOT_VOIDABLE,
)
# Unknown, foreign or not-observed shift/decision are one answer (nothing leaks).
REPLY_CODES = (SHIFT_NOT_OBSERVED, OBSERVATION_SUPERSEDED, SHIFT_EVENT_NOT_VOIDABLE)
