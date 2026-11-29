"""Gmail API transport over HTTPS, including on hosts that block SMTP."""
import base64
import json
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.core.mail.backends.base import BaseEmailBackend


GMAIL_REQUIRED_SETTINGS = ("GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN")


def missing_gmail_settings():
    return [key for key in GMAIL_REQUIRED_SETTINGS if not getattr(settings, key).strip()]


class GmailDeliveryError(RuntimeError):
    """An operator-facing error that contains no credentials or message content."""


def gmail_request(request, stage, response_key):
    try:
        with urlopen(request, timeout=settings.EMAIL_TIMEOUT) as response:
            result = json.load(response)[response_key]
    except HTTPError as error:
        with error:
            status = error.code
        hint = ""
        if stage == "OAuth refresh" and status in (400, 401):
            hint = " Check the OAuth client and reauthorize the Gmail sender for a fresh refresh token."
        elif stage == "message send" and status == 403:
            hint = " Check that Gmail API is enabled and the sender granted gmail.send."
        raise GmailDeliveryError(f"Gmail {stage} returned HTTP {status}.{hint}") from None
    except (URLError, TimeoutError, OSError):
        raise GmailDeliveryError(f"Gmail {stage} could not reach Google over HTTPS.") from None
    except (ValueError, KeyError, TypeError):
        raise GmailDeliveryError(f"Gmail {stage} returned an invalid response.") from None
    if not isinstance(result, str) or not result:
        raise GmailDeliveryError(f"Gmail {stage} returned an invalid response.")
    return result


class GmailApiEmailBackend(BaseEmailBackend):
    def send_messages(self, email_messages):
        messages = list(email_messages or [])
        if not messages:
            return 0
        try:
            token = self.access_token()
        except (ImproperlyConfigured, GmailDeliveryError):
            if self.fail_silently:
                return 0
            raise
        sent = 0
        for message in messages:
            request = Request("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", data=json.dumps({
                "raw": base64.urlsafe_b64encode(message.message().as_bytes()).decode(),
            }).encode(), headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"}, method="POST")
            try:
                gmail_request(request, "message send", "id")
                sent += 1
            except Exception:
                if not self.fail_silently:
                    raise
        return sent

    def access_token(self):
        missing = missing_gmail_settings()
        if missing:
            raise ImproperlyConfigured("Missing Gmail settings: " + ", ".join(missing))
        request = Request("https://oauth2.googleapis.com/token", data=urlencode({
            "client_id": settings.GMAIL_CLIENT_ID.strip(),
            "client_secret": settings.GMAIL_CLIENT_SECRET.strip(),
            "refresh_token": settings.GMAIL_REFRESH_TOKEN.strip(),
            "grant_type": "refresh_token",
        }).encode(), headers={"Content-Type": "application/x-www-form-urlencoded"}, method="POST")
        return gmail_request(request, "OAuth refresh", "access_token")
