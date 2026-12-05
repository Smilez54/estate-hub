from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.http import Http404
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import generics, permissions, serializers, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .models import AgentApplication
from .serializers import (
    AgentApplicationSerializer,
    AgentProfileSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
    UserSerializer,
)


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"


class LoginView(TokenObtainPairView):
    """Rate-limited to slow down password guessing."""

    throttle_scope = "auth"


class RefreshView(TokenRefreshView):
    throttle_scope = "auth"


class LogoutView(APIView):
    """Blacklist the refresh token so it cannot be used again."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        try:
            RefreshToken(request.data.get("refresh", "")).blacklist()
        except TokenError:
            pass  # already invalid or expired: the outcome is the same
        return Response(status=status.HTTP_205_RESET_CONTENT)


class MeView(generics.RetrieveUpdateAPIView):
    """Return or update the signed-in user's profile and preferences."""

    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


class AgentProfileView(generics.RetrieveUpdateAPIView):
    """
    An approved agent's own profile: picture and bio. Accepts JSON or a multipart upload for
    the picture. 404 for non-agents.
    """

    serializer_class = AgentProfileSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        profile = getattr(self.request.user, "realtor_profile", None)
        if profile is None:
            raise Http404
        return profile


class AgentApplicationView(generics.RetrieveAPIView, generics.CreateAPIView):
    """GET your application status; POST to apply (or re-apply after a rejection)."""

    serializer_class = AgentApplicationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return generics.get_object_or_404(AgentApplication, user=self.request.user)

    def create(self, request, *args, **kwargs):
        if hasattr(request.user, "realtor_profile"):
            return Response(
                {"detail": "You are already an approved agent."}, status=status.HTTP_400_BAD_REQUEST
            )
        existing = AgentApplication.objects.filter(user=request.user).first()
        if existing and existing.status != AgentApplication.Status.REJECTED:
            return Response(
                {"detail": "Your application is already being reviewed."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = self.get_serializer(existing, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(user=request.user, status=AgentApplication.Status.PENDING, review_note="")
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class PasswordResetRequestView(APIView):
    """
    Email a reset link. Always answers the same way, so nobody can use it to find out
    which emails have accounts.
    """

    permission_classes = [permissions.AllowAny]
    throttle_scope = "password_reset"

    def post(self, request):
        body = PasswordResetRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        user = (
            get_user_model()
            .objects.filter(email__iexact=body.validated_data["email"], is_active=True)
            .first()
        )
        if user:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            link = f"{settings.FRONTEND_URL}/reset-password?uid={uid}&token={token}"
            send_mail(
                subject="Reset your EstateHub password",
                message=(
                    f"Hi {user.first_name or user.username},\n\n"
                    f"Use this link to choose a new password (it works once and expires in "
                    f"{settings.PASSWORD_RESET_TIMEOUT // 3600} hours):\n{link}\n\n"
                    "If you didn't ask for this, you can ignore this email."
                ),
                from_email=None,
                recipient_list=[user.email],
            )
        return Response(
            {"detail": "If that email has an account, a reset link is on its way."},
            status=status.HTTP_200_OK,
        )


class PasswordResetConfirmView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "password_reset"

    def post(self, request):
        body = PasswordResetConfirmSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        try:
            user = get_user_model().objects.get(pk=force_str(urlsafe_base64_decode(data["uid"])))
        except (ValueError, TypeError, OverflowError, get_user_model().DoesNotExist):
            user = None
        if user is None or not default_token_generator.check_token(user, data["token"]):
            raise serializers.ValidationError(
                {"token": "This reset link is invalid or has expired. Ask for a new one."}
            )
        try:
            validate_password(data["password"], user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)}) from exc
        user.set_password(data["password"])
        user.save(update_fields=["password"])
        return Response({"detail": "Password changed. You can log in now."})
