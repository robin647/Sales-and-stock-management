from django.core.validators import MinValueValidator
from django.db import models, transaction

class ProductCategory(models.Model):
    name = models.CharField(max_length=100)
    sales_channel = models.CharField(max_length=10, choices=[("main", "Main inventory"), ("online", "Online store")], default="main")

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "Product categories"
        constraints = [models.UniqueConstraint(fields=["name", "sales_channel"], name="unique_category_channel")]

    def __str__(self):
        return self.name

class Product(models.Model):
    main_source = models.OneToOneField("self", on_delete=models.PROTECT, null=True, blank=True, related_name="online_listing")
    online_brand = models.ForeignKey("ecommerce.Brand", on_delete=models.SET_NULL, null=True, blank=True, related_name="products")
    online_vendor = models.ForeignKey("ecommerce.Vendor", on_delete=models.PROTECT, null=True, blank=True, related_name="products")
    sales_channel = models.CharField(max_length=10, choices=[("main", "Main inventory"), ("online", "Online store")], default="main", db_index=True)
    name = models.CharField(max_length=150)
    code = models.CharField(max_length=64, blank=True, default="")
    category = models.ForeignKey(ProductCategory, on_delete=models.PROTECT, related_name="products")
    size = models.CharField(max_length=30, blank=True)
    color = models.CharField(max_length=60, blank=True, default="")
    selling_price = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(0)])
    discount_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(0)])
    image = models.ImageField(upload_to="products/%Y/%m/", blank=True)
    image_url = models.URLField(max_length=1000, blank=True)
    photo_version = models.CharField(max_length=36, blank=True, editable=False)
    description = models.TextField(blank=True)
    fabric = models.CharField(max_length=180, blank=True)
    size_guide = models.TextField(blank=True)
    is_featured = models.BooleanField(default=False)
    online_enabled = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(fields=["name", "category", "size", "color", "sales_channel"], name="unique_product_color_variant")
        ]

    def __str__(self):
        return f"{self.name} ({self.size})" if self.size else self.name

    def save(self, *args, **kwargs):
        if self.code and self.code.strip():
            return super().save(*args, **kwargs)
        using = kwargs.get("using") or self._state.db or "default"
        with transaction.atomic(using=using):
            creating = self._state.adding
            if creating:
                super().save(*args, **kwargs)
            base = f"MS-{self.pk:06d}"
            candidate, suffix = base, 1
            queryset = type(self).objects.using(using).exclude(pk=self.pk)
            while queryset.filter(code__iexact=candidate).exists():
                candidate = f"{base}-{suffix}"
                suffix += 1
            self.code = candidate
            if creating:
                type(self).objects.using(using).filter(pk=self.pk).update(code=candidate)
            else:
                if kwargs.get("update_fields") is not None:
                    kwargs["update_fields"] = set(kwargs["update_fields"]) | {"code"}
                super().save(*args, **kwargs)


class ProductPhoto(models.Model):
    product = models.OneToOneField(Product, on_delete=models.CASCADE, related_name="stored_photo")
    content = models.BinaryField()


class OnlineStockAllocation(models.Model):
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="stock_allocations")
    lot = models.ForeignKey("swing.SwingLot", on_delete=models.PROTECT, null=True, blank=True, related_name="online_allocations")
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    remaining_quantity = models.PositiveIntegerField(default=0)
    returned_to_main = models.BooleanField(default=False)
    request_key = models.UUIDField(null=True, blank=True, unique=True)
    created_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT)
    created_at = models.DateTimeField(auto_now_add=True)
