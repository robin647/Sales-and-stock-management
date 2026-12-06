from datetime import date
from importlib import import_module
from io import StringIO
from secrets import token_urlsafe
from unittest.mock import patch

from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.core.management import call_command
from django.db import connection
from django.test import override_settings
from rest_framework.test import APITestCase

from .models import Account, AuditEntry


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class MainAdminTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.password = token_urlsafe(24)
        self.admin = self.account("admin", "admin")
        self.production = self.account("production", "production")
        self.marketing = self.account("marketing", "marketing")
        self.other_marketing = self.account("other", "marketing")

    def account(self, username, role):
        return Account.objects.create(
            username=username, display_name=username.title(), role=role, password=make_password(self.password),
        )

    def login(self, username):
        self.client.credentials()
        response = self.client.post(
            "/api/main-admin/login/", {"username": username, "password": self.password}, format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        token = response.data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        return token

    def save(self, section, data, record=None, expected=None):
        url = f"/api/main-admin/{section}/"
        if record:
            response = self.client.patch(f"{url}{record['id']}/", data, format="json")
        else:
            response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, expected or (200 if record else 201), response.data)
        return response.data

    def test_production_tracking_costs_and_audit(self):
        self.login(self.production.username)
        product = self.save("products", {"name": "Ivory Sherwani"})
        bale = self.save("fabric-purchases", {
            "supplier": "Textiles", "fabric": "Silk", "bale_number": "B40", "quantity": "50",
            "rate": "100", "gst_percent": "5",
        })
        self.assertEqual(bale["total_cost"], "5250.00")
        cutter = self.save("employees", {"name": "Karim", "is_cutting_master": True})
        operator = self.save("sewing-operators", {"name": "Hasan", "piece_rate": "75"})
        fields = {
            "product": product["id"], "fabric_purchase": bale["id"], "fabric_used": "30", "cutting_master": cutter["id"],
            "cut_pieces": 12, "sewing_operator": operator["id"], "sewn_pieces": 10,
        }
        lot = self.save("production-lots", fields)
        self.assertEqual(lot["product_code"], product["code"])
        self.assertEqual(lot["fabric_cost"], "3150.00")
        self.assertEqual(lot["planned_sewing_cost"], "900.00")
        self.assertEqual(lot["total_cost"], "3900.00")
        self.save("production-lots", fields, expected=400)
        self.save("production-lots", {"sewn_pieces": 13}, record=lot, expected=400)
        self.save("fabric-purchases", {"rate": 120}, record=bale, expected=400)
        self.save("sewing-operators", {"piece_rate": 90}, record=operator)
        self.login(self.admin.username)
        lot = self.save("production-lots", {"sewn_pieces": 12}, record=lot)
        self.assertEqual(lot["sewing_rate"], "75.00")
        self.assertEqual(lot["created_by"], "Production (Production manager)")
        self.assertEqual(lot["updated_by"], "Admin (Main admin)")
        self.assertTrue(AuditEntry.objects.filter(actor=self.admin, action="updated", section="production-lots").exists())
        response = self.client.get("/api/main-admin/production-lots/", {"search": product["code"]})
        self.assertEqual(response.data["count"], 1)
        response = self.client.get("/api/main-admin/fabric-purchases/")
        self.assertEqual(response.data["results"][0]["available"], "20.00")
        summary = self.client.get("/api/main-admin/production-summary/")
        self.assertEqual(summary.status_code, 200, summary.data)
        self.assertEqual(summary.data["fabric_spend"], "5250.00")
        self.assertEqual(summary.data["sewn_pieces"], 12)

    def test_moderator_scope_and_session_revocation(self):
        self.login(self.marketing.username)
        account = self.save("accounts", {
            "username": "MOD", "display_name": "Moderator", "role": "moderator",
            "manager": self.other_marketing.pk, "password": self.password,
        })
        self.assertEqual(account["manager"], self.marketing.pk)
        self.assertNotIn("password", account)
        self.assertEqual(self.client.get("/api/main-admin/products/").status_code, 403)
        self.save("accounts", {"username": "test", "display_name": "Test", "role": "admin", "password": self.password}, expected=400)
        self.login(self.other_marketing.username)
        self.save("accounts", {"is_active": False}, record=account, expected=404)
        moderator_token = self.login("mod")
        self.assertEqual(self.client.get("/api/main-admin/accounts/").status_code, 403)
        self.assertEqual(self.client.get("/api/accounts/me/").status_code, 401)
        self.login(self.admin.username)
        self.save("accounts", {"is_active": False}, record=account)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {moderator_token}")
        self.assertEqual(self.client.get("/api/main-admin/session/").status_code, 401)

    def test_legacy_password_cannot_sign_in(self):
        from django.contrib.auth import get_user_model

        get_user_model().objects.create_user(username="legacy", password=self.password)
        response = self.client.post(
            "/api/main-admin/login/", {"username": "legacy", "password": self.password}, format="json",
        )
        self.assertEqual(response.status_code, 401)

    def test_existing_admin_credentials_open_main_workspace(self):
        from django.contrib.auth import get_user_model

        legacy = get_user_model().objects.create_user(
            username="ExistingAdmin", password=self.password, role="admin", first_name="Existing",
        )
        url = "/api/main-admin/login/"
        response = self.client.post(
            url, {"username": legacy.username, "password": self.password, "role": "admin"}, format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        token = response.data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(self.client.get("/api/main-admin/accounts/").status_code, 200)
        product = self.save("products", {"name": "Classic Sherwani"})
        self.assertEqual(product["created_by"], "Existing (Main admin)")
        legacy.set_password(token_urlsafe(24))
        legacy.save(update_fields=["password"])
        self.assertEqual(self.client.get("/api/main-admin/session/").status_code, 401)

    def test_portal_login_requires_matching_role(self):
        response = self.client.post(
            "/api/main-admin/login/",
            {"username": self.production.username, "password": self.password, "role": "admin"}, format="json",
        )
        self.assertEqual(response.status_code, 401)

    def test_payroll_crud_and_export_are_scoped_to_main_admin(self):
        from apps.employees.models import Employee as LegacyEmployee

        self.login(self.admin.username)
        employee = self.save("payroll", {
            "name": "Mahir Employee", "employee_id": "E-104", "nid_number": "5001",
            "designation": "Tailor", "salary": "15000.00",
        })
        self.assertEqual(employee["created_by"], "Admin (Main admin)")
        employee = self.save("payroll", {"designation": "Senior tailor"}, record=employee)
        response = self.client.get("/api/main-admin/payroll/", {"search": "5001"})
        self.assertEqual(response.data[0]["designation"], "Senior tailor")
        self.assertFalse(LegacyEmployee.objects.filter(employee_id="E-104").exists())
        response = self.client.post("/api/main-admin/payroll/salary-sheets/create/", {"month": "2026-12"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        entry = self.save("payroll/salary-entries", {"absent_days": 1}, record=response.data[0])
        self.assertEqual(entry["absence_amount"], "483.87")
        response = self.client.get("/api/main-admin/payroll/salary-sheets/export/", {"month": "2026-12"})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.content.startswith(b"PK"))
        response = self.client.delete(f"/api/main-admin/payroll/{employee['id']}/")
        self.assertEqual(response.status_code, 204)
        self.assertEqual(self.client.get("/api/main-admin/payroll/").data, [])
        self.assertTrue(AuditEntry.objects.filter(section="payroll", action="deleted").exists())
        response = self.client.get("/api/main-admin/payroll/salary-sheets/open/", {"month": "2026-12"})
        self.assertEqual(len(response.data), 1)
        self.login(self.production.username)
        self.assertEqual(self.client.get("/api/main-admin/payroll/").status_code, 403)

    def test_payroll_import_preserves_history_and_source(self):
        from django.apps import apps

        from apps.employees.models import Employee, SalaryEntry, SalarySheet

        from .models import PayrollEmployee, PayrollEntry

        employee = Employee.objects.create(
            id=101, name="Former Employee", employee_id="E-101", designation="Tailor",
            salary="12000.00", is_active=False,
        )
        sheet = SalarySheet.objects.create(id=112, month=date(2026, 11, 1))
        entry = SalaryEntry.objects.create(
            id=120, employee=employee, sheet=sheet, month=sheet.month, employee_name_snapshot=employee.name,
            employee_id_snapshot=employee.employee_id, designation_snapshot=employee.designation,
            total_days=30, base_salary=employee.salary,
        )
        migration = import_module("apps.main_admin.migrations.0004_import_legacy_payroll")
        migration.import_payroll(apps, connection.schema_editor())
        imported = PayrollEntry.objects.get(pk=entry.pk)
        self.assertEqual(imported.employee.created_at, employee.created_at)
        self.assertFalse(imported.employee.is_active)
        self.assertEqual(imported.employee_name_snapshot, employee.name)
        self.assertEqual(imported.sheet.month, sheet.month)
        PayrollEmployee.objects.filter(pk=employee.pk).update(name="Updated Employee")
        employee.refresh_from_db()
        self.assertEqual(employee.name, "Former Employee")
        new_employee = PayrollEmployee.objects.create(
            name="New Employee", employee_id="E-102", designation="Tailor", salary="12000.00",
        )
        self.assertGreater(new_employee.pk, employee.pk)

    def test_bootstrap_and_reset_revoke_sessions(self):
        self.admin.delete()
        for initial_setup in (True, False):
            with patch(
                "apps.main_admin.management.commands.setup_main_admin.getpass",
                side_effect=[self.password, self.password],
            ):
                call_command("setup_main_admin", "owner", stdout=StringIO())
            if initial_setup:
                token = self.login("owner")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(self.client.get("/api/main-admin/session/").status_code, 401)
        self.assertEqual(Account.objects.filter(role=Account.Role.ADMIN).count(), 1)
