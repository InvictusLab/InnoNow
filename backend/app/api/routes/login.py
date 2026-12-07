import logging
from datetime import timedelta
from email.header import Header
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from fastapi.responses import HTMLResponse
from fastapi.security import OAuth2PasswordRequestForm

from app import crud
from app.api.deps import CurrentUser, SessionDep, get_current_active_superuser
from app.api.i18n import LocalizedHTTPException, RequestLocale, set_language_headers
from app.core import security
from app.core.config import settings
from app.core.i18n import translate
from app.models import Message, NewPassword, Token, UserPublic, UserUpdate
from app.utils import (
    generate_password_reset_token,
    generate_reset_password_email,
    resolve_email_locale,
    send_email,
    verify_password_reset_token,
)

router = APIRouter(tags=["login"])
logger = logging.getLogger(__name__)


@router.post("/login/access-token")
def login_access_token(
    session: SessionDep, form_data: Annotated[OAuth2PasswordRequestForm, Depends()]
) -> Token:
    """
    OAuth2 compatible token login, get an access token for future requests
    """
    user = crud.authenticate(
        session=session, email=form_data.username, password=form_data.password
    )
    if not user:
        raise LocalizedHTTPException(status_code=400, message_id="api-login-invalid")
    elif not user.is_active:
        raise LocalizedHTTPException(status_code=400, message_id="api-user-inactive")
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    return Token(
        access_token=security.create_access_token(
            user.id, expires_delta=access_token_expires
        )
    )


@router.post("/login/test-token", response_model=UserPublic)
def test_token(current_user: CurrentUser) -> Any:
    """
    Test access token
    """
    return current_user


@router.post("/password-recovery/{email}")
def recover_password(email: str, session: SessionDep, locale: RequestLocale) -> Message:
    """
    Password Recovery
    """
    user = crud.get_user_by_email(session=session, email=email)

    if user and settings.emails_enabled:
        try:
            password_reset_token = generate_password_reset_token(email=email)
            email_data = generate_reset_password_email(
                email_to=user.email,
                email=email,
                token=password_reset_token,
                locale=resolve_email_locale(user.locale, locale),
            )
            send_email(
                email_to=user.email,
                subject=email_data.subject,
                html_content=email_data.html_content,
            )
        except Exception:
            # Delivery errors must keep the same public response as unknown accounts.
            logger.exception("Could not send password recovery email")
    return Message(message=translate(locale, "api-recovery-sent"))


@router.post("/reset-password/")
def reset_password(
    session: SessionDep, body: NewPassword, locale: RequestLocale
) -> Message:
    """
    Reset password
    """
    email = verify_password_reset_token(token=body.token)
    if not email:
        raise LocalizedHTTPException(status_code=400, message_id="api-invalid-token")
    user = crud.get_user_by_email(session=session, email=email)
    if not user:
        # Don't reveal that the user doesn't exist - use same error as invalid token
        raise LocalizedHTTPException(status_code=400, message_id="api-invalid-token")
    elif not user.is_active:
        raise LocalizedHTTPException(status_code=400, message_id="api-user-inactive")
    user_in_update = UserUpdate(password=body.new_password)
    crud.update_user(
        session=session,
        db_user=user,
        user_in=user_in_update,
    )
    return Message(message=translate(locale, "api-password-updated"))


@router.post(
    "/password-recovery-html-content/{email}",
    dependencies=[Depends(get_current_active_superuser)],
    response_class=HTMLResponse,
)
def recover_password_html_content(
    email: str, session: SessionDep, locale: RequestLocale
) -> HTMLResponse:
    """
    HTML Content for Password Recovery
    """
    user = crud.get_user_by_email(session=session, email=email)

    if not user:
        raise LocalizedHTTPException(
            status_code=404,
            message_id="api-recovery-user-missing",
        )
    password_reset_token = generate_password_reset_token(email=email)
    email_locale = resolve_email_locale(user.locale, locale)
    email_data = generate_reset_password_email(
        email_to=user.email,
        email=email,
        token=password_reset_token,
        locale=email_locale,
    )

    subject = (
        email_data.subject
        if email_data.subject.isascii()
        else Header(email_data.subject, "utf-8").encode(maxlinelen=0)
    )
    response = HTMLResponse(
        content=email_data.html_content, headers={"Subject": subject}
    )
    set_language_headers(response, email_locale)
    return response
