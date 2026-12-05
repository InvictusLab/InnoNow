import { APP_NAME } from "@/lib/brand"

export function Footer() {
  const currentYear = new Date().getFullYear()

  return (
    <footer className="border-t py-4 px-6 flex flex-col items-center sm:flex-row">
      <p className="text-muted-foreground text-sm">
        {APP_NAME} - {currentYear}
      </p>
    </footer>
  )
}
