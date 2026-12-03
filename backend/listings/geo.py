"""Small, dependency-free location helpers (no PostGIS or map API keys needed)."""

import math

from django.db.models import FloatField, Value
from django.db.models.functions import Cast, Power, Sqrt

KM_PER_DEGREE = 111.32


def parse_point(text: str | None):
    """Parse "lat,lng" into floats, or return None if it isn't a valid coordinate."""
    try:
        lat, lng = (float(part) for part in (text or "").split(","))
    except ValueError:
        return None
    if -90 <= lat <= 90 and -180 <= lng <= 180:
        return lat, lng
    return None


def parse_bbox(text: str | None):
    """Parse "south,west,north,east" into floats, or return None."""
    try:
        south, west, north, east = (float(part) for part in (text or "").split(","))
    except ValueError:
        return None
    if south > north or not (-90 <= south <= 90 and -90 <= north <= 90):
        return None
    return south, west, north, east


def with_distance(queryset, point):
    """
    Annotate `distance_km` from `point` using the equirectangular approximation.

    Accurate to well under 1% at city scale, and it runs on both SQLite and PostgreSQL
    without a GIS extension.
    """
    if point is None:
        return queryset.annotate(distance_km=Value(None, output_field=FloatField()))
    lat, lng = point
    lat_scale = math.cos(math.radians(lat))
    d_lat = Cast("latitude", FloatField()) - Value(lat)
    d_lng = (Cast("longitude", FloatField()) - Value(lng)) * Value(lat_scale)
    distance = Sqrt(Power(d_lat, 2) + Power(d_lng, 2)) * Value(KM_PER_DEGREE)
    return queryset.filter(latitude__isnull=False, longitude__isnull=False).annotate(
        distance_km=Cast(distance, FloatField())
    )
