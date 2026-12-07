import { LocalizationProvider } from "@fluent/react"
import { useQueryClient } from "@tanstack/react-query"
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react"
import { toast } from "sonner"
import { UsersService } from "@/client"
import {
  currentUserKey,
  getAccessToken,
  useCurrentUser,
} from "@/hooks/useCurrentUser"
import {
  browserLocale,
  LANGUAGE_STORAGE_KEY,
  localizationFor,
  persistLocale,
  setRequestLanguage,
  supportedLocale,
} from "./resources"

interface LanguageContextValue {
  locale: string
  isSaving: boolean
  setLocale: (locale: string) => Promise<void>
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function useLanguage() {
  const language = useContext(LanguageContext)
  if (!language) throw new Error("useLanguage requires LanguageProvider")
  return language
}

export function LanguageProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient()
  const { token, query } = useCurrentUser()
  const [localLocale, setLocalLocale] = useState(browserLocale)
  const [pending, setPending] = useState<{ token: string; locale: string }>()
  const accountLocale = supportedLocale(query.data?.locale)
  const currentPending = pending?.token === token ? pending : undefined
  const locale = currentPending?.locale ?? accountLocale ?? localLocale
  const l10n = useMemo(() => localizationFor(locale), [locale])
  const isSaving = !!currentPending

  useLayoutEffect(() => {
    setRequestLanguage(locale)
    document.documentElement.lang = locale
    if (accountLocale && !currentPending) {
      persistLocale(accountLocale)
      setLocalLocale(accountLocale)
    }
  }, [locale, accountLocale, currentPending])

  useEffect(() => {
    function updateFromStorage(event: StorageEvent) {
      if (event.key === LANGUAGE_STORAGE_KEY || event.key === null) {
        setLocalLocale(browserLocale())
      }
    }
    window.addEventListener("storage", updateFromStorage)
    return () => window.removeEventListener("storage", updateFromStorage)
  }, [])

  const setLocale = useCallback(
    async (next: string) => {
      if (!supportedLocale(next) || currentPending) return
      if (!token) {
        setLocalLocale(next)
        persistLocale(next)
        return
      }

      setPending({ token, locale: next })
      try {
        const response = await UsersService.updateUserMe({
          body: { locale: next },
          headers: { "Accept-Language": next },
        })
        if (getAccessToken() === token) {
          await queryClient.cancelQueries({ queryKey: currentUserKey(token) })
          if (getAccessToken() === token) {
            queryClient.setQueryData(currentUserKey(token), response.data)
          }
        }
      } catch {
        if (getAccessToken() === token) {
          toast.error(l10n.getString("ui-language-save-failed"))
        }
      } finally {
        setPending((value) => (value?.token === token ? undefined : value))
      }
    },
    [token, queryClient, currentPending, l10n],
  )

  const value = useMemo(
    () => ({ locale, setLocale, isSaving }),
    [locale, setLocale, isSaving],
  )

  return (
    <LocalizationProvider l10n={l10n}>
      <LanguageContext.Provider value={value}>
        {children}
      </LanguageContext.Provider>
    </LocalizationProvider>
  )
}
