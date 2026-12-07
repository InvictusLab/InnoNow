import { type APIRequestContext, expect, test } from "@playwright/test"
import { logInUser, logOutUser } from "./utils/user"

test.use({ storageState: { cookies: [], origins: [] }, locale: "en-US" })

async function createAccount(request: APIRequestContext, locale: string) {
  const email = `i18n-${crypto.randomUUID()}@example.com`
  const password = "test-password-123"
  const response = await request.post("/api/v1/users/signup", {
    headers: { "Accept-Language": locale },
    data: { email, password },
  })
  expect(response.ok()).toBeTruthy()
  return { email, password }
}

test("guest language survives reload and translates visible validation", async ({
  page,
}) => {
  await page.goto("/login")
  const email = page.getByTestId("email-input")
  await email.fill("invalid")
  await email.blur()
  await expect(page.getByText("Invalid email address")).toBeVisible()

  await page.getByRole("button", { name: "Language" }).click()
  await page.getByRole("menuitemradio", { name: "简体中文" }).click()
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans")
  await expect(page.getByText("邮箱地址无效")).toBeVisible()
  await expect(email).toHaveValue("invalid")
  await page.evaluate(() => {
    document.addEventListener(
      "invalid",
      () => {
        document.documentElement.dataset.nativeValidation = "true"
      },
      { capture: true, once: true },
    )
  })
  await page.getByRole("button", { name: "登录" }).click()
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-native-validation",
    "true",
  )
  await expect(page).toHaveTitle("登录 - InnoNow")
  expect(
    await page.evaluate(() => localStorage.getItem("innonow-language")),
  ).toBe("zh-Hans")
  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans")
})

test("login applies the account language and logout keeps it", async ({
  page,
  request,
}) => {
  const account = await createAccount(request, "zh-Hans")
  await logInUser(page, account.email, account.password)
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans")
  await expect(page.getByText("欢迎回来，很高兴再次见到你！")).toBeVisible()
  await page.getByTestId("user-menu").click()
  await page.getByRole("menuitem", { name: "退出登录" }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans")
})

test("a failed preference save restores the last confirmed language and can be retried", async ({
  page,
  request,
}) => {
  const account = await createAccount(request, "en")
  await logInUser(page, account.email, account.password)
  await expect(page.locator("html")).toHaveAttribute("lang", "en")

  let attemptedLanguage: string | undefined
  const preferenceRoute = "**/api/v1/users/me"
  await page.route(preferenceRoute, async (route) => {
    if (route.request().method() !== "PATCH") return route.continue()
    attemptedLanguage = route.request().headers()["accept-language"]
    return route.fulfill({ status: 500, json: { detail: "Test failure" } })
  })

  await page.getByRole("button", { name: "Language" }).click()
  await page.getByRole("menuitemradio", { name: "简体中文" }).click()
  await expect(
    page.getByText("Could not save your language preference."),
  ).toBeVisible()
  expect(attemptedLanguage).toBe("zh-Hans")
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  expect(
    await page.evaluate(() => localStorage.getItem("innonow-language")),
  ).toBe("en")

  await page.unroute(preferenceRoute)
  await page.getByRole("button", { name: "Language" }).click()
  await page.getByRole("menuitemradio", { name: "简体中文" }).click()
  await expect(page.getByRole("button", { name: "语言" })).toBeEnabled()
  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans")
})

test("a logout in another tab redirects the open dashboard", async ({
  context,
  page,
  request,
}) => {
  const account = await createAccount(request, "en")
  await logInUser(page, account.email, account.password)
  await expect(page.getByTestId("user-menu")).toBeVisible()
  const otherTab = await context.newPage()
  await otherTab.goto("/admin")
  await otherTab.getByRole("button", { name: "Language" }).click()
  await otherTab.getByRole("menuitemradio", { name: "简体中文" }).click()
  await expect(otherTab.getByRole("button", { name: "语言" })).toBeEnabled()
  await logOutUser(otherTab)
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans")
})
