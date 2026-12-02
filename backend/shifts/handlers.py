"""Registers `shift.open` and `shift.close` in the sync handler registry (from `AppConfig.ready`)."""

from field_sync.exceptions import EventRejected
from field_sync.models import FieldEvent
from field_sync.registry import EventContext, EventHandler, register
from shifts.codes import (
    CHANGE_CODES,
    CLOSE_CODES,
    OPEN_CODES,
    REPLY_CODES,
    SHIFT_CLOSE_EVENT_TYPE,
    SHIFT_EVENT_NOT_VOIDABLE,
    SHIFT_MOTORCYCLE_CHANGE_EVENT_TYPE,
    SHIFT_OBSERVATION_REPLY_EVENT_TYPE,
    SHIFT_OPEN_EVENT_TYPE,
)
from shifts.motorcycle_change import change_motorcycle
from shifts.observation import apply_observation_reply
from shifts.payloads import (
    ShiftClosePayloadSerializer,
    ShiftMotorcycleChangePayloadSerializer,
    ShiftObservationReplyPayloadSerializer,
    ShiftOpenPayloadSerializer,
)
from shifts.review import ShiftReviewAdapter
from shifts.services import close_shift, open_shift


def refuse_void(ctx: EventContext, voided_event: FieldEvent) -> None:
    """A shift event cannot be voided by its author: a wrong shift is corrected by a supervisor
    (#34), because voiding `shift.open` would leave the day's records without their shift."""
    raise EventRejected(SHIFT_EVENT_NOT_VOIDABLE)


def register_shift_handlers() -> None:
    register(
        EventHandler(
            SHIFT_MOTORCYCLE_CHANGE_EVENT_TYPE,
            1,
            ShiftMotorcycleChangePayloadSerializer,
            change_motorcycle,
            on_void=refuse_void,
            codes=CHANGE_CODES,
            checks_shift=False,
            review_adapter=ShiftReviewAdapter(),
        )
    )
    register(
        EventHandler(
            SHIFT_OPEN_EVENT_TYPE,
            1,
            ShiftOpenPayloadSerializer,
            open_shift,
            on_void=refuse_void,
            codes=OPEN_CODES,
            checks_shift=False,
            review_adapter=ShiftReviewAdapter(),
        )
    )
    register(
        EventHandler(
            SHIFT_CLOSE_EVENT_TYPE,
            1,
            ShiftClosePayloadSerializer,
            close_shift,
            on_void=refuse_void,
            codes=CLOSE_CODES,
            checks_shift=False,
            review_adapter=ShiftReviewAdapter(),
        )
    )
    register(
        EventHandler(
            SHIFT_OBSERVATION_REPLY_EVENT_TYPE,
            1,
            ShiftObservationReplyPayloadSerializer,
            apply_observation_reply,
            on_void=refuse_void,
            codes=REPLY_CODES,
            # The shift is closed when the courier answers: the handler checks it itself.
            checks_shift=False,
        )
    )
