from decimal import Decimal

import pytest
from django.urls import reverse

pytestmark = pytest.mark.django_db

LIST_URL = "/api/listings/"


def ids(response):
    return {item["id"] for item in response.data["results"]}


def test_public_list_hides_unpublished(api_client, make_listing):
    visible = make_listing(title="Visible")
    make_listing(title="Hidden", is_published=False)

    response = api_client.get(LIST_URL)

    assert response.status_code == 200
    assert ids(response) == {visible.id}


def test_staff_sees_unpublished(api_client, make_user, make_listing):
    make_listing(is_published=False)
    api_client.force_authenticate(make_user("admin", is_staff=True))

    assert api_client.get(LIST_URL).data["count"] == 1


def test_filter_by_city_price_and_bedrooms(api_client, make_listing):
    match = make_listing(city="Ikeja", price=Decimal("40000000"), bedrooms=3)
    make_listing(city="Ikeja", price=Decimal("90000000"), bedrooms=3)
    make_listing(city="Ikeja", price=Decimal("40000000"), bedrooms=1)
    make_listing(city="Lekki", price=Decimal("40000000"), bedrooms=3)

    response = api_client.get(LIST_URL, {"city": "ikeja", "max_price": 50000000, "min_bedrooms": 2})

    assert ids(response) == {match.id}


def test_search_and_ordering(api_client, make_listing):
    cheap = make_listing(title="Garden Terrace", price=Decimal("10000000"))
    dear = make_listing(title="Garden Duplex", price=Decimal("99000000"))
    make_listing(title="City Flat")

    response = api_client.get(LIST_URL, {"search": "garden", "ordering": "-price"})

    assert [item["id"] for item in response.data["results"]] == [dear.id, cheap.id]


def test_detail_includes_realtor(api_client, make_listing, realtor):
    listing = make_listing()

    response = api_client.get(reverse("listing-detail", args=[listing.id]))

    assert response.status_code == 200
    assert response.data["realtor"]["name"] == realtor.name


def test_unpublished_detail_is_404_for_public(api_client, make_listing):
    listing = make_listing(is_published=False)

    assert api_client.get(reverse("listing-detail", args=[listing.id])).status_code == 404


def test_non_staff_cannot_create(auth_client, realtor):
    payload = {
        "title": "Sneaky",
        "address": "x",
        "city": "Lekki",
        "state": "Lagos",
        "price": "1000",
        "realtor_id": realtor.id,
    }

    assert auth_client.post(LIST_URL, payload, format="json").status_code == 403


def test_staff_can_create(api_client, make_user, realtor):
    api_client.force_authenticate(make_user("admin", is_staff=True))
    payload = {
        "title": "New Listing",
        "address": "2 New Road",
        "city": "Yaba",
        "state": "Lagos",
        "price": "65000000.00",
        "bedrooms": 3,
        "realtor_id": realtor.id,
    }

    response = api_client.post(LIST_URL, payload, format="json")

    assert response.status_code == 201
    assert response.data["realtor"]["id"] == realtor.id


def test_facets_group_cities_by_state_and_give_price_range(api_client, make_listing):
    make_listing(city="Lekki", state="Lagos", price=Decimal("50000000"))
    make_listing(city="Lekki", state="Lagos", price=Decimal("90000000"))
    make_listing(city="Ikeja", state="Lagos", price=Decimal("20000000"))
    make_listing(city="Wuse II", state="Abuja", price=Decimal("300000000"))
    make_listing(city="Hidden", state="Osun", is_published=False)

    data = api_client.get("/api/listings/facets/").data

    assert data["states"] == [
        {"state": "Abuja", "count": 1, "cities": [{"city": "Wuse II", "count": 1}]},
        {
            "state": "Lagos",
            "count": 3,
            "cities": [{"city": "Ikeja", "count": 1}, {"city": "Lekki", "count": 2}],
        },
    ]
    assert data["price"]["min"] == Decimal("20000000")
    assert data["price"]["max"] == Decimal("300000000")


def test_facets_price_range_follows_purpose(api_client, make_listing):
    make_listing(price=Decimal("50000000"))
    make_listing(purpose="rent", price=Decimal("1200000"))

    rent = api_client.get("/api/listings/facets/", {"purpose": "rent"}).data

    assert rent["price"] == {"min": Decimal("1200000"), "max": Decimal("1200000")}
