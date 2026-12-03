"""Load demo data: 2 agents with 8 illustrated listings (6 for sale, 2 to rent), 1 admin,
2 home seekers with saved homes, and sample inquiries.

Safe to run more than once: existing records are reused, and images are only added where missing.
"""

from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files import File
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import AgentApplication
from inquiries.models import Inquiry, Message
from listings.models import Amenity, Listing, ListingPhoto, Realtor, Review, SavedListing

IMAGES = Path(__file__).resolve().parents[2] / "demo_images"

# username, password, first, last, email, extra fields
ADMIN = (
    "admin",
    "Admin#Estate2026",
    "Site",
    "Admin",
    "admin@estatehub.dev",
    {"is_staff": True, "is_superuser": True},
)

AGENTS = [
    {
        "user": ("realtor", "demo-pass-123", "Adaeze", "Okafor", "adaeze@estatehub.dev"),
        "realtor": {
            "name": "Adaeze Okafor",
            "phone": "+2348010000001",
            "is_featured": True,
            "bio": "Lekki and Ikoyi specialist with 8 years in residential sales.",
        },
        "licence": "LAG-RE-20418",
    },
    {
        "user": ("tunde", "Agent#Tunde2026", "Tunde", "Bello", "tunde@estatehub.dev"),
        "realtor": {
            "name": "Tunde Bello",
            "phone": "+2348010000002",
            "is_featured": False,
            "bio": "Helps families find homes on the Mainland and in Abuja.",
        },
        "licence": "FCT-RE-11873",
    },
]

SEEKERS = [
    (
        "amaka",
        "Seeker#Amaka2026",
        "Amaka",
        "Eze",
        "amaka@example.com",
        {
            "preferred_city": "Lekki",
            "preferred_type": "apartment",
            "max_budget": Decimal("100000000"),
        },
    ),
    (
        "segun",
        "Seeker#Segun2026",
        "Segun",
        "Adeyemi",
        "segun@example.com",
        {"preferred_city": "Ikeja", "preferred_type": "terrace", "max_budget": Decimal("80000000")},
    ),
]

# Approximate area centres (public places), so the demo map has pins.
COORDINATES = {
    "4-Bedroom Detached House": (6.447400, 3.472000),
    "Serviced 2-Bedroom Apartment": (6.452000, 3.431000),
    "3-Bedroom Terrace": (6.601800, 3.351500),
    "5-Bedroom Duplex with BQ": (9.076500, 7.468600),
    "Mini Flat Near Campus": (7.490500, 4.552100),
    "600 sqm Residential Plot": (6.444700, 3.926000),
    "Furnished 3-Bedroom Flat": (6.448500, 3.465800),
    "Self-Contained Studio": (6.509300, 3.378100),
}

INTERIORS = ["interior-living.jpg", "interior-kitchen.jpg", "interior-bedroom.jpg"]

# title, type, address, city, state, price, beds, baths, garage, sqft, agent index, cover image, description
LISTINGS = [
    (
        "4-Bedroom Detached House",
        "house",
        "12 Admiralty Way",
        "Lekki",
        "Lagos",
        185_000_000,
        4,
        5,
        2,
        3200,
        0,
        "detached-house.jpg",
        "Family home on a quiet close off Admiralty Way. Four en-suite bedrooms, a guest toilet, "
        "a fitted kitchen and a two-car garage. 24-hour estate security and a backup generator.",
    ),
    (
        "Serviced 2-Bedroom Apartment",
        "apartment",
        "7 Bourdillon Rd",
        "Ikoyi",
        "Lagos",
        95_000_000,
        2,
        2,
        1,
        1400,
        0,
        "apartment-tower.jpg",
        "Fully serviced apartment with a gym, pool, lift and 24/7 power. Both bedrooms are en-suite, "
        "with a balcony looking over the lagoon.",
    ),
    (
        "3-Bedroom Terrace",
        "terrace",
        "21 Allen Avenue",
        "Ikeja",
        "Lagos",
        72_000_000,
        3,
        3,
        1,
        1900,
        1,
        "terrace-row.jpg",
        "Newly built terrace a short walk from Allen Avenue's shops. Three bedrooms, a family lounge "
        "and private parking.",
    ),
    (
        "5-Bedroom Duplex with BQ",
        "duplex",
        "3 Aminu Kano Cres",
        "Wuse II",
        "Abuja",
        260_000_000,
        5,
        6,
        3,
        4800,
        1,
        "modern-duplex.jpg",
        "Contemporary duplex with floor-to-ceiling glazing, a pool, a two-room boys' quarters and "
        "parking for three cars.",
    ),
    (
        "Mini Flat Near Campus",
        "apartment",
        "15 Road 7",
        "Ile-Ife",
        "Osun",
        9_500_000,
        1,
        1,
        0,
        450,
        0,
        "mini-flat.jpg",
        "Compact one-bedroom flat ten minutes from campus. Tiled floors, prepaid meter and a borehole. "
        "Ideal for students or young professionals.",
    ),
    (
        "600 sqm Residential Plot",
        "land",
        "Plot 44, Ibeju-Lekki",
        "Ibeju-Lekki",
        "Lagos",
        30_000_000,
        0,
        0,
        0,
        6458,
        1,
        "land-plot.jpg",
        "Dry, fenced 600 sqm plot with a Certificate of Occupancy, in a growing estate close to the "
        "Lekki Free Trade Zone.",
    ),
    (
        "Furnished 3-Bedroom Flat",
        "apartment",
        "18 Admiralty Road, Lekki Phase 1",
        "Lekki",
        "Lagos",
        8_500_000,
        3,
        3,
        1,
        1650,
        0,
        "apartment-dusk.jpg",
        "Fully furnished flat in Lekki Phase 1, ready to move in. Rent is per year. "
        "Includes 24-hour power, a gym and covered parking.",
    ),
    (
        "Self-Contained Studio",
        "apartment",
        "9 Herbert Macaulay Way",
        "Yaba",
        "Lagos",
        1_200_000,
        1,
        1,
        0,
        380,
        1,
        "studio-golden.jpg",
        "Newly renovated studio close to the University of Lagos and Yaba tech hub. "
        "Rent is per year, with a prepaid meter and a borehole.",
    ),
]

RENTALS = {"Furnished 3-Bedroom Flat", "Self-Contained Studio"}

AMENITIES = {
    "4-Bedroom Detached House": [
        "gated-estate",
        "security",
        "borehole",
        "fitted-kitchen",
        "parking",
        "24-7-power",
    ],
    "Serviced 2-Bedroom Apartment": [
        "swimming-pool",
        "gym",
        "24-7-power",
        "security",
        "air-conditioning",
        "wifi",
    ],
    "3-Bedroom Terrace": ["parking", "borehole", "fitted-kitchen", "security"],
    "5-Bedroom Duplex with BQ": [
        "swimming-pool",
        "boys-quarters",
        "cctv",
        "parking",
        "24-7-power",
        "fitted-kitchen",
    ],
    "Mini Flat Near Campus": ["borehole"],
    "600 sqm Residential Plot": ["title-c-of-o", "gated-estate"],
    "Furnished 3-Bedroom Flat": [
        "furnished",
        "24-7-power",
        "gym",
        "parking",
        "air-conditioning",
        "wifi",
    ],
    "Self-Contained Studio": ["borehole", "wifi", "security"],
}


class Command(BaseCommand):
    help = "Load demo agents, listings with images, an admin, home seekers and sample inquiries."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="Allow running when DEBUG is off.")

    def handle(self, *args, **options):
        if not settings.DEBUG and not options["force"]:
            raise CommandError(
                "Demo accounts use published passwords. Set DJANGO_DEBUG=true, or pass --force "
                "if you really want them on this server."
            )
        with transaction.atomic():
            self._seed()

    # ---------- helpers ----------

    def _user(self, username, password, first, last, email, **extra):
        User = get_user_model()
        user, created = User.objects.get_or_create(username=username, defaults={"email": email})
        if created:
            user.set_password(password)
        user.first_name = user.first_name or first
        user.last_name = user.last_name or last
        user.onboarded = True
        for field, value in extra.items():
            setattr(user, field, value)
        user.save()
        return user

    def _attach(self, field_file, filename):
        with open(IMAGES / filename, "rb") as fh:
            field_file.save(filename, File(fh), save=False)

    # ---------- seeding ----------

    def _seed(self):
        username, password, first, last, email, extra = ADMIN
        self._user(username, password, first, last, email, **extra)

        realtors = []
        for agent in AGENTS:
            user = self._user(*agent["user"])
            realtor = (
                Realtor.objects.filter(user=user).first()
                or Realtor.objects.filter(email=agent["user"][4]).first()
            )
            if realtor is None:
                realtor = Realtor(email=agent["user"][4])
            realtor.user = user
            for field, value in agent["realtor"].items():
                setattr(realtor, field, value)
            realtor.save()
            AgentApplication.objects.update_or_create(
                user=user,
                defaults={
                    "full_name": agent["realtor"]["name"],
                    "license_number": agent["licence"],
                    "phone": agent["realtor"]["phone"],
                    "city": "Lagos",
                    "status": AgentApplication.Status.APPROVED,
                },
            )
            realtors.append(realtor)

        listings = []
        for (
            title,
            ptype,
            address,
            city,
            state,
            price,
            beds,
            baths,
            garage,
            sqft,
            agent_index,
            cover,
            description,
        ) in LISTINGS:
            listing, _ = Listing.objects.get_or_create(
                title=title,
                defaults={
                    "realtor": realtors[agent_index],
                    "property_type": ptype,
                    "address": address,
                    "city": city,
                    "state": state,
                    "price": Decimal(price),
                    "bedrooms": beds,
                    "bathrooms": baths,
                    "garage": garage,
                    "sqft": sqft,
                    "description": description,
                },
            )
            listing.realtor = realtors[agent_index]
            listing.purpose = Listing.Purpose.RENT if title in RENTALS else Listing.Purpose.SALE
            if listing.latitude is None and title in COORDINATES:
                listing.latitude, listing.longitude = (Decimal(str(v)) for v in COORDINATES[title])
            if not listing.description or listing.description.endswith("Demo data."):
                listing.description = description
            listing.garage = listing.garage or garage
            listing.sqft = listing.sqft or sqft
            if not listing.main_photo:
                self._attach(listing.main_photo, cover)
            listing.save()
            if ptype != "land" and not listing.photos.exists():
                for position, image in enumerate(INTERIORS):
                    photo = ListingPhoto(listing=listing, position=position)
                    self._attach(photo.image, image)
                    photo.save()
            slugs = AMENITIES.get(title, [])
            if slugs and not listing.amenities.exists():
                listing.amenities.set(Amenity.objects.filter(slug__in=slugs))
            listings.append(listing)

        seekers = []
        for username, password, first, last, email, prefs in SEEKERS:
            seekers.append(self._user(username, password, first, last, email, **prefs))

        Inquiry.objects.get_or_create(
            listing=listings[1],
            user=seekers[0],
            defaults={
                "message": "Hi, is the Ikoyi apartment still available? I'd like to view it this Saturday.",
                "phone": "+2348030000001",
            },
        )
        Inquiry.objects.get_or_create(
            listing=listings[2],
            user=seekers[1],
            defaults={
                "message": "Is the price negotiable, and is there space for two cars?",
                "phone": "+2348030000002",
                "status": Inquiry.Status.CONTACTED,
            },
        )

        # A short conversation, so the inbox has something to show.
        first = Inquiry.objects.get(listing=listings[1], user=seekers[0])
        if not first.messages.exists():
            adaeze = realtors[0].user
            Message.objects.create(
                inquiry=first,
                sender=adaeze,
                body="Hi Amaka, yes it's available. Saturday at 11am works. Shall I book you in?",
            )
            Message.objects.create(
                inquiry=first,
                sender=seekers[0],
                body="Perfect, see you then. Is parking available on site?",
            )

        # Reviews from seekers who contacted the agents, with one public reply.
        Review.objects.get_or_create(
            realtor=realtors[0],
            author=seekers[0],
            defaults={
                "rating": 5,
                "comment": "Adaeze replied within the hour and the apartment was exactly as listed. "
                "Smooth inspection, no hidden fees.",
                "agent_reply": "Thank you, Amaka! It was a pleasure showing you around.",
                "replied_at": timezone.now(),
            },
        )
        Review.objects.get_or_create(
            realtor=realtors[1],
            author=seekers[1],
            defaults={
                "rating": 4,
                "comment": "Helpful and honest about the price. Took a day to respond, but worth it.",
            },
        )

        # Seekers' saved homes (hearted listings).
        for seeker, index in ((seekers[0], 1), (seekers[0], 6), (seekers[1], 2), (seekers[1], 7)):
            SavedListing.objects.get_or_create(user=seeker, listing=listings[index])

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {Listing.objects.count()} listings, {Realtor.objects.count()} agents and "
                f"{len(SEEKERS)} seekers. Log in details are in the README."
            )
        )
