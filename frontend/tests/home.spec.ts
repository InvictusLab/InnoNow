import { expect, test } from "@playwright/test"

test.describe("public home", () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test("home is public and links to login", async ({ page }) => {
    await page.goto("/")
    await expect(page).toHaveURL("/")
    await expect(page.getByRole("link", { name: "Log In" })).toBeVisible()
  })
})

test.describe("signed-in home", () => {
  test("home links into the admin area", async ({ page }) => {
    await page.goto("/")
    await page.getByRole("link", { name: "Go to Admin" }).click()
    await expect(page).toHaveURL("/admin")
  })
})
