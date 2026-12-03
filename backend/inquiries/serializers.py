from rest_framework import serializers

from listings.models import Listing

from .models import Inquiry, Message


def display_name(user) -> str:
    return user.get_full_name() or user.username


class InquirySerializer(serializers.ModelSerializer):
    listing = serializers.PrimaryKeyRelatedField(queryset=Listing.objects.filter(is_published=True))
    listing_title = serializers.CharField(source="listing.title", read_only=True)
    listing_photo = serializers.ImageField(source="listing.main_photo", read_only=True)
    user_email = serializers.EmailField(source="user.email", read_only=True)
    buyer_name = serializers.SerializerMethodField()
    agent_name = serializers.CharField(source="listing.realtor.name", read_only=True)
    is_agent = serializers.SerializerMethodField()
    unread_count = serializers.IntegerField(read_only=True, default=0)
    last_activity = serializers.DateTimeField(read_only=True, default=None)
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = Inquiry
        fields = [
            "id",
            "listing",
            "listing_title",
            "listing_photo",
            "user_email",
            "buyer_name",
            "agent_name",
            "is_agent",
            "message",
            "phone",
            "status",
            "unread_count",
            "last_activity",
            "last_message",
            "created_at",
        ]
        read_only_fields = ["status", "created_at"]

    def validate(self, attrs):
        user = self.context["request"].user
        if Inquiry.objects.filter(listing=attrs["listing"], user=user).exists():
            raise serializers.ValidationError(
                {"listing": "You have already sent an inquiry for this listing."}
            )
        return attrs

    def get_buyer_name(self, obj) -> str:
        return display_name(obj.user)

    def get_is_agent(self, obj) -> bool:
        """True when the person asking is the listing's agent (not the buyer)."""
        user = self.context["request"].user
        return obj.listing.realtor.user_id == user.id

    def get_last_message(self, obj) -> str:
        last = getattr(obj, "_last_message_body", None)
        return last if last is not None else obj.message


class InquiryStatusSerializer(serializers.ModelSerializer):
    """Realtors update only the status of inquiries on their listings."""

    class Meta:
        model = Inquiry
        fields = ["id", "status"]


class MessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ["id", "sender_name", "is_mine", "body", "created_at", "read_at"]
        read_only_fields = ["id", "sender_name", "is_mine", "created_at", "read_at"]

    def validate_body(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Write a message first.")
        return value

    def get_sender_name(self, obj) -> str:
        return display_name(obj.sender)

    def get_is_mine(self, obj) -> bool:
        return obj.sender_id == self.context["request"].user.id
