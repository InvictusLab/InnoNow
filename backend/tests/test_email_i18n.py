from app.utils import (
    generate_new_account_email,
    generate_reset_password_email,
    generate_test_email,
    resolve_email_locale,
)


def test_recipient_language_wins() -> None:
    assert resolve_email_locale("zh-Hans", "en") == "zh-Hans"
    assert resolve_email_locale(None, "zh-Hans") == "zh-Hans"
    assert resolve_email_locale("removed", "en") == "en"


def test_password_recovery_email() -> None:
    data = generate_reset_password_email(
        "test@example.com", "<name>", "token", locale="zh-Hans"
    )
    assert "密码重置" in data.subject
    assert 'lang="zh-Hans"' in data.html_content
    assert "重置密码" in data.html_content
    assert "&lt;name&gt;" in data.html_content
    assert "?token=token" in data.html_content


def test_welcome_email() -> None:
    data = generate_new_account_email(
        "test@example.com", "test@example.com", "safe&test", locale="zh-Hans"
    )
    assert "新账号" in data.subject
    assert "前往控制台" in data.html_content
    assert "safe&amp;test" in data.html_content


def test_delivery_email() -> None:
    data = generate_test_email("test@example.com", locale="zh-Hans")
    assert "测试邮件" in data.subject
    assert "邮件发送配置正常" in data.html_content
