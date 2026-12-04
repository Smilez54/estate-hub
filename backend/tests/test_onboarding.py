import pytest
from django.contrib.auth import get_user_model

from accounts.models import AgentApplication
from accounts.services import approve_application
from listings.models import Realtor

pytestmark = pytest.mark.django_db

APPLY_URL = "/api/auth/agent-application/"
ME_URL = "/api/auth/me/"

APPLICATION = {
    "full_name": "Jordan Agent",
    "agency_name": "Jordan Homes",
    "license_number": "TX-12345",
    "phone": "+15125550111",
    "city": "Texas",
}


def test_seeker_saves_preferences(auth_client):
    response = auth_client.patch(
        ME_URL,
        {
            "preferred_city": "Austin",
            "preferred_type": "apartment",
            "max_budget": "80000000",
            "onboarded": True,
        },
        format="json",
    )

    assert response.status_code == 200
    assert response.data["preferred_city"] == "Austin"
    assert response.data["onboarded"] is True
    assert response.data["agent_status"] is None


def test_agent_application_is_pending_and_cannot_post_yet(auth_client):
    response = auth_client.post(APPLY_URL, APPLICATION, format="json")

    assert response.status_code == 201
    assert response.data["status"] == "pending"
    assert response.data["license_number"] == "TX-12345"
    assert auth_client.get(ME_URL).data["agent_status"] == "pending"
    # Not approved yet, so creating a listing is still forbidden.
    assert auth_client.post("/api/listings/", {"title": "x"}, format="json").status_code == 403


def test_cannot_apply_twice_while_pending(auth_client):
    auth_client.post(APPLY_URL, APPLICATION, format="json")

    assert auth_client.post(APPLY_URL, APPLICATION, format="json").status_code == 400


def test_approval_creates_realtor_profile(auth_client, user):
    auth_client.post(APPLY_URL, APPLICATION, format="json")

    approve_application(AgentApplication.objects.get(user=user))

    realtor = Realtor.objects.get(user=user)
    assert realtor.name == "Jordan Agent"
    # Each real request loads a fresh user; mimic that instead of reusing the cached instance.
    auth_client.force_authenticate(get_user_model().objects.get(pk=user.pk))
    me = auth_client.get(ME_URL).data
    assert me["is_realtor"] is True
    assert me["agent_status"] == "approved"


def test_can_reapply_after_rejection(auth_client, user):
    auth_client.post(APPLY_URL, APPLICATION, format="json")
    AgentApplication.objects.filter(user=user).update(status="rejected")

    response = auth_client.post(
        APPLY_URL, {**APPLICATION, "license_number": "LAG-99999"}, format="json"
    )

    assert response.status_code == 201
    assert AgentApplication.objects.get(user=user).status == "pending"


def test_logout_blacklists_refresh_token(api_client, user):
    tokens = api_client.post(
        "/api/auth/token/",
        {"username": user.username, "password": "S3cure-pass-123"},
        format="json",
    ).data

    assert (
        api_client.post(
            "/api/auth/logout/", {"refresh": tokens["refresh"]}, format="json"
        ).status_code
        == 205
    )
    reuse = api_client.post(
        "/api/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json"
    )
    assert reuse.status_code == 401


def test_is_owner_flag_on_listing_detail(api_client, make_user, realtor, make_listing):
    owner = make_user("owner")
    realtor.user = owner
    realtor.save()
    listing = make_listing()
    url = f"/api/listings/{listing.id}/"

    assert api_client.get(url).data["is_owner"] is False
    api_client.force_authenticate(owner)
    assert api_client.get(url).data["is_owner"] is True
