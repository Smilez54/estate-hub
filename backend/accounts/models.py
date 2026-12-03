from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """Custom user so we can extend the profile without a painful migration."""

    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=20, blank=True)

    # Home-seeker preferences, set during onboarding and used to pre-filter search.
    preferred_city = models.CharField(max_length=100, blank=True)
    preferred_type = models.CharField(max_length=20, blank=True)
    max_budget = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    onboarded = models.BooleanField(default=False)

    def __str__(self) -> str:
        return self.username


class AgentApplication(models.Model):
    """An agent must be approved by staff before they can publish listings."""

    class Status(models.TextChoices):
        PENDING = "pending", "Pending review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="agent_application"
    )
    full_name = models.CharField(max_length=200)
    agency_name = models.CharField(max_length=200, blank=True)
    license_number = models.CharField(max_length=50)
    phone = models.CharField(max_length=20)
    city = models.CharField(max_length=100)
    about = models.TextField(max_length=1000, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    review_note = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.full_name} ({self.get_status_display()})"
