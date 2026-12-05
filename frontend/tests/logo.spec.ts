import { expect, test } from "@playwright/test"

test.use({ storageState: { cookies: [], origins: [] } })

test("logo renders with InnoNow name and follows theme", async ({ page }) => {
  await page.goto("/login")
  await page.evaluate(() => localStorage.setItem("vite-ui-theme", "light"))
  await page.reload()
  const logo = page.getByRole("img", { name: "InnoNow" })
  await expect(logo).toBeVisible()
  const lightColor = await logo.evaluate((el) => getComputedStyle(el).color)
  await page.evaluate(() => localStorage.setItem("vite-ui-theme", "dark"))
  await page.reload()
  const darkColor = await logo.evaluate((el) => getComputedStyle(el).color)
  expect(darkColor).not.toBe(lightColor)
})

test("wordmark fits inside the logo canvas", async ({ page }) => {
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
})
