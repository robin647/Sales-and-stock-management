from django.contrib import admin
from django.conf import settings
from django.http import JsonResponse
from django.urls import include, path, re_path
from django.views.static import serve
from rest_framework_simplejwt.views import TokenRefreshView

from apps.accounts.views import CustomTokenObtainPairView, ShowroomLoginView, CustomerLoginView
from config.views import api_status

urlpatterns = [
    path("", api_status, name="root-status"),
    path("api/health/", lambda request: JsonResponse({"status": "ok"}), name="health"),
    path("admin/", admin.site.urls),
    path("api/auth/login/", CustomTokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("api/auth/customer/login/", CustomerLoginView.as_view(), name="customer-login"),
    path("api/auth/login/showroom/", ShowroomLoginView.as_view(), name="showroom_login"),
    path("api/moderator/", include("apps.moderator.urls")),
    path("api/auth/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("api/accounts/", include("apps.accounts.urls")),
    path("api/main-admin/", include("apps.main_admin.urls")),
    path("api/showrooms/", include("apps.showrooms.urls")),
    path("api/products/", include("apps.products.urls")),
    path("api/shop/", include("apps.shop.urls")),
    path("api/ecommerce/", include("apps.ecommerce.urls")),
    path("api/inventory/", include("apps.inventory.urls")),
    path("api/reports/", include("apps.reports.urls")),
    path("api/wholesale/", include("apps.wholesale.urls")),
    path("api/employees/", include("apps.employees.urls")),
    path("api/assistant/", include("apps.assistant.urls")),
    path("api/swing/", include("apps.swing.urls")),
    path("api/", include("apps.producers.urls")),
]

urlpatterns += [
    re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
]
