import { Localized } from "@fluent/react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { LanguageSwitcher } from "@/components/Common/LanguageSwitcher"
import { Logo } from "@/components/Common/Logo"
import { Button } from "@/components/ui/button"
import { isLoggedIn } from "@/hooks/useAuth"

export const Route = createFileRoute("/")({
  component: Home,
  staticData: { titleId: "ui-home" },
})

function Home() {
  const signedIn = isLoggedIn()

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 p-6">
      <div className="absolute right-4 top-4">
        <LanguageSwitcher />
      </div>
      <Logo className="h-16" />
      <Link to={signedIn ? "/admin" : "/login"}>
        <Button>
          {signedIn ? (
            <Localized id="ui-go-to-admin" />
          ) : (
            <Localized id="ui-login" />
          )}
        </Button>
      </Link>
    </div>
  )
}
