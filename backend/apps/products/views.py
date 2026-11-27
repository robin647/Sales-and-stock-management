from datetime import timedelta

from rest_framework import permissions, serializers, viewsets
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import IntegrityError, transaction
from django.db.models import Count, IntegerField, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.http import HttpResponse, Http404, HttpResponseNotModified
from django.utils import timezone

from .models import OnlineStockAllocation, Product, ProductCategory
from .serializers import ProductCategorySerializer, ProductSerializer
from apps.ecommerce.permissions import commerce_allowed
from apps.swing.models import SwingLot
from .stock import AllocationSerializer, allocate_online_stock
from apps.inventory.models import ShowroomStock

class ProductCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = ProductCategorySerializer
    queryset = ProductCategory.objects.all()
    product_channel = "main"

    def get_queryset(self):
        channel = self.product_channel
        if not self.request.user.is_authenticated or self.request.user.role not in ("admin", "showroom_user"):
            channel = "online"
        return super().get_queryset().filter(sales_channel=channel)

    def perform_create(self, serializer):
        serializer.save(sales_channel=self.product_channel)

    permission_classes = [permissions.AllowAny]

    def check_permissions(self, request):
        super().check_permissions(request)
        if self.product_channel == "online" and commerce_allowed(request.user, "products", request.method not in permissions.SAFE_METHODS):
            return
        if request.method in permissions.SAFE_METHODS:
            return
        if not request.user.is_authenticated:
            raise PermissionDenied("Authentication is required to manage product categories.")
        if request.method not in permissions.SAFE_METHODS and request.user.role != "admin":
            raise PermissionDenied("Only Admin can manage product categories.")

class ProductViewSet(viewsets.ModelViewSet):
    """
    Admin: full CRUD over all products (active + inactive).
    Showroom user: read-only, active products only (they need this list to
    log daily stock/sales but must not be able to edit product data).
    """

    serializer_class = ProductSerializer
    permission_classes = [permissions.AllowAny]
    filterset_fields = ["category", "is_active"]
    product_channel = "main"

    def perform_create(self, serializer):
        serializer.save(sales_channel=self.product_channel)

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    def get_queryset(self):
        qs = Product.objects.select_related("category").annotate(factory_quantity=Coalesce("factory_stock__quantity", Value(0), output_field=IntegerField()))
        channel = self.product_channel
        if (not self.request.user.is_authenticated or self.request.user.role not in ("admin", "showroom_user")
                or self.request.query_params.get("storefront") == "true"):
            channel = "online"
        # Photo URLs remain valid for existing main-inventory product images.
        if self.action != "photo":
            qs = qs.filter(sales_channel=channel)
        if not commerce_allowed(self.request.user, "products"):
            qs = qs.filter(is_active=True)
        if self.request.query_params.get("storefront") == "true":
            counted_orders = Q(online_order_items__order__status__in=["confirmed", "shipped", "delivered"])
            recent_orders = counted_orders & Q(online_order_items__order__created_at__gte=timezone.now() - timedelta(days=30))
            qs = qs.filter(is_active=True, online_enabled=True).filter(
                Q(online_vendor__isnull=True) | Q(online_vendor__status="active")
            ).annotate(
                popularity_orders=Count("online_order_items__order", filter=counted_orders, distinct=True),
                recent_orders=Count("online_order_items__order", filter=recent_orders, distinct=True),
            )
            return qs.order_by("-popularity_orders", "-created_at", "-pk")
        if channel == "online" and not commerce_allowed(self.request.user, "products"):
            qs = qs.filter(online_enabled=True).filter(Q(online_vendor__isnull=True) | Q(online_vendor__status="active"))
        if channel == "main" and self.request.user.role == "admin" and self.action == "list":
            showroom = ShowroomStock.objects.filter(product_id=OuterRef("pk")).order_by().values("product_id").annotate(
                total=Sum("quantity")
            ).values("total")
            qs = qs.annotate(
                showroom_quantity=Coalesce(Subquery(showroom, output_field=IntegerField()), Value(0)),
                allocated_online_quantity=Coalesce("online_listing__factory_stock__quantity", Value(0)),
            )
        return qs.order_by("name", "pk")

    @action(detail=True, methods=["post"], url_path="copy-to-online")
    def copy_to_online(self, request, pk=None):
        from .models import ProductPhoto
        from apps.inventory.models import FactoryStock
        if self.product_channel != "main" or request.query_params.get("storefront") == "true":
            raise NotFound()
        source = self.get_object()
        with transaction.atomic():
            source = Product.objects.select_for_update(no_key=True).get(pk=source.pk)
            existing = Product.objects.filter(main_source=source).first()
            if existing:
                return Response(self.get_serializer(existing).data)
            online_category, _ = ProductCategory.objects.get_or_create(name=source.category.name, sales_channel="online")
            data = {field: getattr(source, field) for field in (
                "name", "category", "size", "selling_price", "discount_price", "description", "fabric", "size_guide",
                "image", "image_url", "photo_version",
            )}
            product, created = Product.objects.get_or_create(
                name=source.name, category=online_category, size=source.size, color=source.color, sales_channel="online",
                defaults={key: value for key, value in data.items() if key not in ("name", "category", "size")},
            )
            if created:
                product.online_enabled = False
                product.main_source = source
                product.save(update_fields=["online_enabled", "main_source"])
                FactoryStock.objects.create(product=product, quantity=0)
                photo = ProductPhoto.objects.filter(product=source).first()
                if photo:
                    ProductPhoto.objects.create(product=product, content=photo.content)
        return Response(self.get_serializer(product).data, status=201 if created else 200)

    @action(detail=True, methods=["get"], url_name="photo")
    def photo(self, request, pk=None):
        product = self.get_object()
        public = product.is_active
        if product.sales_channel == "online":
            public = public and product.online_enabled and (
                not product.online_vendor_id or product.online_vendor.status == "active"
            )
            if not public and not commerce_allowed(request.user, "products"):
                raise Http404
        etag = f'"{product.photo_version}"'
        if request.headers.get("If-None-Match") == etag and product.photo_version:
            response = HttpResponseNotModified()
            response["ETag"] = etag
            response["Cache-Control"] = "public, max-age=86400" if public else "private, no-store"
            return response
        from .models import ProductPhoto
        photo = ProductPhoto.objects.filter(product=product).first()
        if not photo:
            raise Http404
        response = HttpResponse(bytes(photo.content), content_type="image/webp")
        response["Cache-Control"] = "public, max-age=86400" if public else "private, no-store"
        response["ETag"] = etag
        response["X-Content-Type-Options"] = "nosniff"
        return response

    def check_permissions(self, request):
        super().check_permissions(request)
        if self.product_channel == "online" and commerce_allowed(request.user, "products", request.method not in permissions.SAFE_METHODS):
            return
        if request.method in permissions.SAFE_METHODS:
            return
        if not request.user.is_authenticated:
            raise PermissionDenied("Authentication is required to manage products.")
        if request.method not in permissions.SAFE_METHODS and request.user.role != "admin":
            raise PermissionDenied("Only Admin can manage products.")


class OnlineCategoryViewSet(ProductCategoryViewSet):
    product_channel = "online"


class OnlineProductViewSet(ProductViewSet):
    product_channel = "online"

    @action(detail=False, methods=["get"], url_path="main-stock")
    def main_stock(self, request):
        if not commerce_allowed(request.user, "inventory") or not commerce_allowed(request.user, "products"):
            raise PermissionDenied("Product and inventory access are required.")
        query = request.query_params.get("search", "").strip()[:150]
        product_id = request.query_params.get("product")
        products = Product.objects.filter(sales_channel="main", is_active=True).select_related("category", "factory_stock", "online_listing")
        if product_id:
            products = products.filter(pk=serializers.IntegerField(min_value=1).run_validation(product_id))
        elif query:
            products = products.filter(
                Q(code__icontains=query) | Q(name__icontains=query) |
                Q(sewing_lots__lot_number__icontains=query, sewing_lots__is_active=True)
            ).distinct()
        products = list(products.order_by("name", "pk")[:40])
        lots = SwingLot.objects.filter(product__in=products, is_active=True, qc_completed=True).annotate(
            allocated=Coalesce(Sum("online_allocations__quantity"), Value(0), output_field=IntegerField())
        ).order_by("-lot_date", "-pk")
        options = {product.pk: [] for product in products}
        for lot in lots:
            options[lot.product_id].append({
                "id": lot.pk, "number": lot.lot_number, "available": lot.stock_received - lot.allocated,
                "allocated": lot.allocated,
            })
        rows = []
        for product in products:
            rows.append({
                "id": product.pk, "code": product.code, "name": product.name, "size": product.size,
                "color": product.color, "description": product.description, "fabric": product.fabric, "size_guide": product.size_guide,
                "category_name": product.category.name, "category": product.category_id,
                "factory_quantity": getattr(getattr(product, "factory_stock", None), "quantity", 0),
                "listing": getattr(getattr(product, "online_listing", None), "pk", None),
                "lots": options[product.pk],
            })
        return Response(rows)

    @action(detail=True, methods=["get"], url_path="stock-movements")
    def stock_movements(self, request, pk=None):
        if not commerce_allowed(request.user, "inventory") or not commerce_allowed(request.user, "products"):
            raise PermissionDenied("Product and inventory access are required.")
        movements = self.get_object().stock_allocations.select_related("lot").order_by("-id")
        page = self.paginate_queryset(movements)
        return self.get_paginated_response([{
            "id": movement.pk, "quantity": movement.quantity, "returned_to_main": movement.returned_to_main,
            "lot": (movement.lot.lot_number or f"#{movement.lot_id}") if movement.lot_id else "",
            "created_at": movement.created_at,
        } for movement in page])

    @action(detail=True, methods=["post"], url_path="allocate-stock")
    @transaction.atomic
    def allocate_stock(self, request, pk=None):
        if not commerce_allowed(request.user, "inventory", write=True):
            raise PermissionDenied("Inventory write access is required.")
        listing = self.get_object()
        data = AllocationSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        source = data.validated_data.get("source_product")
        if source:
            source = Product.objects.select_for_update(no_key=True).get(pk=source.pk)
        listing = Product.objects.select_for_update(no_key=True).get(pk=listing.pk, sales_channel="online")
        request_key = data.validated_data.get("request_key")
        existing = OnlineStockAllocation.objects.filter(request_key=request_key).first() if request_key else None
        if existing:
            if (existing.product_id, existing.created_by_id, existing.quantity, existing.lot_id, existing.returned_to_main) != (
                listing.pk, request.user.pk, data.validated_data["quantity"], data.validated_data.get("lot"), data.validated_data["return_to_main"]
            ):
                raise ValidationError({"request_key": "This request key was already used for a different stock movement."})
            return Response(self.get_serializer(listing).data)
        if data.validated_data["return_to_main"] and not listing.main_source_id:
            raise ValidationError({"source_product": "Link this listing to Main Stock before returning units."})
        if source and not listing.main_source_id:
            if (listing.size, listing.color) != (source.size, source.color):
                raise ValidationError({"source_product": "Choose a main product with the same size and color."})
            if Product.objects.filter(main_source=source).exists():
                raise ValidationError({"source_product": "This main product already has a linked online listing."})
            listing.main_source = source
            listing.save(update_fields=["main_source"])
        elif source and listing.main_source_id != source.pk:
            raise ValidationError({"source_product": "This listing already has a different main product."})
        try:
            with transaction.atomic():
                allocate_online_stock(
                    listing, data.validated_data["quantity"], request.user, data.validated_data.get("lot"),
                    data.validated_data["return_to_main"], request_key,
                )
        except IntegrityError:
            if request_key and OnlineStockAllocation.objects.filter(request_key=request_key).exists():
                raise ValidationError({"request_key": "This request key was already used."})
            raise
        return Response(self.get_serializer(listing).data)
