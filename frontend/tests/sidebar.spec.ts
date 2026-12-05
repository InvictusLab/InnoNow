import { expect, test } from "@playwright/test"

const center = (box: { y: number; height: number }) => box.y + box.height / 2

test("header stays fixed and aligned with topbar across collapse", async ({
  page,
}) => {
  await page.goto("/")
  const header = page.locator('[data-sidebar="header"]')
  const trigger = page.locator('[data-sidebar="trigger"]')
  const [expanded, expandedTrigger] = await Promise.all([
    header.boundingBox(),
    trigger.boundingBox(),
  ])
  await trigger.click()
  await expect(page.locator('[data-slot="sidebar"]')).toHaveAttribute(
    "data-state",
    "collapsed",
  )
  const [collapsed, collapsedTrigger] = await Promise.all([
    header.boundingBox(),
    trigger.boundingBox(),
  ])
  expect(collapsed?.height).toBe(expanded?.height)
  expect(collapsed?.y).toBe(expanded?.y)
  expect(
    Math.abs(center(collapsed!) - center(collapsedTrigger!)),
  ).toBeLessThanOrEqual(1)
  expect(
    Math.abs(center(expanded!) - center(expandedTrigger!)),
  ).toBeLessThanOrEqual(1)
})
