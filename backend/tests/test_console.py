import pytest
from rest_framework.test import APIClient

from accounts.models import AgentApplication
from inquiries.models import Inquiry
from listings.models import Realtor

pytestmark = pytest.mark.django_db


@pytest.fixture
def admin_client(api_client, make_user):
    admin = make_user("boss", is_staff=True)
    api_client.force_authenticate(admin)
    api_client.admin = admin
    return api_client


@pytest.fixture
def application(make_user):
    applicant = make_user("applicant")
    return AgentApplication.objects.create(
        user=applicant, full_name="New Agent", license_number="TX-1", phone="1", city="Texas"
    )


@pytest.mark.parametrize(
    "url",
    ["/api/admin/stats/", "/api/admin/agent-applications/", "/api/admin/users/"],
)
def test_console_is_staff_only(auth_client, url):
    assert APIClient().get(url).status_code == 401
    assert auth_client.get(url).status_code == 403


def test_stats(admin_client, make_listing, user, application):
    listing = make_listing(city="Austin")
    make_listing(is_published=False)
    Inquiry.objects.create(listing=listing, user=user, message="Hi")

    data = admin_client.get("/api/admin/stats/").data

    assert data["listings"] == {"total": 2, "published": 1, "drafts": 1}
    assert data["pending_applications"] == 1
    assert data["inquiries"]["total"] == 1
    assert data["inquiries"]["new"] == 1
    assert len(data["inquiries_per_day"]) == 14
    assert data["inquiries_per_day"][-1]["count"] == 1
    assert data["top_cities"] == [{"city": "Austin", "count": 1}]


def test_approve_application(admin_client, application):
    response = admin_client.post(f"/api/admin/agent-applications/{application.id}/approve/")

    assert response.status_code == 200
    assert response.data["status"] == "approved"
    assert Realtor.objects.filter(user=application.user).exists()


def test_reject_application_with_note(admin_client, application):
    response = admin_client.post(
        f"/api/admin/agent-applications/{application.id}/reject/",
        {"note": "Licence not found"},
        format="json",
    )

    assert response.status_code == 200
    application.refresh_from_db()
    assert application.status == "rejected"
    assert application.review_note == "Licence not found"


def test_filter_applications_by_status(admin_client, application):
    pending = admin_client.get("/api/admin/agent-applications/?status=pending").data
    approved = admin_client.get("/api/admin/agent-applications/?status=approved").data

    assert pending["count"] == 1
    assert approved["count"] == 0


def test_users_filtered_by_role(admin_client, make_user, realtor):
    agent = make_user("agentuser")
    realtor.user = agent
    realtor.save()
    make_user("seekeruser")

    roles = {
        role: {
            u["username"]
            for u in admin_client.get(f"/api/admin/users/?role={role}").data["results"]
        }
        for role in ("admin", "agent", "seeker")
    }

    assert roles["admin"] == {"boss"}
    assert roles["agent"] == {"agentuser"}
    assert "seekeruser" in roles["seeker"]


def test_deactivate_user_but_not_yourself(admin_client, user):
    response = admin_client.patch(
        f"/api/admin/users/{user.id}/", {"is_active": False}, format="json"
    )
    assert response.status_code == 200
    user.refresh_from_db()
    assert user.is_active is False

    me = admin_client.patch(
        f"/api/admin/users/{admin_client.admin.id}/", {"is_active": False}, format="json"
    )
    assert me.status_code == 400
