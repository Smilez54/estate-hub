"""Staff-only endpoints that power the React admin console."""

from datetime import timedelta
from statistics import median

from django.contrib.auth import get_user_model
from django.db.models import Avg, Count, F, Max, Min, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework import mixins, permissions, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import AgentApplication
from accounts.services import approve_application, reject_application
from inquiries.models import Inquiry, Message
from listings.models import Amenity, Listing, Realtor, Report, Review, SavedListing

from .models import AuditLog, record
from .serializers import (
    ApplicationAdminSerializer,
    AuditLogSerializer,
    ReportAdminSerializer,
    ReviewAdminSerializer,
    UserAdminSerializer,
)

User = get_user_model()
CHART_DAYS = 14


class ConsolePagination(PageNumberPagination):
    page_size = 25


class StatsView(APIView):
    """Headline numbers and chart data for the console overview."""

    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        today = timezone.localdate()
        start = today - timedelta(days=CHART_DAYS - 1)
        week_ago = timezone.now() - timedelta(days=7)

        per_day = dict(
            Inquiry.objects.filter(created_at__date__gte=start)
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(n=Count("id"))
            .values_list("day", "n")
        )
        listings = Listing.objects.aggregate(
            total=Count("id"),
            published=Count("id", filter=Q(is_published=True)),
        )
        top_cities = list(
            Listing.objects.filter(is_published=True)
            .values("city")
            .annotate(count=Count("id"))
            .order_by("-count", "city")[:5]
        )

        return Response(
            {
                "listings": {**listings, "drafts": listings["total"] - listings["published"]},
                "agents": Realtor.objects.filter(user__isnull=False).count(),
                "open_reports": Report.objects.filter(status=Report.Status.OPEN).count(),
                "pending_applications": AgentApplication.objects.filter(
                    status=AgentApplication.Status.PENDING
                ).count(),
                "users": {
                    "total": User.objects.count(),
                    "new_this_week": User.objects.filter(date_joined__gte=week_ago).count(),
                },
                "inquiries": {
                    "total": Inquiry.objects.count(),
                    "new": Inquiry.objects.filter(status=Inquiry.Status.NEW).count(),
                    "this_week": Inquiry.objects.filter(created_at__gte=week_ago).count(),
                },
                "inquiries_per_day": [
                    {
                        "date": (start + timedelta(days=i)).isoformat(),
                        "count": per_day.get(start + timedelta(days=i), 0),
                    }
                    for i in range(CHART_DAYS)
                ],
                "top_cities": top_cities,
            }
        )


class RejectSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)


class ApplicationAdminViewSet(viewsets.ReadOnlyModelViewSet):
    """Review agent applications. Filter with ?status=pending|approved|rejected."""

    permission_classes = [permissions.IsAdminUser]
    serializer_class = ApplicationAdminSerializer
    pagination_class = ConsolePagination
    filterset_fields = ["status"]
    search_fields = ["full_name", "agency_name", "license_number", "user__email"]
    queryset = AgentApplication.objects.select_related("user")

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        application = self.get_object()
        if application.status == AgentApplication.Status.APPROVED:
            return Response({"detail": "Already approved."}, status=status.HTTP_400_BAD_REQUEST)
        approve_application(application)
        record(
            request.user, "agent.approved", application, f"Approved agent {application.full_name}"
        )
        return Response(self.get_serializer(application).data)

    @action(detail=True, methods=["post"], serializer_class=RejectSerializer)
    def reject(self, request, pk=None):
        application = self.get_object()
        body = RejectSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        note = body.validated_data.get("note", "")
        reject_application(application, note)
        record(
            request.user,
            "agent.rejected",
            application,
            f"Rejected {application.full_name}" + (f": {note}" if note else ""),
        )
        return Response(ApplicationAdminSerializer(application).data)


class UserAdminViewSet(mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """List users and activate/deactivate accounts. Filter with ?role=admin|agent|seeker."""

    permission_classes = [permissions.IsAdminUser]
    serializer_class = UserAdminSerializer
    pagination_class = ConsolePagination
    search_fields = ["username", "email", "first_name", "last_name"]
    ordering_fields = ["date_joined", "last_login", "username"]
    http_method_names = ["get", "patch", "head", "options"]

    def get_queryset(self):
        qs = (
            User.objects.select_related("realtor_profile")
            .annotate(listing_count=Count("realtor_profile__listings"))
            .order_by("-date_joined")
        )
        role = self.request.query_params.get("role")
        if role == "admin":
            qs = qs.filter(is_staff=True)
        elif role == "agent":
            qs = qs.filter(is_staff=False, realtor_profile__isnull=False)
        elif role == "seeker":
            qs = qs.filter(is_staff=False, realtor_profile__isnull=True)
        return qs

    def perform_update(self, serializer):
        if (
            serializer.instance == self.request.user
            and serializer.validated_data.get("is_active") is False
        ):
            raise serializers.ValidationError(
                {"is_active": "You can't deactivate your own account."}
            )
        previous_is_active = serializer.instance.is_active
        user = serializer.save()
        if "is_active" in serializer.validated_data and user.is_active != previous_is_active:
            action = "user.activated" if user.is_active else "user.deactivated"
            record(
                self.request.user,
                action,
                user,
                f"{'Activated' if user.is_active else 'Deactivated'} user {user.username}",
            )


class ReportAdminViewSet(viewsets.ReadOnlyModelViewSet):
    """Reported listings. ?status=open|resolved. Resolve, optionally unpublishing the listing."""

    permission_classes = [permissions.IsAdminUser]
    serializer_class = ReportAdminSerializer
    pagination_class = ConsolePagination
    filterset_fields = ["status", "reason"]
    queryset = Report.objects.select_related("listing__realtor", "user")

    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        report = self.get_object()
        if request.data.get("unpublish"):
            listing = report.listing
            listing.is_published = False
            listing.save(update_fields=["is_published", "updated_at"])
        report.status = Report.Status.RESOLVED
        report.save(update_fields=["status"])
        outcome = "unpublished the listing" if request.data.get("unpublish") else "dismissed"
        record(
            request.user,
            "report.resolved",
            report,
            f"Report on “{report.listing.title}”: {outcome}",
        )
        report.refresh_from_db()
        return Response(self.get_serializer(report).data)


def _response_minutes(inquiries):
    """Minutes from each inquiry to the agent's first reply (only answered ones)."""
    first_replies = dict(
        Message.objects.filter(inquiry__in=inquiries)
        .exclude(sender_id=F("inquiry__user_id"))
        .values("inquiry_id")
        .annotate(first=Min("created_at"))
        .values_list("inquiry_id", "first")
    )
    return [
        (first_replies[i.pk] - i.created_at).total_seconds() / 60
        for i in inquiries
        if i.pk in first_replies
    ]


class AgentPerformanceView(APIView):
    """Per-agent numbers: stock, attention, responsiveness and reputation."""

    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        from inquiries.models import Inquiry

        rows = []
        realtors = Realtor.objects.filter(user__isnull=False).select_related("user")
        for realtor in realtors:
            listings = realtor.listings.all()
            inquiries = list(Inquiry.objects.filter(listing__realtor=realtor))
            response_times = _response_minutes(inquiries)
            # Separate queries: summing views across a join with saves would double-count them.
            views = listings.aggregate(v=Sum("views"))["v"] or 0
            saves = SavedListing.objects.filter(listing__realtor=realtor).count()
            ratings = realtor.reviews.filter(is_hidden=False).aggregate(
                avg=Avg("rating"), n=Count("id")
            )
            rows.append(
                {
                    "id": realtor.pk,
                    "name": realtor.name,
                    "username": realtor.user.username,
                    "is_featured": realtor.is_featured,
                    "listings": listings.filter(is_published=True).count(),
                    "drafts": listings.filter(is_published=False).count(),
                    "views": views,
                    "saves": saves,
                    "inquiries": len(inquiries),
                    "answered": len(response_times),
                    "response_rate": round(100 * len(response_times) / len(inquiries))
                    if inquiries
                    else None,
                    "median_response_minutes": round(median(response_times))
                    if response_times
                    else None,
                    "rating": round(ratings["avg"], 1) if ratings["avg"] else None,
                    "reviews": ratings["n"],
                    "last_login": realtor.user.last_login,
                }
            )
        rows.sort(key=lambda r: (-r["inquiries"], r["name"]))
        return Response(rows)


class InsightsView(APIView):
    """What buyers want: the funnel, most-saved homes, amenities and prices by area."""

    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        from inquiries.models import Inquiry

        published = Listing.objects.filter(is_published=True)
        inquiries = Inquiry.objects.all()
        most_saved = (
            published.annotate(saves_count=Count("saves"))
            .filter(saves_count__gt=0)
            .order_by("-saves_count", "-views")[:5]
        )
        amenities = (
            Amenity.objects.annotate(
                listings_count=Count(
                    "listings", filter=Q(listings__is_published=True), distinct=True
                ),
                saves_count=Count("listings__saves", distinct=True),
            )
            .filter(listings_count__gt=0)
            .order_by("-saves_count", "-listings_count")[:8]
        )
        prices = (
            published.values("city", "purpose")
            .annotate(avg=Avg("price"), low=Min("price"), high=Max("price"), count=Count("id"))
            .order_by("purpose", "-count", "city")
        )
        return Response(
            {
                "funnel": [
                    {
                        "stage": "Listing views",
                        "count": published.aggregate(v=Sum("views"))["v"] or 0,
                    },
                    {"stage": "Saved homes", "count": SavedListing.objects.count()},
                    {"stage": "Inquiries", "count": inquiries.count()},
                    {
                        "stage": "Agent replied",
                        "count": inquiries.filter(
                            messages__sender_id=F("listing__realtor__user_id")
                        )
                        .distinct()
                        .count(),
                    },
                    {"stage": "Closed", "count": inquiries.filter(status="closed").count()},
                ],
                "most_saved": [
                    {
                        "id": listing.pk,
                        "title": listing.title,
                        "city": listing.city,
                        "saves": listing.saves_count,
                        "views": listing.views,
                    }
                    for listing in most_saved
                ],
                "amenities": [
                    {"name": a.name, "listings": a.listings_count, "saves": a.saves_count}
                    for a in amenities
                ],
                "prices": [
                    {
                        "city": row["city"],
                        "purpose": row["purpose"],
                        "average": round(row["avg"]),
                        "low": row["low"],
                        "high": row["high"],
                        "count": row["count"],
                    }
                    for row in prices
                ],
            }
        )


class ReviewAdminViewSet(viewsets.ReadOnlyModelViewSet):
    """All reviews, including hidden ones. Hide reviews that break the rules."""

    permission_classes = [permissions.IsAdminUser]
    serializer_class = ReviewAdminSerializer
    pagination_class = ConsolePagination
    filterset_fields = ["is_hidden", "rating", "realtor"]
    queryset = Review.objects.select_related("realtor", "author")

    @action(detail=True, methods=["post"])
    def hide(self, request, pk=None):
        return self._set_hidden(request, True)

    @action(detail=True, methods=["post"])
    def unhide(self, request, pk=None):
        return self._set_hidden(request, False)

    def _set_hidden(self, request, hidden):
        review = self.get_object()
        review.is_hidden = hidden
        review.save(update_fields=["is_hidden", "updated_at"])
        verb = "Hid" if hidden else "Restored"
        record(
            request.user,
            "review.hidden" if hidden else "review.restored",
            review,
            f"{verb} {review.rating}★ review of {review.realtor.name} by @{review.author.username}",
        )
        return Response(self.get_serializer(review).data)


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    """Every moderation action, newest first."""

    permission_classes = [permissions.IsAdminUser]
    serializer_class = AuditLogSerializer
    pagination_class = ConsolePagination
    filterset_fields = ["action", "target_type"]
    queryset = AuditLog.objects.select_related("actor")
