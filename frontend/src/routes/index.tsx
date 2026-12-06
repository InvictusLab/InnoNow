import { createFileRoute, Link } from "@tanstack/react-router"
import { Logo } from "@/components/Common/Logo"
import { Button } from "@/components/ui/button"
import { isLoggedIn } from "@/hooks/useAuth"
import { pageTitle } from "@/lib/brand"

export const Route = createFileRoute("/")({
  component: Home,
  head: () => ({
    meta: [
      {
        title: pageTitle("Home"),
      },
    ],
  }),
})

function Home() {
  const signedIn = isLoggedIn()

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 p-6">
      <Logo className="h-16" />
      <Link to={signedIn ? "/admin" : "/login"}>
        <Button>{signedIn ? "Go to Admin" : "Log In"}</Button>
      </Link>
    </div>
  )
}
