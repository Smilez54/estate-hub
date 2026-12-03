from django.conf import settings
from django.db import models


class AuditLog(models.Model):
    """Who did what, when: every moderation action taken by staff."""

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="audit_entries"
    )
    action = models.CharField(max_length=50, db_index=True)
    target_type = models.CharField(max_length=30)
    target_id = models.PositiveIntegerField()
    summary = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.actor} {self.action} {self.target_type}#{self.target_id}"


def record(actor, action: str, target, summary: str) -> AuditLog:
    return AuditLog.objects.create(
        actor=actor,
        action=action,
        target_type=target._meta.model_name,
        target_id=target.pk,
        summary=summary[:255],
    )
