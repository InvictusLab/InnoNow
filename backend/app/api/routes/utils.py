from fastapi import APIRouter, Depends
from pydantic.networks import EmailStr

from app import crud
from app.api.deps import SessionDep, get_current_active_superuser
from app.api.i18n import RequestLocale
from app.core.i18n import translate
from app.models import Message
from app.utils import generate_test_email, resolve_email_locale, send_email

router = APIRouter(prefix="/utils", tags=["utils"])


@router.post(
    "/test-email/",
    dependencies=[Depends(get_current_active_superuser)],
    status_code=201,
)
def test_email(
    email_to: EmailStr, locale: RequestLocale, session: SessionDep
) -> Message:
    """
    Test emails.
    """
    recipient = crud.get_user_by_email(session=session, email=email_to)
    email_data = generate_test_email(
        email_to=email_to,
        locale=resolve_email_locale(recipient.locale if recipient else None, locale),
    )
    send_email(
        email_to=email_to,
        subject=email_data.subject,
        html_content=email_data.html_content,
    )
    return Message(message=translate(locale, "api-test-email-sent"))


@router.get("/health-check/")
async def health_check() -> bool:
    return True
