from decimal import Decimal

import pytest

from listings.geo import parse_bbox, parse_point

pytestmark = pytest.mark.django_db

LIST_URL = "/api/listings/"
LEKKI = {"latitude": Decimal("6.447400"), "longitude": Decimal("3.472000")}
IKEJA = {"latitude": Decimal("6.601800"), "longitude": Decimal("3.351500")}
ABUJA = {"latitude": Decimal("9.076500"), "longitude": Decimal("7.468600")}


def test_parsers_reject_bad_input():
    assert parse_point("6.5,3.4") == (6.5, 3.4)
    assert parse_point("abc") is None
    assert parse_point("95,3") is None
    assert parse_bbox("6,3,7,4") == (6.0, 3.0, 7.0, 4.0)
    assert parse_bbox("7,3,6,4") is None


def test_near_sorts_by_distance_and_reports_it(api_client, make_listing):
    abuja = make_listing(title="Abuja", **ABUJA)
    ikeja = make_listing(title="Ikeja", **IKEJA)
    lekki = make_listing(title="Lekki", **LEKKI)
    make_listing(title="No pin")  # listings without coordinates are left out of distance search

    response = api_client.get(LIST_URL, {"near": "6.45,3.47", "ordering": "distance_km"})

    results = response.data["results"]
    assert [r["id"] for r in results] == [lekki.id, ikeja.id, abuja.id]
    assert results[0]["distance_km"] < 1
    assert 15 < results[1]["distance_km"] < 25


def test_radius_limits_results(api_client, make_listing):
    lekki = make_listing(title="Lekki", **LEKKI)
    make_listing(title="Abuja", **ABUJA)

    response = api_client.get(LIST_URL, {"near": "6.45,3.47", "radius_km": 50})

    assert [r["id"] for r in response.data["results"]] == [lekki.id]


def test_bbox_returns_only_listings_inside_the_map(api_client, make_listing):
    lekki = make_listing(title="Lekki", **LEKKI)
    ikeja = make_listing(title="Ikeja", **IKEJA)
    make_listing(title="Abuja", **ABUJA)

    response = api_client.get(LIST_URL, {"bbox": "6.3,3.2,6.7,3.6"})

    assert {r["id"] for r in response.data["results"]} == {lekki.id, ikeja.id}


def test_staff_must_send_both_coordinates(api_client, make_user, make_listing):
    listing = make_listing()
    api_client.force_authenticate(make_user("admin", is_staff=True))

    bad = api_client.patch(f"{LIST_URL}{listing.id}/", {"latitude": "6.5"}, format="json")
    good = api_client.patch(
        f"{LIST_URL}{listing.id}/", {"latitude": "6.5", "longitude": "3.4"}, format="json"
    )

    assert bad.status_code == 400
    assert good.status_code == 200
    assert good.data["latitude"] == "6.500000"
