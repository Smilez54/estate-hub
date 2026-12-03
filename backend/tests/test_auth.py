import pytest
from django.urls import reverse

pytestmark = pytest.mark.django_db


def test_register_creates_user_and_hides_password(api_client):
    payload = {
        "username": "michael",
        "email": "Michael@Example.com",
        "password": "Str0ng-pass-987",
    }
    response = api_client.post(reverse("register"), payload, format="json")

    assert response.status_code == 201
    assert response.data["email"] == "michael@example.com"
    assert "password" not in response.data


def test_register_rejects_duplicate_email(api_client, user):
    payload = {"username": "other", "email": user.email.upper(), "password": "Str0ng-pass-987"}
    response = api_client.post(reverse("register"), payload, format="json")

    assert response.status_code == 400
    assert "email" in response.data


def test_register_rejects_weak_password(api_client):
    payload = {"username": "weak", "email": "weak@example.com", "password": "123"}
    response = api_client.post(reverse("register"), payload, format="json")

    assert response.status_code == 400


def test_token_then_me(api_client, user):
    token = api_client.post(
        reverse("token_obtain_pair"),
        {"username": user.username, "password": "S3cure-pass-123"},
        format="json",
    )
    assert token.status_code == 200

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.data['access']}")
    me = api_client.get(reverse("me"))

    assert me.status_code == 200
    assert me.data["username"] == user.username
    assert me.data["is_realtor"] is False


def test_me_requires_auth(api_client):
    assert api_client.get(reverse("me")).status_code == 401
