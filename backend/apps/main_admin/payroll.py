from django.db import transaction
from django.urls import path
from rest_framework import permissions, serializers
from rest_framework.routers import SimpleRouter

from apps.employees import serializers as legacy_serializers
from apps.employees import views as legacy_views

from .models import AuditEntry, PayrollEmployee, PayrollEntry, PayrollSheet
from .serializers import ActorField
from .views import PortalAuthentication


class PayrollEmployeeSerializer(legacy_serializers.EmployeeSerializer):
    created_by = ActorField()
    updated_by = ActorField()
    nid_number = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=30)

    class Meta(legacy_serializers.EmployeeSerializer.Meta):
        model = PayrollEmployee
        fields = legacy_serializers.EmployeeSerializer.Meta.fields + ["created_by", "updated_by"]


class PayrollEntrySerializer(legacy_serializers.SalaryEntrySerializer):
    class Meta(legacy_serializers.SalaryEntrySerializer.Meta):
        model = PayrollEntry


def audit(request, action, section, record_id, label):
    actor = request.user
    AuditEntry.objects.create(
        actor=actor, actor_name=actor.display_name, actor_role=actor.role, action=action,
        section=section, record_id=record_id, record_label=label,
    )


class PayrollPortal:
    authentication_classes = [PortalAuthentication]
    permission_classes = [permissions.IsAuthenticated]


class Employees(PayrollPortal, legacy_views.EmployeeViewSet):
    queryset = PayrollEmployee.objects.filter(is_active=True).select_related("created_by", "updated_by")
    serializer_class = PayrollEmployeeSerializer

    @transaction.atomic
    def perform_create(self, serializer):
        actor = self.request.user
        employee = serializer.save(created_by=actor, updated_by=actor)
        audit(self.request, "created", "payroll", employee.pk, employee.employee_id)

    @transaction.atomic
    def perform_update(self, serializer):
        employee = serializer.save(updated_by=self.request.user)
        audit(self.request, "updated", "payroll", employee.pk, employee.employee_id)

    @transaction.atomic
    def perform_destroy(self, instance):
        instance.is_active = False
        instance.updated_by = self.request.user
        instance.save(update_fields=["is_active", "updated_by"])
        audit(self.request, "deleted", "payroll", instance.pk, instance.employee_id)


class Entries(PayrollPortal, legacy_views.SalaryEntryViewSet):
    queryset = PayrollEntry.objects.select_related("employee", "sheet")
    serializer_class = PayrollEntrySerializer

    @transaction.atomic
    def perform_update(self, serializer):
        entry = serializer.save()
        audit(self.request, "updated", "payroll", entry.pk, f"{entry.employee_id_snapshot} / {entry.month:%Y-%m}")

    @transaction.atomic
    def perform_destroy(self, instance):
        audit(self.request, "deleted", "payroll", instance.pk, f"{instance.employee_id_snapshot} / {instance.month:%Y-%m}")
        super().perform_destroy(instance)


class History(PayrollPortal, legacy_views.SalarySheetHistoryView):
    sheet_model = PayrollSheet


class Open(PayrollPortal, legacy_views.OpenSalarySheetView):
    sheet_model = PayrollSheet
    entry_serializer = PayrollEntrySerializer


class Create(PayrollPortal, legacy_views.CreateSalarySheetView):
    sheet_model = PayrollSheet
    employee_model = PayrollEmployee
    entry_model = PayrollEntry
    entry_serializer = PayrollEntrySerializer

    def record_generation(self, request, sheet, created, entries_created):
        if created or entries_created:
            audit(request, "created" if created else "updated", "payroll", sheet.pk, f"Salary sheet {sheet.month:%Y-%m}")


class Export(PayrollPortal, legacy_views.ExportSalarySheetView):
    sheet_model = PayrollSheet


router = SimpleRouter()
router.register("salary-entries", Entries, basename="main-payroll-entry")
router.register("", Employees, basename="main-payroll-employee")

urlpatterns = [
    path("salary-sheets/", History.as_view()),
    path("salary-sheets/open/", Open.as_view()),
    path("salary-sheets/create/", Create.as_view()),
    path("salary-sheets/export/", Export.as_view()),
    *router.urls,
]
