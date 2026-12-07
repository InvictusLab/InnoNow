from pathlib import Path

import pytest

from app.core.i18n import available_locales, match_locale, translate, validate_catalogs


@pytest.mark.parametrize(
    ("candidate", "expected"),
    [
        ("zh-CN", "zh-Hans"),
        ("zh-SG", "zh-Hans"),
        ("en-US", "en"),
        ("zh-TW", None),
        ("zh-Hant", None),
        ("zh-x-example", "zh-Hans"),
    ],
)
def test_match_locale(candidate: str, expected: str | None) -> None:
    assert match_locale(candidate) == expected


def test_catalogs_are_complete() -> None:
    validate_catalogs()
    assert translate("zh-Hans", "locale-name") == "简体中文"
    assert translate("unavailable", "locale-name") == "English"


def test_catalog_validation_reports_bad_variables(tmp_path: Path) -> None:
    (tmp_path / "en.ftl").write_text("locale-name = English\nhello = Hi { $name }\n")
    (tmp_path / "fr.ftl").write_text(
        "locale-name = Français\nhello = Bonjour { $wrong }\n"
    )
    with pytest.raises(ValueError, match="hello"):
        validate_catalogs(tmp_path)


def test_new_language_with_fallback(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.core import i18n

    (tmp_path / "en.ftl").write_text(
        "locale-name = English\nmissing = English fallback\n", encoding="utf-8"
    )
    (tmp_path / "fr.ftl").write_text(
        "locale-name = Français\ncount = { $n ->\n    [one] Un\n   *[other] Plusieurs\n    }\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(i18n, "LOCALE_DIR", tmp_path)
    assert available_locales() == ("en", "fr")
    assert translate("fr", "count", n=1) == "Un"
    assert translate("fr", "missing") == "English fallback"


def test_extended_language_tag_formats_messages(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.core import i18n

    (tmp_path / "en.ftl").write_text("locale-name = English\n", encoding="utf-8")
    (tmp_path / "fr-FR-x-example.ftl").write_text(
        "locale-name = Français\n", encoding="utf-8"
    )
    monkeypatch.setattr(i18n, "LOCALE_DIR", tmp_path)
    validate_catalogs()
    assert match_locale("fr-FR-x-example") == "fr-FR-x-example"
    assert translate("fr-FR-x-example", "locale-name") == "Français"
