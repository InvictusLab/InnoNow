import { Briefcase, Home, Users } from "lucide-react"

import { SidebarAppearance } from "@/components/Common/Appearance"
import { Logo } from "@/components/Common/Logo"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar"
import useAuth from "@/hooks/useAuth"
import { type Item, Main } from "./Main"
import { User } from "./User"

const baseItems: Item[] = [
  { icon: Home, titleId: "ui-dashboard", path: "/admin" },
  { icon: Briefcase, titleId: "ui-items", path: "/admin/items" },
]

export function AppSidebar() {
  const { user: currentUser } = useAuth()

  const items = currentUser?.is_superuser
    ? [...baseItems, { icon: Users, titleId: "ui-users", path: "/admin/users" }]
    : baseItems

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-16 justify-center px-4 pb-2 group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:items-center">
        <Logo responsive to="/admin" />
      </SidebarHeader>
      <SidebarContent>
        <Main items={items} />
      </SidebarContent>
      <SidebarFooter>
        <SidebarAppearance />
        <User user={currentUser} />
      </SidebarFooter>
    </Sidebar>
  )
}

export default AppSidebar
