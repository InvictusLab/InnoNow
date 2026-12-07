import { useMemo } from "react"
import { useLanguage } from "@/i18n/LanguageProvider"
import { APP_NAME } from "@/lib/brand"

export function Footer() {
  const { locale } = useLanguage()
  const currentYear = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, { year: "numeric" }).format(new Date()),
    [locale],
  )

  return (
    <footer className="border-t py-4 px-6 flex flex-col items-center sm:flex-row">
      <p className="text-muted-foreground text-sm">
        {APP_NAME} - {currentYear}
      </p>
    </footer>
  )
}
