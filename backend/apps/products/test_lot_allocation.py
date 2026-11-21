from decimal import Decimal
from uuid import uuid4

from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.ecommerce.models import TeamMember
from apps.inventory.models import FactoryStock
from apps.shop.models import ShopSettings
from apps.shop.services import place_order, update_order
from apps.swing.models import SwingLot, SwingOperator
from .models import OnlineStockAllocation, Product, ProductCategory, ProductPhoto


class LotAllocationTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user("lot-admin", role="admin")
        self.client = APIClient()
        self.client.force_authenticate(self.admin)
        self.operator = SwingOperator.objects.create(name="Sewing operator")
        category = ProductCategory.objects.create(name="Sherwani")
        self.product = Product.objects.create(name="Classic", size="L", color="Ivory", category=category, selling_price=1000)
        FactoryStock.objects.create(product=self.product, quantity=5)

    def create_lot(self, number="LOT-105", quantity=50):
        response = self.client.post("/api/swing/lots/", {
            "operator": self.operator.pk, "product": self.product.pk, "lot_number": number, "quantity": quantity,
        })
        self.assertEqual(response.status_code, 201, response.data)
        return response.data["id"]

    def complete_qc(self, lot):
        response = self.client.patch(f"/api/swing/lots/{lot}/", {"qc_completed": True})
        self.assertEqual(response.status_code, 200, response.data)
        return response

    def listing(self, lot, quantity=10):
        response = self.client.post("/api/products/online/", {
            "source_product": self.product.pk, "allocate_from_main": True, "source_lot": lot,
            "name": "Classic online", "category": self.product.category_id, "selling_price": "1500",
            "initial_stock": quantity,
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        return response

    def stock(self, product_id):
        return FactoryStock.objects.get(product_id=product_id).quantity

    def test_qc_and_reject_corrections_apply_only_the_stock_delta(self):
        legacy = SwingLot.objects.create(operator=self.operator, quantity=100)
        lot = self.create_lot()
        self.assertEqual(self.stock(self.product.pk), 5)
        rejects = "/api/swing/rejects/"
        rejection = self.client.post(rejects, {"lot": lot, "quantity": 3})
        self.assertEqual(rejection.status_code, 201, rejection.data)
        self.assertEqual(self.stock(self.product.pk), 5)
        self.assertEqual(self.complete_qc(lot).data["stock_received"], 47)
        self.complete_qc(lot)
        self.assertEqual(self.stock(self.product.pk), 52)
        url = f"{rejects}{rejection.data['id']}/"
        self.assertEqual(self.client.patch(url, {"quantity": 4}).status_code, 200)
        self.assertEqual(self.stock(self.product.pk), 51)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.stock(self.product.pk), 55)
        self.assertEqual(self.client.delete(f"/api/swing/lots/{lot}/").status_code, 204)
        self.assertEqual(self.stock(self.product.pk), 5)
        legacy.refresh_from_db()
        self.assertIsNone(legacy.product_id)
        self.assertEqual(legacy.quantity, 100)

    def test_lot_transfer_checkout_cancel_and_return(self):
        lot = self.create_lot()
        self.complete_qc(lot)
        listing = self.listing(lot)
        online_id = listing.data["id"]
        online_url = f"/api/products/online/{online_id}/"
        self.assertFalse(listing.data["online_enabled"])
        self.assertEqual((listing.data["size"], listing.data["color"]), ("L", "Ivory"))
        self.assertEqual(self.stock(self.product.pk), 45)
        search = self.client.get("/api/products/online/main-stock/", {"search": "105"}).data
        self.assertEqual((search[0]["listing"], search[0]["lots"][0]["available"]), (online_id, 40))
        response = self.client.post(f"{online_url}allocate-stock/", {"lot": lot, "quantity": 41})
        self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(self.client.delete(f"/api/swing/lots/{lot}/").status_code, 400)
        self.assertEqual(self.client.patch(online_url, {"online_enabled": True}).status_code, 200)
        customer = User.objects.create_user("lot-shopper", role="customer")
        ShopSettings.objects.create(pk=1, shipping_fee=0)
        order = place_order(customer, {
            "request_key": uuid4(), "recipient_name": "Buyer", "phone": "01712345678",
            "address": "House 1", "city": "Dhaka", "expected_total": Decimal("4500"),
            "expected_shipping_fee": Decimal("0"), "items": [{"product": online_id, "quantity": 3}],
        })
        item = order.items.get()
        self.assertEqual(item.lot_reservations.get().allocation.lot_id, lot)
        self.assertEqual(self.stock(online_id), 7)
        self.assertEqual(OnlineStockAllocation.objects.get(lot_id=lot).remaining_quantity, 7)
        response = self.client.post(f"{online_url}allocate-stock/", {"quantity": 8, "return_to_main": True})
        self.assertEqual(response.status_code, 400, response.data)
        update_order(order.pk, {"status": "cancelled"}, customer=customer)
        self.assertEqual(OnlineStockAllocation.objects.get(lot_id=lot).remaining_quantity, 10)
        payload = {"quantity": 8, "return_to_main": True, "request_key": str(uuid4())}
        for _ in range(2):
            response = self.client.post(f"{online_url}allocate-stock/", payload)
            self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.stock(online_id), 2)
        self.assertEqual(self.stock(self.product.pk), 53)
        self.assertEqual(OnlineStockAllocation.objects.get(lot_id=lot).remaining_quantity, 2)

    def test_stock_search_and_transfer_permissions_and_draft_photo(self):
        lot = self.create_lot()
        self.complete_qc(lot)
        listing = self.listing(lot)
        online = Product.objects.get(pk=listing.data["id"])
        ProductPhoto.objects.create(product=online, content=b"draft photo")
        transfer = f"/api/products/online/{online.pk}/allocate-stock/"
        search = "/api/products/online/main-stock/"
        photo = f"/api/products/online/{online.pk}/photo/"
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(photo).status_code, 404)
        self.assertEqual(self.client.get(search).status_code, 403)
        self.assertEqual(self.client.post(transfer, {"quantity": 1}).status_code, 403)
        showroom = User.objects.create_user("showroom-lot", role="showroom_user")
        self.client.force_authenticate(showroom)
        self.assertEqual(self.client.get(search).status_code, 403)
        self.assertEqual(self.client.patch(f"/api/swing/lots/{lot}/", {"qc_completed": False}).status_code, 403)
        staff = User.objects.create_user("catalog-lot", role="ecommerce_staff")
        member = TeamMember.objects.create(user=staff, name="Catalog staff", access_role="viewer")
        self.client.force_authenticate(staff)
        self.assertEqual(self.client.get(search).status_code, 200)
        self.assertEqual(self.client.post(transfer, {"quantity": 1}).status_code, 403)
        member.access_role = "catalog"
        member.save()
        self.client.force_authenticate(User.objects.get(pk=staff.pk))
        self.assertEqual(self.client.get(photo).status_code, 200)
        self.assertEqual(self.client.post(transfer, {"quantity": 1, "lot": lot}).status_code, 200)

    def test_existing_listing_can_be_linked_without_resetting_online_stock(self):
        online_category = ProductCategory.objects.create(name="Sherwani", sales_channel="online")
        listing = Product.objects.create(
            name="Existing catalog listing", size=self.product.size, color=self.product.color,
            category=online_category, sales_channel="online", selling_price=1900,
        )
        FactoryStock.objects.create(product=listing, quantity=12)
        response = self.client.post(f"/api/products/online/{listing.pk}/allocate-stock/", {
            "source_product": self.product.pk, "quantity": 2,
        })
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.stock(listing.pk), 14)
        self.assertEqual(self.stock(self.product.pk), 3)
        listing.refresh_from_db()
        self.assertEqual(listing.main_source, self.product)
        self.assertEqual(listing.selling_price, Decimal("1900"))
