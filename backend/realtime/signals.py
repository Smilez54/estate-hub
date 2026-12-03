"""Turn database changes into live events. Payloads are small: clients refetch details over REST."""

from django.contrib.auth import get_user_model
from django.db.models.signals import post_delete, post_save, pre_save
from django.dispatch import receiver

from accounts.models import AgentApplication
from console.models import AuditLog
from inquiries.models import Inquiry, Message
from listings.models import Listing, Report, Review, SavedListing

from .events import PUBLIC, STAFF, send, user_group


def _realtor_user_id(listing):
    return listing.realtor.user_id if listing.realtor_id else None


# ---------- Listings ----------


@receiver(pre_save, sender=Listing)
def remember_listing_price(sender, instance, **kwargs):
    instance._previous_price = (
        Listing.objects.filter(pk=instance.pk).values_list("price", flat=True).first()
        if instance.pk
        else None
    )


@receiver(post_save, sender=Listing)
def listing_price_dropped(sender, instance, created, **kwargs):
    previous = getattr(instance, "_previous_price", None)
    if created or previous is None or not instance.is_published or instance.price >= previous:
        return
    savers = SavedListing.objects.filter(listing=instance).values_list("user_id", flat=True)
    send(
        [user_group(uid) for uid in savers],
        "listing.price_dropped",
        {
            "id": instance.pk,
            "title": instance.title,
            "price_label": f"₦{instance.price:,.0f}"
            + ("/yr" if instance.purpose == "rent" else ""),
        },
    )


@receiver(post_save, sender=Listing)
def listing_saved(sender, instance, created, **kwargs):
    owner = _realtor_user_id(instance)
    data = {
        "id": instance.pk,
        "action": "created" if created else "updated",
        "is_published": instance.is_published,
    }
    # Drafts are private: only the owner and staff hear about them.
    groups = [STAFF, user_group(owner) if owner else None]
    if instance.is_published or not created:
        groups.append(PUBLIC)
    send(groups, "listing.changed", data)


@receiver(post_delete, sender=Listing)
def listing_deleted(sender, instance, **kwargs):
    owner = _realtor_user_id(instance)
    send(
        [PUBLIC, STAFF, user_group(owner) if owner else None],
        "listing.changed",
        {"id": instance.pk, "action": "deleted"},
    )


# ---------- Inquiries ----------


@receiver(pre_save, sender=Inquiry)
def remember_inquiry_status(sender, instance, **kwargs):
    instance._previous_status = (
        Inquiry.objects.filter(pk=instance.pk).values_list("status", flat=True).first()
        if instance.pk
        else None
    )


@receiver(post_save, sender=Inquiry)
def inquiry_saved(sender, instance, created, **kwargs):
    listing = instance.listing
    if created:
        sender_name = instance.user.get_full_name() or instance.user.username
        send(
            [user_group(_realtor_user_id(listing)) if _realtor_user_id(listing) else None, STAFF],
            "inquiry.created",
            {
                "id": instance.pk,
                "listing_id": listing.pk,
                "listing_title": listing.title,
                "from": sender_name,
            },
        )
    elif getattr(instance, "_previous_status", None) != instance.status:
        send(
            [user_group(instance.user_id), STAFF],
            "inquiry.updated",
            {"id": instance.pk, "status": instance.status, "listing_title": listing.title},
        )


@receiver(post_save, sender=Message)
def message_created(sender, instance, created, **kwargs):
    if not created:
        return
    inquiry = instance.inquiry
    agent_id = _realtor_user_id(inquiry.listing)
    send(
        # Both people: the recipient sees it arrive, the sender's other tabs/devices stay in sync.
        [user_group(inquiry.user_id), user_group(agent_id) if agent_id else None],
        "message.created",
        {
            "inquiry_id": inquiry.pk,
            "message_id": instance.pk,
            "sender_id": instance.sender_id,
            "sender_name": instance.sender.get_full_name() or instance.sender.username,
            "preview": instance.body[:120],
            "listing_title": inquiry.listing.title,
        },
    )


# ---------- Agent applications ----------


@receiver(pre_save, sender=AgentApplication)
def remember_application_status(sender, instance, **kwargs):
    instance._previous_status = (
        AgentApplication.objects.filter(pk=instance.pk).values_list("status", flat=True).first()
        if instance.pk
        else None
    )


@receiver(post_save, sender=AgentApplication)
def application_saved(sender, instance, created, **kwargs):
    previous = getattr(instance, "_previous_status", None)
    if previous == instance.status and not created:
        return
    if instance.status == AgentApplication.Status.PENDING:
        send([STAFF], "application.submitted", {"id": instance.pk, "name": instance.full_name})
    else:
        send(
            [user_group(instance.user_id), STAFF],
            "application.reviewed",
            {"id": instance.pk, "status": instance.status, "note": instance.review_note},
        )


# ---------- Reports ----------


@receiver(post_save, sender=Report)
def report_saved(sender, instance, created, **kwargs):
    send([STAFF], "report.created" if created else "stats.changed", {"id": instance.pk})


# ---------- Reviews and the audit log ----------


@receiver(post_save, sender=Review)
def review_saved(sender, instance, created, **kwargs):
    agent_id = instance.realtor.user_id
    send(
        [PUBLIC, STAFF, user_group(agent_id) if agent_id else None],
        "review.changed",
        {
            "id": instance.pk,
            "realtor_id": instance.realtor_id,
            "created": created,
            "rating": instance.rating,
            "author": instance.author.first_name or instance.author.username,
        },
    )


@receiver(post_save, sender=AuditLog)
def audit_saved(sender, instance, created, **kwargs):
    if created:
        send([STAFF], "audit.created", {"id": instance.pk, "summary": instance.summary})


# ---------- Users (for the admin console's numbers) ----------


@receiver(post_save, sender=get_user_model())
def user_saved(sender, instance, created, **kwargs):
    if created:
        send([STAFF], "stats.changed", {"reason": "user.created"})
