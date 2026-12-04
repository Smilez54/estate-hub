from decimal import Decimal

import pytest

from listings.geo import parse_bbox, parse_point

pytestmark = pytest.mark.django_db

LIST_URL = "/api/listings/"
DOWNTOWN = {"latitude": Decimal("30.267200"), "longitude": Decimal("-97.743100")}
SUBURB = {"latitude": Decimal("30.439400"), "longitude": Decimal("-97.620000")}
FAR = {"latitude": Decimal("32.776700"), "longitude": Decimal("-96.797000")}


def test_parsers_reject_bad_input():
    assert parse_point("30.2,-97.7") == (30.2, -97.7)
    assert parse_point("abc") is None
    assert parse_point("95,3") is None
    assert parse_bbox("30,-98,31,-97") == (30.0, -98.0, 31.0, -97.0)
    assert parse_bbox("31,-98,30,-97") is None


def test_near_sorts_by_distance_and_reports_it(api_client, make_listing):
    far = make_listing(title="Far", **FAR)
    suburb = make_listing(title="Suburb", **SUBURB)
    downtown = make_listing(title="Downtown", **DOWNTOWN)
    make_listing(title="No pin")  # listings without coordinates are left out of distance search

    response = api_client.get(LIST_URL, {"near": "30.27,-97.74", "ordering": "distance_km"})

    results = response.data["results"]
    assert [r["id"] for r in results] == [downtown.id, suburb.id, far.id]
    assert results[0]["distance_km"] < 1
    assert 15 < results[1]["distance_km"] < 25


def test_radius_limits_results(api_client, make_listing):
    downtown = make_listing(title="Downtown", **DOWNTOWN)
    make_listing(title="Far", **FAR)

    response = api_client.get(LIST_URL, {"near": "30.27,-97.74", "radius_km": 50})

    assert [r["id"] for r in response.data["results"]] == [downtown.id]


def test_bbox_returns_only_listings_inside_the_map(api_client, make_listing):
    downtown = make_listing(title="Downtown", **DOWNTOWN)
    suburb = make_listing(title="Suburb", **SUBURB)
    make_listing(title="Far", **FAR)

    response = api_client.get(LIST_URL, {"bbox": "30.1,-98.0,30.6,-97.5"})

    assert {r["id"] for r in response.data["results"]} == {downtown.id, suburb.id}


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
