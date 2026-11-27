from decimal import Decimal, ROUND_HALF_UP
from io import BytesIO
from uuid import uuid4

from django.db import transaction
from django.urls import reverse
from PIL import Image, ImageOps
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied

from apps.inventory.models import FactoryStock
from .models import Product, ProductCategory, ProductPhoto
from .stock import allocate_online_stock
from apps.ecommerce.permissions import commerce_allowed

class ProductCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductCategory
        fields = ["id", "name"]

    def validate_name(self, value):
        channel = getattr(self.context.get("view"), "product_channel", "main")
        qs = ProductCategory.objects.filter(name=value, sales_channel=channel)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("This category already exists in this catalog.")
        return value

class ProductSerializer(serializers.ModelSerializer):
    allocate_from_main = serializers.BooleanField(write_only=True, required=False)
    source_lot = serializers.IntegerField(write_only=True, required=False, min_value=1)
    source_product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.filter(sales_channel="main"), write_only=True, required=False)
    size = serializers.CharField(required=False, allow_blank=True, default="")
    description = serializers.CharField(required=False, allow_blank=True, max_length=10000)
    is_active = serializers.BooleanField(required=False, default=True)
    online_enabled = serializers.BooleanField(required=False, default=True)
    category_name = serializers.CharField(source="category.name", read_only=True)
    initial_stock = serializers.IntegerField(write_only=True, min_value=0, required=False, default=0)
    image = serializers.ImageField(write_only=True, required=False)
    remove_image = serializers.BooleanField(write_only=True, required=False, default=False)
    discount_percentage = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=Decimal("0"), max_value=Decimal("99.99"), write_only=True, required=False)
    factory_quantity = serializers.IntegerField(read_only=True)
    showroom_quantity = serializers.IntegerField(read_only=True)
    allocated_online_quantity = serializers.IntegerField(read_only=True)
    size_guide = serializers.CharField(required=False, allow_blank=True, max_length=5000)
    popularity_orders = serializers.IntegerField(read_only=True)
    recent_orders = serializers.IntegerField(read_only=True)

    class Meta:
        model = Product
        fields = [
            "id", "sales_channel", "source_product", "online_brand", "online_vendor", "name", "code", "category", "category_name", "size", "color",
            "selling_price", "discount_price", "discount_percentage", "image", "image_url", "remove_image",
            "description", "is_featured", "online_enabled", "factory_quantity", "popularity_orders", "recent_orders", "is_active", "initial_stock", "created_at",
            "allocate_from_main", "source_lot", "showroom_quantity", "allocated_online_quantity", "fabric", "size_guide",
        ]
        read_only_fields = ["id", "created_at", "sales_channel"]
        validators = []

    def variant_color(self, attrs):
        return attrs.get("color", getattr(self.instance, "color", ""))

    def allows_zero_offer(self):
        return self.instance is not None and self.instance.discount_price == 0

    def validate_selling_price(self, value):
        if value < 0:
            raise serializers.ValidationError("Selling price cannot be negative.")
        return value

    def validate_code(self, value):
        if self.instance and value == self.instance.code:
            return value
        if value and any(ord(character) < 32 or ord(character) > 126 for character in value):
            raise serializers.ValidationError("Use English letters, numbers and printable symbols for barcode-compatible codes.")
        if value:
            matches = Product.objects.filter(code__iexact=value)
            if self.instance:
                matches = matches.exclude(pk=self.instance.pk)
            if matches.exists():
                raise serializers.ValidationError("This product code is already in use. Choose a unique code.")
        return value

    def validate(self, attrs):
        channel = getattr(self.context.get("view"), "product_channel", "main")
        if self.instance and any(key in attrs and attrs[key] != getattr(self.instance, key) for key in ("size", "color")):
            if self.instance.main_source_id or Product.objects.filter(main_source=self.instance).exists():
                raise serializers.ValidationError({"size": "Create a separate variant when a linked product changes size or color."})
        if attrs.get("allocate_from_main") or "source_lot" in attrs:
            source = attrs.get("source_product")
            if channel != "online" or self.instance or not source or not source.is_active:
                raise serializers.ValidationError({"source_product": "Choose an active main product when creating a linked online listing."})
            if not commerce_allowed(self.context["request"].user, "inventory", write=True):
                raise PermissionDenied("Inventory write access is required to allocate main stock.")
            if "source_lot" in attrs and not attrs.get("initial_stock"):
                raise serializers.ValidationError({"initial_stock": "Enter the number of units to allocate from this lot."})
            attrs["allocate_from_main"] = True
            attrs["size"] = source.size
            attrs["color"] = source.color
        if channel == "main" and (attrs.get("online_brand") or attrs.get("online_vendor")):
            raise serializers.ValidationError("Brands and vendors belong to online products only.")
        vendor = attrs.get("online_vendor")
        if vendor and vendor.status != "active":
            raise serializers.ValidationError({"online_vendor": "Select an approved active vendor."})
        brand = attrs.get("online_brand")
        if brand and not brand.is_active:
            raise serializers.ValidationError({"online_brand": "Select an active brand."})
        category = attrs.get("category", getattr(self.instance, "category", None))
        if category and category.sales_channel != channel:
            if channel == "online":
                attrs["category"], _ = ProductCategory.objects.get_or_create(name=category.name, sales_channel="online")
            else:
                raise serializers.ValidationError({"category": "Select a main-inventory category."})
        if "source_product" in attrs and (channel != "online" or self.instance):
            raise serializers.ValidationError({"source_product": "Select a main product only when adding a new online product."})
        duplicates = Product.objects.filter(
            name=attrs.get("name", getattr(self.instance, "name", "")),
            category=attrs.get("category", getattr(self.instance, "category", None)),
            size=attrs.get("size", getattr(self.instance, "size", "")),
            color=self.variant_color(attrs), sales_channel=channel,
        )
        if self.instance:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise serializers.ValidationError("This product variant already exists in this inventory.")
        regular_price = attrs.get("selling_price", getattr(self.instance, "selling_price", None))
        if "discount_percentage" in attrs:
            if "discount_price" in attrs and attrs["discount_price"] is not None:
                raise serializers.ValidationError({"discount_price": "Use either a discount percentage or an offer price."})
            percentage = attrs.pop("discount_percentage")
            attrs["discount_price"] = ((regular_price * (100 - percentage) / 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) if percentage else None)
        discount_price = attrs.get("discount_price", getattr(self.instance, "discount_price", None))
        if discount_price is not None and discount_price <= 0 and not (discount_price == 0 and self.allows_zero_offer()):
            raise serializers.ValidationError({"discount_price": "Offer price must be greater than zero."})
        if discount_price is not None and regular_price is not None and discount_price >= regular_price:
            raise serializers.ValidationError({"discount_price": "Discount price must be lower than the regular price."})
        return attrs

    def validate_image(self, upload):
        if upload.size > 3 * 1024 * 1024:
            raise serializers.ValidationError("Choose an image under 3 MB.")
        with Image.open(upload) as image:
            if image.width * image.height > 20_000_000:
                raise serializers.ValidationError("Image dimensions are too large.")
            image = ImageOps.exif_transpose(image).convert("RGB")
            image.thumbnail((1000, 1000))
            output = BytesIO()
            image.save(output, "WEBP", quality=78)
            if output.tell() > 250_000:
                output = BytesIO()
                image.thumbnail((720, 720))
                image.save(output, "WEBP", quality=60)
            if output.tell() > 250_000:
                raise serializers.ValidationError("Please choose a smaller image.")
            return output.getvalue()

    def _save_photo(self, product, content, remove):
        if remove:
            ProductPhoto.objects.filter(product=product).delete()
            product.image = ""
            product.image_url = ""
            product.photo_version = ""
        if content is not None:
            ProductPhoto.objects.update_or_create(product=product, defaults={"content": content})
            product.image = ""
            product.image_url = ""
            product.photo_version = str(uuid4())
        if remove or content is not None:
            product.save(update_fields=["image", "image_url", "photo_version"])

    def to_representation(self, instance):
        result = super().to_representation(instance)
        request = self.context.get("request")
        if instance.sales_channel == "online":
            if request and commerce_allowed(request.user, "products"):
                result["has_stored_photo"] = bool(instance.photo_version)
            if request and not request.query_params.get("storefront") == "true" and commerce_allowed(request.user, "inventory"):
                result["main_source"] = instance.main_source_id
            result["online_quantity"] = getattr(instance, "factory_quantity", None)
            if result["online_quantity"] is None:
                result["online_quantity"] = FactoryStock.objects.filter(product=instance).values_list("quantity", flat=True).first() or 0
        image = instance.image_url
        if not image and instance.photo_version:
            image = reverse("product-photo", args=[instance.pk]) + f"?v={instance.photo_version}"
            if request:
                image = request.build_absolute_uri(image)
        if not image and instance.image:
            image = instance.image.url
            if request:
                image = request.build_absolute_uri(image)
        result["image"] = image or None
        price = instance.discount_price if instance.discount_price is not None else instance.selling_price
        result["effective_price"] = str(price)
        result["discount_percent"] = round(float((instance.selling_price - price) / instance.selling_price * 100), 2) if instance.selling_price else 0
        return result

    @transaction.atomic
    def create(self, validated_data):
        source = validated_data.pop("source_product", None)
        linked = validated_data.pop("allocate_from_main", False)
        lot_id = validated_data.pop("source_lot", None)
        initial_stock = validated_data.pop("initial_stock", 0)
        content = validated_data.pop("image", None)
        remove = validated_data.pop("remove_image", False)
        if linked:
            source = Product.objects.select_for_update(no_key=True).get(pk=source.pk)
            if not source.is_active or Product.objects.filter(main_source=source).exists():
                raise serializers.ValidationError({"source_product": "This main product is inactive or already has a linked listing."})
            validated_data["main_source"] = source
            if "online_enabled" not in self.initial_data:
                validated_data["online_enabled"] = False
        product = Product.objects.create(**validated_data)
        FactoryStock.objects.create(product=product, quantity=0 if linked else initial_stock)
        if linked and initial_stock:
            allocate_online_stock(product, initial_stock, self.context["request"].user, lot_id)
        if source and content is None and not remove and not product.image_url:
            photo = ProductPhoto.objects.filter(product=source).first()
            if photo:
                content = bytes(photo.content)
            elif source.image or source.image_url:
                product.image = source.image
                product.image_url = source.image_url
                product.save(update_fields=["image", "image_url"])
        self._save_photo(product, content, remove)
        return product

    @transaction.atomic
    def update(self, instance, validated_data):
        instance = Product.objects.select_for_update(no_key=True).get(pk=instance.pk)
        self.instance = instance
        self.validate(validated_data)
        validated_data.pop("initial_stock", None)
        validated_data.pop("allocate_from_main", None)
        content = validated_data.pop("image", None)
        remove = validated_data.pop("remove_image", False)
        instance = super().update(instance, validated_data)
        self._save_photo(instance, content, remove)
        return instance
