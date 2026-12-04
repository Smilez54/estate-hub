from typing import Any

import pytest
from channels.db import database_sync_to_async
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import AgentApplication
from accounts.services import approve_application
from inquiries.models import Inquiry
from realtime import events
from realtime.consumers import EventsConsumer


def layer() -> Any:
    """The channel layer. (get_channel_layer() is typed as optional; in tests it always exists.)"""
    channel_layer = get_channel_layer()
    assert channel_layer is not None
    return channel_layer


def event(event_type, data=None):
    return {"type": "broadcast", "payload": {"type": event_type, "data": data or {}}}


async def connect():
    communicator = WebsocketCommunicator(EventsConsumer.as_asgi(), "/ws/events/")
    connected, _ = await communicator.connect()
    assert connected
    return communicator


# ---------- The socket ----------


@pytest.mark.django_db(transaction=True)
async def test_anonymous_socket_receives_public_events():
    socket = await connect()
    await layer().group_send("public", event("listing.changed", {"id": 1}))

    assert await socket.receive_json_from() == {"type": "listing.changed", "data": {"id": 1}}
    await socket.disconnect()


@pytest.mark.django_db(transaction=True)
async def test_token_auth_joins_private_groups():
    user = await database_sync_to_async(get_user_model().objects.create_user)(
        username="live", email="live@example.com", password="S3cure-pass-123", is_staff=True
    )
    socket = await connect()
    await socket.send_json_to({"type": "auth", "token": str(AccessToken.for_user(user))})
    assert (await socket.receive_json_from())["type"] == "auth.ok"

    await layer().group_send(f"user-{user.pk}", event("inquiry.updated"))
    assert (await socket.receive_json_from())["type"] == "inquiry.updated"
    await layer().group_send("staff", event("stats.changed"))
    assert (await socket.receive_json_from())["type"] == "stats.changed"
    await socket.disconnect()


@pytest.mark.django_db(transaction=True)
async def test_bad_token_is_rejected_and_gets_no_private_events():
    socket = await connect()
    await socket.send_json_to({"type": "auth", "token": "not-a-token"})
    assert (await socket.receive_json_from())["type"] == "auth.failed"

    await layer().group_send("staff", event("stats.changed"))
    assert await socket.receive_nothing(timeout=0.2)
    await socket.disconnect()


# ---------- Model changes produce the right events ----------


@pytest.fixture
def sent(monkeypatch):
    calls = []
    monkeypatch.setattr(
        events, "_send_now", lambda groups, t, data: calls.append((set(groups), t, data))
    )
    return calls


@pytest.mark.django_db
def test_new_inquiry_notifies_the_agent(
    sent, make_user, realtor, make_listing, django_capture_on_commit_callbacks
):
    agent = make_user("agent")
    realtor.user = agent
    realtor.save()
    listing = make_listing()
    buyer = make_user("buyer9", first_name="Emily")

    with django_capture_on_commit_callbacks(execute=True):
        Inquiry.objects.create(listing=listing, user=buyer, message="Hi")

    groups, event_type, data = next(c for c in sent if c[1] == "inquiry.created")
    assert f"user-{agent.pk}" in groups
    assert data["from"] == "Emily"


@pytest.mark.django_db
def test_status_change_notifies_the_buyer(
    sent, user, make_listing, django_capture_on_commit_callbacks
):
    inquiry = Inquiry.objects.create(listing=make_listing(), user=user, message="Hi")
    sent.clear()

    with django_capture_on_commit_callbacks(execute=True):
        inquiry.status = Inquiry.Status.CONTACTED
        inquiry.save()

    groups, event_type, data = next(c for c in sent if c[1] == "inquiry.updated")
    assert f"user-{user.pk}" in groups
    assert data["status"] == "contacted"


@pytest.mark.django_db
def test_draft_listing_is_not_announced_publicly(
    sent, make_listing, django_capture_on_commit_callbacks
):
    with django_capture_on_commit_callbacks(execute=True):
        make_listing(is_published=False)

    groups, event_type, _ = next(c for c in sent if c[1] == "listing.changed")
    assert "public" not in groups


@pytest.mark.django_db
def test_approval_notifies_the_applicant(sent, user, django_capture_on_commit_callbacks):
    application = AgentApplication.objects.create(
        user=user, full_name="A", license_number="TX-1", phone="1", city="Austin"
    )
    with django_capture_on_commit_callbacks(execute=True):
        approve_application(application)

    groups, _, data = next(c for c in sent if c[1] == "application.reviewed")
    assert f"user-{user.pk}" in groups
    assert data["status"] == "approved"
