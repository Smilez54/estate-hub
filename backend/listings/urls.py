from rest_framework.routers import DefaultRouter

from .views import AmenityViewSet, ListingViewSet, RealtorViewSet

router = DefaultRouter()
router.register("listings", ListingViewSet, basename="listing")
router.register("realtors", RealtorViewSet, basename="realtor")
router.register("amenities", AmenityViewSet, basename="amenity")

urlpatterns = router.urls
