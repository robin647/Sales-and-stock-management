from getpass import getpass

from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from ...models import Account, AuditEntry, PortalSession


class Command(BaseCommand):
    help = "Create or reset the single main admin account with a password prompt."

    def add_arguments(self, parser):
        parser.add_argument("username")
        parser.add_argument("--name", default="Main Admin")

    @transaction.atomic
    def handle(self, *args, **options):
        username = options["username"].strip().lower()
        name = options["name"].strip()
        if not username or len(username) > 150 or not name or len(name) > 150:
            raise CommandError("Enter a username and display name of 1 to 150 characters.")
        account = Account.objects.select_for_update().filter(role=Account.Role.ADMIN, legacy_admin_id__isnull=True).first()
        if account and account.username != username:
            raise CommandError("A main admin exists. Use its username to reset its password.")
        if not account and Account.objects.filter(username=username).exists():
            raise CommandError("That username belongs to a staff account.")
        password = getpass("Password: ")
        if password != getpass("Confirm password: ") or len(password) > 128:
            raise CommandError("Passwords must match and contain at most 128 characters.")
        new = account is None
        account = account or Account(username=username, role=Account.Role.ADMIN)
        try:
            validate_password(password, account)
        except ValidationError as error:
            raise CommandError(" ".join(error.messages)) from error
        account.password = make_password(password)
        account.display_name = name
        account.is_active = True
        account.save()
        if new:
            account.created_by = account
        account.updated_by = account
        account.save(update_fields=["created_by", "updated_by", "updated_at"])
        PortalSession.objects.filter(account=account).delete()
        AuditEntry.objects.create(
            actor=account, actor_name=name, actor_role=account.role,
            action="created" if new else "updated", section="accounts",
            record_id=account.pk, record_label=account.username,
        )
        self.stdout.write(self.style.SUCCESS(f"Main admin {username} is ready."))
