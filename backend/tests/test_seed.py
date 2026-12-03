import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError

from inquiries.models import Inquiry
from listings.models import Listing, Realtor, Review

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _media_in_tmp(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path


def test_seed_demo_creates_full_dataset(settings):
    settings.DEBUG = True

    call_command("seed_demo")
    call_command("seed_demo")  # running twice must not duplicate anything

    assert Listing.objects.count() == 8
    assert Listing.objects.filter(purpose="rent").count() == 2
    assert Realtor.objects.filter(user__isnull=False).count() == 2
    assert all(listing.amenities.exists() for listing in Listing.objects.all())
    assert all(listing.main_photo for listing in Listing.objects.all())
    assert Listing.objects.exclude(property_type="land").filter(photos__isnull=True).count() == 0
    assert Inquiry.objects.count() == 2

    User = get_user_model()
    assert User.objects.get(username="admin").is_superuser
    assert User.objects.get(username="tunde").check_password("Agent#Tunde2026")
    assert User.objects.get(username="amaka").preferred_city == "Lekki"
    for realtor in Realtor.objects.filter(user__isnull=False):
        assert realtor.listings.count() == 4
    assert User.objects.get(username="amaka").saved_listings.count() == 2
    assert Review.objects.count() == 2


def test_seed_demo_refuses_without_debug(settings):
    settings.DEBUG = False

    with pytest.raises(CommandError):
        call_command("seed_demo")
