import { FluentBundle, FluentResource } from "@fluent/bundle"
import { ReactLocalization } from "@fluent/react"

const DEFAULT_LOCALE = "en"
export const LANGUAGE_STORAGE_KEY = "innonow-language"

const sources = import.meta.glob<string>("../../../backend/app/locales/*.ftl", {
  eager: true,
  import: "default",
  query: "?raw",
})

const bundles = new Map(
  Object.entries(sources)
    .sort(([left], [right]) => (left < right ? -1 : 1))
    .map(([path, source]) => {
      const locale = path.slice(path.lastIndexOf("/") + 1, -4)
      const bundle = new FluentBundle(locale, { useIsolating: false })
      bundle.addResource(new FluentResource(source))
      return [locale, bundle]
    }),
)

export const availableLocales = Array.from(bundles, ([id, bundle]) => {
  const name = bundle.getMessage("locale-name")?.value
  return { id, label: name ? bundle.formatPattern(name) : id }
})

export function supportedLocale(locale: string | null | undefined) {
  return locale && bundles.has(locale) ? locale : undefined
}

function matchLocale(candidate: string) {
  try {
    const requested = new Intl.Locale(candidate)
    const exact = supportedLocale(requested.toString())
    if (exact) return exact

    const maximal = requested.maximize()
    const matches = Array.from(bundles.keys(), (id) => {
      const locale = new Intl.Locale(id)
      return { id, locale, maximal: locale.maximize() }
    }).filter(
      (item) =>
        item.maximal.language === maximal.language &&
        item.maximal.script === maximal.script,
    )
    matches.sort(
      (left, right) =>
        Number(right.maximal.region === maximal.region) -
          Number(left.maximal.region === maximal.region) ||
        Number(Boolean(left.locale.region)) -
          Number(Boolean(right.locale.region)) ||
        Number(Boolean(left.locale.script)) -
          Number(Boolean(right.locale.script)),
    )
    return matches[0]?.id
  } catch {
    return undefined
  }
}

export function browserLocale() {
  let saved: string | undefined
  try {
    saved = supportedLocale(localStorage.getItem(LANGUAGE_STORAGE_KEY))
  } catch {
    // A browser can make storage unavailable while still allowing language changes.
  }
  return (
    saved ??
    navigator.languages
      .map(matchLocale)
      .find((locale) => locale !== undefined) ??
    DEFAULT_LOCALE
  )
}

export function persistLocale(locale: string) {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, locale)
  } catch {
    // The provider retains the language in memory for this session.
  }
}

let requestLanguage = browserLocale()

export function getRequestLanguage() {
  return requestLanguage
}

export function setRequestLanguage(locale: string) {
  requestLanguage = locale
}

export function localizationFor(locale: string) {
  const chain = [...new Set([locale, DEFAULT_LOCALE])]
  return new ReactLocalization(
    chain.flatMap((id) => {
      const bundle = bundles.get(id)
      return bundle ? [bundle] : []
    }),
  )
}
