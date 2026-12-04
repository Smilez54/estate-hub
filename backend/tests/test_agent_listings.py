import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from listings.models import Listing, Realtor

pytestmark = pytest.mark.django_db

LIST_URL = "/api/listings/"
MINE_URL = "/api/listings/mine/"


@pytest.fixture(autouse=True)
def _media_in_tmp(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path


@pytest.fixture
def agent(make_user, realtor):
    user = make_user("agent")
    realtor.user = user
    realtor.save()
    return user


@pytest.fixture
def agent_client(api_client, agent):
    api_client.force_authenticate(agent)
    return api_client


def image_file(name="photo.jpg", size=(20, 20)):
    buffer = io.BytesIO()
    Image.new("RGB", size, "teal").save(buffer, format="JPEG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/jpeg")


def new_listing_payload(**overrides):
    payload = {
        "title": "Agent House",
        "address": "5 Agent Road",
        "city": "Houston",
        "state": "Texas",
        "price": "45000000",
        "bedrooms": 3,
        "bathrooms": 2,
    }
    payload.update(overrides)
    return payload


def test_realtor_creates_listing_under_own_profile(agent_client, realtor):
    other = Realtor.objects.create(name="Other", phone="1", email="o@x.dev")

    response = agent_client.post(LIST_URL, new_listing_payload(realtor_id=other.id), format="json")

    assert response.status_code == 201
    assert Listing.objects.get().realtor == realtor


def test_realtor_creates_listing_with_main_photo(agent_client):
    payload = new_listing_payload(main_photo=image_file())

    response = agent_client.post(LIST_URL, payload, format="multipart")

    assert response.status_code == 201
    assert Listing.objects.get().main_photo.name.endswith(".jpg")


def test_staff_without_profile_must_choose_realtor(api_client, make_user):
    api_client.force_authenticate(make_user("admin", is_staff=True))

    response = api_client.post(LIST_URL, new_listing_payload(), format="json")

    assert response.status_code == 400
    assert "realtor_id" in response.data


def test_mine_includes_drafts_but_public_search_does_not(agent_client, make_listing):
    draft = make_listing(title="Draft", is_published=False)

    assert [item["id"] for item in agent_client.get(MINE_URL).data["results"]] == [draft.id]
    assert agent_client.get(LIST_URL).data["count"] == 0
    assert agent_client.get(f"{LIST_URL}{draft.id}/").status_code == 200


def test_mine_requires_login(api_client):
    assert api_client.get(MINE_URL).status_code == 401


def test_realtor_can_update_and_unpublish_own_listing(agent_client, make_listing):
    listing = make_listing()

    response = agent_client.patch(
        f"{LIST_URL}{listing.id}/", {"price": "60000000", "is_published": False}, format="json"
    )

    assert response.status_code == 200
    listing.refresh_from_db()
    assert listing.is_published is False
    assert str(listing.price) == "60000000.00"


def test_realtor_cannot_edit_someone_elses_listing(agent_client, make_listing):
    other = Realtor.objects.create(name="Other", phone="1", email="o@x.dev")
    listing = make_listing(realtor=other)

    response = agent_client.patch(f"{LIST_URL}{listing.id}/", {"title": "Mine now"}, format="json")

    assert response.status_code == 403


def test_realtor_can_delete_own_listing(agent_client, make_listing):
    listing = make_listing()

    assert agent_client.delete(f"{LIST_URL}{listing.id}/").status_code == 204
    assert not Listing.objects.exists()


def test_upload_and_delete_photo(agent_client, make_listing):
    listing = make_listing()

    upload = agent_client.post(
        f"{LIST_URL}{listing.id}/photos/", {"image": image_file()}, format="multipart"
    )
    assert upload.status_code == 201
    assert listing.photos.count() == 1

    photo_id = upload.data["id"]
    delete = agent_client.delete(f"{LIST_URL}{listing.id}/photos/{photo_id}/")
    assert delete.status_code == 204
    assert listing.photos.count() == 0


def test_rejects_non_image_upload(agent_client, make_listing):
    listing = make_listing()
    fake = SimpleUploadedFile("notes.jpg", b"not an image", content_type="image/jpeg")

    response = agent_client.post(
        f"{LIST_URL}{listing.id}/photos/", {"image": fake}, format="multipart"
    )

    assert response.status_code == 400


def test_buyer_cannot_upload_photos(auth_client, make_listing):
    listing = make_listing()

    response = auth_client.post(
        f"{LIST_URL}{listing.id}/photos/", {"image": image_file()}, format="multipart"
    )

    assert response.status_code == 403
