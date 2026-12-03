import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

AMENITIES = [
    ("24-7-power", "24/7 power"),
    ("air-conditioning", "Air conditioning"),
    ("borehole", "Borehole water"),
    ("boys-quarters", "Boys' quarters (BQ)"),
    ("cctv", "CCTV"),
    ("fitted-kitchen", "Fitted kitchen"),
    ("furnished", "Furnished"),
    ("gated-estate", "Gated estate"),
    ("gym", "Gym"),
    ("parking", "Parking"),
    ("security", "24-hour security"),
    ("swimming-pool", "Swimming pool"),
    ("title-c-of-o", "C of O title"),
    ("wifi", "Internet / Wi-Fi"),
]


def add_amenities(apps, schema_editor):
    Amenity = apps.get_model("listings", "Amenity")
    for slug, name in AMENITIES:
        Amenity.objects.get_or_create(slug=slug, defaults={"name": name})


class Migration(migrations.Migration):
    dependencies = [
        ("listings", "0002_listing_coordinates"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="Amenity",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True, primary_key=True, serialize=False, verbose_name="ID"
                    ),
                ),
                ("slug", models.SlugField(unique=True)),
                ("name", models.CharField(max_length=60)),
            ],
            options={"ordering": ["name"], "verbose_name_plural": "amenities"},
        ),
        migrations.AddField(
            model_name="listing",
            name="purpose",
            field=models.CharField(
                choices=[("sale", "For sale"), ("rent", "For rent (per year)")],
                db_index=True,
                default="sale",
                max_length=10,
            ),
        ),
        migrations.AddField(
            model_name="listing",
            name="views",
            field=models.PositiveIntegerField(default=0),
        ),
        migrations.AddField(
            model_name="listing",
            name="amenities",
            field=models.ManyToManyField(
                blank=True, related_name="listings", to="listings.amenity"
            ),
        ),
        migrations.CreateModel(
            name="SavedListing",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True, primary_key=True, serialize=False, verbose_name="ID"
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "listing",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="saves",
                        to="listings.listing",
                    ),
                ),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="saved_listings",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "ordering": ["-created_at"],
                "constraints": [
                    models.UniqueConstraint(fields=("user", "listing"), name="save_once")
                ],
            },
        ),
        migrations.CreateModel(
            name="Report",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True, primary_key=True, serialize=False, verbose_name="ID"
                    ),
                ),
                (
                    "reason",
                    models.CharField(
                        choices=[
                            ("scam", "Looks like a scam"),
                            ("wrong_info", "Wrong price or details"),
                            ("unavailable", "No longer available"),
                            ("duplicate", "Duplicate listing"),
                            ("other", "Something else"),
                        ],
                        max_length=20,
                    ),
                ),
                ("details", models.TextField(blank=True, max_length=1000)),
                (
                    "status",
                    models.CharField(
                        choices=[("open", "Open"), ("resolved", "Resolved")],
                        default="open",
                        max_length=10,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "listing",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="reports",
                        to="listings.listing",
                    ),
                ),
                (
                    "user",
                    models.ForeignKey(
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="reports",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={"ordering": ["-created_at"]},
        ),
        migrations.RunPython(add_amenities, migrations.RunPython.noop),
    ]
