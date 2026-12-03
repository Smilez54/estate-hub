from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import AgentApplication

User = get_user_model()


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, style={"input_type": "password"})

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "phone", "password"]
        extra_kwargs = {"email": {"required": True}}

    def validate_email(self, value: str) -> str:
        value = value.lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        candidate = User(**{k: v for k, v in attrs.items() if k != "password"})
        validate_password(attrs["password"], user=candidate)
        return attrs

    def create(self, validated_data):
        return User.objects.create_user(**validated_data)


class UserSerializer(serializers.ModelSerializer):
    is_realtor = serializers.SerializerMethodField()
    agent_status = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "phone",
            "preferred_city",
            "preferred_type",
            "max_budget",
            "onboarded",
            "is_staff",
            "is_realtor",
            "realtor_id",
            "agent_status",
        ]
        read_only_fields = [
            "id",
            "username",
            "is_staff",
            "is_realtor",
            "realtor_id",
            "agent_status",
        ]

    realtor_id = serializers.SerializerMethodField()

    def get_is_realtor(self, obj) -> bool:
        return hasattr(obj, "realtor_profile")

    def get_realtor_id(self, obj) -> int | None:
        profile = getattr(obj, "realtor_profile", None)
        return profile.pk if profile else None

    def get_agent_status(self, obj) -> str | None:
        application = getattr(obj, "agent_application", None)
        return application.status if application else None


class AgentApplicationSerializer(serializers.ModelSerializer):
    class Meta:
        model = AgentApplication
        fields = [
            "id",
            "full_name",
            "agency_name",
            "license_number",
            "phone",
            "city",
            "about",
            "status",
            "review_note",
            "created_at",
        ]
        read_only_fields = ["status", "review_note", "created_at"]

    def validate_license_number(self, value: str) -> str:
        value = value.strip().upper()
        if len(value) < 4:
            raise serializers.ValidationError("Enter a valid licence or registration number.")
        return value


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    password = serializers.CharField(write_only=True)
