import { Localized } from "@fluent/react"
import { createFileRoute } from "@tanstack/react-router"
import ChangePassword from "@/components/UserSettings/ChangePassword"
import DeleteAccount from "@/components/UserSettings/DeleteAccount"
import UserInformation from "@/components/UserSettings/UserInformation"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import useAuth from "@/hooks/useAuth"

const tabsConfig = [
  { value: "my-profile", titleId: "ui-profile", component: UserInformation },
  { value: "password", titleId: "ui-password", component: ChangePassword },
  { value: "danger-zone", titleId: "ui-danger-zone", component: DeleteAccount },
]

export const Route = createFileRoute("/admin/settings")({
  component: UserSettings,
  staticData: { titleId: "ui-settings" },
})

function UserSettings() {
  const { user: currentUser } = useAuth()
  const finalTabs = currentUser?.is_superuser
    ? tabsConfig.slice(0, 3)
    : tabsConfig

  if (!currentUser) {
    return null
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          <Localized id="ui-user-settings" />
        </h1>
        <p className="text-muted-foreground">
          <Localized id="ui-user-settings-description" />
        </p>
      </div>

      <Tabs defaultValue="my-profile">
        <TabsList>
          {finalTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              <Localized id={tab.titleId} />
            </TabsTrigger>
          ))}
        </TabsList>
        {finalTabs.map((tab) => (
          <TabsContent key={tab.value} value={tab.value}>
            <tab.component />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
