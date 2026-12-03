from django.contrib import admin

from .models import Inquiry, Message


class MessageInline(admin.TabularInline):
    model = Message
    extra = 0
    readonly_fields = ("sender", "body", "created_at", "read_at")


@admin.register(Inquiry)
class InquiryAdmin(admin.ModelAdmin):
    inlines = [MessageInline]
    list_display = ("listing", "user", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("listing__title", "user__email")
