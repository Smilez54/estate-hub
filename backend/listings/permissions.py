from rest_framework import permissions


def is_realtor(user) -> bool:
    return bool(user and user.is_authenticated and hasattr(user, "realtor_profile"))


class IsListingOwnerOrStaff(permissions.BasePermission):
    """
    Anyone can read published listings.
    Staff and realtors can create listings; realtors can change only their own.
    """

    def has_permission(self, request, view) -> bool:
        if request.method in permissions.SAFE_METHODS:
            return True
        user = request.user
        return bool(user and user.is_authenticated and (user.is_staff or is_realtor(user)))

    def has_object_permission(self, request, view, obj) -> bool:
        if request.method in permissions.SAFE_METHODS:
            return True
        if request.user.is_staff:
            return True
        return obj.realtor.user_id == request.user.id
