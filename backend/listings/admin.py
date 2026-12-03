from django.contrib import admin

from .models import Amenity, Listing, ListingPhoto, Realtor, Report, Review, SavedListing


class ListingPhotoInline(admin.TabularInline):
    model = ListingPhoto
    extra = 1


@admin.register(Listing)
class ListingAdmin(admin.ModelAdmin):
    list_display = ("title", "purpose", "city", "price", "realtor", "views", "is_published")
    list_filter = ("is_published", "purpose", "property_type", "state")
    filter_horizontal = ("amenities",)
    list_editable = ("is_published",)
    search_fields = ("title", "address", "city")
    inlines = [ListingPhotoInline]


@admin.register(Realtor)
class RealtorAdmin(admin.ModelAdmin):
    list_display = ("name", "email", "phone", "is_featured")
    search_fields = ("name", "email")


@admin.register(Amenity)
class AmenityAdmin(admin.ModelAdmin):
    list_display = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    list_display = ("listing", "reason", "user", "status", "created_at")
    list_filter = ("status", "reason")


@admin.register(SavedListing)
class SavedListingAdmin(admin.ModelAdmin):
    list_display = ("listing", "user", "created_at")


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ("realtor", "author", "rating", "is_hidden", "created_at")
    list_filter = ("rating", "is_hidden")
