# 把登录后的应用整体迁到 /admin/*，根路径让给官网首页

## 意图与背景

维护者要把 `/` 建成公开的官网首页，现在挂在 `/` 的 Dashboard 搬到 `/admin`，整个受保护区域从顶级路径挪进 `/admin/*` —— 否则公开官网页和登录后页面会混在同一层，权限守卫的边界越来越难讲清楚。现在占着 `/admin` 的用户管理页相应变成 `/admin/users`。

**`/` 同时是登录成功后的默认落地页**（维护者明确决定）。`/admin` 是后台入口，只有在 URL 带了 `redirect` 目标时，登录成功才直接回到那里。

顺带补齐一个现有缺口：今天被踢出登录时不保留目标地址。**有两条踢人路径，两条都要补**：

1. 路由守卫（`_layout.tsx:16`）直接 `redirect({ to: "/login" })`，登录成功后 `useAuth.ts:51` 回 `/`。
2. API 拦截器（`main.tsx:22-29`）：401/403 时清掉 token 并 `window.location.href = "/login"`，同样不带目标地址。这条是现实中最常见的被踢场景 —— token 在 `/admin/items` 编辑途中过期。

还有一处遗留的命名不一致：侧边栏那项叫 `Admin`（`AppSidebar.tsx:24`），点进去页面 h1 其实是 `Users`（`_layout/admin.tsx:64`）。这次一并修正为 `Users`。

## 目标

1. 所有需要登录的页面都在 `/admin/*` 下，路由守卫只有一处。
2. 未登录访问 `/admin/xxx` → 跳 `/login?redirect=/admin/xxx` → 登录成功回到 `/admin/xxx`（含查询串）。
3. 会话中 token 失效（401）被踢出时，同样保留原地址并在登录后回跳。
4. 没有 `redirect` 目标时，登录成功落到 `/`；URL 上不出现多余的默认参数。
5. `/` 成为公开路由，本轮放最小占位页，并给已登录用户一个进后台的入口。
6. 侧边栏 `Users` 项与页面标题、路径三者一致。

## 非目标

- **官网首页的内容与设计**：下一轮单独讨论，本轮只放占位骨架加一个入口。
- **reset-password 链路的 redirect 透传**：重置链接由后端生成（`backend/app/utils.py:73`：`f"{settings.FRONTEND_HOST}/reset-password?token={token}"`），中间隔着一次邮箱跳转，纯前端无法把目标地址带过去。要做就得让 `recover_password` 接口收一个跳转目标、写进邮件链接、重新生成 API client，并在服务端加同样的 `/admin` 前缀校验 —— 邮件里放调用方可控的跳转目标是钓鱼放大器，这个校验不能省。本轮不做。已知代价：从 `/admin/items` 被踢出后去重置密码，走完流程落在 `/`；重置密码常跨设备（手机上点邮件），原地址在那个设备上本来也无意义。
- **旧路径兼容重定向**：`/admin` 已被 Dashboard 占用，留 `/admin` → `/admin/users` 的重定向会挡住它。旧 `/items`、`/settings` 书签会落到 404 页。接受这个代价。
- **不动后端**：没有 `/admin` API，权限仍走 `is_superuser`；`main.py:36` 的 `app.frontend` 默认 fallback 会把未知路径回退到 `index.html`，`/admin/users` 这类深链接刷新可用。API client 无需重新生成。
- **不拆独立后台布局**：仍是同一套侧边栏和布局，只是改名并占住 `/admin` 这一段。
- **不改 `components/Admin/` 的内部实现**：只改目录名。

## 反目标（技术上跑通也算失败）

- 带了 `redirect` 目标，登录成功后却没回到那个页面。
- `redirect` 参数能把人送到站外地址。
- 出现两处 navigate 竞争（`useAuth` 和路由页各跳一次）。
- 为了类型方便而放宽 `redirect` 校验。
- 登录成功后落在 `/`，却没有能进后台的入口 —— 用户被卡在官网首页。

## 约束

- TanStack 文件路由（`@tanstack/react-router` ^1.170.46）：路径由文件名决定，`routeTree.gen.ts` 自动生成，不手改。
- 沿用仓库已有的 `validateSearch` + zod 模式（参考 `reset-password.tsx:28` 的 `token`），不引入新机制。
- zod ^4.6.7。
- `/` 上没有侧边栏，因此也没有用户菜单和登出入口。凡是要点登出的测试，都必须先进 `/admin`。
- 提交划分与 scope 在计划阶段确认：本改动横跨 `auth`（登录回跳）、`ui`（导航与布局）、`users`（页面改名），可能需要 `innonow`；按 AGENTS.md，scope 有歧义要先问维护者。

## 方案选择

### 维度一：`/admin/*` 怎么落地

**选定 A1 —— 让布局自己占住 `/admin` 这一段。** `_layout.tsx` 改名为 `admin.tsx`，`_layout/` 目录改名为 `admin/`，守卫写在 `admin.tsx` 一处，子页面自动继承。改动是两次 `git mv` 加 5 个 `createFileRoute` 字符串。

已否决 A2（保留 pathless `_layout`，在其下建 `admin/` 目录）：效果相同，但多一层不表达任何含义的嵌套，且以后官网也要布局时 `_layout` 这名字会更含糊。

已排除"不搬文件、手改 route 配置"：与文件路由约定冲突，`routeTree.gen.ts` 每次生成都会覆盖。

### 维度二：登录后怎么回到原页面

**选定 B1 —— `/login?redirect=<path>`，用 `validateSearch` + zod 校验。** 可分享、可刷新、无隐藏状态，与仓库现有写法一致。

已否决 B2（sessionStorage 存目标路径）：引入隐藏状态，多标签页互相踩，刷新和分享链接失效，Playwright 里也更难断言。

已排除"自造 router 订阅记录历史"：没有现成 API，等于自己造一套。

## 设计

### 1. 文件迁移（用 `git mv` 保留历史）

| 现在 | 之后 | 路径 |
| --- | --- | --- |
| `routes/_layout.tsx` | `routes/admin.tsx` | 布局，`createFileRoute("/admin")` |
| `routes/_layout/index.tsx` | `routes/admin/index.tsx` | `/admin` Dashboard |
| `routes/_layout/items.tsx` | `routes/admin/items.tsx` | `/admin/items` |
| `routes/_layout/admin.tsx` | `routes/admin/users.tsx` | `/admin/users` |
| `routes/_layout/settings.tsx` | `routes/admin/settings.tsx` | `/admin/settings` |
| `components/Admin/` | `components/Users/` | 内部是相对导入，无需改动 |
| `tests/admin.spec.ts` | `tests/users.spec.ts` | |
| — | 新建 `routes/index.tsx` | `/` 公开占位首页 |
| — | 新建 `lib/authRedirect.ts` | 共用的 `/admin` 前缀校验与登录 URL 拼装 |

`admin.tsx`（布局）与 `admin/`（目录）同名共存是 TanStack 正常的父子结构。布局组件本身（`SidebarProvider` / `AppSidebar` / `Outlet` / `Footer`）不改。

### 2. 守卫与回跳

`admin.tsx` 的守卫带上目标地址：

```ts
beforeLoad: async ({ location }) => {
  if (!isLoggedIn()) {
    throw redirect({ to: "/login", search: { redirect: location.href } })
  }
}
```

`location.href` 含 pathname + search + hash，所以 `/admin/items?page=2` 的查询串一并保留。

`login.tsx` 校验并消费它：

```ts
const searchSchema = z.object({
  redirect: z.string().regex(adminPathPattern).optional().catch(undefined),
})

// Route 配置
validateSearch: searchSchema,
beforeLoad: ({ search }) => {
  if (isLoggedIn()) throw redirect({ href: search.redirect ?? "/" })
}
```

**用 `.optional().catch(undefined)` 而不是 `.catch("/admin")`**：默认落地页是 `/`，但默认值不该写进 URL。`undefined` 让 `search={{ redirect: search.redirect }}` 这类链接自然省略参数，直接访问 `/signup` 或 `/login` 时 URL 保持干净，消费处统一用 `search.redirect ?? "/"` 兜底。

`adminPathPattern` 来自新增的 `frontend/src/lib/authRedirect.ts`（见第 4 节），正则 `^/admin(\/|$)` 是安全边界，不是装饰：`NavigateOptions.href` 对带 scheme 的绝对 URL 会执行整页文档跳转（`router-core` 的 `NavigateOptions` 文档注释，实现见 `router.js` 的 `documentNavigation`），所以必须挡住站外值。它同时挡住 `/login` 自循环和 `/admin-evil` 这类前缀伪装。

跳转用 `navigate({ href: search.redirect ?? "/" })` 而不是 `to`：`to` 的类型是已知路由联合类型，动态字符串塞不进去；`href` 就是为动态地址准备的，避免 `as any`。

### 3. `useAuth` 重构（消除双跳）

- 删掉 `useAuth.ts:49-52` 里 `loginMutation.onSuccess` 的 `navigate({ to: "/" })`。`useAuth` 从此只负责存 token。
- `login.tsx` 的 `onSubmit` 改为 `loginMutation.mutate(data, { onSuccess: () => navigate({ href: search.redirect ?? "/" }) })`，跳转决定权交给持有校验后 search 的那一处。
- `logout` 的跳转不动（仍去 `/login`）。`signUpMutation` 的同类改动见第 5 节。

### 4. 401/403 拦截器（第二条踢人路径）

新增 `frontend/src/lib/authRedirect.ts`，把安全边界收在一处，供路由外的拦截器和登录页共用：

```ts
export const adminPathPattern = /^\/admin(\/|$)/

export const loginHref = (path: string) =>
  adminPathPattern.test(path)
    ? `/login?redirect=${encodeURIComponent(path)}`
    : "/login"
```

`main.tsx:22-29` 改为：

```ts
const handleApiError = (error: Error) => {
  if (!(error instanceof AxiosError)) return
  const status = error.response?.status
  // 无权限：已登录，不该被送去登录页，回公开首页
  if (status === 403) {
    window.location.href = "/"
    return
  }
  if (status === 401) {
    localStorage.removeItem("access_token")
    // 已在登录页时不跳转：整页跳转会丢掉 redirect 参数，也会冲掉错误提示
    if (window.location.pathname === "/login") return
    window.location.href = loginHref(
      window.location.pathname + window.location.search,
    )
  }
}
```

三处判断各有理由：

- **401 在 `/login` 上短路**：密码输错返回的就是 401，走同一个 `handleApiError`。`window.location.href = "/login"` 是整页跳转，query 会一起丢掉，目标地址就没了 —— "回跳原页面" 在最常见的手滑场景下失效。短路后 `redirect` 原样留在 URL 上。顺带修掉一个潜在竞态：现有 `login.spec.ts:62-70`（断言 "Incorrect email or password" 可见）今天能过，是因为 Playwright 抢在整页刷新冲掉 toast 之前断言到了；不再跳转后这条断言才真正稳定。
- **403 单独分支跳 `/`，且不清 token**（实现者的判断，维护者可否决）：403 是"已登录但没权限"，清 token 并送去登录页会造成回跳死循环 —— 登录成功后带着 `redirect` 回到那个无权访问的页面，再 403，再被踢。跳公开首页是唯一能收敛的出口，也对应维护者说的"没有权限直接跳转 `/`"。
- **`loginHref` 保持单纯**：路径在 `/admin` 下就带参数，否则返回 `/login`。`/login` 自身的情况上面已经短路。

`adminPathPattern` 放在 `lib/` 而不是从 `login.tsx` 导出：`main.tsx` 导入路由模块会与 `routeTree` 形成循环。

### 5. 其余跳转目标与 signup 链路透传

| 位置 | 改成 |
| --- | --- |
| `login.tsx:40` 已登录回跳 | `search.redirect ?? "/"` |
| `signup.tsx:48` 已登录回跳 | `search.redirect ?? "/"` |
| `recover-password.tsx:38` 已登录回跳 | `/` |
| `reset-password.tsx:54` 已登录回跳 | `/` |
| `admin/users.tsx`（原 `_layout/admin.tsx:26`）非超管兜底 | `/`（实现者的判断：无权限就回公开首页，与 403 分支一致） |

**signup 链路保留目标**（纯前端可闭环）：

- `signup.tsx` 加 `validateSearch`，复用 `adminPathPattern` 与 `.optional().catch(undefined)`。
- 删掉 `useAuth.ts:32-34` 里 `signUpMutation.onSuccess` 的 `navigate({ to: "/login" })`，改由 `signup.tsx` 调 `signUpMutation.mutate(data, { onSuccess: () => navigate({ to: "/login", search: { redirect } }) })`。与 login 同一套写法：跳转决定权归持有校验后 search 的路由，钩子只管请求。
- `login.tsx:134` 的 "Sign up" 链接和 `signup.tsx:180` 的 "Log In" 链接都带上 `search={{ redirect: search.redirect }}`，两个方向都不丢目标。
- 因为没有默认值注入，直接访问 `/signup` → 注册成功 → `/login`（无参数）→ 登录成功 → `/`。URL 全程干净。

### 6. 导航与品牌链接

- `AppSidebar.tsx`：`baseItems` 的 Dashboard → `/admin`、Items → `/admin/items`；超管项改为 `{ icon: Users, title: "Users", path: "/admin/users" }`。
- `Sidebar/User.tsx:82`：`/settings` → `/admin/settings`。
- `Logo.tsx:80`：加 `to?: string` prop（默认 `/`），`AppSidebar` 传 `/admin`。默认值 `/` 正好是官网首页，下一轮可直接复用。`AuthLayout` 用的是 `asLink={false}`，不受影响。
- `NotFound.tsx:23` 和 `ErrorComponent.tsx:22` 的 "Go Back" **保持 `/`**：指向公开首页，作为任意路径出错时的兜底是合理的。
- `admin/users.tsx`：`pageTitle("Admin")` → `pageTitle("Users")`，组件名 `Admin` → `Users`，两处导入改为 `@/components/Users/...`。页面 h1 已经是 `Users`，不动。

### 7. `/` 占位首页

新建 `routes/index.tsx`，公开（无守卫），`head` 里给 `pageTitle`。内容本轮不做设计，但入口必须闭环：

- 复用 `Logo`。
- 未登录：一个指向 `/login` 的入口。
- **已登录：一个指向 `/admin` 的入口。** 这条不是可选装饰 —— 登录成功默认落在 `/`，没有这个入口用户就卡在官网首页进不了后台。用 `isLoggedIn()` 判断即可，不需要读用户资料。

文案与排版留给实现者。

### 8. 测试

**因为默认落地页仍是 `/`，这些断言不用改**：`auth.setup.ts:11`、`login.spec.ts:46/78/95` 的 `waitForURL("/")`，以及 `sign-up.spec.ts:82` 的 `toHaveURL(/\/login$/)`（无参数注入，URL 保持干净）。

**但落地页没有侧边栏，凡是要点用户菜单登出、或断言 Dashboard 文案的地方，登录后必须先进 `/admin`**：

- `utils/user.ts` 的 `logInUser`：`waitForURL("/")` 之后补 `page.goto("/admin")`，再断言 "Welcome back, nice to see you again!"。
- `login.spec.ts` 的 "Successful log out" 与 "Logged-out user cannot access protected routes"：登录后补一步进 `/admin`，否则找不到 `user-menu`。
- `utils/user.ts` 的 `logOutUser` 本身不改，但调用方必须处在 `/admin/*` 页面上。

路径替换：

- `sidebar.spec.ts` 的 `goto("/")` → `"/admin"`（侧边栏只存在于后台）。
- `users.spec.ts`（原 `admin.spec.ts`）12 处 `goto("/admin")` → `"/admin/users"`。
- `not.toHaveURL(/\/admin/)`（原 `admin.spec.ts:195`）→ `toHaveURL("/")`。语义变了：非超管被弹回公开首页。
- `items.spec.ts` 4 处 → `/admin/items`；`user-settings.spec.ts` 11 处、`login.spec.ts` 3 处 `/settings` → `/admin/settings`。
- `logo.spec.ts` 不受影响（走登录页，`asLink={false}`）。

**因带上 `redirect` 参数而会失败的整串 URL 断言**（Playwright 传字符串时是整串匹配）：

- `login.spec.ts:106`：登出后 `goto("/settings")` 走路由守卫，URL 变成 `/login?redirect=%2Fadmin%2Fsettings`。
- `login.spec.ts:115` 和 `:116`："Redirects to /login when token is wrong" 走 401 拦截器，同样带上参数。
- 三处改成带参数的断言（正则或编码后的完整串）。`login.spec.ts:86` 和 `:103` 不用改 —— 那是 `logout` 主动跳 `/login`，不带 search。

新增用例（回跳与新分支都要有覆盖）：

1. 未登录 `goto("/admin/items")` → URL 变为 `/login?redirect=...` → 登录后回到 `/admin/items`。
2. 会话中 token 失效：登录后进 `/admin/items`，用 `page.evaluate` 把 `access_token` 改成无效值并刷新 → 401 拦截器跳到 `/login?redirect=%2Fadmin%2Fitems` → 重新登录后回到 `/admin/items`。
3. 在 `/login?redirect=/admin/items` 上输错密码 → 留在登录页、错误提示可见、`redirect` 参数不变。
4. `goto("/login?redirect=https://evil.com")` → 登录成功后落在 `/`（校验兜底）。
5. signup 往返：未登录 `goto("/admin/items")` → 登录页点 "Sign up" → 注册成功 → 回到带同一个 `redirect` 的登录页 → 登录 → 落在 `/admin/items`。
6. 直接 `goto("/signup")` → 注册成功 → `/login`（URL 无参数）→ 登录 → 落在 `/`。
7. `/` 未登录可访问，不被踢到 `/login`；已登录访问 `/` 能看到进后台的入口，点击后到 `/admin`。
8. 非超管访问 `/admin/users` → 落在 `/`。

## 留给实现者

- 占位首页的具体文案与排版（两个入口的措辞）。
- `git mv` 后 `routeTree.gen.ts` 的重新生成时机（dev 或 build 触发），确认没有残留旧路径。
- 提交拆分与 scope，提交前与维护者确认。

## 验收

- `bun run build`（在 `frontend/`）通过。
- `uv run prek run --all-files`（在根目录）通过。
- `bun run test`（在根目录，需开发 API 与 Mailpit 在跑）通过。
- 手测带目标回跳：未登录访问 `/admin/items` → 登录页 → 登录 → 回到 `/admin/items`。
- 手测 token 失效回跳：在 `/admin/items` 把 token 改坏 → 被踢到带 `redirect` 的登录页 → 登录 → 回到 `/admin/items`。
- 手测默认落地：直接访问 `/login` 登录 → 落在 `/` → 点入口进 `/admin`。
