from functools import cache
from pathlib import Path

from fluent.runtime import FluentBundle, FluentResource
from fluent.syntax import ast
from fluent.syntax.visitor import Visitor
from langcodes import Language, LanguageTagError, tag_is_valid
from langcodes.data_dicts import LANGUAGE_REPLACEMENTS, LIKELY_SUBTAGS
from langcodes.tag_parser import parse_tag

DEFAULT_LOCALE = "en"
LOCALE_DIR = Path(__file__).resolve().parents[1] / "locales"


@cache
def _locale_files(directory: Path) -> dict[str, Path]:
    return {path.stem: path for path in sorted(directory.glob("*.ftl"))}


def available_locales() -> tuple[str, ...]:
    return tuple(_locale_files(LOCALE_DIR))


def _language_core(tag: str) -> tuple[str, str | None, str | None]:
    parts = dict(parse_tag(tag))
    if "extlang" in parts:
        language = parts["extlang"]
    else:
        language = parts.get("language", "und")
    if language in LANGUAGE_REPLACEMENTS:
        replacement = dict(parse_tag(LANGUAGE_REPLACEMENTS[language]))
        language = replacement["language"]
        parts = replacement | parts
    return language, parts.get("script"), parts.get("territory")


def match_locale(candidate: str) -> str | None:
    for locale in available_locales():
        if candidate.lower() == locale.lower():
            return locale
    try:
        language, script, territory = _language_core(candidate)
    except LanguageTagError:
        return None
    if language == "und":
        return None

    # Only pass static CLDR values or configured locales to langcodes' intern cache.
    base = "-".join(part for part in (language, script, territory) if part)
    likely = next(
        (
            LIKELY_SUBTAGS[tag]
            for tag in (
                base,
                f"{language}-{script}",
                f"{language}-{territory}",
                language,
            )
            if tag in LIKELY_SUBTAGS
        ),
        LIKELY_SUBTAGS["und"],
    )
    inferred = Language.get(likely)
    script = script or inferred.script
    territory = territory or inferred.territory
    matches = []
    for locale in available_locales():
        supported = Language.get(locale)
        supported_max = supported.maximize()
        if (language, script) != (
            supported_max.language,
            supported_max.script,
        ):
            continue
        rank = (
            supported_max.territory != territory,
            supported.territory is not None,
            supported.script is not None,
            locale,
        )
        matches.append(rank)
    return min(matches)[-1] if matches else None


@cache
def _bundle(locale: str, path: Path) -> FluentBundle:
    formatter_locale = "-".join(part for part in _language_core(locale) if part)
    bundle = FluentBundle([formatter_locale], use_isolating=False)
    bundle.add_resource(FluentResource(path.read_text(encoding="utf-8")))
    return bundle


def translate(locale: str, message_id: str, **variables: str | int | float) -> str:
    files = _locale_files(LOCALE_DIR)
    for candidate in dict.fromkeys((locale, DEFAULT_LOCALE)):
        if candidate not in files:
            continue
        bundle = _bundle(candidate, files[candidate])
        if bundle.has_message(message_id):
            value = bundle.get_message(message_id).value
            if value is not None:
                result, errors = bundle.format_pattern(value, variables)
                if not errors:
                    return str(result)
    return message_id


class _Variables(Visitor):
    def __init__(self) -> None:
        self.names: set[str] = set()

    def visit_VariableReference(self, node: ast.VariableReference) -> None:
        self.names.add(node.id.name)


def validate_catalogs(directory: Path | None = None) -> None:
    files = _locale_files(directory or LOCALE_DIR)
    if DEFAULT_LOCALE not in files:
        raise ValueError("Missing en.ftl")

    catalogs: dict[str, dict[str, set[str]]] = {}
    for locale, path in files.items():
        if not tag_is_valid(locale) or Language.get(locale).to_tag() != locale:
            raise ValueError(f"{path.name}: invalid or noncanonical language tag")
        try:
            _bundle(locale, path)
        except ValueError as error:
            raise ValueError(f"{path.name}: unsupported formatting locale") from error
        messages: dict[str, set[str]] = {}
        resource = FluentResource(path.read_text(encoding="utf-8"))
        for entry in resource.body:
            if isinstance(entry, ast.Junk):
                raise ValueError(f"{path.name}: invalid Fluent syntax: {entry.content}")
            if isinstance(entry, (ast.Message, ast.Term)):
                identifier = (
                    "-" if isinstance(entry, ast.Term) else ""
                ) + entry.id.name
                if identifier in messages:
                    raise ValueError(f"{path.name}: duplicate message {identifier}")
                visitor = _Variables()
                visitor.visit(entry)
                messages[identifier] = visitor.names
                if identifier == "locale-name" and (
                    entry.value is None
                    or not any(
                        isinstance(element, ast.TextElement) and element.value.strip()
                        for element in entry.value.elements
                    )
                ):
                    raise ValueError(f"{path.name}: empty locale-name")
        if messages.get("locale-name") != set():
            raise ValueError(f"{path.name}: missing or invalid locale-name")
        catalogs[locale] = messages

    baseline = catalogs[DEFAULT_LOCALE]
    for locale, messages in catalogs.items():
        for identifier, variables in messages.items():
            if baseline.get(identifier) != variables:
                raise ValueError(
                    f"{locale}.ftl: unknown message or different variables: {identifier}"
                )
        if messages.keys() != baseline.keys():
            raise ValueError(
                f"{locale}.ftl: missing messages: {baseline.keys() - messages.keys()}"
            )
