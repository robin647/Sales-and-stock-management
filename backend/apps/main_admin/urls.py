from django.urls import include, path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("accounts", views.Accounts, basename="accounts")
router.register("employees", views.Employees, basename="employees")
router.register("sewing-operators", views.Operators, basename="sewing-operators")
router.register("products", views.Products, basename="products")
router.register("fabric-purchases", views.Fabric, basename="fabric-purchases")
router.register("production-lots", views.Lots, basename="production-lots")
router.register("audit", views.Audit, basename="audit")

urlpatterns = [
    path("payroll/", include("apps.main_admin.payroll")),
    path("login/", views.Login.as_view()),
    path("session/", views.SessionView.as_view()),
    path("production-summary/", views.ProductionSummary.as_view()),
    *router.urls,
]
