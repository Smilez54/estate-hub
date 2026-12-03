import pytest
from django.urls import reverse

from inquiries.models import Inquiry

pytestmark = pytest.mark.django_db

LIST_URL = "/api/inquiries/"


def send(client, listing, message="Is this still available?"):
    return client.post(LIST_URL, {"listing": listing.id, "message": message}, format="json")


def test_requires_auth(api_client, make_listing):
    assert send(api_client, make_listing()).status_code == 401


def test_buyer_can_send_inquiry(auth_client, user, make_listing):
    listing = make_listing()

    response = send(auth_client, listing)

    assert response.status_code == 201
    inquiry = Inquiry.objects.get()
    assert inquiry.user == user
    assert inquiry.status == Inquiry.Status.NEW


def test_duplicate_inquiry_rejected(auth_client, make_listing):
    listing = make_listing()
    send(auth_client, listing)

    response = send(auth_client, listing)

    assert response.status_code == 400
    assert "listing" in response.data


def test_cannot_inquire_on_unpublished_listing(auth_client, make_listing):
    response = send(auth_client, make_listing(is_published=False))

    assert response.status_code == 400


def test_buyer_sees_only_own_inquiries(api_client, make_user, make_listing):
    listing = make_listing()
    alice, bob = make_user("alice"), make_user("bob")
    Inquiry.objects.create(listing=listing, user=alice, message="A")
    Inquiry.objects.create(listing=listing, user=bob, message="B")

    api_client.force_authenticate(alice)
    response = api_client.get(LIST_URL)

    assert [item["message"] for item in response.data["results"]] == ["A"]


def test_realtor_sees_and_updates_inquiries_on_their_listings(
    api_client, make_user, realtor, make_listing
):
    agent = make_user("agent")
    realtor.user = agent
    realtor.save()
    buyer = make_user("buyer2")
    inquiry = Inquiry.objects.create(listing=make_listing(), user=buyer, message="Hi")

    api_client.force_authenticate(agent)
    assert api_client.get(LIST_URL).data["count"] == 1

    response = api_client.patch(
        reverse("inquiry-detail", args=[inquiry.id]), {"status": "contacted"}, format="json"
    )
    assert response.status_code == 200
    inquiry.refresh_from_db()
    assert inquiry.status == Inquiry.Status.CONTACTED


def test_buyer_cannot_change_status(auth_client, user, make_listing):
    inquiry = Inquiry.objects.create(listing=make_listing(), user=user, message="Hi")

    response = auth_client.patch(
        reverse("inquiry-detail", args=[inquiry.id]), {"status": "closed"}, format="json"
    )

    assert response.status_code == 403
