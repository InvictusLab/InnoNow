import logging
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import emails
import jwt
from jinja2 import Environment, FileSystemLoader, select_autoescape
from jwt.exceptions import InvalidTokenError

from app.core import security
from app.core.config import settings
from app.core.i18n import DEFAULT_LOCALE, available_locales, translate

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@dataclass
class EmailData:
    html_content: str
    subject: str


email_templates = Environment(
    loader=FileSystemLoader(Path(__file__).parent / "email-templates"),
    autoescape=select_autoescape(),
)


def render_email_template(*, template_name: str, context: dict[str, Any]) -> str:
    return email_templates.get_template(template_name).render(context)


def resolve_email_locale(recipient_locale: str | None, request_locale: str) -> str:
    if recipient_locale is not None and recipient_locale in available_locales():
        return recipient_locale
    return request_locale


def send_email(
    *,
    email_to: str,
    subject: str = "",
    html_content: str = "",
) -> None:
    assert settings.emails_enabled, "no provided configuration for email variables"
    assert settings.EMAILS_FROM_EMAIL  # For type checker
    message = emails.message.Message(
        subject=subject,
        html=html_content,
        mail_from=(settings.EMAILS_FROM_NAME, settings.EMAILS_FROM_EMAIL),
    )
    smtp_options = {"host": settings.SMTP_HOST, "port": settings.SMTP_PORT}
    if settings.SMTP_TLS:
        smtp_options["tls"] = True
    elif settings.SMTP_SSL:
        smtp_options["ssl"] = True
    if settings.SMTP_USER:
        smtp_options["user"] = settings.SMTP_USER
    if settings.SMTP_PASSWORD:
        smtp_options["password"] = settings.SMTP_PASSWORD
    response = message.send(to=email_to, smtp=smtp_options)
    logger.info(f"send email result: {response}")


def _render_localized_email(
    *,
    template_name: str,
    locale: str,
    subject_id: str,
    message_ids: dict[str, str],
    values: dict[str, str | int],
    context: dict[str, str],
) -> EmailData:
    variables = {
        "project": settings.PROJECT_NAME,
        "year": str(datetime.now(UTC).year),
        **values,
    }
    subject = translate(locale, subject_id, **variables)
    copy = {
        field: translate(locale, message_id, **variables)
        for field, message_id in ({"footer": "email-footer"} | message_ids).items()
    }
    html_content = render_email_template(
        template_name=template_name,
        context={
            "locale": locale,
            "project_name": settings.PROJECT_NAME,
            "copy": copy,
            **context,
        },
    )
    return EmailData(html_content=html_content, subject=subject)


def generate_test_email(email_to: str, *, locale: str = DEFAULT_LOCALE) -> EmailData:
    return _render_localized_email(
        template_name="test_email.html",
        locale=locale,
        subject_id="email-test-subject",
        message_ids={
            "title": "email-test-subject",
            "preview": "email-test-preview",
            "heading": "email-test-heading",
            "greeting": "email-greeting",
            "body": "email-test-body",
            "recipient": "email-test-recipient",
            "ignore": "email-test-ignore",
        },
        values={},
        context={"email": email_to},
    )


def generate_reset_password_email(
    email_to: str,
    email: str,
    token: str,
    *,
    locale: str = DEFAULT_LOCALE,
) -> EmailData:
    return _render_localized_email(
        template_name="reset_password.html",
        locale=locale,
        subject_id="email-reset-subject",
        message_ids={
            "title": "email-reset-title",
            "preview": "email-reset-preview",
            "heading": "email-reset-heading",
            "greeting": "email-reset-greeting",
            "body": "email-reset-body",
            "action": "email-reset-action",
            "copy_link": "email-copy-link",
            "expiry": "email-reset-expiry",
            "ignore": "email-reset-ignore",
        },
        values={
            "email": email,
            "username": email,
            "hours": settings.EMAIL_RESET_TOKEN_EXPIRE_HOURS,
        },
        context={
            "link": f"{settings.FRONTEND_HOST}/reset-password?token={token}",
            "email": email_to,
        },
    )


def generate_new_account_email(
    email_to: str,
    username: str,
    password: str,
    *,
    locale: str = DEFAULT_LOCALE,
) -> EmailData:
    return _render_localized_email(
        template_name="new_account.html",
        locale=locale,
        subject_id="email-new-account-subject",
        message_ids={
            "title": "email-new-account-title",
            "preview": "email-new-account-preview",
            "heading": "email-new-account-heading",
            "greeting": "email-greeting",
            "body": "email-new-account-body",
            "username": "email-new-account-username",
            "password": "email-new-account-password",
            "dashboard": "email-new-account-dashboard",
            "action": "email-new-account-action",
            "copy_link": "email-copy-link",
            "change": "email-new-account-change",
        },
        values={"email": username},
        context={
            "username": username,
            "password": password,
            "email": email_to,
            "link": settings.FRONTEND_HOST,
        },
    )


def generate_password_reset_token(email: str) -> str:
    delta = timedelta(hours=settings.EMAIL_RESET_TOKEN_EXPIRE_HOURS)
    now = datetime.now(UTC)
    expires = now + delta
    exp = expires.timestamp()
    encoded_jwt = jwt.encode(
        {"exp": exp, "nbf": now, "sub": email},
        settings.SECRET_KEY,
        algorithm=security.ALGORITHM,
    )
    return encoded_jwt


def verify_password_reset_token(token: str) -> str | None:
    try:
        decoded_token = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[security.ALGORITHM]
        )
        return str(decoded_token["sub"])
    except InvalidTokenError:
        return None
