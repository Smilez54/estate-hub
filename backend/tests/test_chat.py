import pytest

from inquiries.models import Inquiry, Message
from realtime import events

pytestmark = pytest.mark.django_db


@pytest.fixture
def thread(make_user, realtor, make_listing):
    """A buyer's inquiry on a listing whose agent has a user account."""
    agent = make_user("agent", first_name="Adaeze")
    realtor.user = agent
    realtor.save()
    buyer = make_user("buyer7", first_name="Amaka")
    inquiry = Inquiry.objects.create(listing=make_listing(), user=buyer, message="Is it available?")
    return inquiry, buyer, agent


def url(inquiry, action):
    return f"/api/inquiries/{inquiry.id}/{action}/"


def test_agent_replies_and_buyer_sees_it(api_client, thread):
    inquiry, buyer, agent = thread

    api_client.force_authenticate(agent)
    reply = api_client.post(
        url(inquiry, "messages"), {"body": "  Yes, view on Saturday?  "}, format="json"
    )
    assert reply.status_code == 201
    assert reply.data["body"] == "Yes, view on Saturday?"
    assert reply.data["is_mine"] is True

    api_client.force_authenticate(buyer)
    messages = api_client.get(url(inquiry, "messages")).data
    assert [(m["sender_name"], m["is_mine"]) for m in messages] == [("Adaeze", False)]


def test_unread_count_and_mark_read(api_client, thread):
    inquiry, buyer, agent = thread
    Message.objects.create(inquiry=inquiry, sender=agent, body="One")
    Message.objects.create(inquiry=inquiry, sender=agent, body="Two")
    Message.objects.create(inquiry=inquiry, sender=buyer, body="Mine")

    api_client.force_authenticate(buyer)
    row = api_client.get("/api/inquiries/").data["results"][0]
    assert row["unread_count"] == 2  # the buyer's own message doesn't count
    assert row["last_message"] == "Mine"
    assert row["is_agent"] is False

    assert api_client.post(url(inquiry, "read")).data == {"marked_read": 2}
    assert api_client.get("/api/inquiries/").data["results"][0]["unread_count"] == 0


def test_strangers_cannot_read_or_write(api_client, thread, make_user):
    inquiry, _, _ = thread
    api_client.force_authenticate(make_user("nosy"))

    assert api_client.get(url(inquiry, "messages")).status_code == 404
    assert (
        api_client.post(url(inquiry, "messages"), {"body": "hi"}, format="json").status_code == 404
    )


def test_empty_message_rejected(api_client, thread):
    inquiry, buyer, _ = thread
    api_client.force_authenticate(buyer)

    assert (
        api_client.post(url(inquiry, "messages"), {"body": "   "}, format="json").status_code == 400
    )


def test_newest_conversation_first(api_client, thread, make_listing):
    inquiry, buyer, agent = thread
    older = Inquiry.objects.create(listing=make_listing(title="Other"), user=buyer, message="Hello")
    Message.objects.create(inquiry=older, sender=agent, body="Fresh reply")

    api_client.force_authenticate(buyer)
    ids = [r["id"] for r in api_client.get("/api/inquiries/").data["results"]]

    assert ids == [older.id, inquiry.id]


def test_new_message_is_pushed_to_both_people(
    thread, monkeypatch, django_capture_on_commit_callbacks
):
    inquiry, buyer, agent = thread
    sent = []
    monkeypatch.setattr(events, "_send_now", lambda g, t, d: sent.append((set(g), t, d)))

    with django_capture_on_commit_callbacks(execute=True):
        Message.objects.create(inquiry=inquiry, sender=agent, body="Hello Amaka")

    groups, _, data = next(c for c in sent if c[1] == "message.created")
    assert groups == {f"user-{buyer.pk}", f"user-{agent.pk}"}
    assert data["preview"] == "Hello Amaka"
    assert data["sender_name"] == "Adaeze"
