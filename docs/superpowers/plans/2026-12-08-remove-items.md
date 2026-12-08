# 移除 items 示例功能实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 全栈移除模板示例功能 items,新增 drop table 迁移,注销 items 提交 scope。

**Architecture:** 纯删除,不留替代物。后端路由/模型/CRUD/测试、前端页面/组件/导航/测试、双语 Fluent 文案一并移除;client 与 routeTree 重新生成;item 表由新增 Alembic 迁移删除,历史迁移不动;最后注销治理注册。三个任务各自以可验证的交付物结束。

**Tech Stack:** FastAPI + SQLModel + Alembic;React + TanStack Router + Fluent;uv + bun + prek。

**Spec:** `docs/superpowers/specs/2026-12-08-remove-items-design.md`

## Global Constraints

- 提交遵循 AGENTS.md:单行 `<type>(<scope>): <subject>`,无 body/trailer;提交前列出清单经用户确认;禁用 `--signoff`/`--trailer`/`--no-verify`。
- 提交顺序:代码与迁移提交用 `items` scope,必须先于治理提交(`agents` scope 注销 items),否则 commit-msg hook 拒绝。
- 不改写迁移历史;现有 6 个迁移保留,当前 head 为 `a934e72d0821`。
- item 表数据按模板示例数据对待,删表即销毁(设计已批准)。
- CI 后端覆盖率 ≥90%。
- Python 4 空格 snake_case(Ruff);TypeScript 2 空格双引号(Biome)。
- 共享 i18n key 必须保留:`ui-actions`、`ui-cancel`、`ui-delete`、`ui-save`(Users 等组件仍在用)。
- `frontend/openapi.json` 与 `backend/app/frontend/` 被 gitignore,是本地产物,不提交;`frontend/src/routeTree.gen.ts` 是 tracked,重新生成后须提交。
- 本计划文档与设计文档随 Task 1 提交(docs/superpowers 伴随实现变更归入其 scope)。

## Review Focus

1. autogenerate 夹带无关 schema 变更 → 升级时误毁用户数据。Task 2 步骤 3 人工核对迁移只含 item 操作。
2. 生成物(client/routeTree)残留已删模块引用 → 构建或运行时崩溃。Task 1 步骤 8 重新生成并构建,步骤 9 残留 grep 零命中。
3. 误删共享 i18n key → Users 对话框文案缺失。Task 1 步骤 5 grep 确认 4 个共享 key 仍在两个语言包。
4. 删测试后覆盖率跌破 90% → CI 红。Task 1 步骤 5 核对 coverage report。
5. 治理注销先于 items 提交 → hook 拒绝提交。Task 3 步骤 1 确认顺序,各提交后校验存储消息。

---

### Task 1: 全栈代码移除

**Files:**
- Delete: `backend/app/api/routes/items.py`、`backend/tests/api/routes/test_items.py`、`backend/tests/utils/item.py`
- Delete: `frontend/src/routes/admin/items.tsx`、`frontend/src/components/Items/`(AddItem/columns/DeleteItem/EditItem/ItemActionsMenu 共 5 个)、`frontend/src/components/Pending/PendingItems.tsx`、`frontend/tests/items.spec.ts`、`img/dashboard-items.png`
- Modify: `backend/app/api/main.py:3,10`、`backend/app/models.py:7,71,86-123`、`backend/app/crud.py:1,7,63-68`、`backend/app/api/routes/users.py:5,18,246-247`、`backend/tests/conftest.py:10,20-21`、`README.md:38-40`
- Modify: `backend/app/locales/en.ftl`、`backend/app/locales/zh-Hans.ftl`(按 key 定位)
- Modify: `frontend/src/components/Sidebar/AppSidebar.tsx:1,17`、`frontend/tests/utils/random.ts:15-19`
- Regenerate: `frontend/src/client/`、`frontend/src/routeTree.gen.ts`
- Add(随提交): `docs/superpowers/specs/2026-12-08-remove-items-design.md`、`docs/superpowers/plans/2026-12-08-remove-items.md`

**Interfaces:**
- Consumes: 无(首个任务)。
- Produces: openapi 无 items 路径;`frontend/src/client/` 无 ItemsService/Item 类型;`app.models` 无 Item(Task 2 autogenerate 依赖此差异)。

- [ ] **Step 1: 环境准备**

根目录 `docker compose up -d --wait db`;依赖缺失时根目录 `uv sync`、`bun install`。预期:db 容器 healthy。

- [ ] **Step 2: 删除后端 items 文件**

`git rm backend/app/api/routes/items.py backend/tests/api/routes/test_items.py backend/tests/utils/item.py`

- [ ] **Step 3: 编辑后端引用**

- `api/main.py`:第 3 行导入去掉 `items`;删第 10 行 `api_router.include_router(items.router)`。
- `models.py`:第 7 行导入去掉 `Relationship`(仅 items 关系在用);删第 71 行 `User.items`;删第 86–123 行(ItemBase 至 ItemsPublic,保留其后的 Message)。
- `crud.py`:删第 1 行 `import uuid`(仅 create_item 在用);第 7 行导入去掉 `Item, ItemCreate`;删第 63–68 行 `create_item`。
- `users.py`:第 5 行导入去掉 `delete`(`col, func, select` 仍在用,保留);第 18 行导入去掉 `Item`;删第 246–247 行 `statement = delete(Item)...` 与 `session.exec(statement)`。
- `conftest.py`:第 10 行改为 `from app.models import User`;删第 20–21 行 `delete(Item)` 清理(`delete(User)` 保留)。

- [ ] **Step 4: 编辑两个语言包**

`en.ftl` 与 `zh-Hans.ftl` 各删除以下 22 个 key:

- api(3):`api-item-not-found`、`api-item-permission-denied`、`api-item-deleted`
- ui 孤儿(19):`ui-copy-id`、`ui-description`、`ui-id`、`ui-item-add`、`ui-item-add-description`、`ui-item-created`、`ui-item-delete`、`ui-item-deleted`、`ui-item-delete-description`、`ui-item-edit`、`ui-item-edit-description`、`ui-items`、`ui-items-add-first`、`ui-items-description`、`ui-items-empty`、`ui-item-updated`、`ui-no-description`、`ui-title`、`ui-title-required`

改写 `ui-user-delete-confirmation`(去掉 items 子句),精确新文案:

```ftl
# en.ftl
ui-user-delete-confirmation = This user will be <strong>permanently deleted.</strong> Are you sure? You will not be able to undo this action.
# zh-Hans.ftl
ui-user-delete-confirmation = 该用户将被<strong>永久删除</strong>。此操作无法撤销。确定要删除吗？
```

不得删除共享 key:`ui-actions`、`ui-cancel`、`ui-delete`、`ui-save`。

- [ ] **Step 5: 后端验证**

`cd backend && uv run bash scripts/test.sh`。预期:pytest 全绿;coverage report TOTAL ≥90%。
再跑 `grep -cE "^ui-(actions|cancel|delete|save) =" backend/app/locales/en.ftl backend/app/locales/zh-Hans.ftl`(根目录)。预期:每个文件各 4。

- [ ] **Step 6: 删除前端 items 文件与截图**

`git rm frontend/src/routes/admin/items.tsx frontend/src/components/Items/*.tsx frontend/src/components/Pending/PendingItems.tsx frontend/tests/items.spec.ts img/dashboard-items.png`

- [ ] **Step 7: 编辑前端引用与 README**

- `AppSidebar.tsx`:第 1 行改为 `import { Home, Users } from "lucide-react"`;删第 17 行 items 导航项。
- `tests/utils/random.ts`:删第 15–19 行(`randomItemTitle`、`randomItemDescription`)。
- `README.md`:删第 38–40 行 "### Dashboard - Items" 小节(标题 + 截图行),相邻小节不动。

- [ ] **Step 8: 重新生成并构建**

根目录 `bash scripts/generate-client.sh`(导出 openapi → 生成 client → lint)。
再 `cd frontend && bunx vite build && bun run build`。预期:均成功;`git diff --stat frontend/src/routeTree.gen.ts frontend/src/client/` 显示 items 引用已移除。

注:`build` 脚本是 `tsc && vite build`,tsc 先行会读到仍引用已删 items 路由的旧 `routeTree.gen.ts` 而报错;router 插件无独立 CLI,故先单跑 `vite build` 触发 routeTree 再生,再跑完整 build 做类型检查。

- [ ] **Step 9: 残留检查**

根目录执行,预期四条全部零命中:

```bash
grep -rnE --exclude-dir=versions "ItemBase|ItemCreate|ItemUpdate|ItemPublic|ItemsPublic|create_item|ItemsService|/admin/items|ui-item|api-item|randomItem" backend/app backend/tests frontend/src frontend/tests scripts AGENTS.md
grep -rnE --exclude-dir=versions "\bItem\b" backend/app backend/tests
grep -rni "item" backend/app/locales/
grep -ni "item" README.md
```

注:`frontend/src/components/Sidebar/Main.tsx` 与 `AppSidebar.tsx` 的导航 `Item` 类型是通用词,保留,不在上述检查范围。历史迁移(`backend/app/alembic/versions/`)按 spec 保留原文,其注释中的 Item 字样以 `--exclude-dir=versions` 排除。

- [ ] **Step 10: 提交 A(先列清单经用户确认)**

包含:Step 2/6 的删除(含 `img/dashboard-items.png`)、Step 3/4/7 的编辑(含 README)、重新生成的 `frontend/src/client/` 与 `routeTree.gen.ts`、两份 docs/superpowers 文档。不含迁移(Task 2)与治理文件(Task 3)。

```bash
git commit -m "chore(items): remove item management feature"
git log -1 --format=format:%B | python3 scripts/check_commit_message.py -
```

预期:hook 与校验均通过。

---

### Task 2: drop table 迁移

**Files:**
- Create: `backend/app/alembic/versions/<rev>_drop_item_table.py`(autogenerate 生成)

**Interfaces:**
- Consumes: Task 1 后 `app.models` 无 Item;DB 在 head `a934e72d0821`。
- Produces: 新迁移 head;升级后 DB 无 item 表。

- [ ] **Step 1: 确保 DB 在现有 head**

`cd backend && uv run alembic upgrade head && uv run alembic current`。预期:显示 `a934e72d0821 (head)`。

- [ ] **Step 2: 生成迁移**

`uv run alembic revision --autogenerate -m "drop item table"`

- [ ] **Step 3: 人工核对生成文件**

预期:`down_revision = "a934e72d0821"`;upgrade 仅含 item 表操作(`op.drop_table("item")`,可含其 FK constraint 删除);downgrade 重建 item 表(uuid id/created_at、varchar(255) title/description、owner_id UUID NOT NULL FK → user.id ON DELETE CASCADE)。若夹带无关表/列 diff,删去夹带部分,只留 item 变更。

- [ ] **Step 4: 应用并验证删表**

```bash
uv run alembic upgrade head
uv run python -c "from sqlalchemy import inspect; from app.core.db import engine; names = inspect(engine).get_table_names(); assert 'item' not in names, names; print(names)"
```

预期:输出表名列表不含 `item`(含 `user`、`alembic_version`)。

- [ ] **Step 5: 升降级往返**

`uv run alembic downgrade -1 && uv run alembic upgrade head`。预期:无报错,回到新 head。

- [ ] **Step 6: 提交 B(先列清单经用户确认)**

仅含新迁移文件。

```bash
git commit -m "chore(items): drop item table"
git log -1 --format=format:%B | python3 scripts/check_commit_message.py -
```

---

### Task 3: 治理注销与终验

**Files:**
- Modify: `AGENTS.md:33,50`、`scripts/check_commit_message.py:24`

**Interfaces:**
- Consumes: 提交 A/B 已以 `items` scope 存储(SCOPES 此时仍含 items)。
- Produces: SCOPES 与 AGENTS.md 不再注册 items。

- [ ] **Step 1: 确认顺序前提**

`git log -2 --format=format:%s`。预期:两条 items scope 提交已在历史中。

- [ ] **Step 2: 注销注册**

- `AGENTS.md` 第 50 行:Features 行去掉 `, `items` (item management)`。
- `AGENTS.md` 第 33 行:"teardown deletes users and items" 改为 "teardown deletes users"。
- `check_commit_message.py` 第 24 行:删 `"items",`。

- [ ] **Step 3: 终验**

根目录 `uv run prek run --all-files`。预期:Biome/Ruff/类型检查全过。
再跑 `grep -n "items" AGENTS.md scripts/check_commit_message.py` 与 Task 1 Step 9 四条残留 grep。预期:全部零命中。

- [ ] **Step 4: 提交 C(先列清单经用户确认)**

仅含 `AGENTS.md` 与 `scripts/check_commit_message.py`。

```bash
git commit -m "chore(agents): unregister items commit scope"
git log -1 --format=format:%B | python3 scripts/check_commit_message.py -
```

预期:hook 与校验通过;此后 `items` scope 被拒绝属正常。
