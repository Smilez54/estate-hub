import re
from decimal import Decimal

import pytest
from django.core import mail

from listings.models import Amenity, Listing, Report, SavedListing
from realtime import events

pytestmark = pytest.mark.django_db

LIST_URL = "/api/listings/"


# ---------- Buy / rent and amenities ----------


def test_filter_by_purpose(api_client, make_listing):
    sale = make_listing(title="Sale")
    rent = make_listing(title="Rent", purpose="rent", price=Decimal("2500000"))

    assert [r["id"] for r in api_client.get(LIST_URL, {"purpose": "rent"}).data["results"]] == [
        rent.id
    ]
    assert [r["id"] for r in api_client.get(LIST_URL, {"purpose": "sale"}).data["results"]] == [
        sale.id
    ]


def test_filter_requires_every_chosen_amenity(api_client, make_listing):
    pool, gym = Amenity.objects.get(slug="swimming-pool"), Amenity.objects.get(slug="gym")
    both = make_listing(title="Both")
    both.amenities.set([pool, gym])
    only_pool = make_listing(title="Pool only")
    only_pool.amenities.set([pool])

    response = api_client.get(LIST_URL, {"amenities": "swimming-pool,gym"})

    assert [r["id"] for r in response.data["results"]] == [both.id]


def test_amenities_are_listed_and_settable(api_client, make_user, make_listing):
    assert len(api_client.get("/api/amenities/").data) >= 10
    listing = make_listing()
    api_client.force_authenticate(make_user("admin", is_staff=True))

    response = api_client.patch(
        f"{LIST_URL}{listing.id}/", {"amenity_slugs": ["gym", "parking"]}, format="json"
    )

    assert response.status_code == 200
    assert {a["slug"] for a in response.data["amenities"]} == {"gym", "parking"}


# ---------- Saved homes ----------


def test_save_unsave_and_list_saved(auth_client, make_listing):
    listing = make_listing()
    url = f"{LIST_URL}{listing.id}/save/"

    assert auth_client.post(url).status_code == 201
    assert auth_client.post(url).status_code == 201  # saving twice is harmless
    assert auth_client.get(f"{LIST_URL}{listing.id}/").data["is_saved"] is True
    assert [r["id"] for r in auth_client.get(f"{LIST_URL}saved/").data["results"]] == [listing.id]

    assert auth_client.delete(url).status_code == 200
    assert auth_client.get(f"{LIST_URL}saved/").data["count"] == 0


def test_saving_requires_login(api_client, make_listing):
    assert api_client.post(f"{LIST_URL}{make_listing().id}/save/").status_code == 401


def test_price_drop_alerts_savers(
    user, make_listing, monkeypatch, django_capture_on_commit_callbacks
):
    sent = []
    monkeypatch.setattr(events, "_send_now", lambda g, t, d: sent.append((set(g), t, d)))
    listing = make_listing(price=Decimal("50000000"))
    SavedListing.objects.create(user=user, listing=listing)

    with django_capture_on_commit_callbacks(execute=True):
        listing.price = Decimal("45000000")
        listing.save()

    groups, _, data = next(c for c in sent if c[1] == "listing.price_dropped")
    assert groups == {f"user-{user.pk}"}
    assert data["price_label"] == "$45,000,000"


# ---------- Similar, views, reports ----------


def test_similar_prefers_same_city_and_type(api_client, make_listing):
    base = make_listing(city="Austin", property_type="house", price=Decimal("100000000"))
    same_city = make_listing(city="Austin", property_type="house", price=Decimal("90000000"))
    other_city = make_listing(city="Arlington", property_type="house", price=Decimal("100000000"))
    make_listing(city="Austin", purpose="rent")  # different purpose: never suggested

    ids = [r["id"] for r in api_client.get(f"{LIST_URL}{base.id}/similar/").data]

    assert ids == [same_city.id, other_city.id]


def test_views_counted_once_per_visitor_and_hidden_from_public(
    api_client, make_user, realtor, make_listing
):
    owner = make_user("owner")
    realtor.user = owner
    realtor.save()
    listing = make_listing()
    url = f"{LIST_URL}{listing.id}/"

    first = api_client.get(url)
    api_client.get(url)  # same visitor within the hour: not counted again

    assert first.data["views"] is None  # the public can't see the number
    listing.refresh_from_db()
    assert listing.views == 1
    api_client.force_authenticate(owner)
    assert api_client.get(url).data["views"] == 1  # the owner can, and their visit doesn't count


def test_report_listing_and_resolve_in_console(auth_client, api_client, make_user, make_listing):
    listing = make_listing()
    response = auth_client.post(
        f"{LIST_URL}{listing.id}/report/",
        {"reason": "scam", "details": "Asked for money first"},
        format="json",
    )
    assert response.status_code == 201

    api_client.force_authenticate(make_user("admin", is_staff=True))
    assert api_client.get("/api/admin/stats/").data["open_reports"] == 1
    report = Report.objects.get()
    resolved = api_client.post(
        f"/api/admin/reports/{report.id}/resolve/", {"unpublish": True}, format="json"
    )

    assert resolved.status_code == 200
    assert resolved.data["status"] == "resolved"
    assert Listing.objects.get(pk=listing.pk).is_published is False


# ---------- Password reset ----------


def test_password_reset_flow(api_client, user):
    response = api_client.post(
        "/api/auth/password-reset/", {"email": user.email.upper()}, format="json"
    )
    assert response.status_code == 200
    assert len(mail.outbox) == 1

    uid, token = re.search(r"uid=([\w-]+)&token=([\w-]+)", mail.outbox[0].body).groups()
    weak = api_client.post(
        "/api/auth/password-reset/confirm/",
        {"uid": uid, "token": token, "password": "123"},
        format="json",
    )
    assert weak.status_code == 400

    ok = api_client.post(
        "/api/auth/password-reset/confirm/",
        {"uid": uid, "token": token, "password": "Brand-new-pass-77"},
        format="json",
    )
    assert ok.status_code == 200
    user.refresh_from_db()
    assert user.check_password("Brand-new-pass-77")

    reused = api_client.post(
        "/api/auth/password-reset/confirm/",
        {"uid": uid, "token": token, "password": "Another-pass-88"},
        format="json",
    )
    assert reused.status_code == 400  # links work once


def test_password_reset_does_not_reveal_unknown_emails(api_client):
    response = api_client.post(
        "/api/auth/password-reset/", {"email": "nobody@example.com"}, format="json"
    )

    assert response.status_code == 200
    assert len(mail.outbox) == 0
