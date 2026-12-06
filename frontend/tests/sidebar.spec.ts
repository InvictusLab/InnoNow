import { expect, test } from "@playwright/test"

const center = (box: { y: number; height: number }) => box.y + box.height / 2

test("header stays fixed and aligned with topbar across collapse", async ({
  page,
}) => {
  await page.goto("/admin")
  const header = page.locator('[data-sidebar="header"]')
  const trigger = page.locator('[data-sidebar="trigger"]')
  const [expanded, expandedTrigger] = await Promise.all([
    header.boundingBox(),
    trigger.boundingBox(),
  ])
  const marks = page.locator('svg[aria-label="InnoNow"]')
  await expect(marks.first()).toBeVisible()
  await expect(marks.nth(1)).toBeHidden()
  await trigger.click()
  await expect(page.locator('[data-slot="sidebar"]')).toHaveAttribute(
    "data-state",
    "collapsed",
  )
  const [collapsed, collapsedTrigger] = await Promise.all([
    header.boundingBox(),
    trigger.boundingBox(),
  ])
  await expect(marks.first()).toBeHidden()
  await expect(marks.nth(1)).toBeVisible()
  expect(collapsed?.height).toBe(expanded?.height)
  expect(collapsed?.y).toBe(expanded?.y)
  expect(
    Math.abs(center(collapsed!) - center(collapsedTrigger!)),
  ).toBeLessThanOrEqual(1)
  expect(
    Math.abs(center(expanded!) - center(expandedTrigger!)),
  ).toBeLessThanOrEqual(1)
})

test("superuser sees Users item pointing at /admin/users", async ({ page }) => {
  await page.goto("/admin")
  await expect(page.getByRole("link", { name: "Users" })).toHaveAttribute(
    "href",
    "/admin/users",
  )
})
