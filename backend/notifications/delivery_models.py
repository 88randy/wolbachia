"""Retained mail outcomes; addresses, message content and provider replies never persist."""

from django.db import models

from core.models import ImmutableMixin, OrgScopedModel


class EmailDeliveryAttempt(ImmutableMixin, OrgScopedModel):
    notification = models.ForeignKey(
        "notifications.Notification", on_delete=models.PROTECT, related_name="email_attempts"
    )
    status = models.CharField(
        max_length=8, choices=[("sent", "Sent"), ("failed", "Failed"), ("skipped", "Skipped")]
    )
    code = models.CharField(max_length=64)

    class Meta(ImmutableMixin.Meta):
        indexes = [models.Index(fields=["notification", "created_at"])]
        constraints = [
            models.UniqueConstraint(
                fields=["notification"],
                condition=models.Q(status="sent"),
                name="notification_email_sent_once",
            )
        ]
