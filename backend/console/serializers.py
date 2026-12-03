from django.contrib.auth import get_user_model
from rest_framework import serializers

from accounts.models import AgentApplication
from listings.models import Report, Review

from .models import AuditLog

User = get_user_model()


class ApplicationAdminSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = AgentApplication
        fields = [
            "id",
            "username",
            "email",
            "full_name",
            "agency_name",
            "license_number",
            "phone",
            "city",
            "about",
            "status",
            "review_note",
            "created_at",
            "reviewed_at",
        ]
        read_only_fields = fields


class UserAdminSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    listing_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "role",
            "is_active",
            "date_joined",
            "last_login",
            "listing_count",
        ]
        read_only_fields = [f for f in fields if f != "is_active"]

    def get_role(self, obj) -> str:
        if obj.is_staff:
            return "admin"
        if hasattr(obj, "realtor_profile"):
            return "agent"
        return "seeker"


class ReportAdminSerializer(serializers.ModelSerializer):
    listing_id = serializers.IntegerField(source="listing.id", read_only=True)
    listing_title = serializers.CharField(source="listing.title", read_only=True)
    listing_published = serializers.BooleanField(source="listing.is_published", read_only=True)
    agent = serializers.CharField(source="listing.realtor.name", read_only=True)
    reported_by = serializers.CharField(source="user.username", read_only=True, default=None)
    reason_label = serializers.CharField(source="get_reason_display", read_only=True)

    class Meta:
        model = Report
        fields = [
            "id",
            "listing_id",
            "listing_title",
            "listing_published",
            "agent",
            "reported_by",
            "reason",
            "reason_label",
            "details",
            "status",
            "created_at",
        ]
        read_only_fields = fields


class ReviewAdminSerializer(serializers.ModelSerializer):
    agent = serializers.CharField(source="realtor.name", read_only=True)
    agent_id = serializers.IntegerField(source="realtor.id", read_only=True)
    author = serializers.CharField(source="author.username", read_only=True)

    class Meta:
        model = Review
        fields = [
            "id",
            "agent",
            "agent_id",
            "author",
            "rating",
            "comment",
            "agent_reply",
            "is_hidden",
            "created_at",
        ]
        read_only_fields = fields


class AuditLogSerializer(serializers.ModelSerializer):
    actor = serializers.CharField(source="actor.username", read_only=True, default="system")

    class Meta:
        model = AuditLog
        fields = ["id", "actor", "action", "target_type", "target_id", "summary", "created_at"]
