from django.db.models import Sum
from rest_framework import serializers
from rest_framework.exceptions import ValidationError

from apps.inventory.services import _lock_stock
from apps.swing.models import SwingLot
from .models import OnlineStockAllocation, Product


class AllocationSerializer(serializers.Serializer):
    quantity = serializers.IntegerField(min_value=1, max_value=2147483647)
    lot = serializers.IntegerField(required=False, min_value=1)
    source_product = serializers.PrimaryKeyRelatedField(
        queryset=Product.objects.filter(sales_channel="main"), required=False
    )
    return_to_main = serializers.BooleanField(default=False)
    request_key = serializers.UUIDField(required=False)

    def validate(self, attrs):
        if attrs["return_to_main"] and "lot" in attrs:
            raise serializers.ValidationError({"lot": "Unused quantity returns to the main product's factory balance."})
        return attrs


def allocate_online_stock(product, quantity, user, lot_id=None, return_to_main=False, request_key=None):
    """Move stock between channels in the caller's atomic transaction."""
    source = product.main_source
    if not source or (not source.is_active and not return_to_main):
        raise ValidationError({"source_product": "Choose an active main inventory product."})
    lot = None
    if lot_id is not None:
        lot = SwingLot.objects.select_for_update().filter(pk=lot_id, product=source, is_active=True, qc_completed=True).first()
        if not lot:
            raise ValidationError({"lot": "Choose a QC-completed lot for this product."})
        allocated = lot.online_allocations.aggregate(total=Sum("quantity"))["total"] or 0
        if quantity > lot.stock_received - allocated:
            raise ValidationError({"quantity": "Quantity exceeds this lot's remaining allocation limit."})
    main = _lock_stock(source, "factory")
    online = _lock_stock(product, "factory")
    if return_to_main:
        if quantity > online.quantity:
            raise ValidationError({"quantity": f"Only {online.quantity} unreserved units are available online."})
    elif quantity > main.quantity:
        raise ValidationError({"quantity": f"Only {main.quantity} units are available in main factory stock."})
    delta = -quantity if return_to_main else quantity
    main.quantity -= delta
    online.quantity += delta
    if return_to_main:
        trim_lot_stock(product.pk, online.quantity)
    main.save(update_fields=["quantity", "updated_at"])
    online.save(update_fields=["quantity", "updated_at"])
    OnlineStockAllocation.objects.create(
        product=product, lot=lot, quantity=quantity, created_by=user,
        returned_to_main=return_to_main, request_key=request_key, remaining_quantity=quantity if lot else 0,
    )


def trim_lot_stock(product_id, balance):
    """Keep lot balances within stock after an unassigned warehouse reduction."""
    lots = OnlineStockAllocation.objects.filter(product_id=product_id, remaining_quantity__gt=0)
    excess = (lots.aggregate(total=Sum("remaining_quantity"))["total"] or 0) - balance
    if excess > 0:
        consume_lot_stock(product_id, excess)


def consume_lot_stock(product_id, quantity):
    """Consume tracked units oldest first while the online stock row is locked."""
    allocations = OnlineStockAllocation.objects.filter(product_id=product_id, remaining_quantity__gt=0).order_by("pk")
    reservations = []
    for allocation in allocations.iterator():
        consumed = min(quantity, allocation.remaining_quantity)
        allocation.remaining_quantity -= consumed
        allocation.save(update_fields=["remaining_quantity"])
        reservations.append((allocation, consumed))
        quantity -= consumed
        if not quantity:
            break
    return reservations
