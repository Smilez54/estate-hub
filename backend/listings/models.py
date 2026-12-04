from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Realtor(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="realtor_profile",
        help_text="Link a user account so this realtor can see inquiries on their listings.",
    )
    name = models.CharField(max_length=200)
    photo = models.ImageField(upload_to="realtors/%Y/%m/", blank=True)
    bio = models.TextField(blank=True)
    phone = models.CharField(max_length=20)
    email = models.EmailField()
    is_featured = models.BooleanField(default=False)
    hired_on = models.DateField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class Amenity(models.Model):
    """Features buyers filter by: pool, garage, central heating and so on."""

    slug = models.SlugField(unique=True)
    name = models.CharField(max_length=60)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "amenities"

    def __str__(self) -> str:
        return self.name


class Listing(models.Model):
    class Purpose(models.TextChoices):
        SALE = "sale", "For sale"
        RENT = "rent", "For rent (per month)"

    class PropertyType(models.TextChoices):
        HOUSE = "house", "House"
        APARTMENT = "apartment", "Apartment"
        DUPLEX = "duplex", "Duplex"
        TERRACE = "terrace", "Terrace"
        LAND = "land", "Land"

    realtor = models.ForeignKey(Realtor, on_delete=models.PROTECT, related_name="listings")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    purpose = models.CharField(
        max_length=10, choices=Purpose.choices, default=Purpose.SALE, db_index=True
    )
    property_type = models.CharField(
        max_length=20, choices=PropertyType.choices, default=PropertyType.HOUSE
    )
    address = models.CharField(max_length=200)
    city = models.CharField(max_length=100, db_index=True)
    state = models.CharField(max_length=100, db_index=True)
    price = models.DecimalField(
        max_digits=14, decimal_places=2, validators=[MinValueValidator(Decimal("0"))]
    )
    bedrooms = models.PositiveSmallIntegerField(default=0)
    bathrooms = models.PositiveSmallIntegerField(default=0)
    garage = models.PositiveSmallIntegerField(default=0)
    sqft = models.PositiveIntegerField(null=True, blank=True)
    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal("-90")), MaxValueValidator(Decimal("90"))],
    )
    longitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal("-180")), MaxValueValidator(Decimal("180"))],
    )
    main_photo = models.ImageField(upload_to="listings/%Y/%m/", blank=True)
    amenities = models.ManyToManyField(Amenity, blank=True, related_name="listings")
    views = models.PositiveIntegerField(default=0)
    is_published = models.BooleanField(default=True, db_index=True)
    listed_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-listed_at"]
        indexes = [models.Index(fields=["price"], name="listing_price_idx")]

    def __str__(self) -> str:
        return self.title


class ListingPhoto(models.Model):
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name="photos")
    image = models.ImageField(upload_to="listings/%Y/%m/")
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]

    def __str__(self) -> str:
        return f"Photo {self.position} for {self.listing}"


class SavedListing(models.Model):
    """A home a user has hearted. Savers get a live alert when its price drops."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved_listings"
    )
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name="saves")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["user", "listing"], name="save_once")]

    def __str__(self) -> str:
        return f"{self.user} saved {self.listing}"


class Report(models.Model):
    """A visitor flags a listing as suspicious or wrong. Staff review these in the console."""

    class Reason(models.TextChoices):
        SCAM = "scam", "Looks like a scam"
        WRONG_INFO = "wrong_info", "Wrong price or details"
        UNAVAILABLE = "unavailable", "No longer available"
        DUPLICATE = "duplicate", "Duplicate listing"
        OTHER = "other", "Something else"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        RESOLVED = "resolved", "Resolved"

    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name="reports")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="reports"
    )
    reason = models.CharField(max_length=20, choices=Reason.choices)
    details = models.TextField(max_length=1000, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.get_reason_display()}: {self.listing}"


class Review(models.Model):
    """
    A seeker's rating of an agent. Only people who have actually messaged the agent can
    review them, once each, which keeps out fake and drive-by reviews.
    """

    realtor = models.ForeignKey(Realtor, on_delete=models.CASCADE, related_name="reviews")
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reviews_written"
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    comment = models.TextField(max_length=1500, blank=True)
    agent_reply = models.TextField(max_length=1000, blank=True)
    replied_at = models.DateTimeField(null=True, blank=True)
    is_hidden = models.BooleanField(
        default=False, help_text="Hidden by an admin for breaking rules."
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["realtor", "author"], name="one_review_per_agent")
        ]

    def __str__(self) -> str:
        return f"{self.rating}★ for {self.realtor} by {self.author}"
