from datetime import timedelta
from decimal import Decimal
from hashlib import sha256
from secrets import token_urlsafe

from django.contrib.auth.hashers import check_password, make_password
from django.db import IntegrityError, transaction
from django.db.models import DecimalField, F, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac
from rest_framework import filters, permissions, serializers, status, viewsets
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.models import User
from .models import Account, AuditEntry, Employee, FabricPurchase, PortalSession, Product, ProductionLot, SewingOperator
from .serializers import (
    AccountSerializer, AuditSerializer, EmployeeSerializer, FabricPurchaseSerializer,
    ProductSerializer, ProductionLotSerializer, SewingOperatorSerializer,
)

DUMMY_PASSWORD = make_password(token_urlsafe())


def digest(token):
    return sha256(token).hexdigest()


def account_details(account):
    return {
        "id": account.pk, "username": account.username, "display_name": account.display_name,
        "role": account.role, "role_label": account.get_role_display(),
    }


def password_stamp(user):
    return salted_hmac("main-admin-legacy-session", user.password, algorithm="sha256").hexdigest()


def start_session(account, stamp=""):
    token = token_urlsafe(32)
    now = timezone.now()
    PortalSession.objects.filter(account=account, expires_at__lte=now).delete()
    PortalSession.objects.create(
        account=account, digest=digest(token.encode()), expires_at=now + timedelta(hours=8),
        legacy_password_stamp=stamp,
    )
    return Response({"token": token, "account": account_details(account)}, headers={"Cache-Control": "no-store"})


class PortalAuthentication(BaseAuthentication):
    def authenticate_header(self, request):
        return "Bearer"

    def authenticate(self, request):
        header = get_authorization_header(request).split()
        if not header:
            return None
        if len(header) != 2 or header[0].lower() != b"bearer":
            raise AuthenticationFailed("Sign in to the main admin portal.")
        session = PortalSession.objects.select_related("account", "account__manager").filter(
            digest=digest(header[1]), expires_at__gt=timezone.now(), account__is_active=True,
        ).first()
        if not session or (session.account.manager and not session.account.manager.is_active):
            raise AuthenticationFailed("Your session has ended. Sign in again.")
        if session.legacy_password_stamp:
            user = User.objects.filter(pk=session.account.legacy_admin_id, is_active=True, role=User.Role.ADMIN).first()
            if user is None or not constant_time_compare(session.legacy_password_stamp, password_stamp(user)):
                raise AuthenticationFailed("Your session has ended. Sign in again.")
        return session.account, session


class Login(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def get_authenticate_header(self, request):
        return "Bearer"

    @transaction.atomic
    def post(self, request):
        credentials = serializers.Serializer(data=request.data)
        credentials.fields["username"] = serializers.CharField(max_length=150)
        credentials.fields["password"] = serializers.CharField(max_length=1024, trim_whitespace=False)
        credentials.fields["role"] = serializers.ChoiceField(choices=Account.Role.choices, required=False)
        credentials.is_valid(raise_exception=True)
        data = credentials.validated_data
        username = data["username"]
        expected_role = data.get("role")
        if expected_role == Account.Role.ADMIN:
            legacy = User.objects.select_for_update().filter(username=username, role=User.Role.ADMIN).first()
            if legacy is not None:
                if not legacy.check_password(data["password"]) or not legacy.is_active:
                    raise AuthenticationFailed("Invalid username or password.")
                return legacy_admin_session(legacy)
        account = Account.objects.select_for_update().filter(username=username.lower()).first()
        valid = check_password(data["password"], account.password if account else DUMMY_PASSWORD)
        if (
            not account or not valid or not account.is_active
            or (expected_role and account.role != expected_role)
            or (account.manager and not account.manager.is_active)
        ):
            raise AuthenticationFailed("Invalid username or password.")
        return start_session(account)


def legacy_admin_session(user):
    account = Account.objects.filter(legacy_admin_id=user.pk).first()
    name = (user.get_full_name() or user.username)[:150]
    if account is None:
        username = user.username.lower()
        while Account.objects.filter(username=username).exists():
            username = f"legacy-admin-{token_urlsafe(12).lower()}"
        account = Account.objects.create(
            legacy_admin_id=user.pk, role=Account.Role.ADMIN, username=username,
            display_name=name, password=make_password(None),
        )
        account.created_by = account
        account.updated_by = account
        account.save(update_fields=["created_by", "updated_by"])
        AuditEntry.objects.create(
            actor=account, actor_name=name, actor_role=account.role, action="created",
            section="accounts", record_id=account.pk, record_label=user.username,
        )
    if account.display_name != name:
        account.display_name = name
        account.save(update_fields=["display_name", "updated_at"])
    return start_session(account, password_stamp(user))


class SessionView(APIView):
    authentication_classes = [PortalAuthentication]
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(account_details(request.user))

    def delete(self, request):
        request.auth.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class Register(viewsets.ModelViewSet):
    authentication_classes = [PortalAuthentication]
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "post", "patch", "head", "options"]
    filter_backends = [filters.SearchFilter]
    allowed_roles = (Account.Role.PRODUCTION,)

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.user.role not in (Account.Role.ADMIN, *self.allowed_roles):
            raise PermissionDenied("You do not have access to this section.")

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action == "partial_update":
            return queryset.select_for_update(of=("self",))
        return queryset

    def save_record(self, serializer, action):
        actor = self.request.user
        fields = {"updated_by": actor}
        if action == "created":
            fields["created_by"] = actor
        record = serializer.save(**fields)
        AuditEntry.objects.create(
            actor=actor, actor_name=actor.display_name, actor_role=actor.role,
            action=action, section=self.basename, record_id=record.pk,
            record_label=getattr(record, "code", None) or getattr(record, "bale_number", None)
            or getattr(record, "username", None) or record.name,
        )

    def perform_create(self, serializer):
        self.save_record(serializer, "created")

    def perform_update(self, serializer):
        self.save_record(serializer, "updated")

    def atomic_write(self, method, request, *args, **kwargs):
        try:
            with transaction.atomic():
                return method(request, *args, **kwargs)
        except IntegrityError as error:
            raise serializers.ValidationError("A record with the same unique value already exists.") from error

    def create(self, request, *args, **kwargs):
        return self.atomic_write(super().create, request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        return self.atomic_write(super().partial_update, request, *args, **kwargs)


class Accounts(Register):
    queryset = Account.objects.select_related("manager", "created_by", "updated_by").order_by("role", "username")
    serializer_class = AccountSerializer
    allowed_roles = (Account.Role.MARKETING,)
    search_fields = ("username", "display_name", "role")

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.role == Account.Role.MARKETING:
            return queryset.filter(manager=self.request.user, role=Account.Role.MODERATOR)
        if self.action == "list" and self.request.query_params.get("lookup") == "manager":
            return queryset.filter(role=Account.Role.MARKETING, is_active=True)
        return queryset

    def perform_update(self, serializer):
        if serializer.instance.role == Account.Role.ADMIN:
            raise PermissionDenied("Manage the main admin login with the bootstrap command.")
        revoke_sessions = (
            "password" in serializer.validated_data
            or serializer.validated_data.get("is_active") is False
            or ("manager" in serializer.validated_data and
                serializer.validated_data["manager"] != serializer.instance.manager)
        )
        super().perform_update(serializer)
        if revoke_sessions:
            PortalSession.objects.filter(Q(account=serializer.instance) | Q(account__manager=serializer.instance)).delete()


class Employees(Register):
    queryset = Employee.objects.select_related("created_by", "updated_by")
    serializer_class = EmployeeSerializer
    search_fields = ("name", "job_title", "phone")

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action == "list" and self.request.query_params.get("lookup") == "cutting_master":
            return queryset.filter(is_cutting_master=True, is_active=True)
        return queryset


class Operators(Register):
    queryset = SewingOperator.objects.select_related("created_by", "updated_by")
    serializer_class = SewingOperatorSerializer
    search_fields = ("name", "phone")

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action == "list" and self.request.query_params.get("lookup") == "sewing_operator":
            return queryset.filter(is_active=True)
        return queryset


class Products(Register):
    queryset = Product.objects.select_related("created_by", "updated_by")
    serializer_class = ProductSerializer
    search_fields = ("code", "name")


class Fabric(Register):
    queryset = FabricPurchase.objects.select_related("created_by", "updated_by")
    serializer_class = FabricPurchaseSerializer
    search_fields = ("bale_number", "supplier", "fabric")

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action == "partial_update":
            return queryset
        allocated = Coalesce(
            Sum("productionlot__fabric_used"), Value(0), output_field=DecimalField(max_digits=12, decimal_places=2),
        )
        return queryset.annotate(allocated=allocated, available=F("quantity") - allocated).order_by("-id")

    def get_object(self):
        record = super().get_object()
        if self.action == "partial_update":
            record.allocated = ProductionLot.objects.filter(fabric_purchase=record).aggregate(
                total=Sum("fabric_used"),
            )["total"] or 0
            record.available = record.quantity - record.allocated
        return record

    def perform_update(self, serializer):
        super().perform_update(serializer)
        serializer.instance.available = serializer.instance.quantity - serializer.instance.allocated

    def perform_create(self, serializer):
        super().perform_create(serializer)
        serializer.instance.allocated = 0
        serializer.instance.available = serializer.instance.quantity


class Lots(Register):
    queryset = ProductionLot.objects.select_related(
        "created_by", "updated_by", "product", "fabric_purchase", "cutting_master", "sewing_operator",
    )
    serializer_class = ProductionLotSerializer
    search_fields = ("code", "product__code", "product__name", "fabric_purchase__bale_number")


class Audit(Register):
    queryset = AuditEntry.objects.all()
    serializer_class = AuditSerializer
    http_method_names = ["get", "head", "options"]
    allowed_roles = (Account.Role.PRODUCTION, Account.Role.MARKETING)
    search_fields = ("actor_name", "record_label", "section")

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.role != Account.Role.ADMIN:
            return queryset.filter(actor=self.request.user)
        return queryset


class ProductionSummary(SessionView):
    http_method_names = ["get", "head", "options"]

    def get(self, request):
        if request.user.role not in (Account.Role.ADMIN, Account.Role.PRODUCTION):
            raise PermissionDenied("You do not have access to production.")
        purchases = FabricPurchase.objects.only("quantity", "rate", "gst_percent").order_by().iterator()
        totals = ProductionLot.objects.aggregate(
            cut=Sum("cut_pieces", default=0),
            sewn=Sum("sewn_pieces", default=0),
            sewing_cost=Sum(F("sewing_rate") * F("sewn_pieces"), default=0),
        )
        return Response({
            "fabric_spend": str(sum((purchase.total_cost for purchase in purchases), Decimal("0.00"))),
            "cut_pieces": totals["cut"],
            "sewn_pieces": totals["sewn"],
            "sewing_cost": str(totals["sewing_cost"]),
        })
