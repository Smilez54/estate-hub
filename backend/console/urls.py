from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import (
    AgentPerformanceView,
    ApplicationAdminViewSet,
    AuditLogViewSet,
    InsightsView,
    ReportAdminViewSet,
    ReviewAdminViewSet,
    StatsView,
    UserAdminViewSet,
)

router = SimpleRouter()
router.register("agent-applications", ApplicationAdminViewSet, basename="admin-application")
router.register("users", UserAdminViewSet, basename="admin-user")
router.register("reports", ReportAdminViewSet, basename="admin-report")
router.register("reviews", ReviewAdminViewSet, basename="admin-review")
router.register("audit-log", AuditLogViewSet, basename="admin-audit")

urlpatterns = [
    path("stats/", StatsView.as_view(), name="admin-stats"),
    path("agents/", AgentPerformanceView.as_view(), name="admin-agents"),
    path("insights/", InsightsView.as_view(), name="admin-insights"),
    *router.urls,
]
