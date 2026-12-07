import re
from typing import Annotated

from fastapi import Depends, HTTPException, Request, Response
from fastapi.exception_handlers import (
    http_exception_handler,
    request_validation_exception_handler,
)
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.i18n import DEFAULT_LOCALE, available_locales, match_locale, translate

LANGUAGE_WEIGHT = re.compile(r"q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)", re.IGNORECASE)

HTTP_MESSAGE_IDS = {
    "Not Found": "api-not-found",
    "Method Not Allowed": "api-method-not-allowed",
    "There was an error parsing the body": "api-body-parse-error",
}

VALIDATION_MESSAGE_IDS = {
    "unsupported_locale": "api-locale-unsupported",
    "missing": "api-validation-required",
    "json_invalid": "api-validation-json",
    "string_too_short": "api-validation-min-length",
    "string_too_long": "api-validation-max-length",
    "int_parsing": "api-validation-integer",
    "bool_parsing": "api-validation-boolean",
    "uuid_parsing": "api-validation-uuid",
    "value_error": "api-validation-value",
    "string_type": "api-validation-string",
}


class LocalizedHTTPException(HTTPException):
    def __init__(
        self,
        status_code: int,
        message_id: str,
        *,
        headers: dict[str, str] | None = None,
    ) -> None:
        self.message_id = message_id
        super().__init__(
            status_code, detail=translate(DEFAULT_LOCALE, message_id), headers=headers
        )


def negotiate_locale(accept_language: str | None) -> str:
    preferences: list[tuple[float, str, str]] = []
    for entry in (accept_language or "").split(","):
        tag, separator, weight_parameter = entry.strip().partition(";")
        tag = tag.strip().lower()
        locale = "*" if tag == "*" else match_locale(tag)
        if locale is None:
            continue
        match = (
            LANGUAGE_WEIGHT.fullmatch(weight_parameter.strip()) if separator else None
        )
        if separator and match is None:
            continue
        preferences.append((float(match[1]) if match else 1.0, tag, locale))

    rejected = [(tag, locale) for weight, tag, locale in preferences if weight == 0]
    mentioned = {locale for _, _, locale in preferences}
    for weight, tag, locale in sorted(preferences, key=lambda item: -item[0]):
        if not weight:
            continue
        if locale == "*":
            for candidate in dict.fromkeys((DEFAULT_LOCALE, *available_locales())):
                if candidate not in mentioned:
                    return candidate
        elif not any(
            rejected_locale == locale
            and (excluded in {tag, locale.lower()} or excluded.startswith(f"{tag}-"))
            for excluded, rejected_locale in rejected
        ):
            return locale
    return DEFAULT_LOCALE


def request_locale(request: Request) -> str:
    return negotiate_locale(",".join(request.headers.getlist("accept-language")))


def set_language_headers(response: Response, locale: str) -> None:
    response.headers["Content-Language"] = locale
    vary = response.headers.get("Vary", "")
    if "accept-language" not in {field.strip().lower() for field in vary.split(",")}:
        response.headers["Vary"] = (
            f"{vary}, Accept-Language" if vary else "Accept-Language"
        )


def localized_request(request: Request, response: Response) -> str:
    locale = request_locale(request)
    set_language_headers(response, locale)
    return locale


RequestLocale = Annotated[str, Depends(localized_request)]


async def localized_http_error(request: Request, exc: Exception) -> Response:
    assert isinstance(exc, StarletteHTTPException)
    message_id: str | None
    if isinstance(exc, LocalizedHTTPException):
        message_id = exc.message_id
    elif isinstance(exc.detail, str):
        message_id = HTTP_MESSAGE_IDS.get(exc.detail)
    else:
        message_id = None

    if message_id is None:
        return await http_exception_handler(request, exc)

    locale = request_locale(request)
    localized = HTTPException(
        exc.status_code, translate(locale, message_id), exc.headers
    )
    response = await http_exception_handler(request, localized)
    set_language_headers(response, locale)
    return response


async def localized_validation_error(request: Request, exc: Exception) -> Response:
    assert isinstance(exc, RequestValidationError)
    locale = request_locale(request)
    if locale != DEFAULT_LOCALE:
        errors = []
        for error in exc.errors():
            message_id = VALIDATION_MESSAGE_IDS.get(
                error["type"], "api-validation-value"
            )
            variables = {
                key: value
                for key, value in error.get("ctx", {}).items()
                if isinstance(value, (str, int, float))
            }
            errors.append({**error, "msg": translate(locale, message_id, **variables)})
        exc = RequestValidationError(errors, body=exc.body)
    response = await request_validation_exception_handler(request, exc)
    set_language_headers(response, locale)
    return response
