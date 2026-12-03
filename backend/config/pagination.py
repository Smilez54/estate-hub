from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """9 per page by default; clients may ask for up to 100 (the map view does)."""

    page_size = 9
    page_size_query_param = "page_size"
    max_page_size = 100
