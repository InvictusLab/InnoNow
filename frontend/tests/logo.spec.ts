import { expect, test } from "@playwright/test"

test.use({ storageState: { cookies: [], origins: [] } })

test("logo renders with InnoNow name and follows theme", async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("vite-ui-theme"))
      localStorage.setItem("vite-ui-theme", "light")
  })
  await page.goto("/login")
  const logo = page.getByRole("img", { name: "InnoNow" })
  await expect(logo).toBeVisible()
  const lightColor = await logo.evaluate((el) => getComputedStyle(el).color)
  await page.evaluate(() => localStorage.setItem("vite-ui-theme", "dark"))
  await page.reload()
  const darkColor = await logo.evaluate((el) => getComputedStyle(el).color)
  expect(darkColor).not.toBe(lightColor)
})

test("login page shows fitted wordmark and InnoNow branding", async ({
  page,
}) => {
  await page.goto("/login")
  const overflow = await page
    .getByRole("img", { name: "InnoNow" })
    .evaluate((el) => {
      const text = el.querySelector("text")
      if (!text) return Number.POSITIVE_INFINITY
      const box = text.getBBox()
      return box.x + box.width - el.viewBox.baseVal.width
    })
  expect(overflow).toBeLessThanOrEqual(0)
  await expect(page).toHaveTitle("Log In - InnoNow")
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    "href",
    "/assets/images/favicon.svg",
  )
})
