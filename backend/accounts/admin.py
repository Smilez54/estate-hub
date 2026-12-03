from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import AgentApplication, User
from .services import approve_application, reject_application


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    fieldsets = BaseUserAdmin.fieldsets + (
        (
            "Contact & preferences",
            {"fields": ("phone", "preferred_city", "preferred_type", "max_budget", "onboarded")},
        ),
    )
    list_display = ("username", "email", "first_name", "last_name", "is_staff")


@admin.register(AgentApplication)
class AgentApplicationAdmin(admin.ModelAdmin):
    list_display = ("full_name", "agency_name", "license_number", "city", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("full_name", "agency_name", "license_number", "user__email")
    readonly_fields = ("user", "created_at", "reviewed_at")
    actions = ["approve", "reject"]

    @admin.action(description="Approve selected agents (creates their realtor profile)")
    def approve(self, request, queryset):
        for application in queryset:
            approve_application(application)
        self.message_user(request, f"Approved {queryset.count()} agent(s).", messages.SUCCESS)

    @admin.action(description="Reject selected applications")
    def reject(self, request, queryset):
        for application in queryset:
            reject_application(application, "Please check your licence details and re-apply.")
        self.message_user(request, f"Rejected {queryset.count()} application(s).", messages.WARNING)
