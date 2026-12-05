"""Load demo data: 2 agents with 12 US listings (8 for sale, 4 to rent), 1 admin, 2 home seekers
with saved homes, an inquiry with a chat thread, and agent reviews.

Listing photos are real stock photos (Unsplash), downloaded the first time this runs and reused
after that; see listings/stock_photos.py.

Safe to run more than once: existing records are reused, and photos are only added where missing.
"""

from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files import File
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import AgentApplication
from inquiries.models import Inquiry, Message
from listings import stock_photos
from listings.demo_data import (
    ADMIN,
    AGENT_LOGINS,
    AGENTS,
    AMENITY_NAMES,
    BUYER_LOGINS,
    BUYERS,
    LISTINGS,
    describe,
)
from listings.models import Amenity, Listing, ListingPhoto, Realtor, Review, SavedListing

DEMO_AGENCY = "Demo Realty Group"  # shown on agent cards and profiles


class Command(BaseCommand):
    help = "Load demo agents, listings with stock photos, an admin, buyers, a chat and reviews."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="Allow running when DEBUG is off.")

    def handle(self, *args, **options):
        if not settings.DEBUG and not options["force"]:
            raise CommandError(
                "Demo accounts use published passwords. Set DJANGO_DEBUG=true, or pass --force "
                "if you really want them on this server."
            )
        self.missing_photos = set()
        with transaction.atomic():
            self._seed()

    # ---------- helpers ----------

    def _user(self, username, password, first, last, email, **extra):
        User = get_user_model()
        user, created = User.objects.get_or_create(username=username, defaults={"email": email})
        if created:
            user.set_password(password)
        user.first_name = first
        user.last_name = last
        user.onboarded = True
        for field, value in extra.items():
            setattr(user, field, value)
        user.save()
        return user

    def _attach(self, field_file, key) -> bool:
        """Put stock photo `key` into an image field (downloading it the first time)."""
        path = stock_photos.ensure(key)
        if path is None:
            self.missing_photos.add(key)
            return False
        with open(path, "rb") as fh:
            field_file.save(path.name, File(fh), save=False)
        return True

    # ---------- seeding ----------

    def _seed(self):
        username, password = ADMIN
        self._user(
            username,
            password,
            "Site",
            "Admin",
            "admin@example.com",
            is_staff=True,
            is_superuser=True,
        )

        realtors = []
        for (login, pwd), (first, last, phone, licence, bio) in zip(
            AGENT_LOGINS, AGENTS, strict=True
        ):
            email = f"{login}@example.com"
            user = self._user(login, pwd, first, last, email, phone=phone)
            realtor = Realtor.objects.filter(user=user).first() or Realtor(user=user)
            realtor.name = f"{first} {last}"
            realtor.email = email
            realtor.phone = phone
            realtor.bio = bio
            realtor.is_featured = not realtors  # the first agent is featured
            realtor.save()
            first_city = next(row[3] for row in LISTINGS if row[15] == len(realtors))
            AgentApplication.objects.update_or_create(
                user=user,
                defaults={
                    "full_name": realtor.name,
                    "agency_name": DEMO_AGENCY,
                    "license_number": licence,
                    "phone": phone,
                    "city": first_city,
                    "status": AgentApplication.Status.APPROVED,
                },
            )
            realtors.append(realtor)

        self.stdout.write("Preparing stock photos (downloaded once, then reused)…")
        for slug, name in AMENITY_NAMES.items():
            Amenity.objects.get_or_create(slug=slug, defaults={"name": name})
        amenities = {a.slug: a for a in Amenity.objects.all()}
        listings = [
            self._listing(row, realtors, amenities, index) for index, row in enumerate(LISTINGS)
        ]

        buyers = [
            self._user(
                login,
                pwd,
                first,
                last,
                f"{login}@example.com",
                preferred_city=city,
                preferred_type=ptype,
                max_budget=Decimal(budget),
            )
            for (login, pwd), (first, last, city, ptype, budget) in zip(
                BUYER_LOGINS, BUYERS, strict=True
            )
        ]

        self._conversations(listings, realtors, buyers)

        if self.missing_photos:
            self.stdout.write(
                self.style.WARNING(
                    f"{len(self.missing_photos)} stock photos couldn't be downloaded (no internet?). "
                    "Run `python manage.py fetch_stock_photos`, then seed_demo again to fill them in."
                )
            )
        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {len(listings)} listings, {len(realtors)} agents, {len(buyers)} buyers "
                "and an admin. Log-in details are in the README."
            )
        )

    def _listing(self, row, realtors, amenities, index):
        (
            title,
            ptype,
            purpose,
            city,
            state,
            lat,
            lng,
            address,
            price,
            beds,
            baths,
            garage,
            sqft,
            cover,
            slugs,
            agent_index,
        ) = row
        listing, created = Listing.objects.get_or_create(
            title=title, defaults={"realtor": realtors[agent_index], "price": Decimal(price)}
        )
        listing.realtor = realtors[agent_index]
        listing.property_type = ptype
        listing.purpose = purpose
        listing.address = address
        listing.city = city
        listing.state = state
        listing.price = Decimal(price)
        listing.bedrooms = beds
        listing.bathrooms = baths
        listing.garage = garage
        listing.sqft = sqft
        listing.latitude = Decimal(str(lat))
        listing.longitude = Decimal(str(lng))
        listing.is_published = True
        if created or not listing.description:
            listing.description = describe(ptype, purpose, city, beds, baths, sqft, slugs)
        if not listing.main_photo:
            self._attach(listing.main_photo, cover)
        listing.save()

        if not listing.photos.exists():
            for position, key in enumerate(stock_photos.gallery_for(ptype, slugs, index)):
                photo = ListingPhoto(listing=listing, position=position)
                if self._attach(photo.image, key):
                    photo.save()
        if not listing.amenities.exists():
            listing.amenities.set([amenities[s] for s in slugs if s in amenities])
        return listing

    @staticmethod
    def _conversations(listings, realtors, buyers):
        def first_home(agent_index):
            return next(
                item
                for item in listings
                if item.realtor_id == realtors[agent_index].pk and item.property_type != "land"
            )

        home_a = first_home(0)
        home_b = first_home(1)
        rental_a = next((i for i in listings if i.purpose == "rent"), home_a)
        rental_b = next((i for i in reversed(listings) if i.purpose == "rent"), home_b)

        first, _ = Inquiry.objects.get_or_create(
            listing=home_a,
            user=buyers[0],
            defaults={
                "message": f"Hi, is “{home_a.title}” still available? "
                "I'd like to view it this Saturday.",
            },
        )
        Inquiry.objects.get_or_create(
            listing=home_b,
            user=buyers[1],
            defaults={
                "message": "Is the price negotiable, and how much parking is there?",
                "status": Inquiry.Status.CONTACTED,
            },
        )

        # A short conversation, so the inbox has something to show.
        if not first.messages.exists():
            Message.objects.create(
                inquiry=first,
                sender=realtors[0].user,
                body=f"Hi {buyers[0].first_name}, yes it's available. "
                "Saturday at 11am works. Shall I book you in?",
            )
            Message.objects.create(
                inquiry=first,
                sender=buyers[0],
                body="Perfect, see you then. Is there parking on site?",
            )

        Review.objects.get_or_create(
            realtor=realtors[0],
            author=buyers[0],
            defaults={
                "rating": 5,
                "comment": f"{realtors[0].name.split()[0]} replied within the hour and the home "
                "was exactly as listed. Smooth viewing, no surprises.",
                "agent_reply": f"Thank you, {buyers[0].first_name}! "
                "It was a pleasure showing you around.",
                "replied_at": timezone.now(),
            },
        )
        Review.objects.get_or_create(
            realtor=realtors[1],
            author=buyers[1],
            defaults={
                "rating": 4,
                "comment": "Helpful and honest about the price. Took a day to respond, "
                "but worth it.",
            },
        )

        for buyer, listing in (
            (buyers[0], home_a),
            (buyers[0], rental_a),
            (buyers[1], home_b),
            (buyers[1], rental_b),
        ):
            SavedListing.objects.get_or_create(user=buyer, listing=listing)
