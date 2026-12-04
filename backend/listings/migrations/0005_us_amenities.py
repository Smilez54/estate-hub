"""US amenity list: adds common US features and removes region-specific ones no longer used."""

from django.db import migrations

AMENITIES = [
    ("balcony", "Balcony / terrace"),
    ("central-heating", "Central heating"),
    ("concierge", "Doorman / concierge"),
    ("ev-charging", "EV charging"),
    ("garage", "Garage"),
    ("garden", "Garden / yard"),
    ("hoa", "HOA community"),
    ("in-unit-laundry", "In-unit laundry"),
    ("pet-friendly", "Pet-friendly"),
]
RETIRED = ["24-7-power", "borehole", "boys-quarters", "title-c-of-o"]


def forwards(apps, schema_editor):
    Amenity = apps.get_model("listings", "Amenity")
    for slug, name in AMENITIES:
        Amenity.objects.get_or_create(slug=slug, defaults={"name": name})
    Amenity.objects.filter(slug="gated-estate").update(name="Gated community")
    Amenity.objects.filter(slug__in=RETIRED).delete()


class Migration(migrations.Migration):
    dependencies = [("listings", "0004_review")]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
