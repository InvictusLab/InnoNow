# VSCode 本地开发配置

把 development.md 的本地开发命令收进 `.vscode/tasks.json` 和 `launch.json`：在 VSCode 里一键起全栈，分「运行 / 调试」两套，用端口区分，绑定 0.0.0.0 供远程机器以 IP+端口访问。断点调试保留 `fastapi dev`（带热重载）。

## 目标与边界

- 目标：覆盖 "Local Development" 一节的 6 条命令；两个一键全栈 compound；后端断点调试；远程 IP 访问；端口固定写在启动命令里、改端口编辑 launch.json（用户最终拍板，取代启动时提示）。
- 非目标：Compose 全栈（`compose watch`）、build、测试、prek 等命令本次不收；不改变部署行为。
- 反目标：不新增依赖；现有终端命令和文档流程原样可用。

## 约束

- uv workspace：虚拟环境在根目录 `.venv`，不在 backend/ 下。
- 后端 `env_file="../.env"`（backend/app/core/config.py:18）：FastAPI 进程必须以 backend/ 为工作目录。
- `fastapi dev` 热重载派生子进程，debugpy 需 `subProcess: true` 跟进。
- 前端的 `VITE_API_URL` 留空，浏览器通过同源的 `/api` 路径访问后端。Vite 在开发机上转发请求。

## 方案选择

- 前端接线选 **A：Vite 代理**（用户拍板）。`VITE_API_URL` 置空，vite.config.ts 把 `/api` 代理到后端，后端端口由 `BACKEND_PORT` 决定（VSCode 注入或手动指定），默认 8000。浏览器只访问同源 IP:5173/5174，由开发机上的 Vite 转发：远程零配置、无 CORS 问题、两套前端各连各的后端。备选 B（只加 `.env.debug`）被否：远程访问要手改 IP 并配 CORS。
- 调试启动用 debugpy + `module: fastapi` + `subProcess: true`（用户指定保留 fastapi dev）。备选 uvicorn 不带 `--reload` 被否：失去热重载。若 reload 子进程断点不绑定，退 `--no-reload` 并注明。
- `.vscode/` 中的启动、任务、工作区设置和扩展推荐随仓库共享。
- 端口方案演变（用户拍板）：先按用户要求加 4 个 `promptString` inputs 启动时选端口；实测 compound 静默不启动（任务链跑了、服务进程没起、无提示无报错，疑似 VSCode compound+inputs 已知问题 #66801/#141514 一类），用户遂要求**端口直接写死在启动命令参数里、不弹确认**。最终：运行 8000/5173、调试 8001/5174 固定，改端口编辑 launch.json；配置名带端口后缀。Vite 配置仍经 `env: { BACKEND_PORT }` 注入固定后端端口，代理目标 `process.env.BACKEND_PORT || 8000`——单一机制、单一默认（8000 即 fastapi dev 自身默认）。曾有的 `--mode debug` 三元回退已删（两套机制选一个端口属冗余，用户确认简化）。
- 2026-12-01 在 Remote-SSH 中测试时，固定端口后 `node-terminal` 组合启动仍只执行了前置任务，手动启动则能访问后端、前端和代理。运行和调试两套配置因此都用 `debugpy` 启动 FastAPI，用 `node` 直接运行工作区根目录的 Vite 入口。
- mailpit 端口冲突选 B（用户拍板）：本项目 mailpit 宿主端口重映射为 1035（SMTP）/8035（UI），避开另一项目占用的 1025/8025。compose.override.yml 改宿主映射；根 .env `SMTP_PORT=1035`；frontend/.env `MAILPIT_HOST=http://localhost:8035`。Compose 容器间 SMTP 仍走 mailpit:1025（容器端口不变），不受影响。

## 设计

两套全栈配置可同时运行，共用 PostgreSQL 和 Mailpit。配置名称标识端口组合，两套都支持 F5 调试和 Ctrl+F5 普通运行。

| 全栈配置 | FastAPI | Vite |
| --- | --- | --- |
| `Full Stack: Run (8000/5173)` | 8000 | 5173 |
| `Full Stack: Debug (8001/5174)` | 8001 | 5174 |

`tasks.json` 提供四个可手动运行的任务。

- `db+mailpit: compose up`：根目录 `docker compose up -d --wait db mailpit`。
- `uv sync`：根目录 `uv sync`。workspace 根同步会安装 backend 依赖和根 dev 组（prek、zizmor）；在 backend/ 下同步是精确同步，会把根 dev 工具卸掉，Git 钩子随之失效（2026-12-01 实测，任务 cwd 因此定为根目录）。
- `backend: prestart`：backend/ 下 `uv run bash scripts/prestart.sh`；`dependsOn` compose up 任务（单依赖无需 dependsOrder）。
- `frontend: bun install`：根目录 `bun install`。

这四个手动任务共用 `tasks.json` 顶层的 `presentation` 设置。任务启动时聚焦任务终端，实时显示命令输出。任务完成后终端保持打开，后续任务复用空闲的任务终端。

单独或组合启动 FastAPI 都会运行隐藏任务 `backend: prepare for launch`。它在根目录执行 Compose，成功后进入 `backend/` 执行初始化。该任务将标准输出和标准错误重定向到 `/dev/null`，专用任务终端保持隐藏并在退出时关闭。失败时 VS Code 收到非零退出码，可手动运行 `backend: prestart` 重跑这两步，在共享终端查看本次执行的输出。单独启动 Vite 会跳过准备步骤。

`launch.json` 中的四个服务配置均设置 `console: "internalConsole"` 和 `internalConsoleOptions: "neverOpen"`。服务日志写入调试控制台，按需打开即可查看。组合启动时可通过会话选择器切换前后端日志。

- `FastAPI (run, 8000)` 使用 `debugpy`，端口为 8000，启动前运行 `backend: prepare for launch`。
- `FastAPI (debug, 8001)`：`debugpy`，`module: fastapi`，`args: ["dev", "--host", "0.0.0.0", "--port", "8001"]`（入口由 backend/pyproject.toml [tool.fastapi] entrypoint 单一来源），`subProcess: true`（VSCode 文档默认 false，必须显式），`console: "internalConsole"`，`python: ${workspaceFolder}/.venv/bin/python`，cwd backend/；preLaunchTask 同上。
- `Vite (run, 5173)` 使用 `node` 在 `frontend/` 下运行 `${workspaceFolder}/node_modules/vite/bin/vite.js`，传入 `--host 0.0.0.0 --port 5173` 和环境变量 `BACKEND_PORT=8000`。`outputCapture: "std"` 捕获 Vite 写到标准输出和标准错误的日志。
- `Vite (debug, 5174)`：同上但端口 5174、`BACKEND_PORT: "8001"`。
- 两个全栈组合均设置 `stopAll: true`。手动停止组合中的一个服务时，VS Code 会一并停止另一个服务。

首次启动前，通过 `uv sync` 和 `frontend: bun install` 安装依赖。再次启动 FastAPI 时会重新运行 Compose 和数据库初始化。

前端改动（方案 A）：

- frontend/.env：`VITE_API_URL=` 置空。main.tsx 的 `?? ""` 对空串兼容，请求变同源相对路径。`MAILPIT_HOST=http://localhost:8035`。
- frontend/vite.config.ts：保持 `defineConfig({...})` 对象形式（mode 不再被引用，回调形式无存在理由），新增 `server.proxy["/api"]`，target 为 `http://localhost:${process.env.BACKEND_PORT || 8000}`，`changeOrigin: true`。构建产物 baseURL 变为同源相对路径，由 FastAPI 托管时行为不变且不再依赖 localhost。
- frontend/tests/utils/privateApi.ts：`baseURL: process.env.VITE_API_URL || process.env.PLAYWRIGHT_BASE_URL || "http://localhost:5173"`（评审修复：置空后 Node axios 构造 Invalid URL；回退走被测 Vite 实例的同源代理，与浏览器路径同一机制，调试套测试不再错打运行套后端；CI 经 compose 显式 env 不受影响）。
- mailpit 重映射：compose.override.yml `8035:8025`、`"${SMTP_PORT:-1025}:1025"`（插值，根 .env 为 SMTP 端口单一来源）；根 .env `SMTP_PORT=1035`；development.md 的 Mailpit URL 与代理说明同步更新。

## 留给实现者

- 顺序运行两个手动任务，检查共享任务终端中的输出。启动 FastAPI 时，检查准备阶段是否静默，并在调试控制台查看服务日志。
- 验证：两套 compound 各起一遍，核对端口与代理转发；调试套断点命中一次真实请求；用局域网另一台机器（或本机以局域网 IP）访问前端与 API 文档。
- subProcess 断点不绑定时的退路见方案选择。
