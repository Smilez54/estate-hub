from django.db.models import Count, Max, OuterRef, Q, Subquery
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from realtime.events import send, user_group

from .models import Inquiry, Message
from .serializers import InquirySerializer, InquiryStatusSerializer, MessageSerializer


class InquiryViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """
    Conversations between a buyer and the listing's agent.

    Each inquiry is a thread: the buyer's first message, then replies from either side.
    Only those two people can read or write in it.
    """

    permission_classes = [permissions.IsAuthenticated]
    throttle_scope = "inquiries"
    filterset_fields = ["status", "listing"]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        user = self.request.user
        latest = Message.objects.filter(inquiry=OuterRef("pk")).order_by("-created_at", "-id")
        return (
            Inquiry.objects.select_related("listing__realtor", "user")
            .filter(Q(user=user) | Q(listing__realtor__user=user))
            .annotate(
                last_activity=Coalesce(Max("messages__created_at"), "created_at"),
                unread_count=Count(
                    "messages",
                    filter=Q(messages__read_at__isnull=True) & ~Q(messages__sender=user),
                ),
                _last_message_body=Subquery(latest.values("body")[:1]),
            )
            .order_by("-last_activity")
        )

    def get_serializer_class(self):
        if self.action == "partial_update":
            return InquiryStatusSerializer
        if self.action == "messages":
            return MessageSerializer
        return InquirySerializer

    def get_throttles(self):
        # Rate-limit writing (new inquiries, replies), never reading.
        if self.request.method == "POST" and self.action in {"create", "messages"}:
            return [ScopedRateThrottle()]
        return []

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    def perform_update(self, serializer):
        realtor_user = serializer.instance.listing.realtor.user
        if realtor_user != self.request.user:
            raise PermissionDenied("Only the listing's realtor can update an inquiry's status.")
        serializer.save()

    @action(detail=True, methods=["get", "post"], throttle_scope="messages", pagination_class=None)
    def messages(self, request, pk=None):
        """GET the thread (oldest first); POST {"body": "..."} to reply."""
        inquiry = self.get_object()
        if request.method == "POST":
            serializer = MessageSerializer(data=request.data, context={"request": request})
            serializer.is_valid(raise_exception=True)
            serializer.save(inquiry=inquiry, sender=request.user)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        thread = inquiry.messages.select_related("sender")
        return Response(MessageSerializer(thread, many=True, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        """Mark the other person's messages as read (powers "Seen" and unread badges)."""
        inquiry = self.get_object()
        updated = (
            inquiry.messages.filter(read_at__isnull=True)
            .exclude(sender=request.user)
            .update(read_at=timezone.now())
        )
        if updated:
            other = (
                inquiry.user_id
                if request.user.id != inquiry.user_id
                else inquiry.listing.realtor.user_id
            )
            send(
                [user_group(other), user_group(request.user.id)],
                "message.read",
                {"inquiry_id": inquiry.pk, "reader_id": request.user.id},
            )
        return Response({"marked_read": updated})
