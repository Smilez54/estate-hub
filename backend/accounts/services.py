from django.db import transaction
from django.utils import timezone

from .models import AgentApplication


@transaction.atomic
def approve_application(application: AgentApplication) -> None:
    """Approve an agent and give them a realtor profile so they can post listings."""
    from listings.models import Realtor  # local import avoids an app import cycle

    user = application.user
    Realtor.objects.update_or_create(
        user=user,
        defaults={
            "name": application.full_name,
            "phone": application.phone,
            "email": user.email,
            "bio": application.about,
        },
    )
    application.status = AgentApplication.Status.APPROVED
    application.reviewed_at = timezone.now()
    application.save(update_fields=["status", "reviewed_at"])


def reject_application(application: AgentApplication, note: str = "") -> None:
    application.status = AgentApplication.Status.REJECTED
    application.review_note = note
    application.reviewed_at = timezone.now()
    application.save(update_fields=["status", "review_note", "reviewed_at"])
