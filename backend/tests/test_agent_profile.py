"""Agents edit their own profile picture and bio at /api/auth/agent-profile/."""

import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from listings.models import Realtor

pytestmark = pytest.mark.django_db

URL = "/api/auth/agent-profile/"


@pytest.fixture(autouse=True)
def _media_in_tmp(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path


@pytest.fixture
def agent_client(api_client, make_user, realtor):
    user = make_user("agent")
    realtor.user = user
    realtor.save()
    api_client.force_authenticate(user)
    return api_client


def photo(name="me.jpg"):
    buffer = io.BytesIO()
    Image.new("RGB", (40, 40), "teal").save(buffer, format="JPEG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/jpeg")


def test_agent_uploads_profile_picture(agent_client, api_client):
    response = agent_client.patch(URL, {"photo": photo()}, format="multipart")

    assert response.status_code == 200
    realtor = Realtor.objects.get()
    assert realtor.photo.name.startswith("realtors/")
    # The picture shows on the public profile and in the directory.
    public = api_client.get(f"/api/realtors/{realtor.id}/").json()
    assert public["photo"].endswith(".jpg")


def test_replacing_and_removing_the_picture_deletes_old_files(agent_client, tmp_path):
    agent_client.patch(URL, {"photo": photo("one.jpg")}, format="multipart")
    first = Realtor.objects.get().photo.path

    agent_client.patch(URL, {"photo": photo("two.jpg")}, format="multipart")
    second = Realtor.objects.get().photo.path
    assert second != first
    assert not (tmp_path / first).exists()

    response = agent_client.patch(URL, {"remove_photo": True}, format="json")
    assert response.status_code == 200
    assert response.data["photo"] is None
    assert not Realtor.objects.get().photo
    assert not (tmp_path / second).exists()


def test_rejects_files_that_are_not_images(agent_client):
    text = SimpleUploadedFile("notes.txt", b"hello", content_type="text/plain")

    response = agent_client.patch(URL, {"photo": text}, format="multipart")

    assert response.status_code == 400
    assert "photo" in response.data


def test_agent_edits_bio(agent_client):
    response = agent_client.patch(URL, {"bio": "  Family homes in Austin.  "}, format="json")

    assert response.status_code == 200
    assert Realtor.objects.get().bio == "Family homes in Austin."


def test_name_cannot_be_changed_here(agent_client):
    agent_client.patch(URL, {"name": "Someone Else"}, format="json")

    assert Realtor.objects.get().name == "Ada Realtor"


def test_non_agents_get_404(auth_client):
    assert auth_client.patch(URL, {"bio": "hi"}, format="json").status_code == 404
