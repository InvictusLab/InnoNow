# 用 InnoNow 品牌标记替换站点 logo，颜色随主题切换

站点目前仍使用 FastAPI 模板的 logo：`Logo.tsx` 用 `<img>` 加载 4 张静态 SVG，靠 `useTheme()` 手动切换深/浅版本；favicon 和页面标题也是模板遗留。维护者提供了 InnoNow 品牌标记（圆徽 + 白色闪电 N 标记 + InnoNow 斜体字标，`fill="currentColor"`），要求替换站点 logo 并让颜色自动跟随主题，同时一起更换 favicon 和页面标题。

## 方案选择

选定：把 SVG 内联进 `Logo` 组件，用 `currentColor` + `text-primary` 让颜色跟随主题 CSS 变量，无需 JS 切换。已否决：继续 `<img>` 并按主题备图（要维护多份文件且颜色不是真正跟随主题变量）；CSS mask（单色蒙版会丢掉徽内白色标记）。

## 设计

- `Logo.tsx` 内联维护者提供的 560×128 SVG（React 属性转 camelCase）。`variant="full"` 渲染完整内容；`variant="icon"` 只渲染圆徽 + 标记，viewBox 裁为 `0 0 128 128`；`responsive` 组合两者，沿用现有 `group-data-[collapsible=icon]` 显隐类。整体加 `text-primary`：圆徽与字标随主题紫色变化，徽内白色标记用 SVG 自带的 `var(--logo-foreground, #FFFFFF)` fallback，不新增 CSS 变量。
- 对外 props（`variant` / `className` / `asLink`）不变，`AppSidebar`、`AuthLayout` 两处调用零改动。SVG 用 `role="img"` + `aria-label="InnoNow"` 保留可访问性。
- 删除 `Logo.tsx` 的 `useTheme` 依赖和 4 张 `fastapi-*.svg`。
- favicon：新增静态 `frontend/public/assets/images/favicon.svg`（紫底圆徽 + 白色标记，颜色固定为浅主题 primary 色值，标签页图标无法跟随页面主题）。`index.html` 移除失效的 `/vite.svg` 引用和 `favicon.png` 引用，指向新 SVG；删除 `favicon.png`。
- `index.html` 标题改为 "InnoNow"。

## 非目标

- 不动邮件模板（其中没有 logo）。
- 不改主题机制本身，不新增 CSS 变量。
- 字标字体按 SVG 指定的 Arial italic 900，不接入站点字体。

## 验收

- `bun run build`（frontend/）与 `uv run prek run --all-files`（根目录）通过。
- 浏览器验证：侧边栏展开显示完整 logo、折叠显示圆徽；登录页左侧显示大号 logo；切换深/浅主题时 logo 紫色随之变化，徽内白色标记在两种主题下均清晰；标签页图标与标题已更新。
