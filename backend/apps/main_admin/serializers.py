from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Sum
from rest_framework import serializers

from .models import Account, AuditEntry, Employee, FabricPurchase, Product, ProductionLot, SewingOperator, money


class ActorField(serializers.StringRelatedField):
    def to_representation(self, actor):
        return f"{actor.display_name} ({actor.get_role_display()})"


class RecordSerializer(serializers.ModelSerializer):
    created_by = ActorField()
    updated_by = ActorField()


record_fields = ("id", "created_by", "updated_by", "created_at", "updated_at")


class AccountSerializer(RecordSerializer):
    password = serializers.CharField(write_only=True, required=False, trim_whitespace=False, max_length=128)
    manager_name = serializers.CharField(source="manager.display_name", read_only=True, default=None)

    class Meta:
        model = Account
        fields = record_fields + ("username", "display_name", "role", "manager", "manager_name", "is_active", "password")

    def validate_username(self, value):
        value = value.lower()
        if Account.objects.filter(username=value).exclude(pk=self.instance.pk if self.instance else None).exists():
            raise serializers.ValidationError("This username already exists.")
        return value

    def validate(self, attrs):
        actor = self.context["request"].user
        role = attrs.get("role", getattr(self.instance, "role", None))
        if role == Account.Role.ADMIN or (self.instance and role != self.instance.role):
            raise serializers.ValidationError({"role": "Select a staff role on creation. Roles cannot be edited."})
        if actor.role == Account.Role.MARKETING:
            if role != Account.Role.MODERATOR:
                raise serializers.ValidationError({"role": "You can only manage moderators."})
            attrs["manager"] = actor
        manager = attrs.get("manager", getattr(self.instance, "manager", None))
        if role == Account.Role.MODERATOR:
            if not manager or manager.role != Account.Role.MARKETING:
                raise serializers.ValidationError({"manager": "Assign a digital marketing manager."})
            if not manager.is_active and (not self.instance or manager.pk != self.instance.manager_id):
                raise serializers.ValidationError({"manager": "Select an active digital marketing manager."})
        elif manager:
            raise serializers.ValidationError({"manager": "Only moderators have a manager assignment."})
        password = attrs.get("password")
        if not self.instance and password is None:
            raise serializers.ValidationError({"password": "Enter an initial password."})
        if password is not None:
            candidate = Account(username=attrs.get("username", getattr(self.instance, "username", "")))
            try:
                validate_password(password, candidate)
            except DjangoValidationError as error:
                raise serializers.ValidationError({"password": error.messages}) from error
            attrs["password"] = make_password(password)
        return attrs


class EmployeeSerializer(RecordSerializer):
    class Meta:
        model = Employee
        fields = record_fields + ("name", "phone", "job_title", "is_cutting_master", "is_active")


class SewingOperatorSerializer(RecordSerializer):
    class Meta:
        model = SewingOperator
        fields = record_fields + ("name", "phone", "piece_rate", "is_active")


class ProductSerializer(RecordSerializer):
    class Meta:
        model = Product
        fields = record_fields + ("name", "code", "description")


class FabricPurchaseSerializer(RecordSerializer):
    subtotal = serializers.DecimalField(max_digits=26, decimal_places=2, read_only=True)
    gst_amount = serializers.DecimalField(max_digits=26, decimal_places=2, read_only=True)
    total_cost = serializers.DecimalField(max_digits=26, decimal_places=2, read_only=True)
    allocated = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    available = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = FabricPurchase
        fields = record_fields + (
            "supplier", "fabric", "bale_number", "quantity", "unit", "rate", "gst_percent",
            "purchase_date", "subtotal", "gst_amount", "total_cost", "allocated", "available",
        )

    def validate(self, attrs):
        if self.instance and self.instance.allocated:
            for field in ("bale_number", "fabric", "quantity", "unit", "rate", "gst_percent"):
                if field in attrs and attrs[field] != getattr(self.instance, field):
                    raise serializers.ValidationError({field: "This bale already has production lots."})
        return attrs


class ProductionLotSerializer(RecordSerializer):
    product_code = serializers.CharField(source="product.code", read_only=True)
    fabric_unit = serializers.CharField(source="fabric_purchase.unit", read_only=True)
    bale_number = serializers.CharField(source="fabric_purchase.bale_number", read_only=True)
    cutting_master_name = serializers.CharField(source="cutting_master.name", read_only=True)
    sewing_operator_name = serializers.CharField(source="sewing_operator.name", read_only=True, default=None)
    planned_sewing_cost = serializers.DecimalField(max_digits=26, decimal_places=2, read_only=True)
    sewing_cost = serializers.DecimalField(max_digits=26, decimal_places=2, read_only=True)
    total_cost = serializers.DecimalField(max_digits=26, decimal_places=2, read_only=True)

    class Meta:
        model = ProductionLot
        fields = record_fields + (
            "code", "product", "product_code", "fabric_purchase", "bale_number", "fabric_used", "fabric_unit",
            "cutting_master", "cutting_master_name", "cut_pieces", "sewing_operator", "sewing_operator_name",
            "sewn_pieces", "sewing_rate", "fabric_cost", "planned_sewing_cost", "sewing_cost", "total_cost",
        )
        read_only_fields = ("sewing_rate", "fabric_cost")

    def validate(self, attrs):
        def value(field, default=None):
            return attrs.get(field, getattr(self.instance, field, default))

        bale = FabricPurchase.objects.select_for_update().get(pk=value("fabric_purchase").pk)
        used = ProductionLot.objects.filter(fabric_purchase=bale).exclude(
            pk=self.instance.pk if self.instance else None
        ).aggregate(total=Sum("fabric_used"))["total"] or 0
        fabric_used = value("fabric_used")
        if used + fabric_used > bale.quantity:
            raise serializers.ValidationError({"fabric_used": f"Available fabric: {bale.quantity - used} {bale.unit}."})
        master = value("cutting_master")
        if (not self.instance or master.pk != self.instance.cutting_master_id) and (
            not master.is_active or not master.is_cutting_master
        ):
            raise serializers.ValidationError({"cutting_master": "Select an active cutting master."})
        operator = value("sewing_operator")
        operator_id = operator.pk if operator else None
        old_operator_id = self.instance.sewing_operator_id if self.instance else None
        if operator and operator_id != old_operator_id and not operator.is_active:
            raise serializers.ValidationError({"sewing_operator": "Select an active sewing operator."})
        sewn = value("sewn_pieces", 0)
        if sewn > value("cut_pieces"):
            raise serializers.ValidationError({"sewn_pieces": "Sewn pieces cannot exceed cut pieces."})
        if sewn and not operator:
            raise serializers.ValidationError({"sewing_operator": "Assign an operator for the sewn pieces."})
        if self.instance and self.instance.sewn_pieces and old_operator_id != operator_id:
            raise serializers.ValidationError({"sewing_operator": "Correct the recorded sewn count before reassigning."})
        if not self.instance or operator_id != old_operator_id:
            attrs["sewing_rate"] = operator.piece_rate if operator else 0
        attrs["fabric_cost"] = money(bale.total_cost * fabric_used / bale.quantity)
        return attrs


class AuditSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditEntry
        fields = ("id", "actor_name", "actor_role", "action", "section", "record_id", "record_label", "created_at")
