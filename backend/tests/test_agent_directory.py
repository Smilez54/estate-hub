"""Public "Find an agent" directory and agent profiles."""

import pytest

from accounts.models import AgentApplication
from listings.models import Realtor, Review

pytestmark = pytest.mark.django_db

URL = "/api/realtors/"


@pytest.fixture
def agents(make_user, make_listing):
    """Three approved agents with different areas, listings and ratings."""

    def agent(username, name, agency="", featured=False):
        user = make_user(username)
        AgentApplication.objects.create(
            user=user,
            full_name=name,
            agency_name=agency,
            license_number="LIC-1234",
            phone="+15125550100",
            city="Austin",
            status=AgentApplication.Status.APPROVED,
        )
        return Realtor.objects.create(
            user=user,
            name=name,
            phone="+15125550100",
            email=f"{username}@x.dev",
            bio=f"{name} helps families move.",
            is_featured=featured,
        )

    sarah = agent("sarah", "Sarah Mitchell", agency="Lone Star Homes", featured=True)
    james = agent("james", "James Carter", agency="Gulf Coast Realty")
    nina = agent("nina", "Nina Park")

    make_listing(realtor=sarah, city="Austin", state="Texas", purpose="sale")
    make_listing(realtor=sarah, city="Austin", state="Texas", purpose="rent")
    make_listing(realtor=sarah, city="Round Rock", state="Texas", purpose="sale")
    make_listing(realtor=james, city="Houston", state="Texas", purpose="sale")
    make_listing(realtor=james, city="Denver", state="Colorado", purpose="sale", is_published=False)
    make_listing(realtor=nina, city="Denver", state="Colorado", purpose="rent")

    reviewers = [make_user(f"r{i}") for i in range(3)]
    Review.objects.create(realtor=sarah, author=reviewers[0], rating=4)
    Review.objects.create(realtor=james, author=reviewers[0], rating=5)
    Review.objects.create(realtor=james, author=reviewers[1], rating=5)
    Review.objects.create(realtor=nina, author=reviewers[2], rating=1, is_hidden=True)
    return {"sarah": sarah, "james": james, "nina": nina}


def names(response):
    return [row["name"] for row in response.json()]


def test_directory_lists_public_agent_details(api_client, agents):
    rows = {row["name"]: row for row in api_client.get(URL).json()}

    sarah = rows["Sarah Mitchell"]
    assert sarah["agency_name"] == "Lone Star Homes"
    assert sarah["phone"] and sarah["email"] == "sarah@x.dev"
    assert (sarah["listing_count"], sarah["sale_count"], sarah["rent_count"]) == (3, 2, 1)
    assert sarah["areas"] == ["Austin, Texas", "Round Rock, Texas"]
    assert sarah["average_rating"] == 4.0 and sarah["review_count"] == 1
    assert sarah["hired_on"]

    james = rows["James Carter"]
    assert james["listing_count"] == 1  # the draft doesn't count
    assert james["areas"] == ["Houston, Texas"]

    nina = rows["Nina Park"]
    assert nina["average_rating"] is None and nina["review_count"] == 0  # hidden review ignored
    assert nina["agency_name"] == ""


def test_default_order_is_featured_then_best_rated(api_client, agents):
    assert names(api_client.get(URL)) == ["Sarah Mitchell", "James Carter", "Nina Park"]


@pytest.mark.parametrize(
    ("ordering", "expected_first"),
    [("reviews", "James Carter"), ("listings", "Sarah Mitchell"), ("name", "James Carter")],
)
def test_ordering(api_client, agents, ordering, expected_first):
    assert names(api_client.get(URL, {"ordering": ordering}))[0] == expected_first


def test_search_matches_name_agency_and_area(api_client, agents):
    assert names(api_client.get(URL, {"search": "nina"})) == ["Nina Park"]
    assert names(api_client.get(URL, {"search": "gulf coast"})) == ["James Carter"]
    assert names(api_client.get(URL, {"search": "round rock"})) == ["Sarah Mitchell"]


def test_area_filter_uses_published_listings_only(api_client, agents):
    assert names(api_client.get(URL, {"area": "Colorado"})) == ["Nina Park"]  # James's is a draft
    assert names(api_client.get(URL, {"area": "austin"})) == ["Sarah Mitchell"]


def test_purpose_and_rating_filters(api_client, agents):
    assert set(names(api_client.get(URL, {"purpose": "rent"}))) == {"Sarah Mitchell", "Nina Park"}
    assert names(api_client.get(URL, {"min_rating": "4.5"})) == ["James Carter"]
    assert len(api_client.get(URL, {"min_rating": "nonsense"}).json()) == 3


def test_filters_dont_change_the_counts(api_client, agents):
    row = api_client.get(URL, {"area": "Round Rock"}).json()[0]
    assert row["listing_count"] == 3  # all of Sarah's listings, not just the matching one


def test_profile_has_the_same_details(api_client, agents):
    data = api_client.get(f"{URL}{agents['sarah'].id}/").json()

    assert data["agency_name"] == "Lone Star Homes"
    assert data["areas"] == ["Austin, Texas", "Round Rock, Texas"]
    assert data["sale_count"] == 2


def test_inactive_and_unlinked_agents_are_hidden(api_client, agents):
    user = agents["nina"].user
    user.is_active = False
    user.save()
    Realtor.objects.create(name="No Account", phone="1", email="n@x.dev")

    assert "Nina Park" not in names(api_client.get(URL))
    assert "No Account" not in names(api_client.get(URL))
    assert api_client.get(f"{URL}{agents['nina'].id}/").status_code == 404
