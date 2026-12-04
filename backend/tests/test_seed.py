import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError

from inquiries.models import Inquiry
from listings.models import Listing, Realtor, Review

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _media_in_tmp(settings, tmp_path, stock_photos_on_disk):
    settings.MEDIA_ROOT = tmp_path / "media"


def test_seed_demo_creates_full_dataset(settings):
    settings.DEBUG = True

    call_command("seed_demo")
    call_command("seed_demo")  # running twice must not duplicate anything

    assert Listing.objects.count() == 12
    assert Listing.objects.filter(purpose="rent").count() == 4
    assert Realtor.objects.filter(user__isnull=False).count() == 2
    homes = Listing.objects.exclude(property_type="land")
    assert all(listing.amenities.exists() for listing in homes)
    assert all(listing.main_photo for listing in Listing.objects.all())
    assert Listing.objects.filter(photos__isnull=True).count() == 0
    assert all(listing.latitude is not None for listing in Listing.objects.all())
    assert Inquiry.objects.count() == 2
    assert Review.objects.count() == 2

    User = get_user_model()
    assert User.objects.get(username="admin").is_superuser
    assert User.objects.get(username="agent2").check_password("Agent2#Demo2026")
    assert User.objects.get(username="buyer").preferred_city == "Austin"
    assert User.objects.get(username="buyer").saved_listings.exists()


def test_seed_uses_related_stock_photos(settings):
    settings.DEBUG = True

    call_command("seed_demo")

    pool_home = Listing.objects.get(title="Hilltop Family Home with Pool")
    gallery = [p.image.name for p in pool_home.photos.all()]
    assert "house-pool" in pool_home.main_photo.name
    assert any("kitchen-" in name for name in gallery)
    assert any("bedroom-" in name for name in gallery)
    assert any("pool-" in name for name in gallery)  # it has a pool, so the gallery shows it


def test_seed_still_works_without_photos(settings, tmp_path):
    settings.DEBUG = True
    settings.STOCK_PHOTO_DIR = str(tmp_path / "empty")

    call_command("seed_demo")

    assert Listing.objects.count() == 12
    assert not any(listing.main_photo for listing in Listing.objects.all())


def test_stock_photo_endpoint(client, settings):
    assert client.get("/api/stock-photos/house-glass.jpg").status_code == 200
    assert client.get("/api/stock-photos/unknown.jpg").status_code == 404


def test_stock_photo_download_is_resized(settings, tmp_path, monkeypatch):
    import io

    from PIL import Image

    from listings import stock_photos

    big = io.BytesIO()
    Image.new("RGB", (3000, 2000), "white").save(big, format="JPEG")
    settings.STOCK_PHOTO_DIR = str(tmp_path / "fresh")
    settings.STOCK_PHOTO_DOWNLOAD = True
    monkeypatch.setattr(stock_photos, "_download", lambda photo_id: big.getvalue())

    with Image.open(stock_photos.ensure("house-glass")) as img:
        assert img.width == 1600


def test_seed_demo_refuses_without_debug(settings):
    settings.DEBUG = False

    with pytest.raises(CommandError):
        call_command("seed_demo")
