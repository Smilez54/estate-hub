from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework.test import APIClient

from listings.models import Listing, Realtor


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def make_user(db):
    def _make(username="buyer", **kwargs):
        kwargs.setdefault("email", f"{username}@example.com")
        kwargs.setdefault("password", "S3cure-pass-123")
        return get_user_model().objects.create_user(username=username, **kwargs)

    return _make


@pytest.fixture
def user(make_user):
    return make_user()


@pytest.fixture
def auth_client(api_client, user):
    api_client.force_authenticate(user=user)
    return api_client


@pytest.fixture
def realtor(db):
    return Realtor.objects.create(name="Ada Realtor", phone="+15125550100", email="ada@x.dev")


@pytest.fixture
def make_listing(realtor):
    def _make(**kwargs):
        defaults = {
            "realtor": realtor,
            "title": "Test House",
            "address": "1 Test Street",
            "city": "Austin",
            "state": "Texas",
            "price": Decimal("50000000"),
            "bedrooms": 3,
            "bathrooms": 2,
        }
        defaults.update(kwargs)
        return Listing.objects.create(**defaults)

    return _make


@pytest.fixture
def stock_photos_on_disk(settings, tmp_path):
    """Tiny stand-ins for every stock photo, so tests never download anything."""
    import io

    from PIL import Image

    from listings.stock_photos import PHOTOS

    folder = tmp_path / "stock"
    folder.mkdir()
    buffer = io.BytesIO()
    Image.new("RGB", (8, 8), "teal").save(buffer, format="JPEG")
    for key in PHOTOS:
        (folder / f"{key}.jpg").write_bytes(buffer.getvalue())
    settings.STOCK_PHOTO_DIR = str(folder)
    settings.STOCK_PHOTO_DOWNLOAD = False
    return folder
