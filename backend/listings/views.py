from typing import Any

from django.core.cache import cache
from django.db.models import (
    Avg,
    Case,
    Count,
    Exists,
    F,
    IntegerField,
    Max,
    Min,
    OuterRef,
    Q,
    Subquery,
    Value,
    When,
)
from django.db.models.functions import Abs
from django.http import FileResponse, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from . import stock_photos
from .filters import ListingFilter
from .geo import parse_point, with_distance
from .models import Amenity, Listing, Realtor, Review, SavedListing
from .permissions import IsListingOwnerOrStaff, is_realtor
from .serializers import (
    AgentDirectorySerializer,
    AmenitySerializer,
    ListingDetailSerializer,
    ListingListSerializer,
    ListingPhotoSerializer,
    ReportSerializer,
    ReviewReplySerializer,
    ReviewSerializer,
    agent_areas,
)

MAX_PHOTOS_PER_LISTING = 12


class AgentListingsPagination(PageNumberPagination):
    page_size = 50


class ListingViewSet(viewsets.ModelViewSet):
    """
    Browse and search published listings.

    Realtors create listings under their own profile and manage only those.
    Staff can manage every listing.
    """

    permission_classes = [IsListingOwnerOrStaff]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    # No rate limit by default; individual actions (e.g. report) set their own scope.
    # DRF only lets an @action override attributes that exist on the class.
    throttle_scope = None
    filterset_class = ListingFilter
    search_fields = ["title", "description", "address", "city"]
    ordering_fields = ["price", "listed_at", "bedrooms", "distance_km"]

    def get_queryset(self) -> Any:
        user = self.request.user
        qs = Listing.objects.select_related("realtor").prefetch_related("photos")
        if not user.is_staff:
            if self.action == "list" or not user.is_authenticated:
                # Public search shows published listings only.
                qs = qs.filter(is_published=True)
            else:
                # Detail, update and photo actions: published listings plus the user's own drafts.
                qs = qs.filter(Q(is_published=True) | Q(realtor__user=user))
        if self.action == "list":
            # ?near=lat,lng adds distance_km so results can be sorted and limited by distance.
            qs = with_distance(qs, parse_point(self.request.GET.get("near")))
        return qs

    def get_serializer_class(self) -> Any:
        if self.action in {"list", "mine", "saved", "similar"}:
            return ListingListSerializer
        return ListingDetailSerializer

    def retrieve(self, request, *args, **kwargs):
        listing = self.get_object()
        self._count_view(request, listing)
        return Response(self.get_serializer(listing).data)

    @staticmethod
    def _count_view(request, listing):
        """Count at most one view per visitor per listing per hour; owners don't count."""
        user = request.user
        if user.is_authenticated and listing.realtor.user_id == user.pk:
            return
        visitor = f"u{user.pk}" if user.is_authenticated else request.META.get("REMOTE_ADDR", "")
        if cache.add(f"listing-view:{listing.pk}:{visitor}", 1, timeout=3600):
            # .update() skips save signals, so views don't trigger live "listing changed" events.
            Listing.objects.filter(pk=listing.pk).update(views=F("views") + 1)

    def perform_create(self, serializer):
        user = self.request.user
        if is_realtor(user):
            serializer.save(realtor=user.realtor_profile)
        elif "realtor" not in serializer.validated_data:
            raise ValidationError({"realtor_id": "Choose the realtor for this listing."})
        else:
            serializer.save()

    def perform_update(self, serializer):
        user = self.request.user
        if not user.is_staff:
            # Realtors cannot reassign a listing to someone else.
            serializer.save(realtor=user.realtor_profile)
            return
        listing = serializer.save()
        if listing.realtor.user_id != user.pk:
            from console.models import record

            changed = ", ".join(sorted(serializer.validated_data)) or "nothing"
            record(user, "listing.edited", listing, f"Edited “{listing.title}” ({changed})")

    def perform_destroy(self, instance):
        user = self.request.user
        if user.is_staff and instance.realtor.user_id != user.pk:
            from console.models import record

            record(user, "listing.deleted", instance, f"Deleted “{instance.title}”")
        instance.delete()

    @action(detail=False, pagination_class=None, filter_backends=[])
    def facets(self, request):
        """Where published listings are and their price range, for search filters."""
        published = Listing.objects.filter(is_published=True)
        if request.query_params.get("purpose") in Listing.Purpose.values:
            published = published.filter(purpose=request.query_params["purpose"])
        rows = (
            published.values("state", "city").annotate(count=Count("id")).order_by("state", "city")
        )
        states = {}
        for row in rows:
            entry = states.setdefault(
                row["state"], {"state": row["state"], "count": 0, "cities": []}
            )
            entry["count"] += row["count"]
            entry["cities"].append({"city": row["city"], "count": row["count"]})
        price = published.aggregate(min=Min("price"), max=Max("price"))
        return Response({"states": list(states.values()), "price": price})

    @action(
        detail=False,
        permission_classes=[permissions.IsAuthenticated],
        pagination_class=AgentListingsPagination,
    )
    def mine(self, request):
        """All listings owned by the signed-in realtor, including drafts."""
        qs = self.filter_queryset(
            with_distance(
                Listing.objects.select_related("realtor").filter(realtor__user=request.user),
                None,
            )
        )
        page = self.paginate_queryset(qs)
        serializer = self.get_serializer(page, many=True)
        return self.get_paginated_response(serializer.data)

    @action(
        detail=True,
        methods=["post", "delete"],
        permission_classes=[permissions.IsAuthenticated],
        url_path="save",
    )
    def save_listing(self, request, pk=None):
        """POST to save (heart) a listing, DELETE to unsave it."""
        listing = self.get_object()
        if request.method == "POST":
            SavedListing.objects.get_or_create(user=request.user, listing=listing)
            return Response({"is_saved": True}, status=status.HTTP_201_CREATED)
        SavedListing.objects.filter(user=request.user, listing=listing).delete()
        return Response({"is_saved": False})

    @action(detail=False, permission_classes=[permissions.IsAuthenticated])
    def saved(self, request):
        """The signed-in user's saved homes, newest first. Unpublished ones drop out."""
        qs = (
            Listing.objects.select_related("realtor")
            .filter(saves__user=request.user, is_published=True)
            .order_by("-saves__created_at")
        )
        page = self.paginate_queryset(qs)
        return self.get_paginated_response(self.get_serializer(page, many=True).data)

    @action(detail=True, pagination_class=None, filter_backends=[])
    def similar(self, request, pk=None):
        """Up to 4 published listings like this one: same purpose, then same city, type, price."""
        listing = self.get_object()
        qs = (
            Listing.objects.select_related("realtor")
            .filter(is_published=True, purpose=listing.purpose, state__iexact=listing.state)
            .exclude(pk=listing.pk)
            .annotate(
                same_city=Case(
                    When(city__iexact=listing.city, then=Value(1)),
                    default=Value(0),
                    output_field=IntegerField(),
                ),
                same_type=Case(
                    When(property_type=listing.property_type, then=Value(1)),
                    default=Value(0),
                    output_field=IntegerField(),
                ),
                price_gap=Abs(F("price") - listing.price),
            )
            .order_by("-same_city", "-same_type", "price_gap")[:4]
        )
        return Response(self.get_serializer(qs, many=True).data)

    @action(
        detail=True,
        methods=["post"],
        permission_classes=[permissions.IsAuthenticated],
        serializer_class=ReportSerializer,
        throttle_scope="reports",
    )
    def report(self, request, pk=None):
        """Flag a listing for staff review."""
        listing = self.get_object()
        serializer = ReportSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(listing=listing, user=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(
        detail=True,
        methods=["post"],
        url_path="photos",
        parser_classes=[MultiPartParser, FormParser],
        serializer_class=ListingPhotoSerializer,
    )
    def add_photo(self, request, pk=None):
        listing = self.get_object()
        if listing.photos.count() >= MAX_PHOTOS_PER_LISTING:
            raise ValidationError(
                {"image": f"A listing can have at most {MAX_PHOTOS_PER_LISTING} photos."}
            )
        serializer = ListingPhotoSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save(listing=listing)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["delete"], url_path=r"photos/(?P<photo_id>\d+)")
    def delete_photo(self, request, pk=None, photo_id=None):
        listing = self.get_object()
        photo = get_object_or_404(listing.photos, pk=photo_id)
        photo.image.delete(save=False)
        photo.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


AGENT_ORDERINGS = {
    # Default: featured agents first, then the best rated.
    "rating": [
        F("is_featured").desc(),
        F("avg_rating").desc(nulls_last=True),
        F("num_reviews").desc(nulls_last=True),
        "name",
    ],
    "reviews": [F("num_reviews").desc(nulls_last=True), F("avg_rating").desc(nulls_last=True)],
    "listings": [F("listing_count").desc(), "name"],
    "name": ["name"],
    "newest": ["-hired_on", "name"],
}


class RealtorViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Public agent directory ("Find an agent") and agent profiles with ratings.
    Their listings come from /api/listings/?realtor=<id>.

    List filters: ?search= (name, agency, bio or area), ?area= (city or region they list in),
    ?purpose=sale|rent (agents with listings of that kind), ?min_rating=1-5, ?is_featured=true,
    ?ordering=rating|reviews|listings|name|newest.
    """

    serializer_class = AgentDirectorySerializer
    filter_backends = [DjangoFilterBackend]  # search and ordering are handled below
    filterset_fields = ["is_featured"]
    pagination_class = None
    throttle_scope = None  # set per action (reviews)

    def get_throttles(self):
        # Limit writing reviews, never reading them.
        return super().get_throttles() if self.request.method == "POST" else []

    def get_queryset(self) -> Any:
        visible = Review.objects.filter(realtor=OuterRef("pk"), is_hidden=False).values("realtor")
        published = Q(listings__is_published=True)
        qs = (
            Realtor.objects.filter(user__isnull=False, user__is_active=True)
            .select_related("user__agent_application")
            .annotate(
                listing_count=Count("listings", filter=published, distinct=True),
                sale_count=Count(
                    "listings", filter=published & Q(listings__purpose="sale"), distinct=True
                ),
                rent_count=Count(
                    "listings", filter=published & Q(listings__purpose="rent"), distinct=True
                ),
                # Subqueries keep the rating maths independent of the listings join.
                avg_rating=Subquery(visible.annotate(a=Avg("rating")).values("a")[:1]),
                num_reviews=Subquery(visible.annotate(n=Count("id")).values("n")[:1]),
            )
        )
        if self.action == "list":
            qs = self._filter_directory(qs, self.request.query_params)
        return qs

    @staticmethod
    def _filter_directory(qs, params):
        own_listings = Listing.objects.filter(realtor=OuterRef("pk"), is_published=True)

        search = params.get("search", "").strip()
        if search:
            in_area = own_listings.filter(Q(city__icontains=search) | Q(state__icontains=search))
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(bio__icontains=search)
                | Q(user__agent_application__agency_name__icontains=search)
                | Exists(in_area)
            )

        area = params.get("area", "").strip()
        if area:
            qs = qs.filter(
                Exists(own_listings.filter(Q(city__iexact=area) | Q(state__iexact=area)))
            )

        purpose = params.get("purpose", "")
        if purpose in {"sale", "rent"}:
            qs = qs.filter(Exists(own_listings.filter(purpose=purpose)))

        try:
            min_rating = float(params.get("min_rating", 0))
        except ValueError:
            min_rating = 0
        if min_rating > 0:
            qs = qs.filter(avg_rating__gte=min_rating)

        ordering = AGENT_ORDERINGS.get(params.get("ordering", ""), AGENT_ORDERINGS["rating"])
        return qs.order_by(*ordering)

    def list(self, request, *args, **kwargs):
        realtors = list(self.filter_queryset(self.get_queryset()))
        context = {**self.get_serializer_context(), "agent_areas": agent_areas(realtors)}
        return Response(AgentDirectorySerializer(realtors, many=True, context=context).data)

    @staticmethod
    def _can_review(user, realtor) -> bool:
        """Only seekers who have actually contacted this agent may review them."""
        from inquiries.models import Inquiry

        return (
            user.is_authenticated
            and realtor.user_id != user.pk
            and Inquiry.objects.filter(user=user, listing__realtor=realtor).exists()
        )

    @action(
        detail=True,
        methods=["get", "post"],
        throttle_scope="reviews",
        permission_classes=[permissions.IsAuthenticatedOrReadOnly],
    )
    def reviews(self, request, pk=None):
        """
        GET: visible reviews, plus whether you may review and your own review.
        POST {"rating": 1-5, "comment": "..."}: create or update your review.
        """
        realtor = self.get_object()
        user = request.user
        if request.method == "POST":
            if not self._can_review(user, realtor):
                return Response(
                    {"detail": "You can review an agent once you have messaged them."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            existing = Review.objects.filter(realtor=realtor, author=user).first()
            serializer = ReviewSerializer(existing, data=request.data, context={"request": request})
            serializer.is_valid(raise_exception=True)
            serializer.save(realtor=realtor, author=user)
            return Response(
                serializer.data,
                status=status.HTTP_200_OK if existing else status.HTTP_201_CREATED,
            )

        qs = realtor.reviews.filter(is_hidden=False).select_related("author")[:50]
        mine = (
            Review.objects.filter(realtor=realtor, author=user).first()
            if user.is_authenticated
            else None
        )
        context = {"request": request}
        return Response(
            {
                "results": ReviewSerializer(qs, many=True, context=context).data,
                "can_review": self._can_review(user, realtor),
                "my_review": (ReviewSerializer(mine, context=context).data if mine else None),
                "breakdown": {
                    str(stars): realtor.reviews.filter(is_hidden=False, rating=stars).count()
                    for stars in range(5, 0, -1)
                },
            }
        )

    @action(
        detail=True,
        methods=["post"],
        url_path=r"reviews/(?P<review_id>\d+)/reply",
        permission_classes=[permissions.IsAuthenticated],
    )
    def reply(self, request, pk=None, review_id=None):
        """The reviewed agent can post one public reply (sending again replaces it)."""
        realtor = self.get_object()
        if realtor.user_id != request.user.pk:
            return Response(
                {"detail": "Only this agent can reply."},
                status=status.HTTP_403_FORBIDDEN,
            )
        review = get_object_or_404(realtor.reviews, pk=review_id)
        body = ReviewReplySerializer(data=request.data)
        body.is_valid(raise_exception=True)
        review.agent_reply = body.validated_data["reply"].strip()
        review.replied_at = timezone.now() if review.agent_reply else None
        review.save(update_fields=["agent_reply", "replied_at", "updated_at"])
        return Response(ReviewSerializer(review, context={"request": request}).data)


class AmenityViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Amenity.objects.all()
    serializer_class = AmenitySerializer
    pagination_class = None
    lookup_field = "slug"


def stock_photo_file(request, name):
    """Serve a downloaded stock photo by exact name (used behind the welcome screen)."""
    key = name.removesuffix(".jpg")
    if key not in stock_photos.PHOTOS or not name.endswith(".jpg"):
        return HttpResponse(status=404)
    path = stock_photos.photo_path(key)
    if not path.is_file():
        return HttpResponse(status=404)
    response = FileResponse(open(path, "rb"), content_type="image/jpeg")
    response["Cache-Control"] = "public, max-age=86400"
    return response
