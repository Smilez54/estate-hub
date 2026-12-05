from django.db.models import Avg, Count
from rest_framework import serializers

from .models import Amenity, Listing, ListingPhoto, Realtor, Report, Review, SavedListing
from .validators import validate_image_size


def saved_ids(serializer) -> set:
    """IDs the current user has saved, loaded once per request and shared by every row."""
    context = serializer.context
    if "_saved_ids" not in context:
        request = context.get("request")
        user = getattr(request, "user", None)
        context["_saved_ids"] = (
            set(SavedListing.objects.filter(user=user).values_list("listing_id", flat=True))
            if user and user.is_authenticated
            else set()
        )
    return context["_saved_ids"]


class AmenitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Amenity
        fields = ["slug", "name"]


class RealtorSerializer(serializers.ModelSerializer):
    listing_count = serializers.IntegerField(read_only=True, required=False)
    average_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()
    is_me = serializers.SerializerMethodField()

    class Meta:
        model = Realtor
        fields = [
            "id",
            "is_me",
            "name",
            "photo",
            "bio",
            "phone",
            "email",
            "is_featured",
            "listing_count",
            "average_rating",
            "review_count",
        ]

    def _ratings(self, obj):
        # Use values annotated by the queryset when present; otherwise compute once and cache.
        if not hasattr(obj, "_rating_stats"):
            if hasattr(obj, "avg_rating"):
                obj._rating_stats = (obj.avg_rating, obj.num_reviews)
            else:
                agg = obj.reviews.filter(is_hidden=False).aggregate(
                    avg=Avg("rating"), n=Count("id")
                )
                obj._rating_stats = (agg["avg"], agg["n"])
        return obj._rating_stats

    def get_average_rating(self, obj) -> float | None:
        avg = self._ratings(obj)[0]
        return round(avg, 1) if avg is not None else None

    def get_review_count(self, obj) -> int:
        return self._ratings(obj)[1] or 0

    def get_is_me(self, obj) -> bool:
        user = getattr(self.context.get("request"), "user", None)
        return bool(user and user.is_authenticated and obj.user_id == user.id)


class AgentDirectorySerializer(RealtorSerializer):
    """
    Public agent profile for the "Find an agent" directory and the agent page: contact
    details, ratings, agency, how long they've been on the site, what they list and where.
    """

    agency_name = serializers.SerializerMethodField()
    sale_count = serializers.IntegerField(read_only=True, required=False)
    rent_count = serializers.IntegerField(read_only=True, required=False)
    areas = serializers.SerializerMethodField()

    class Meta(RealtorSerializer.Meta):
        fields = [
            *RealtorSerializer.Meta.fields,
            "agency_name",
            "hired_on",
            "sale_count",
            "rent_count",
            "areas",
        ]

    def get_agency_name(self, obj) -> str:
        application = getattr(obj.user, "agent_application", None) if obj.user_id else None
        return application.agency_name if application else ""

    def get_areas(self, obj) -> list[str]:
        """Up to 5 areas the agent has published listings in, busiest first."""
        areas = self.context.get("agent_areas")
        if areas is None:
            areas = agent_areas(Realtor.objects.filter(pk=obj.pk))
        return areas.get(obj.pk, [])


def agent_areas(realtors, limit: int = 5) -> dict[int, list[str]]:
    """{realtor id: ["City, Region", ...]} from published listings, in one query."""
    rows = (
        Listing.objects.filter(realtor__in=realtors, is_published=True)
        .values("realtor_id", "city", "state")
        .annotate(n=Count("id"))
        .order_by("realtor_id", "-n", "city")
    )
    areas: dict[int, list[str]] = {}
    for row in rows:
        places = areas.setdefault(row["realtor_id"], [])
        if len(places) < limit:
            places.append(", ".join(part for part in (row["city"], row["state"]) if part))
    return areas


class ListingPhotoSerializer(serializers.ModelSerializer):
    class Meta:
        model = ListingPhoto
        fields = ["id", "image", "position"]
        extra_kwargs = {"image": {"validators": [validate_image_size]}}


class ListingListSerializer(serializers.ModelSerializer):
    """Compact shape for search results and cards."""

    realtor_name = serializers.CharField(source="realtor.name", read_only=True)
    distance_km = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()
    views = serializers.SerializerMethodField()

    class Meta:
        model = Listing
        fields = [
            "id",
            "title",
            "purpose",
            "property_type",
            "city",
            "state",
            "price",
            "bedrooms",
            "bathrooms",
            "sqft",
            "main_photo",
            "realtor_name",
            "is_published",
            "is_saved",
            "views",
            "latitude",
            "longitude",
            "distance_km",
            "listed_at",
        ]

    def get_distance_km(self, obj) -> float | None:
        distance = getattr(obj, "distance_km", None)
        return round(distance, 1) if distance is not None else None

    def get_is_saved(self, obj) -> bool:
        return obj.pk in saved_ids(self)

    def get_views(self, obj) -> int | None:
        user = getattr(self.context.get("request"), "user", None)
        if user and user.is_authenticated and (user.is_staff or obj.realtor.user_id == user.id):
            return obj.views
        return None


class ListingDetailSerializer(serializers.ModelSerializer):
    realtor = RealtorSerializer(read_only=True)
    realtor_id = serializers.PrimaryKeyRelatedField(
        queryset=Realtor.objects.all(),
        source="realtor",
        write_only=True,
        required=False,
        help_text="Staff only. Realtors always create listings under their own profile.",
    )
    photos = ListingPhotoSerializer(many=True, read_only=True)
    amenities = AmenitySerializer(many=True, read_only=True)
    amenity_slugs = serializers.SlugRelatedField(
        many=True,
        slug_field="slug",
        queryset=Amenity.objects.all(),
        source="amenities",
        write_only=True,
        required=False,
    )
    is_owner = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()
    views = serializers.SerializerMethodField()

    class Meta:
        model = Listing
        fields = [
            "id",
            "title",
            "description",
            "purpose",
            "property_type",
            "address",
            "city",
            "state",
            "price",
            "bedrooms",
            "bathrooms",
            "garage",
            "sqft",
            "latitude",
            "longitude",
            "main_photo",
            "photos",
            "amenities",
            "amenity_slugs",
            "realtor",
            "realtor_id",
            "is_published",
            "is_owner",
            "is_saved",
            "views",
            "listed_at",
            "updated_at",
        ]
        read_only_fields = ["listed_at", "updated_at"]
        extra_kwargs = {"main_photo": {"validators": [validate_image_size]}}

    def validate(self, attrs):
        lat = attrs.get("latitude", getattr(self.instance, "latitude", None))
        lng = attrs.get("longitude", getattr(self.instance, "longitude", None))
        if (lat is None) != (lng is None):
            raise serializers.ValidationError("Set both latitude and longitude, or neither.")
        return attrs

    def _user(self):
        request = self.context.get("request")
        return getattr(request, "user", None)

    def get_is_owner(self, obj) -> bool:
        user = self._user()
        return bool(user and user.is_authenticated and obj.realtor.user_id == user.id)

    def get_is_saved(self, obj) -> bool:
        return obj.pk in saved_ids(self)

    def get_views(self, obj) -> int | None:
        """View counts are business data: only the owner and staff see them."""
        user = self._user()
        if user and (user.is_staff or self.get_is_owner(obj)):
            return obj.views
        return None


class ReportSerializer(serializers.ModelSerializer):
    class Meta:
        model = Report
        fields = ["id", "reason", "details", "status", "created_at"]
        read_only_fields = ["status", "created_at"]


class ReviewSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = [
            "id",
            "rating",
            "comment",
            "author_name",
            "is_mine",
            "agent_reply",
            "replied_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["agent_reply", "replied_at", "created_at", "updated_at"]

    def get_author_name(self, obj) -> str:
        """First name and last initial only, because reviews are public: "Emily C."."""
        user = obj.author
        if not user.first_name:
            return user.username
        return f"{user.first_name} {user.last_name[0]}." if user.last_name else user.first_name

    def get_is_mine(self, obj) -> bool:
        user = getattr(self.context.get("request"), "user", None)
        return bool(user and user.is_authenticated and obj.author_id == user.id)


class ReviewReplySerializer(serializers.Serializer):
    reply = serializers.CharField(max_length=1000, allow_blank=True)
