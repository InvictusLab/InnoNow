import pytest
from fastapi.testclient import TestClient

from app.api.i18n import negotiate_locale
from app.core.config import settings
from tests.utils.user import user_authentication_headers
from tests.utils.utils import random_email


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        ("zh-TW, en;q=0.8, zh-CN;q=0", "en"),
        ("en;q=0.4, zh-CN;q=0.9", "zh-Hans"),
        ("zh-CN;q=0, zh;q=0.7", "en"),
        ("zh-CN;q=0, zh-SG;q=1, en;q=0.1", "zh-Hans"),
        ("en;q=0, *;q=0.8", "zh-Hans"),
        ("*", "en"),
        (None, "en"),
    ],
)
def test_negotiate_locale(header: str | None, expected: str) -> None:
    assert negotiate_locale(header) == expected


def test_login_error_keeps_wire_contract(client: TestClient) -> None:
    path = f"{settings.API_V1_STR}/login/access-token"
    data = {"username": "missing@example.com", "password": "wrong-password"}
    for locale, message in (
        ("zh-Hans", "邮箱或密码错误"),
        ("en", "Incorrect email or password"),
    ):
        response = client.post(path, data=data, headers={"Accept-Language": locale})
        assert response.status_code == 400
        assert response.json() == {"detail": message}
        assert response.headers["content-language"] == locale
        assert "Accept-Language" in response.headers["vary"]


def test_localized_request_validation(client: TestClient) -> None:
    path = f"{settings.API_V1_STR}/login/access-token"
    response = client.post(path, headers={"Accept-Language": "zh-Hans"})
    assert response.status_code == 422
    error = response.json()["detail"][0]
    assert error["loc"] == ["body", "username"]
    assert error["type"] == "missing"
    assert error["msg"] == "此字段为必填项"


def test_locale_preferences_round_trip(client: TestClient) -> None:
    email = random_email()
    root = settings.API_V1_STR
    password = "test-password"
    response = client.post(
        f"{root}/users/signup",
        json={"email": email, "password": password},
        headers={"Accept-Language": "zh-Hans"},
    )
    assert response.status_code == 200
    assert response.json()["locale"] == "zh-Hans"
    headers = {
        **user_authentication_headers(client=client, email=email, password=password),
        "Accept-Language": "zh-Hans",
    }
    response = client.patch(
        f"{root}/users/me", json={"locale": "invalid"}, headers=headers
    )
    assert response.status_code == 422
    assert response.json()["detail"][0]["msg"] == "不支持此语言"
    response = client.patch(
        f"{root}/users/me", json={"full_name": "Example"}, headers=headers
    )
    assert response.json()["locale"] == "zh-Hans"
    response = client.patch(f"{root}/users/me", json={"locale": "en"}, headers=headers)
    assert response.json()["locale"] == "en"


def test_recovery_response_is_independent_of_mail_failure(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.api.routes import login

    def fail_to_send(**_message: str) -> None:
        raise OSError("SMTP unavailable")

    address = random_email()
    root = settings.API_V1_STR
    headers = {"Accept-Language": "zh-Hans"}
    created = client.post(
        f"{root}/users/signup", json={"email": address, "password": "test-password"}
    )
    assert created.status_code == 200
    monkeypatch.setattr(settings, "SMTP_HOST", "test")
    monkeypatch.setattr(settings, "EMAILS_FROM_EMAIL", "test@example.com")
    monkeypatch.setattr(login, "send_email", fail_to_send)
    known = client.post(f"{root}/password-recovery/{address}", headers=headers)
    unknown = client.post(f"{root}/password-recovery/{random_email()}", headers=headers)
    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()


def test_recipient_email_locale_and_recovery_privacy(
    client: TestClient,
    superuser_token_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from email.header import decode_header, make_header

    from app.api.routes import login, users, utils

    messages: list[dict[str, str]] = []

    def capture_email(**message: str) -> None:
        messages.append(message)

    for module in (login, users, utils):
        monkeypatch.setattr(module, "send_email", capture_email)
    monkeypatch.setattr(settings, "SMTP_HOST", "test")
    monkeypatch.setattr(settings, "EMAILS_FROM_EMAIL", "test@example.com")
    root = settings.API_V1_STR
    address = random_email()
    unknown = random_email()
    headers = {**superuser_token_headers, "Accept-Language": "en"}

    created = client.post(
        f"{root}/users/",
        json={"email": address, "password": "test-password", "locale": "zh-Hans"},
        headers=headers,
    )
    assert created.status_code == 200
    assert created.json()["locale"] == "zh-Hans"
    assert "新账号" in messages[-1]["subject"]

    recovered = client.post(f"{root}/password-recovery/{address}", headers=headers)
    assert recovered.status_code == 200
    assert "密码重置" in messages[-1]["subject"]
    assert 'lang="zh-Hans"' in messages[-1]["html_content"]
    unknown_response = client.post(
        f"{root}/password-recovery/{unknown}", headers=headers
    )
    assert unknown_response.json() == recovered.json()
    assert len(messages) == 2

    preview = client.post(
        f"{root}/password-recovery-html-content/{address}", headers=headers
    )
    assert preview.status_code == 200
    assert "密码重置" in str(make_header(decode_header(preview.headers["subject"])))
    assert preview.headers["Content-Language"] == "zh-Hans"

    for recipient, expected_language in ((address, "zh-Hans"), (unknown, "en")):
        response = client.post(
            f"{root}/utils/test-email/", params={"email_to": recipient}, headers=headers
        )
        assert response.status_code == 201
        assert response.json()["message"] == "Test email sent"
        assert f'lang="{expected_language}"' in messages[-1]["html_content"]
