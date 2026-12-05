# InnoNow Logo 与品牌替换实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用内联 InnoNow SVG 替换 FastAPI 模板 logo，颜色随主题切换，并更换 favicon 与页面标题。

**Architecture:** `Logo.tsx` 内联维护者提供的 SVG，`fill="currentColor"` + `text-primary` 让颜色跟随主题 CSS 变量，删除 `useTheme` 切换与 4 张静态旧图；favicon 用固定色静态 SVG。对外 props 与两处调用（`AppSidebar`、`AuthLayout`）零改动。

**Tech Stack:** React 19 + TypeScript、Tailwind CSS 4（`text-primary`）、Playwright（chromium project）。

**Spec:** `docs/superpowers/specs/2026-12-05-logo-theme-design.md`

## Global Constraints

- TypeScript：2 空格缩进、双引号；组件 PascalCase（AGENTS.md）。
- `Logo` 对外接口不变：`variant?: "full" | "icon" | "responsive"`、`className?: string`、`asLink?: boolean`；`AppSidebar.tsx`、`AuthLayout.tsx` 不改。
- 不新增 CSS 变量；徽内白色标记用 SVG 自带 `var(--logo-foreground, #FFFFFF)` fallback。
- 测试从根目录运行：`bun run test logo.spec.ts`。Playwright chromium project 依赖 `auth.setup.ts`（经 API 登录），需要开发栈在跑：当前 API(8000)、Vite(5173)、db、mailpit 均已运行；若停了，按 AGENTS.md 启动（`docker compose up -d --wait db mailpit`、backend/ 下 `uv run bash scripts/prestart.sh` 与 `uv run fastapi dev`）。
- 提交消息单行 `<type>(<scope>): <subject>`，scope 用 `ui`，无正文、无 trailers；按 AGENTS.md 先向用户列出提交清单并获确认后才 commit。
- 每次 commit 前跑 `uv run prek run --all-files`（根目录），Biome/Ruff 若改动文件则一并暂存。

## Review Focus

- 侧边栏折叠态只显示圆徽、展开态显示完整 logo（responsive 显隐类）——需登录态，自动化测试不覆盖，Task 1 步骤 7 浏览器验证。
- 徽内白色标记在深/浅两种主题下均清晰可见——Task 1 主题测试断言颜色变化，步骤 7 截图确认对比度。
- 登录页左侧大 logo 按 h-16 等比缩放（560:128 → 约 280px 宽）不变形——Task 1 步骤 7 截图确认。
- 删除旧图后无残留引用（构建失败或 404）——Task 1/2 的 grep + build 步骤。
- favicon 为固定色（不随主题，属预期），`index.html` 唯一 icon 引用指向新 SVG——Task 2 测试断言 link。

---

### Task 1: Logo 组件内联重写

**Files:**
- Create: `frontend/tests/logo.spec.ts`
- Modify: `frontend/src/components/Common/Logo.tsx`（整体重写）
- Delete: `frontend/public/assets/images/fastapi-icon.svg`、`fastapi-icon-light.svg`、`fastapi-logo.svg`、`fastapi-logo-light.svg`
- Commit 附带: `docs/superpowers/specs/2026-12-05-logo-theme-design.md`、`docs/superpowers/plans/2026-12-05-logo-theme.md`

**Interfaces:**
- Consumes: `cn` from `@/lib/utils`；`Link` from `@tanstack/react-router`；Tailwind 类 `text-primary`（映射 `--primary`）。
- Produces: `Logo({ variant = "full", className, asLink = true }: LogoProps)` 签名不变；内部组件 `LogoSvg({ iconOnly = false, className }: { iconOnly?: boolean; className?: string })`。

- [ ] **Step 1: 写失败测试**

创建 `frontend/tests/logo.spec.ts`（登录页会重定向已登录用户，故清空 storageState，与 `login.spec.ts` 一致）：

```ts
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
```

- [ ] **Step 2: 跑测试确认失败**

根目录运行 `bun run test logo.spec.ts`。预期：FAIL，`getByRole("img", { name: "InnoNow" })` 找不到元素（现有 img alt 为 "FastAPI"）。setup project 的 authenticate 应通过（API 在跑）。

- [ ] **Step 3: 重写 Logo.tsx**

删除 `useTheme` 与 4 个图片 import。新增内部组件 `LogoSvg`，SVG 内容为规格固定的精确副本（React 属性 camelCase）：

```tsx
function LogoSvg({
  iconOnly = false,
  className,
}: {
  iconOnly?: boolean
  className?: string
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={iconOnly ? "0 0 128 128" : "0 0 560 128"}
      fill="currentColor"
      role="img"
      aria-label="InnoNow"
      className={cn("text-primary", className)}
    >
      <circle cx="64" cy="64" r="60" />
      <g fill="var(--logo-foreground, #FFFFFF)">
        <path d="M57 18L51 30H64L39 46L44 34H32Z" />
        <path d="M23 96L39 49H54L73 73L85 42L102 30L82 96H67L48 71L40 96Z" />
      </g>
      {!iconOnly && (
        <text
          x="138"
          y="97"
          fontFamily="Arial, Helvetica, sans-serif"
          fontSize="100"
          fontWeight="900"
          fontStyle="italic"
          letterSpacing="-5"
        >
          InnoNow
        </text>
      )}
    </svg>
  )
}
```

`Logo` 主体沿用原文件的结构与类名，仅把 `<img>` 换成 `<LogoSvg>`：`responsive` 渲染两个 `LogoSvg`（完整的带 `h-6 w-auto group-data-[collapsible=icon]:hidden`，`iconOnly` 的带 `size-5 hidden group-data-[collapsible=icon]:block`）；其余 variant 渲染单个 `LogoSvg`（`iconOnly={variant === "icon"}`，类名 `full` 为 `h-6 w-auto`、`icon` 为 `size-5`）；`className` 仍经 `cn` 合并；`asLink` 为 true 时包 `<Link to="/">`。

- [ ] **Step 4: 删除旧图并确认无残留引用**

删除 4 张 `frontend/public/assets/images/fastapi-*.svg`。运行 `grep -rn "fastapi-" frontend/src frontend/index.html`，预期：无匹配。

- [ ] **Step 5: 跑测试确认通过**

根目录运行 `bun run test logo.spec.ts`。预期：PASS（1 个测试）。

- [ ] **Step 6: 构建验证**

`frontend/` 下运行 `bun run build`。预期：type-check 与构建通过。

- [ ] **Step 7: 浏览器验证（登录态视觉检查）**

用 Playwright MCP 打开 http://localhost:5173，以初始超级用户登录（凭据见 `backend/.env` 的 FIRST_SUPERUSER / FIRST_SUPERUSER_PASSWORD）。确认：侧边栏展开显示完整 logo；折叠侧边栏后只显示圆徽小图标；经 Appearance 切换深/浅主题，logo 紫色随之变化、徽内白色标记两主题下均清晰；退出后登录页左侧大号 logo 完整不变形。深/浅各截图一张留证。

- [ ] **Step 8: 格式检查并提交**

根目录运行 `uv run prek run --all-files`，预期通过（若 Biome 改写了文件则暂存改动）。按 AGENTS.md 向用户列出提交清单获确认后提交：

```bash
git add frontend/src/components/Common/Logo.tsx frontend/tests/logo.spec.ts \
  frontend/public/assets/images/fastapi-icon.svg frontend/public/assets/images/fastapi-icon-light.svg \
  frontend/public/assets/images/fastapi-logo.svg frontend/public/assets/images/fastapi-logo-light.svg \
  docs/superpowers/specs/2026-12-05-logo-theme-design.md docs/superpowers/plans/2026-12-05-logo-theme.md
git commit -m "feat(ui): replace logo with theme-aware InnoNow mark"
```

### Task 2: favicon 与页面标题

**Files:**
- Create: `frontend/public/assets/images/favicon.svg`
- Modify: `frontend/index.html`
- Modify: `frontend/tests/logo.spec.ts`（追加测试）
- Delete: `frontend/public/assets/images/favicon.png`

**Interfaces:**
- Consumes: Task 1 的 `frontend/tests/logo.spec.ts`（文件级 `test.use({ storageState: ... })` 已存在，直接追加 test）。
- Produces: `index.html` 唯一 `<link rel="icon">` 指向 `/assets/images/favicon.svg`；`<title>InnoNow</title>`。

- [ ] **Step 1: 追加失败测试**

在 `frontend/tests/logo.spec.ts` 末尾追加：

```ts
test("page title and favicon use InnoNow branding", async ({ page }) => {
  await page.goto("/login")
  await expect(page).toHaveTitle("InnoNow")
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    "href",
    "/assets/images/favicon.svg",
  )
})
```

- [ ] **Step 2: 跑测试确认失败**

根目录运行 `bun run test logo.spec.ts`。预期：新测试 FAIL（现标题为 "Full Stack FastAPI Project"），Task 1 测试仍 PASS。

- [ ] **Step 3: 创建静态 favicon.svg**

`frontend/public/assets/images/favicon.svg`，颜色固定为浅主题 primary 的 sRGB 等值 `#7033ff`（由 `oklch(0.5393 0.2713 286.7462)` 换算并钳制色域）：

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <circle cx="64" cy="64" r="60" fill="#7033ff"/>
  <g fill="#FFFFFF">
    <path d="M57 18L51 30H64L39 46L44 34H32Z"/>
    <path d="M23 96L39 49H54L73 73L85 42L102 30L82 96H67L48 71L40 96Z"/>
  </g>
</svg>
```

- [ ] **Step 4: 改 index.html 并删旧 favicon**

`frontend/index.html`：删除 `/vite.svg` 与 `/assets/images/favicon.png` 两行 `<link rel="icon">`，替换为一行 `<link rel="icon" type="image/svg+xml" href="/assets/images/favicon.svg" />`；`<title>` 改为 `InnoNow`。删除 `frontend/public/assets/images/favicon.png`。运行 `grep -rn "vite.svg\|favicon.png" frontend/src frontend/index.html`，预期：无匹配。

- [ ] **Step 5: 跑测试确认通过**

根目录运行 `bun run test logo.spec.ts`。预期：PASS（2 个测试）。

- [ ] **Step 6: 全量验证**

`frontend/` 下 `bun run build`；根目录 `uv run prek run --all-files`。预期：均通过。浏览器确认标签页图标为紫底白标记、标题为 InnoNow。

- [ ] **Step 7: 提交**

按 AGENTS.md 向用户列出提交清单获确认后提交：

```bash
git add frontend/public/assets/images/favicon.svg frontend/public/assets/images/favicon.png \
  frontend/index.html frontend/tests/logo.spec.ts
git commit -m "feat(ui): replace favicon and page title with InnoNow branding"
```
