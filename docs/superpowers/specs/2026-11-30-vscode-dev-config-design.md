# VSCode 本地开发配置

把 development.md 的本地开发命令收进 `.vscode/tasks.json` 和 `launch.json`：在 VSCode 里一键起全栈，分「运行 / 调试」两套，用端口区分，绑定 0.0.0.0 供远程机器以 IP+端口访问。断点调试保留 `fastapi dev`（带热重载）。

## 目标与边界

- 目标：覆盖 "Local Development" 一节的 6 条命令；两个一键全栈 compound；后端断点调试；远程 IP 访问；前后端端口启动时可指定（执行中用户追加）。
- 非目标：Compose 全栈（`compose watch`）、build、测试、prek 等命令本次不收；不改变部署行为。
- 反目标：不新增依赖；现有终端命令和文档流程原样可用。

## 约束

- uv workspace：虚拟环境在根目录 `.venv`，不在 backend/ 下。
- 后端 `env_file="../.env"`（backend/app/core/config.py:18）：FastAPI 进程必须以 backend/ 为工作目录。
- `fastapi dev` 热重载派生子进程，debugpy 需 `subProcess: true` 跟进。
- 前端 baseURL 来自 `VITE_API_URL`（frontend/src/main.tsx:18），现写死 http://localhost:8000：远程浏览器会打到自己的 localhost，调试前端会连到运行后端。

## 方案选择

- 前端接线选 **A：Vite 代理**（用户拍板）。`VITE_API_URL` 置空，vite.config.ts 把 `/api` 代理到后端，后端端口由 `BACKEND_PORT` 决定（VSCode 注入或手动指定），默认 8000。浏览器只访问同源 IP:5173/5174，由开发机上的 Vite 转发：远程零配置、无 CORS 问题、两套前端各连各的后端。备选 B（只加 `.env.debug`）被否：远程访问要手改 IP 并配 CORS。
- 调试启动用 debugpy + `module: fastapi` + `subProcess: true`（用户指定保留 fastapi dev）。备选 uvicorn 不带 `--reload` 被否：失去热重载。若 reload 子进程断点不绑定，退 `--no-reload` 并注明。
- `.vscode/` 整个目录入库（用户拍板）：删掉 .gitignore 的 `.vscode/*` 与 `!.vscode/extensions.json` 两行，含现有 settings.json。
- 端口可配置（用户追加）：launch.json 用 4 个 `promptString` inputs（默认 8000/5173、8001/5174），启动时提示；Vite 配置经 `env: { BACKEND_PORT }` 注入后端端口，代理目标 `process.env.BACKEND_PORT || 8000`——单一机制、单一默认（8000 即 fastapi dev 自身默认），调试端口 8001 的唯一来源是 launch.json input 默认值。曾有的 `--mode debug` 三元回退已删（两套机制选一个端口属冗余，用户确认简化）。配置名去掉端口后缀（端口已可变）。node-terminal 的 env 属性经 js-debug OPTIONS.md 确认支持。
- mailpit 端口冲突选 B（用户拍板）：本项目 mailpit 宿主端口重映射为 1035（SMTP）/8035（UI），避开另一项目占用的 1025/8025。compose.override.yml 改宿主映射；根 .env `SMTP_PORT=1035`；frontend/.env `MAILPIT_HOST=http://localhost:8035`。Compose 容器间 SMTP 仍走 mailpit:1025（容器端口不变），不受影响。

## 设计

端口（两套可同时运行，共用同一 db/mailpit）：

| 套 | 后端 | 前端 |
| --- | --- | --- |
| 运行 | 8000 | 5173 |
| 调试 | 8001 | 5174 |

tasks.json，4 条一次性命令（problemMatcher 均为 `[]`）：

- `db+mailpit: compose up`：根目录 `docker compose up -d --wait db mailpit`。
- `backend: uv sync`：backend/ 下 `uv sync`。
- `backend: prestart`：backend/ 下 `uv run bash scripts/prestart.sh`；`dependsOn` compose up 任务（单依赖无需 dependsOrder）。
- `frontend: bun install`：根目录 `bun install`。

launch.json（端口经 inputs 提示，下列为默认值）：

- inputs：`backendPortRun`(8000)、`frontendPortRun`(5173)、`backendPortDebug`(8001)、`frontendPortDebug`(5174)，均 promptString。
- `FastAPI (run)`：`node-terminal`，backend/ 下 `uv run fastapi dev --host 0.0.0.0 --port ${input:backendPortRun}`；preLaunchTask 为 `backend: prestart`。
- `FastAPI (debug)`：`debugpy`，`module: fastapi`，`args: ["dev", "--host", "0.0.0.0", "--port", "${input:backendPortDebug}"]`（入口由 backend/pyproject.toml [tool.fastapi] entrypoint 单一来源），`subProcess: true`（VSCode 文档默认 false，必须显式），`python: ${workspaceFolder}/.venv/bin/python`，cwd backend/；preLaunchTask 同上。
- `Vite (run)`：`node-terminal`，frontend/ 下 `bun run dev --host 0.0.0.0 --port ${input:frontendPortRun}`，`env: { BACKEND_PORT: ${input:backendPortRun} }`。
- `Vite (debug)`：`node-terminal`，frontend/ 下 `bun run dev --host 0.0.0.0 --port ${input:frontendPortDebug}`，`env: { BACKEND_PORT: ${input:backendPortDebug} }`。
- compounds：`Full Stack: Run`、`Full Stack: Debug`，各组合对应的 FastAPI + Vite，stopAll。

prestart 幂等；F5 重启会重跑 compose up --wait 与迁移，数秒开销，接受。uv sync / bun install 不自动跑，首次手动执行对应任务。

前端改动（方案 A）：

- frontend/.env：`VITE_API_URL=` 置空。main.tsx 的 `?? ""` 对空串兼容，请求变同源相对路径。`MAILPIT_HOST=http://localhost:8035`。
- frontend/vite.config.ts：保持 `defineConfig({...})` 对象形式（mode 不再被引用，回调形式无存在理由），新增 `server.proxy["/api"]`，target 为 `http://localhost:${process.env.BACKEND_PORT || 8000}`，`changeOrigin: true`。构建产物 baseURL 变为同源相对路径，由 FastAPI 托管时行为不变且不再依赖 localhost。
- frontend/tests/utils/privateApi.ts：`baseURL: process.env.VITE_API_URL || process.env.PLAYWRIGHT_BASE_URL || "http://localhost:5173"`（评审修复：置空后 Node axios 构造 Invalid URL；回退走被测 Vite 实例的同源代理，与浏览器路径同一机制，调试套测试不再错打运行套后端；CI 经 compose 显式 env 不受影响）。
- mailpit 重映射：compose.override.yml `8035:8025`、`"${SMTP_PORT:-1025}:1025"`（插值，根 .env 为 SMTP 端口单一来源）；根 .env `SMTP_PORT=1035`；development.md 的 Mailpit URL 与代理说明同步更新。

## 留给实现者

- JSON 细节（presentation、terminal 复用等）自行定夺。
- 验证：两套 compound 各起一遍，核对端口与代理转发；调试套断点命中一次真实请求；用局域网另一台机器（或本机以局域网 IP）访问前端与 API 文档。
- subProcess 断点不绑定时的退路见方案选择。
