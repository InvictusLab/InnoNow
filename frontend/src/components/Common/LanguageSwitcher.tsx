import { useLocalization } from "@fluent/react"
import { Globe } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useLanguage } from "@/i18n/LanguageProvider"
import { availableLocales } from "@/i18n/resources"

export function LanguageSwitcher() {
  const { l10n } = useLocalization()
  const { locale, isSaving, setLocale } = useLanguage()
  const active = availableLocales.find(({ id }) => id === locale)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={l10n.getString("ui-language")}
          disabled={isSaving}
        >
          <Globe aria-hidden="true" />
          <span lang={locale}>{active?.label}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={locale} onValueChange={setLocale}>
          {availableLocales.map(({ id, label }) => (
            <DropdownMenuRadioItem value={id} key={id} lang={id}>
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
