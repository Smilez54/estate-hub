import pytest

from console.models import AuditLog
from inquiries.models import Inquiry, Message
from listings.models import Review, SavedListing

pytestmark = pytest.mark.django_db


@pytest.fixture
def agent_setup(make_user, realtor, make_listing):
    agent = make_user("agent", first_name="Sarah")
    realtor.user = agent
    realtor.save()
    listing = make_listing()
    buyer = make_user("buyer3", first_name="Emily", last_name="Clarke")
    return realtor, agent, listing, buyer


def reviews_url(realtor):
    return f"/api/realtors/{realtor.id}/reviews/"


# ---------- Reviews ----------


def test_only_people_who_contacted_the_agent_can_review(api_client, agent_setup):
    realtor, _, listing, buyer = agent_setup
    api_client.force_authenticate(buyer)

    assert api_client.get(reviews_url(realtor)).data["can_review"] is False
    assert api_client.post(reviews_url(realtor), {"rating": 5}, format="json").status_code == 403

    Inquiry.objects.create(listing=listing, user=buyer, message="Hi")
    response = api_client.post(
        reviews_url(realtor), {"rating": 5, "comment": "Great"}, format="json"
    )
    assert response.status_code == 201
    assert response.data["author_name"] == "Emily C."


def test_review_again_updates_instead_of_duplicating(api_client, agent_setup):
    realtor, _, listing, buyer = agent_setup
    Inquiry.objects.create(listing=listing, user=buyer, message="Hi")
    api_client.force_authenticate(buyer)

    api_client.post(reviews_url(realtor), {"rating": 2}, format="json")
    second = api_client.post(reviews_url(realtor), {"rating": 4}, format="json")

    assert second.status_code == 200
    assert Review.objects.get().rating == 4


def test_agent_cannot_review_themselves_and_rating_is_validated(api_client, agent_setup):
    realtor, agent, listing, buyer = agent_setup
    Inquiry.objects.create(listing=listing, user=buyer, message="Hi")

    api_client.force_authenticate(agent)
    assert api_client.post(reviews_url(realtor), {"rating": 5}, format="json").status_code == 403

    api_client.force_authenticate(buyer)
    assert api_client.post(reviews_url(realtor), {"rating": 6}, format="json").status_code == 400


def test_ratings_appear_on_profile_and_agent_can_reply(api_client, agent_setup, make_user):
    realtor, agent, _, buyer = agent_setup
    other = make_user("other")
    Review.objects.create(realtor=realtor, author=buyer, rating=5)
    review = Review.objects.create(realtor=realtor, author=other, rating=4)
    Review.objects.create(realtor=realtor, author=make_user("troll"), rating=1, is_hidden=True)

    profile = api_client.get(f"/api/realtors/{realtor.id}/").data
    assert profile["average_rating"] == 4.5  # the hidden 1★ doesn't count
    assert profile["review_count"] == 2

    api_client.force_authenticate(agent)
    reply = api_client.post(
        f"{reviews_url(realtor)}{review.id}/reply/", {"reply": "Thanks!"}, format="json"
    )
    assert reply.status_code == 200
    assert reply.data["agent_reply"] == "Thanks!"

    api_client.force_authenticate(buyer)
    assert (
        api_client.post(
            f"{reviews_url(realtor)}{review.id}/reply/", {"reply": "x"}, format="json"
        ).status_code
        == 403
    )


# ---------- Console: agents, insights, moderation, audit log ----------


@pytest.fixture
def admin_client(api_client, make_user):
    api_client.force_authenticate(make_user("boss", is_staff=True))
    return api_client


def test_agent_performance(admin_client, agent_setup):
    realtor, agent, listing, buyer = agent_setup
    answered = Inquiry.objects.create(listing=listing, user=buyer, message="Hi")
    Message.objects.create(inquiry=answered, sender=agent, body="Hello!")
    SavedListing.objects.create(user=buyer, listing=listing)

    row = next(r for r in admin_client.get("/api/admin/agents/").data if r["id"] == realtor.id)

    assert row["inquiries"] == 1
    assert row["response_rate"] == 100
    assert row["median_response_minutes"] is not None
    assert row["saves"] == 1


def test_insights_funnel_and_most_saved(admin_client, agent_setup):
    _, agent, listing, buyer = agent_setup
    SavedListing.objects.create(user=buyer, listing=listing)
    inquiry = Inquiry.objects.create(listing=listing, user=buyer, message="Hi")
    Message.objects.create(inquiry=inquiry, sender=agent, body="Hello")

    data = admin_client.get("/api/admin/insights/").data
    funnel = {row["stage"]: row["count"] for row in data["funnel"]}

    assert funnel["Saved homes"] == 1
    assert funnel["Inquiries"] == 1
    assert funnel["Agent replied"] == 1
    assert data["most_saved"][0]["id"] == listing.id


def test_hiding_a_review_is_audited(admin_client, agent_setup):
    realtor, _, _, buyer = agent_setup
    review = Review.objects.create(realtor=realtor, author=buyer, rating=1, comment="spam")

    response = admin_client.post(f"/api/admin/reviews/{review.id}/hide/")

    assert response.status_code == 200
    assert Review.objects.get().is_hidden is True
    entry = admin_client.get("/api/admin/audit-log/").data["results"][0]
    assert entry["action"] == "review.hidden"
    assert entry["actor"] == "boss"


def test_console_endpoints_are_staff_only(auth_client):
    for url in [
        "/api/admin/agents/",
        "/api/admin/insights/",
        "/api/admin/reviews/",
        "/api/admin/audit-log/",
    ]:
        assert auth_client.get(url).status_code == 403


def test_deactivating_a_user_is_audited(admin_client, user):
    admin_client.patch(f"/api/admin/users/{user.id}/", {"is_active": False}, format="json")

    assert AuditLog.objects.filter(action="user.deactivated", target_id=user.id).exists()
