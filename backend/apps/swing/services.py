from django.db.models import Sum
from rest_framework.exceptions import ValidationError

from .models import SwingReject
from apps.inventory.services import _lock_stock


def rejected_quantity(lot, exclude_id=None):
    queryset = SwingReject.objects.filter(lot=lot, is_active=True)
    if exclude_id is not None:
        queryset = queryset.exclude(pk=exclude_id)
    return queryset.aggregate(total=Sum("quantity"))["total"] or 0


def validate_reject_capacity(lot, quantity, exclude_id=None):
    already_rejected = rejected_quantity(lot, exclude_id)
    if quantity + already_rejected > lot.quantity:
        available = max(lot.quantity - already_rejected, 0)
        raise ValidationError({"quantity": f"Reject quantity exceeds the lot's remaining available quantity ({available})."})


def validate_lot_capacity(lot, quantity):
    total_rejected = rejected_quantity(lot)
    if quantity < total_rejected:
        raise ValidationError({"quantity": f"Lot quantity cannot be less than its existing rejected quantity ({total_rejected})."})


def sync_lot_stock(lot):
    """Apply only the change in accepted quantity while the lot is locked."""
    if not lot.product_id:
        return
    accepted = lot.quantity - rejected_quantity(lot) if lot.is_active and lot.qc_completed else 0
    allocated = lot.online_allocations.aggregate(total=Sum("quantity"))["total"] or 0
    if accepted < allocated:
        raise ValidationError({"quantity": "Accepted quantity cannot fall below stock already allocated online."})
    delta = accepted - lot.stock_received
    if not delta:
        return
    stock = _lock_stock(lot.product, "factory")
    if stock.quantity + delta < 0:
        raise ValidationError({"quantity": "Some of this stock has already left the factory."})
    stock.quantity += delta
    stock.save(update_fields=["quantity", "updated_at"])
    lot.stock_received = accepted
    lot.save(update_fields=["stock_received"])
