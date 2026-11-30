"""Unregistered shift types must never run the close lifecycle."""

from types import SimpleNamespace

import pytest

from shifts.review import ShiftReviewAdapter


@pytest.mark.parametrize("operation", ["prepare_boundary", "execute_review"])
@pytest.mark.parametrize("event_type", ["shift.motorcycle_change", "other.open"])
def test_shift_review_rejects_unknown_type_before_reading_payload(operation, event_type):
    ctx = SimpleNamespace(envelope=SimpleNamespace(type=event_type))
    with pytest.raises(ValueError, match=f"Unsupported shift review event type: {event_type}"):
        getattr(ShiftReviewAdapter(), operation)(ctx, {})
