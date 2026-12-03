import django_filters

from .geo import parse_bbox
from .models import Listing


class ListingFilter(django_filters.FilterSet):
    city = django_filters.CharFilter(lookup_expr="iexact")
    state = django_filters.CharFilter(lookup_expr="iexact")
    min_price = django_filters.NumberFilter(field_name="price", lookup_expr="gte")
    max_price = django_filters.NumberFilter(field_name="price", lookup_expr="lte")
    min_bedrooms = django_filters.NumberFilter(field_name="bedrooms", lookup_expr="gte")
    amenities = django_filters.CharFilter(method="filter_amenities", label="Comma-separated slugs")
    bbox = django_filters.CharFilter(method="filter_bbox", label="south,west,north,east")
    radius_km = django_filters.NumberFilter(
        method="filter_radius", label="Max distance (needs ?near=)"
    )

    def filter_bbox(self, queryset, name, value):
        box = parse_bbox(value)
        if box is None:
            return queryset.none()
        south, west, north, east = box
        return queryset.filter(
            latitude__gte=south, latitude__lte=north, longitude__gte=west, longitude__lte=east
        )

    def filter_radius(self, queryset, name, value):
        # distance_km is annotated by the view when ?near= is given; otherwise ignore the radius.
        if self.request and self.request.query_params.get("near"):
            return queryset.filter(distance_km__lte=value)
        return queryset

    class Meta:
        model = Listing
        fields = ["city", "state", "purpose", "property_type", "realtor"]

    def filter_amenities(self, queryset, name, value):
        # Every chosen amenity must be present (AND), not any of them.
        for slug in {s.strip() for s in value.split(",") if s.strip()}:
            queryset = queryset.filter(amenities__slug=slug)
        return queryset.distinct()
