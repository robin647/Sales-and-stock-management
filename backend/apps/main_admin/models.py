from decimal import Decimal, ROUND_HALF_UP
from uuid import uuid4

from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models
from django.utils import timezone

from apps.employees.models import EmployeeFields, SalaryEntryFields, SalarySheetFields


def money(value):
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def tracking_code():
    return f"MS-{uuid4().hex[:16].upper()}"


class Account(models.Model):
    class Role(models.TextChoices):
        ADMIN = "admin", "Main admin"
        PRODUCTION = "production", "Production manager"
        MARKETING = "marketing", "Digital marketing manager"
        SHOWROOM = "showroom", "Showroom manager"
        MODERATOR = "moderator", "Moderator"

    username = models.CharField(max_length=150, unique=True)
    display_name = models.CharField(max_length=150)
    role = models.CharField(max_length=16, choices=Role.choices)
    password = models.CharField(max_length=128)
    is_active = models.BooleanField(default=True)
    manager = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT)
    legacy_admin_id = models.PositiveBigIntegerField(null=True, blank=True, unique=True)
    created_by = models.ForeignKey("self", null=True, on_delete=models.PROTECT, related_name="+")
    updated_by = models.ForeignKey("self", null=True, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["role"], condition=models.Q(role="admin", legacy_admin_id__isnull=True),
                name="main_admin_single_admin",
            ),
        ]

    @property
    def is_authenticated(self):
        return True


class PortalSession(models.Model):
    digest = models.CharField(max_length=64, unique=True)
    account = models.ForeignKey(Account, on_delete=models.CASCADE)
    expires_at = models.DateTimeField(db_index=True)
    legacy_password_stamp = models.CharField(max_length=64, blank=True)


class Record(models.Model):
    created_by = models.ForeignKey(Account, on_delete=models.PROTECT, related_name="+")
    updated_by = models.ForeignKey(Account, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
        ordering = ["-id"]


class Employee(Record):
    name = models.CharField(max_length=150)
    phone = models.CharField(max_length=30, blank=True)
    job_title = models.CharField(max_length=100, blank=True)
    is_cutting_master = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)


class SewingOperator(Record):
    name = models.CharField(max_length=150)
    phone = models.CharField(max_length=30, blank=True)
    piece_rate = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(0)])
    is_active = models.BooleanField(default=True)


class Product(Record):
    name = models.CharField(max_length=150)
    code = models.CharField(max_length=24, unique=True, default=tracking_code, editable=False)
    description = models.TextField(blank=True)


class FabricPurchase(Record):
    supplier = models.CharField(max_length=150)
    fabric = models.CharField(max_length=150)
    bale_number = models.CharField(max_length=80, unique=True)
    quantity = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))])
    unit = models.CharField(max_length=30, default="yards")
    rate = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(0)])
    gst_percent = models.DecimalField(max_digits=5, decimal_places=2, validators=[MinValueValidator(0), MaxValueValidator(100)])
    purchase_date = models.DateField(default=timezone.localdate)

    @property
    def subtotal(self):
        return money(self.quantity * self.rate)

    @property
    def gst_amount(self):
        return money(self.subtotal * self.gst_percent / 100)

    @property
    def total_cost(self):
        return self.subtotal + self.gst_amount


class ProductionLot(Record):
    code = models.CharField(max_length=24, unique=True, default=tracking_code, editable=False)
    product = models.ForeignKey(Product, on_delete=models.PROTECT)
    fabric_purchase = models.ForeignKey(FabricPurchase, on_delete=models.PROTECT)
    fabric_used = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))])
    cutting_master = models.ForeignKey(Employee, on_delete=models.PROTECT)
    cut_pieces = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    sewing_operator = models.ForeignKey(SewingOperator, null=True, blank=True, on_delete=models.PROTECT)
    sewn_pieces = models.PositiveIntegerField(default=0)
    sewing_rate = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    fabric_cost = models.DecimalField(max_digits=26, decimal_places=2)

    @property
    def planned_sewing_cost(self):
        return self.sewing_rate * self.cut_pieces

    @property
    def sewing_cost(self):
        return self.sewing_rate * self.sewn_pieces

    @property
    def total_cost(self):
        return self.fabric_cost + self.sewing_cost


class AuditEntry(models.Model):
    actor = models.ForeignKey(Account, on_delete=models.PROTECT)
    actor_name = models.CharField(max_length=150)
    actor_role = models.CharField(max_length=16)
    action = models.CharField(max_length=12)
    section = models.CharField(max_length=40)
    record_id = models.PositiveBigIntegerField()
    record_label = models.CharField(max_length=160)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]


class PayrollEmployee(EmployeeFields):
    created_by = models.ForeignKey(Account, null=True, editable=False, on_delete=models.PROTECT, related_name="+")
    updated_by = models.ForeignKey(Account, null=True, editable=False, on_delete=models.PROTECT, related_name="+")


class PayrollSheet(SalarySheetFields):
    pass


class PayrollEntry(SalaryEntryFields):
    employee = models.ForeignKey(PayrollEmployee, on_delete=models.PROTECT, related_name="salary_entries")
    sheet = models.ForeignKey(PayrollSheet, on_delete=models.CASCADE, related_name="entries")

    class Meta(SalaryEntryFields.Meta):
        constraints = [
            models.UniqueConstraint(fields=["employee", "month"], name="main_admin_employee_payroll_month"),
        ]
