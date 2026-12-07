import { Localized, useLocalization } from "@fluent/react"
import { createFileRoute } from "@tanstack/react-router"
import useAuth from "@/hooks/useAuth"

export const Route = createFileRoute("/admin/")({
  component: Dashboard,
  staticData: { titleId: "ui-dashboard" },
})

function Dashboard() {
  const { l10n } = useLocalization()
  const { user: currentUser } = useAuth()

  return (
    <div>
      <div>
        <h1 className="text-2xl truncate max-w-sm">
          {l10n.getString("ui-dashboard-greeting", {
            name: currentUser?.full_name || currentUser?.email || "",
          })}
        </h1>
        <p className="text-muted-foreground">
          <Localized id="ui-dashboard-welcome" />
        </p>
      </div>
    </div>
  )
}
