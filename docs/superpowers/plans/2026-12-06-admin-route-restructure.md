# /admin/* 路由迁移与登录回跳 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把登录后的应用整体迁到 `/admin/*`，`/` 让给公开官网首页兼登录默认落地页，并让两条踢人路径都在登录后回到原页面。

**Architecture:** TanStack 文件路由 —— 把 pathless 布局 `_layout` 改名成占住 `/admin` 段的 `admin.tsx`，子页面随目录迁移，登录守卫只留一处。回跳目标走 URL 参数 `/login?redirect=<path>`，用仓库已有的 `validateSearch` + zod 校验；`/admin` 前缀正则收在 `lib/authRedirect.ts`，供路由守卫、登录页和 React Query 的 401/403 拦截器共用。

**Tech Stack:** React 19 + TypeScript、`@tanstack/react-router` ^1.170.46、`zod` ^4.6.7、Playwright（唯一测试框架，无单元测试运行器）、Biome、Vite。

**Spec:** `docs/superpowers/specs/2026-12-06-admin-route-restructure-design.md`

## Global Constraints

- 路径：`/` 公开首页兼登录默认落地页；`/admin` Dashboard；`/admin/items`；`/admin/users`（仅超管）；`/admin/settings`。`/login`、`/signup`、`/recover-password`、`/reset-password` 路径不变。
- `routeTree.gen.ts` 自动生成，**永不手改**；用 `git mv` 迁移文件以保留历史。
- `redirect` 校验正则一律用 `lib/authRedirect.ts` 导出的 `adminPathPattern`，不得在别处重写。
- search schema 一律 `z.string().regex(adminPathPattern).optional().catch(undefined)`；消费处一律 `search.redirect ?? "/"`。**默认值不写进 URL。**
- 动态地址跳转用 `navigate({ href })` / `redirect({ href })`，不用 `to`，不得用 `as any` 绕过类型。
- 占位首页入口文案固定：未登录 `Log In`（指向 `/login`），已登录 `Go to Admin`（指向 `/admin`）。
- 侧边栏超管项文案固定 `Users`；用户管理页 `pageTitle("Users")`，h1 保持现有 `Users` 不动。
- 不动后端、不重新生成 API client、不新增依赖、不引入单元测试框架。
- 代码风格：TypeScript 两空格 + 双引号；提交信息一行 `<type>(<scope>): <subject>`，无 body 无 trailer。
- 提交前按 AGENTS.md 列出清单并让维护者确认。**Task 1 的 scope 在 `ui` 与 `innonow` 之间有歧义，必须先问。**

## Review Focus

- 带查询串的目标（`/admin/items?page=2`）回跳后查询串必须还在 —— Task 2 加测试钉住。
- 重复参数（`?redirect=/admin&redirect=/admin/users`）解析成数组，必须兜底到 `/` 而不是崩 —— Task 2 加测试。
- 编码绕过（`//admin.evil.com`、`/admin/%2e%2e/evil`）不得离开本站 —— Task 2 加测试。
- 已登录用户直接打开 `/login?redirect=/admin/items` 应立刻到目标，而不是停在登录表单 —— Task 2 加测试。
- 401 发生在非 `/admin` 路径（`/signup` 提交时）—— 登录页 URL 必须干净，不含 `redirect=` —— Task 3 加测试。

## 前置条件（每个 Task 的测试步骤都依赖）

```bash
docker compose up -d --wait db mailpit          # 仓库根目录
cd backend && uv run bash scripts/prestart.sh   # 迁移 + 初始超管
cd backend && uv run fastapi dev                # 另开终端，常驻 :8000
```

单文件测试跑法（在 `frontend/`）：`bunx playwright test tests/<file>.spec.ts`
全量：仓库根目录 `bun run test`。类型与格式：根目录 `uv run prek run --all-files`。

---

### Task 1: 路由迁到 /admin/*，`/` 变公开占位首页

一次性迁移 —— 路由树不能半迁，所以文件移动、路径引用、导航链接和测试路径修正都在这个 Task 里，结束时全套测试必须绿。本 Task **不引入任何回跳逻辑**：现有那些 `to: "/"` 保持原样，因为 `/` 现在正是默认落地页。

**明确不用改的地方**（spec 的跳转表里列了它们，但现值已经正确）：`recover-password.tsx:38`、`reset-password.tsx:54`、`useAuth.ts:51` 的 `to: "/"`，以及 `NotFound.tsx:23`、`ErrorComponent.tsx:22` 的 `<Link to="/">`。`auth.setup.ts:11` 的 `waitForURL("/")` 和 `logo.spec.ts` 同样不动。

**Files:**
- Move: `frontend/src/routes/_layout.tsx` → `frontend/src/routes/admin.tsx`
- Move: `frontend/src/routes/_layout/` → `frontend/src/routes/admin/`，其中 `admin.tsx` → `users.tsx`
- Move: `frontend/src/components/Admin/` → `frontend/src/components/Users/`
- Move: `frontend/tests/admin.spec.ts` → `frontend/tests/users.spec.ts`
- Create: `frontend/src/routes/index.tsx`、`frontend/tests/home.spec.ts`
- Modify: `frontend/src/routes/admin.tsx`、`admin/index.tsx`、`admin/items.tsx`、`admin/users.tsx`、`admin/settings.tsx`
- Modify: `frontend/src/components/Sidebar/AppSidebar.tsx:15-25`、`Sidebar/User.tsx:82`、`Common/Logo.tsx:47-81`
- Modify: `frontend/tests/utils/user.ts:19-28`、`tests/sidebar.spec.ts:9`、`tests/users.spec.ts`、`tests/items.spec.ts`、`tests/user-settings.spec.ts`、`tests/login.spec.ts`

**Interfaces:**
- Produces 路由路径常量（后续 Task 全部依赖）：`/`、`/admin`、`/admin/items`、`/admin/users`、`/admin/settings`。
- Produces `Logo` props：`{ responsive?: boolean; className?: string; asLink?: boolean; to?: string }`，`to` 默认 `"/"`。
- Produces 占位页两个链接的可访问名：`Log In`、`Go to Admin`。

- [ ] **Step 1: 写失败测试 —— 公开首页与后台入口**

新建 `frontend/tests/home.spec.ts`，两个 `test.describe`，各自在**块内**声明 storageState（文件级 `test.use` 会污染另一块）：未登录块 `test.use({ storageState: { cookies: [], origins: [] } })`，已登录块 `test.use({ storageState: "playwright/.auth/user.json" })`。

未登录块：

```ts
test("home is public and links to login", async ({ page }) => {
  await page.goto("/")
  await expect(page).toHaveURL("/")
  await expect(page.getByRole("link", { name: "Log In" })).toBeVisible()
})
```

已登录块：`goto("/")` → 点 `getByRole("link", { name: "Go to Admin" })` → `await expect(page).toHaveURL("/admin")`。

- [ ] **Step 2: 写失败测试 —— 侧边栏落在 /admin 且超管项叫 Users**

`tests/sidebar.spec.ts:9` 的 `goto("/")` 改成 `goto("/admin")`。在同文件追加：

```ts
test("superuser sees Users item pointing at /admin/users", async ({ page }) => {
  await page.goto("/admin")
  await expect(page.getByRole("link", { name: "Users" })).toHaveAttribute(
    "href",
    "/admin/users",
  )
})
```

- [ ] **Step 3: 跑测试确认失败**

Run（`frontend/`）：`bunx playwright test tests/home.spec.ts tests/sidebar.spec.ts`
Expected: FAIL —— `/` 仍是 Dashboard（未登录被踢到 `/login`，找不到 `Log In` 链接）；`/admin` 是用户管理页，没有名为 `Users` 的侧边栏链接。

- [ ] **Step 4: 迁移文件**

```bash
git mv frontend/src/routes/_layout.tsx frontend/src/routes/admin.tsx
git mv frontend/src/routes/_layout frontend/src/routes/admin
git mv frontend/src/routes/admin/admin.tsx frontend/src/routes/admin/users.tsx
git mv frontend/src/components/Admin frontend/src/components/Users
git mv frontend/tests/admin.spec.ts frontend/tests/users.spec.ts
```

- [ ] **Step 5: 改 createFileRoute 字符串与 users 页命名**

五处，一一对应：`admin.tsx` → `createFileRoute("/admin")`；`admin/index.tsx` → `("/admin/")`；`admin/items.tsx` → `("/admin/items")`；`admin/users.tsx` → `("/admin/users")`；`admin/settings.tsx` → `("/admin/settings")`。

`admin/users.tsx` 另外三处：`pageTitle("Admin")` → `pageTitle("Users")`；组件 `Admin` → `Users`（含 `component:` 引用）；两个 import 改 `@/components/Users/AddUser`、`@/components/Users/columns`。非超管兜底的 `redirect({ to: "/" })` **保持不动**。

- [ ] **Step 6: 建公开占位首页**

`frontend/src/routes/index.tsx`：`createFileRoute("/")`，无 `beforeLoad`，`head` 给 `pageTitle("Home")`。组件复用 `Logo`，用 `isLoggedIn()`（从 `@/hooks/useAuth` 具名导入）分支渲染一个 `Link`：已登录 → `to="/admin"` 文案 `Go to Admin`，未登录 → `to="/login"` 文案 `Log In`。排版自行决定，不要引入新组件或依赖。

- [ ] **Step 7: 改导航链接与 Logo**

- `AppSidebar.tsx`：`baseItems` 两项 path 改 `/admin`、`/admin/items`；超管项改 `{ icon: Users, title: "Users", path: "/admin/users" }`；`<Logo responsive />` 改 `<Logo responsive to="/admin" />`。
- `Sidebar/User.tsx:82`：`to="/settings"` → `to="/admin/settings"`。
- `Logo.tsx`：props 加 `to?: string`（默认 `"/"`），末行 `<Link to="/">` 改用该 prop。`NotFound.tsx` 与 `ErrorComponent.tsx` 不动。

- [ ] **Step 8: 修其余测试路径与登录辅助函数**

- `tests/utils/user.ts` 的 `logInUser`：`waitForURL("/")` 之后补 `await page.goto("/admin")`，再保留原 "Welcome back, nice to see you again!" 断言。`logOutUser` 不改。
- `tests/login.spec.ts`："Successful log out" 与 "Logged-out user cannot access protected routes" 两处，在 `waitForURL("/")` 之后补 `await page.goto("/admin")`（`/` 上没有 `user-menu`）；3 处 `goto("/settings")` → `"/admin/settings"`。`waitForURL("/")` 全部保留。
- `tests/users.spec.ts`：12 处 `goto("/admin")` → `"/admin/users"`；原 `:195` 的 `not.toHaveURL(/\/admin/)` → `toHaveURL("/")`。
- `tests/items.spec.ts` 4 处 → `"/admin/items"`；`tests/user-settings.spec.ts` 11 处 → `"/admin/settings"`。

- [ ] **Step 9: 跑全量测试确认通过**

Run（根目录）：`bun run test`
Expected: PASS，全绿。若 `routeTree.gen.ts` 未刷新，先跑一次 `cd frontend && bun run build` 触发重新生成。

- [ ] **Step 10: 类型与格式检查**

Run（根目录）：`uv run prek run --all-files` 与 `cd frontend && bun run build`
Expected: 两条都通过，`routeTree.gen.ts` 里不再出现 `/_layout`。

- [ ] **Step 11: Commit**

先按 AGENTS.md 向维护者列出文件清单并确认 scope（`ui` 还是 `innonow`），再提交：

```bash
git add frontend/src frontend/tests
git commit -m "refactor(ui): move authenticated routes under /admin"
```

---

### Task 2: 路由守卫与登录页的回跳

**Files:**
- Create: `frontend/src/lib/authRedirect.ts`、`frontend/tests/auth-redirect.spec.ts`
- Modify: `frontend/src/routes/admin.tsx`（`beforeLoad`）、`frontend/src/routes/login.tsx:35-51,65-68`、`frontend/src/hooks/useAuth.ts:49-52`
- Modify: `frontend/tests/login.spec.ts:106`

**Interfaces:**
- Consumes Task 1 的路由路径与 `isLoggedIn()`。
- Produces `adminPathPattern: RegExp`（值 `/^\/admin(\/|$)/`）与 `loginHref(path: string): string` —— Task 3 直接引用这两个符号，不得另写正则。
- Produces `/login` 的 search 契约：`{ redirect?: string }`，非法或缺失时为 `undefined`。

- [ ] **Step 1: 写失败测试 —— 回跳主链路与安全边界**

新建 `frontend/tests/auth-redirect.spec.ts`。未登录用例放在一个 `test.describe` 里，块内 `test.use({ storageState: { cookies: [], origins: [] } })`；已登录用例放在另一个 describe，块内 `test.use({ storageState: "playwright/.auth/user.json" })`。

填表**不要用 `logInUser`** —— 它会强制 `goto("/admin")`，会掩盖回跳断言。内联填 `getByTestId("email-input")` / `getByTestId("password-input")` 再点 `getByRole("button", { name: "Log In" })`；凭据从 `./config.ts` 取 `firstSuperuser` / `firstSuperuserPassword`，随机值从 `./utils/random` 取 `randomEmail` / `randomPassword`。

```ts
test("unvisited protected page returns after login", async ({ page }) => {
  await page.goto("/admin/items")
  await expect(page).toHaveURL(/\/login\?redirect=/)
  // 填 firstSuperuser 凭据并提交
  await expect(page).toHaveURL("/admin/items")
})

test("query string survives the round trip", async ({ page }) => {
  await page.goto("/admin/items?page=2")
  // 登录
  await expect(page).toHaveURL("/admin/items?page=2")
})

test("off-site redirect falls back to home", async ({ page }) => {
  await page.goto("/login?redirect=https://evil.com")
  // 登录
  await expect(page).toHaveURL("/")
})
```

再追加三个用例，各自只断言最终 URL 落在 `/`：重复参数 `/login?redirect=/admin&redirect=/admin/users`；协议相对 `//admin.evil.com`；编码穿越 `/admin/%2e%2e/evil`（后者允许落在站内 404，断言 `page.url()` 仍以 baseURL 开头即可）。

已登录 describe 里再加一个用例：`goto("/login?redirect=/admin/items")` → `await expect(page).toHaveURL("/admin/items")`，且 `getByRole("button", { name: "Log In" })` 不可见。

- [ ] **Step 2: 改会红的整串断言**

`tests/login.spec.ts:106` 的 `waitForURL("/login")` → `waitForURL(/\/login\?redirect=/)`。`:86` 与 `:103` 不动。

- [ ] **Step 3: 跑测试确认失败**

Run（`frontend/`）：`bunx playwright test tests/auth-redirect.spec.ts`
Expected: FAIL —— 守卫跳 `/login` 不带参数，登录后一律落 `/`。

- [ ] **Step 4: 建 lib/authRedirect.ts**

导出两个符号，签名与值固定：

```ts
export const adminPathPattern = /^\/admin(\/|$)/
export const loginHref = (path: string): string =>
  adminPathPattern.test(path)
    ? `/login?redirect=${encodeURIComponent(path)}`
    : "/login"
```

- [ ] **Step 5: 守卫带上目标地址**

`routes/admin.tsx` 的 `beforeLoad` 取 `{ location }`，未登录时 `throw redirect({ to: "/login", search: { redirect: location.href } })`。用 `location.href` 而非 `pathname`，查询串才保得住。

- [ ] **Step 6: 登录页校验并消费**

`routes/login.tsx`：加模块级 `searchSchema`（Global Constraints 里那条 zod 表达式），Route 配置加 `validateSearch: searchSchema`；`beforeLoad` 取 `{ search }`，已登录时 `throw redirect({ href: search.redirect ?? "/" })`。组件内 `const { redirect } = Route.useSearch()`，`onSubmit` 改为 `loginMutation.mutate(data, { onSuccess: () => navigate({ href: redirect ?? "/" }) })`，`navigate` 来自 `useNavigate()`。

- [ ] **Step 7: 摘掉 useAuth 里的跳转**

删掉 `hooks/useAuth.ts:49-52` 中 `loginMutation` 的整个 `onSuccess`。`login` 函数只留存 token。`logout` 与 `signUpMutation` 本 Task 不动。

- [ ] **Step 8: 跑测试确认通过**

Run（`frontend/`）：`bunx playwright test tests/auth-redirect.spec.ts tests/login.spec.ts`
Expected: PASS。

- [ ] **Step 9: 类型检查与 Commit**

Run（根目录）：`uv run prek run --all-files` → 通过。

```bash
git add frontend/src/lib/authRedirect.ts frontend/src/routes/admin.tsx frontend/src/routes/login.tsx frontend/src/hooks/useAuth.ts frontend/tests/auth-redirect.spec.ts frontend/tests/login.spec.ts
git commit -m "feat(auth): return to the original page after login"
```

---

### Task 3: 401/403 拦截器保留目标

**Files:**
- Modify: `frontend/src/main.tsx:22-29`
- Modify: `frontend/tests/auth-redirect.spec.ts`（追加）、`frontend/tests/login.spec.ts:115-116`

**Interfaces:**
- Consumes Task 2 的 `loginHref` 与 `adminPathPattern`（从 `@/lib/authRedirect` 导入）。
- Produces 拦截器行为契约：403 → `/` 且不清 token；401 在 `/login` 上只清 token 不跳；401  elsewhere → `loginHref(pathname + search)`。

- [ ] **Step 1: 写失败测试 —— token 失效回跳**

`tests/auth-redirect.spec.ts` 追加（已登录 storageState 的 describe 内）：

```ts
test("expired token returns to the page after re-login", async ({ page }) => {
  await page.goto("/admin/items")
  await page.evaluate(() => localStorage.setItem("access_token", "invalid"))
  await page.goto("/admin/items")
  await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin%2Fitems/)
  // 重新填表登录
  await expect(page).toHaveURL("/admin/items")
})
```

- [ ] **Step 2: 写失败测试 —— 三个分支**

同文件追加三条。第 1、3 条放未登录 describe，第 2 条放已登录 describe：

1. 密码错误不套娃：未登录 `goto("/login?redirect=/admin/items")`，填正确邮箱 + `randomPassword()`，提交 → `expect(page.getByText("Incorrect email or password")).toBeVisible()` 且 `toHaveURL(/redirect=%2Fadmin%2Fitems/)`。
2. 403 去公开首页：已登录 `goto("/admin/items")` 前先 `await page.route("**/api/v1/users/me", (r) => r.fulfill({ status: 403, contentType: "application/json", body: '{"detail":"Forbidden"}' }))` → `await expect(page).toHaveURL("/")`，并断言 `localStorage.getItem("access_token")` 非 null。
3. 非 `/admin` 路径上的 401 不带参数：未登录态先 `await page.route("**/api/v1/users/signup", (r) => r.fulfill({ status: 401, contentType: "application/json", body: '{"detail":"Unauthorized"}' }))`，`goto("/signup")` 填表提交 → `await expect(page).toHaveURL("/login")`（整串匹配，等于断言 URL 上没有 `redirect=`）。这条钉住 `loginHref` 的 else 分支。

- [ ] **Step 3: 改会红的整串断言**

`tests/login.spec.ts:115` 的 `waitForURL("/login")` 与 `:116` 的 `toHaveURL("/login")` 都改成带 `redirect=` 的正则。

- [ ] **Step 4: 跑测试确认失败**

Run（`frontend/`）：`bunx playwright test tests/auth-redirect.spec.ts`
Expected: FAIL —— 现拦截器 401/403 一律清 token 跳 `/login`，不带参数、403 也不去 `/`。

- [ ] **Step 5: 改 handleApiError**

`main.tsx` 里重写 `handleApiError(error: Error): void`，三个分支按顺序：非 `AxiosError` 直接 return；`status === 403` → `window.location.href = "/"` 后 return（**不清 token**）；`status === 401` → 清 token，若 `window.location.pathname === "/login"` 则 return，否则 `window.location.href = loginHref(window.location.pathname + window.location.search)`。

两个短路各留一行注释说明为什么：403 已登录不该去登录页（否则带 redirect 回来再 403 形成死循环）；`/login` 上整页跳转会丢掉 redirect 并冲掉错误提示。

- [ ] **Step 6: 跑测试确认通过**

Run（`frontend/`）：`bunx playwright test tests/auth-redirect.spec.ts tests/login.spec.ts`
Expected: PASS，含 "Log in with invalid password" 那条（不再被整页刷新冲掉 toast）。

- [ ] **Step 7: 类型检查与 Commit**

Run（根目录）：`uv run prek run --all-files` → 通过。

```bash
git add frontend/src/main.tsx frontend/tests/auth-redirect.spec.ts frontend/tests/login.spec.ts
git commit -m "fix(auth): keep redirect target on 401 and send 403 home"
```

---

### Task 4: signup 链路双向透传

**Files:**
- Modify: `frontend/src/routes/signup.tsx:43-58,62,76-80,180`、`frontend/src/routes/login.tsx:134`、`frontend/src/hooks/useAuth.ts:32-34`
- Modify: `frontend/tests/auth-redirect.spec.ts`（追加）

**Interfaces:**
- Consumes Task 2 的 `adminPathPattern` 与 `/login` 的 `{ redirect?: string }` search 契约。
- Produces `/signup` 的 search 契约：`{ redirect?: string }`，与 `/login` 同构。

- [ ] **Step 1: 写失败测试 —— 往返与干净 URL**

`tests/auth-redirect.spec.ts` 追加两个未登录用例：

```ts
test("sign-up round trip keeps the target", async ({ page }) => {
  await page.goto("/admin/items")
  await page.getByRole("link", { name: "Sign up" }).click()
  await expect(page).toHaveURL(/\/signup\?redirect=/)
  // 用 randomEmail/randomPassword 填 full-name/email/password/confirm-password 并提交
  await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin%2Fitems/)
  // 用刚注册的凭据登录
  await expect(page).toHaveURL("/admin/items")
})

test("direct sign-up keeps URLs clean and lands on home", async ({ page }) => {
  await page.goto("/signup")
  // 注册
  await expect(page).toHaveURL("/login")
  // 登录
  await expect(page).toHaveURL("/")
})
```

- [ ] **Step 2: 跑测试确认失败**

Run（`frontend/`）：`bunx playwright test tests/auth-redirect.spec.ts`
Expected: FAIL —— `/signup` 不接 search，注册成功后跳 `/login` 丢掉目标。

- [ ] **Step 3: signup 路由接住并回传目标**

`routes/signup.tsx`：加与 login 同构的 `searchSchema`（同一条 zod 表达式，`adminPathPattern` 从 `@/lib/authRedirect` 导入）与 `validateSearch`；`beforeLoad` 已登录时 `throw redirect({ href: search.redirect ?? "/" })`；组件内 `const { redirect } = Route.useSearch()`，提交改为 `signUpMutation.mutate(submitData, { onSuccess: () => navigate({ to: "/login", search: { redirect } }) })`；`:180` 的 `<RouterLink to="/login">` 加 `search={{ redirect }}`。

- [ ] **Step 4: 登录页的 Sign up 链接带上目标**

`routes/login.tsx:134` 的 `<RouterLink to="/signup">` 加 `search={{ redirect }}`。`redirect` 为 `undefined` 时 TanStack 自然省略参数，不要写条件分支。

- [ ] **Step 5: 摘掉 useAuth 里 signUp 的跳转**

删掉 `hooks/useAuth.ts:32-34` 中 `signUpMutation` 的整个 `onSuccess`。`onError` 与 `onSettled` 保留。

- [ ] **Step 6: 跑全量测试确认通过**

Run（根目录）：`bun run test`
Expected: PASS，全绿 —— 含 `sign-up.spec.ts:82` 的 `toHaveURL(/\/login$/)`（无参数注入，该断言保持原样即通过）。

- [ ] **Step 7: 类型检查与 Commit**

Run（根目录）：`uv run prek run --all-files` 与 `cd frontend && bun run build` → 都通过。

```bash
git add frontend/src/routes/signup.tsx frontend/src/routes/login.tsx frontend/src/hooks/useAuth.ts frontend/tests/auth-redirect.spec.ts
git commit -m "feat(auth): carry redirect target through sign-up"
```

---

## 收尾手测（全部 Task 完成后）

- 未登录访问 `/admin/items` → 登录页 → 登录 → 回到 `/admin/items`。
- 在 `/admin/items` 把 token 改坏 → 被踢到带 `redirect` 的登录页 → 登录 → 回到 `/admin/items`。
- 直接访问 `/login` 登录 → 落在 `/` → 点 `Go to Admin` 进 `/admin`。
- 侧边栏四项路径与高亮正确，超管项显示 `Users`；非超管访问 `/admin/users` 落到 `/`。
