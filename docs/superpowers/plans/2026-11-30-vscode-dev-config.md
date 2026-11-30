# VSCode 本地开发配置实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 VSCode 里一键起「运行 / 调试」两套全栈（端口区分、0.0.0.0 绑定、远程 IP 可访问），调试保留 fastapi dev 热重载断点。

**Architecture:** 前端请求改同源相对路径，由 Vite dev 代理 `/api` 到后端（`--mode debug` 转 8001）；tasks.json 收 4 条一次性命令，launch.json 收 4 个服务配置 + 2 个 compound；`.vscode/` 整目录入库。

**Tech Stack:** VSCode tasks/launch（debugpy、node-terminal）、Vite 7 dev server、uv workspace、bun、Docker Compose。

**Spec:** `docs/superpowers/specs/2026-11-30-vscode-dev-config-design.md`

## Global Constraints

- 端口：运行套后端 8000 / 前端 5173；调试套后端 8001 / 前端 5174。四个服务全部 `--host 0.0.0.0`。
- FastAPI 进程 cwd 必须是 `backend/`（`env_file="../.env"`，backend/app/core/config.py:18）；调试 python 为 `${workspaceFolder}/.venv/bin/python`（uv workspace，venv 在根目录）。
- 调试保留 `fastapi dev` + `subProcess: true`；仅当断点不绑定才退 `--no-reload`，并向用户报告。
- 不新增依赖；不改变部署行为。
- `.vscode/*.json` 写严格 JSON（无注释），可用 `python3 -c "import json; json.load(...)"` 校验。
- TS 两空格、双引号，沿用 vite.config.ts 现有风格。
- 提交遵循 AGENTS.md：单行 `<type>(<scope>): <subject>`，无 body、无任何 trailer；**提交前列出 commit 清单获用户确认**；提交后用 `git log -1 --format=format:%B | python3 scripts/check_commit_message.py -` 校验。
- 健康检查端点（验证用）：`GET /api/v1/utils/health-check/` → HTTP 200，body `true`，无需认证。

## Review Focus

1. VSCode 从图形界面启动时 PATH 缺 uv/bun/docker → compound 应立即报 command not found，而不是静默挂起。（Task 2 手动步骤 6e）
2. fastapi dev reload 子进程断点不绑定 → 调试套必须真实命中一次断点，否则走 `--no-reload` 退路。（Task 2 手动步骤 6c）
3. 两套全栈同时运行时端口/db 冲突 → 四个端口各自服务正确，prestart 幂等。（Task 2 手动步骤 6b）
4. 远程设备打不开页面（只绑了 127.0.0.1 或防火墙）→ 局域网另一台设备经 IP 访问前端并完成登录。（Task 2 手动步骤 6d）
5. `--mode debug` 或 defineConfig 回调形式破坏构建/其他 env 依赖 → 全仓仅 main.tsx:18 用 import.meta.env（已核实）；`bun run build` 必须通过。（Task 1 步骤 9）

---

### Task 1: 前端接线——Vite 代理（方案 A）

**Files:**
- Modify: `frontend/.env:1`（VITE_API_URL 置空）
- Modify: `frontend/vite.config.ts`（defineConfig 回调 + server.proxy）

**Interfaces:**
- Consumes: 现有本地栈命令（development.md "Local Development"）。
- Produces: Vite dev 下 `/api` 同源代理；`--mode debug` → http://localhost:8001，其余模式 → http://localhost:8000。Task 2 的 Vite 调试配置依赖此约定。

- [ ] **Step 1: 起本地栈（db + 后端 8000 + Vite 5173）**

根目录：`docker compose up -d --wait db mailpit`；backend/：`uv run bash scripts/prestart.sh`（若根 `.venv` 缺失先 `uv sync`）。
后台启动（run_in_background）：backend/ 下 `uv run fastapi dev`；frontend/ 下 `bun run dev`。

- [ ] **Step 2: 红——确认现状没有代理**

Run: `curl -s http://localhost:5173/api/v1/utils/health-check/ | head -c 20`
Expected: `<!DOCTYPE html>`（Vite 8 SPA fallback 返回 index.html，请求到不了后端；响应体不是 `true`）。

- [ ] **Step 3: 改 frontend/.env**

第 1 行改为 `VITE_API_URL=`（空值；保留 MAILPIT_HOST 行）。main.tsx:18 的 `?? ""` 对空串兼容，无需改 main.tsx。

- [ ] **Step 4: 改 frontend/vite.config.ts**

`defineConfig({...})` 改为 `defineConfig(({ mode }) => ({...}))`，原有 build/resolve/plugins 不动，新增：

```ts
  server: {
    proxy: {
      "/api": {
        target: mode === "debug" ? "http://localhost:8001" : "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
```

- [ ] **Step 5: 绿——运行模式代理生效**

Vite 监听 .env 与 vite.config.ts 会自动重启（终端出现 restarted）。
Run: `curl -sf http://localhost:5173/api/v1/utils/health-check/`
Expected: `true`。

- [ ] **Step 6: 调试模式代理指向 8001**

后台启动：backend/ 下 `uv run fastapi dev --port 8001`；frontend/ 下 `bun run dev --mode debug --port 5174`。
Run: `curl -sf http://localhost:5174/api/v1/utils/health-check/`
Expected: `true`。

- [ ] **Step 7: 证明两套代理各指各的端口**

停掉 8000 后端进程（保留 8001）。
Run: `curl -sf http://localhost:5174/api/v1/utils/health-check/` → Expected: `true`（调试代理不依赖 8000）。
Run: `curl -s -o /dev/null -w '%{http_code}' http://localhost:5173/api/v1/utils/health-check/` → Expected: `502`（Vite 8 代理错误码；运行代理目标 8000 已拒连）。

- [ ] **Step 8: 清理**

停掉本任务启动的全部后台 dev 进程；根目录 `docker compose stop db mailpit`。

- [ ] **Step 9: 构建不受影响**

Run: frontend/ 下 `bun run build`
Expected: tsc 与 vite build 成功，无类型错误。

- [ ] **Step 10: 提交（先按 AGENTS.md 列清单获用户确认）**

```bash
git add frontend/.env frontend/vite.config.ts
git commit -m "feat(tooling): proxy api requests through vite dev server"
```

---

### Task 2: .vscode 配置入库 + tasks/launch

**Files:**
- Modify: `.gitignore:1-2`（删除 `.vscode/*` 与 `!.vscode/extensions.json` 两行）
- Create: `.vscode/tasks.json`（覆盖现有空文件）
- Create: `.vscode/launch.json`（覆盖现有空文件）
- 纳入跟踪: `.vscode/settings.json`（内容不动）

**Interfaces:**
- Consumes: Task 1 的 `--mode debug` → 8001 代理约定；prestart 幂等。
- Produces: 任务标签 `db+mailpit: compose up`、`backend: uv sync`、`backend: prestart`、`frontend: bun install`；配置名 `FastAPI (run, 8000)`、`FastAPI (debug, 8001)`、`Vite (run, 5173)`、`Vite (debug, 5174)`；compound `Full Stack: Run (8000/5173)`、`Full Stack: Debug (8001/5174)`。

- [ ] **Step 1: 改 .gitignore**

删除前两行 `.vscode/*` 和 `!.vscode/extensions.json`，其余不动。

- [ ] **Step 2: 写 .vscode/tasks.json**

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "db+mailpit: compose up",
      "type": "shell",
      "command": "docker compose up -d --wait db mailpit",
      "options": { "cwd": "${workspaceFolder}" },
      "problemMatcher": []
    },
    {
      "label": "backend: uv sync",
      "type": "shell",
      "command": "uv sync",
      "options": { "cwd": "${workspaceFolder}/backend" },
      "problemMatcher": []
    },
    {
      "label": "backend: prestart",
      "type": "shell",
      "command": "uv run bash scripts/prestart.sh",
      "options": { "cwd": "${workspaceFolder}/backend" },
      "dependsOn": ["db+mailpit: compose up"],
      "dependsOrder": "sequence",
      "problemMatcher": []
    },
    {
      "label": "frontend: bun install",
      "type": "shell",
      "command": "bun install",
      "options": { "cwd": "${workspaceFolder}" },
      "problemMatcher": []
    }
  ]
}
```

- [ ] **Step 3: 写 .vscode/launch.json**

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "FastAPI (run, 8000)",
      "type": "node-terminal",
      "request": "launch",
      "command": "uv run fastapi dev --host 0.0.0.0 --port 8000",
      "cwd": "${workspaceFolder}/backend",
      "preLaunchTask": "backend: prestart"
    },
    {
      "name": "FastAPI (debug, 8001)",
      "type": "debugpy",
      "request": "launch",
      "module": "fastapi",
      "args": ["dev", "app/main.py", "--host", "0.0.0.0", "--port", "8001"],
      "cwd": "${workspaceFolder}/backend",
      "python": "${workspaceFolder}/.venv/bin/python",
      "subProcess": true,
      "preLaunchTask": "backend: prestart"
    },
    {
      "name": "Vite (run, 5173)",
      "type": "node-terminal",
      "request": "launch",
      "command": "bun run dev --host 0.0.0.0 --port 5173",
      "cwd": "${workspaceFolder}/frontend"
    },
    {
      "name": "Vite (debug, 5174)",
      "type": "node-terminal",
      "request": "launch",
      "command": "bun run dev --mode debug --host 0.0.0.0 --port 5174",
      "cwd": "${workspaceFolder}/frontend"
    }
  ],
  "compounds": [
    {
      "name": "Full Stack: Run (8000/5173)",
      "configurations": ["FastAPI (run, 8000)", "Vite (run, 5173)"],
      "stopAll": true
    },
    {
      "name": "Full Stack: Debug (8001/5174)",
      "configurations": ["FastAPI (debug, 8001)", "Vite (debug, 5174)"],
      "stopAll": true
    }
  ]
}
```

- [ ] **Step 4: 校验 JSON 与交叉引用**

Run: 根目录 `python3 - <<'EOF'`

```python
import json

tasks = json.load(open(".vscode/tasks.json"))
launch = json.load(open(".vscode/launch.json"))
labels = {t["label"] for t in tasks["tasks"]}
names = {c["name"] for c in launch["configurations"]}
for t in tasks["tasks"]:
    assert set(t.get("dependsOn", [])) <= labels, t["label"]
for c in launch["configurations"]:
    if "preLaunchTask" in c:
        assert c["preLaunchTask"] in labels, c["name"]
for cp in launch["compounds"]:
    assert set(cp["configurations"]) <= names, cp["name"]
assert len(labels) == 4 and len(names) == 4 and len(launch["compounds"]) == 2
print("ok")
```

Expected: `ok`。

- [ ] **Step 5: 校验 git 不再忽略 .vscode**

Run: `git check-ignore .vscode/launch.json .vscode/tasks.json .vscode/settings.json; echo exit=$?`
Expected: 无输出，`exit=1`。`git status --short .vscode` 显示三个文件为待添加状态。

- [ ] **Step 6: 用户在 VSCode 中手动验证（执行者在此暂停，逐项报告结果）**

a. 运行 compound `Full Stack: Run (8000/5173)`：终端先跑 compose up --wait 与 prestart，再起 fastapi dev（0.0.0.0:8000）与 Vite（0.0.0.0:5173）。`curl -sf http://localhost:5173/api/v1/utils/health-check/` → `true`；浏览器开 http://localhost:8000/docs 正常。
b. 不关运行套，再启动 `Full Stack: Debug (8001/5174)`：两套共存，`curl -sf http://localhost:5174/api/v1/utils/health-check/` → `true`。
c. 断点：在 backend/app/api/routes/login.py 的 `login_access_token` 首行设断点，从 http://localhost:5174 用初始超级用户登录 → 调试器命中。若不命中：给调试配置 args 加 `--no-reload` 重试，并向用户报告此退路。
d. 远程：局域网另一台设备开 `http://<开发机IP>:5173`（IP 用 `hostname -I` 查，当前 192.168.12.25）→ 页面加载且登录成功；`http://<开发机IP>:8001/docs` 可达。无第二台设备时至少在本机 `curl -sf http://<开发机IP>:5173` 验证 0.0.0.0 绑定，并注明未测真实远程。
e. 从图形界面（非终端）启动 VSCode 再跑一次 compound：任务能找到 uv/bun/docker。若报 command not found：向用户报告，由用户决定从终端启动或配置 terminal.integrated.env，不擅自改配置。

- [ ] **Step 7: 提交（先按 AGENTS.md 列清单获用户确认；设计文档与本计划随此提交入库）**

```bash
git add .gitignore .vscode/tasks.json .vscode/launch.json .vscode/settings.json docs/superpowers/specs/2026-11-30-vscode-dev-config-design.md docs/superpowers/plans/2026-11-30-vscode-dev-config.md
git commit -m "feat(tooling): add vscode tasks and launch configs for local dev"
```

---

### Task 3: 端口可配置 + mailpit 重映射（执行中用户追加，spec 已同步）

**Files:**
- Modify: `.vscode/launch.json`（inputs + 改名 + env，取代 Task 2 Step 3 的固定端口版）
- Modify: `frontend/vite.config.ts`（代理目标读 BACKEND_PORT）
- Modify: `compose.override.yml:71-75`（mailpit 宿主端口 18025/11025）
- Modify: `.env:14`（SMTP_PORT=11025）、`frontend/.env:2`（MAILPIT_HOST=18025）
- Modify: `development.md`（Mailpit URL、代理说明、VSCode 提示一句）

**Interfaces:**
- Produces: inputs `backendPortRun`(8000)/`frontendPortRun`(5173)/`backendPortDebug`(8001)/`frontendPortDebug`(5174)；配置名 `FastAPI (run)`/`FastAPI (debug)`/`Vite (run)`/`Vite (debug)`；compound `Full Stack: Run`/`Full Stack: Debug`；Vite 代理目标 `process.env.BACKEND_PORT || (mode === "debug" ? 8001 : 8000)`。

- [ ] **Step 1: launch.json 加 inputs、配置引用 ${input:...}、Vite 配置 env 注入 BACKEND_PORT、名字去端口后缀**（完整内容见 spec 设计节与磁盘文件）。
- [ ] **Step 2: vite.config.ts 代理目标改模板串读 BACKEND_PORT；compose/.env/development.md 按 Files 节改。**
- [ ] **Step 3: 扩展 JSON 校验**——inputs id 齐全、默认值正确、所有 `${input:...}` 引用（command/args/env）可解析、compound 引用存在。Expected: `ok`。
- [ ] **Step 4: 起栈验证重映射**——`docker compose up -d --wait db mailpit` 两者 healthy（OE mailpit 仍在 1025/8025 不冲突）；`curl -sI http://localhost:18025` → 200；python socket 连 11025 读到 `220` SMTP banner。
- [ ] **Step 5: env 优先验证**——backend/ `uv run fastapi dev --port 8001`；frontend/ `BACKEND_PORT=8001 bun run dev --port 5174`（**不带** --mode debug，证明 env 压过 mode 默认 8000）；`curl -sf http://localhost:5174/api/v1/utils/health-check/` → `true`。
- [ ] **Step 6: 本地 Playwright 全套**（backend .env SMTP_PORT=11025 → 重映射 mailpit，邮件用例端到端）——Expected: 62 passed。
- [ ] **Step 7: 清理 + prek 全量检查 + 构建**——停 dev 进程与 db；`uv run prek run --all-files`；frontend/ `bun run build`。
- [ ] **Step 8: 提交（最后统一确认，三个提交）**——mailpit 重映射单独 `chore(deploy)` 提交；frontend/.env 两行分属两个提交，用临时回退法拆开 staging。

---

**执行后简化（用户确认）**：代理目标最终为 `process.env.BACKEND_PORT || 8000`，`--mode debug` 三元回退与 defineConfig 回调形式删除（单一机制）；`Vite (debug)` 命令不再带 `--mode debug`；手动调试路径为 `BACKEND_PORT=8001 bun run dev --port 5174`。spec 已同步。
端口定稿（用户指定）：mailpit 宿主端口最终为 1035（SMTP）/8035（UI），取代中间的 11025/18025；SMTP 映射经 `${SMTP_PORT:-1025}` 插值，根 .env SMTP_PORT=1035。
