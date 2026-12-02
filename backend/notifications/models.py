"""Immutable content, read receipts and preference versions; no physical deletion."""

from django.db import models

from core.models import ImmutableMixin, OrgScopedModel
from notifications.delivery_models import (
    EmailDeliveryAttempt,  # noqa: F401 -- Django model registration
)


class NotificationKind(models.TextChoices):
    CRITICAL = "critical"
    INCIDENT = "incident"
    TRAINING = "training"
    SYSTEM = "system"


class Notification(ImmutableMixin, OrgScopedModel):
    recipient = models.ForeignKey(
        "organizations.Membership", on_delete=models.PROTECT, related_name="+"
    )
    kind = models.CharField(max_length=16, choices=NotificationKind.choices)
    code = models.CharField(max_length=64)
    params = models.JSONField(default=dict)
    center_id = models.UUIDField(null=True)
    quadrant_id = models.UUIDField(null=True)
    object_kind = models.CharField(max_length=16, blank=True)
    object_id = models.UUIDField(null=True)

    class Meta(ImmutableMixin.Meta):
        indexes = [models.Index(fields=["organization", "recipient", "-created_at", "-id"])]


class NotificationRead(ImmutableMixin, OrgScopedModel):
    notification = models.OneToOneField(
        Notification, on_delete=models.PROTECT, related_name="read_receipt"
    )


class PreferenceVersion(ImmutableMixin, OrgScopedModel):
    recipient = models.ForeignKey(
        "organizations.Membership", on_delete=models.PROTECT, related_name="+"
    )
    kind = models.CharField(max_length=16, choices=NotificationKind.choices)
    revision = models.PositiveIntegerField()
    in_app = models.BooleanField()
    email = models.BooleanField()

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["recipient", "kind", "revision"], name="notification_preference_revision"
            )
        ]


class FieldEventNotification(ImmutableMixin, OrgScopedModel):
    """One source/reason/recipient identity, independent of inbox read receipts."""

    field_event = models.ForeignKey(
        "field_sync.FieldEvent", on_delete=models.PROTECT, related_name="+"
    )
    recipient = models.ForeignKey(
        "organizations.Membership", on_delete=models.PROTECT, related_name="+"
    )
    reason = models.CharField(max_length=24)
    is_scope_resolved = models.BooleanField()
    requires_same_grant = models.BooleanField(default=False)
    notification = models.OneToOneField(
        Notification, on_delete=models.PROTECT, related_name="field_source"
    )

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["field_event", "recipient", "reason"], name="field_notification_identity"
            )
        ]


class FieldNotificationGeneration(ImmutableMixin, OrgScopedModel):
    """Committed completion; missing rows are recoverable after a lost broker call."""

    field_event = models.OneToOneField(
        "field_sync.FieldEvent", on_delete=models.PROTECT, related_name="notification_generation"
    )


class NotificationContext(ImmutableMixin, OrgScopedModel):
    """Complete retained subject vector; a first context alone never grants delivery."""

    notification = models.ForeignKey(
        Notification, on_delete=models.PROTECT, related_name="source_contexts"
    )
    center_id = models.UUIDField(null=True)
    quadrant_id = models.UUIDField(null=True)


class OperationNotification(ImmutableMixin, OrgScopedModel):
    """One operation source/code/recipient identity (shift decision, proposal, permit, device
    window): replaying a producer never publishes a second notice. `is_owner` marks notices the
    recipient receives because the object is theirs (their shift or proposal), outside the
    center/quadrant bounds of their notification grant."""

    code = models.CharField(max_length=64)
    source_key = models.CharField(max_length=96)
    recipient = models.ForeignKey(
        "organizations.Membership", on_delete=models.PROTECT, related_name="+"
    )
    is_owner = models.BooleanField()
    notification = models.OneToOneField(
        Notification, on_delete=models.PROTECT, related_name="operation_source"
    )

    class Meta(ImmutableMixin.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["code", "source_key", "recipient"], name="operation_notification_identity"
            )
        ]
