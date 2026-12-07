import { useLocalization } from "@fluent/react"
import { ReactQueryDevtools } from "@tanstack/react-query-devtools"
import {
  createRootRoute,
  HeadContent,
  Outlet,
  useMatches,
} from "@tanstack/react-router"
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools"
import { useLayoutEffect } from "react"
import ErrorComponent from "@/components/Common/ErrorComponent"
import NotFound from "@/components/Common/NotFound"
import { pageTitle } from "@/lib/brand"

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    titleId?: string
  }
}

function LocalizedTitle() {
  const { l10n } = useLocalization()
  const titleId = useMatches({
    select: (matches) =>
      matches.reduce<string | undefined>(
        (title, match) => match.staticData.titleId ?? title,
        undefined,
      ),
  })
  useLayoutEffect(() => {
    document.title = pageTitle(l10n.getString(titleId ?? "ui-home"))
  }, [l10n, titleId])
  return null
}

export const Route = createRootRoute({
  component: () => (
    <>
      <HeadContent />
      <LocalizedTitle />
      <Outlet />
      <TanStackRouterDevtools position="bottom-right" />
      <ReactQueryDevtools initialIsOpen={false} />
    </>
  ),
  notFoundComponent: () => <NotFound />,
  errorComponent: () => <ErrorComponent />,
})
