# 移除上游模板同步机制 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 删除 InnoNow 与上游 `fastapi/full-stack-fastapi-template` 的同步机制(脚本、测试、IDE 配置、文档一节),项目从此独立维护。

**Architecture:** 纯删除,无新增代码。机制无运行时依赖,CI 与 Git hooks 均无引用;四处载体一次删净,历史同步提交与既有设计文档保留。

**Tech Stack:** Git、Markdown;被删对象为 Bash 脚本与 JetBrains 运行配置。

**Spec:** `docs/superpowers/specs/2026-12-07-remove-template-sync-design.md`

## Global Constraints

- 不改写 git 历史;已合入的同步提交 `f283028`(77e550a..f8c6c14)保留。
- 保留 `docs/superpowers/` 全部历史文档,含 `2026-11-30-template-sync-design.md` 与 `2026-11-30-template-sync.md`。
- 不动 `release-notes.md`、`scripts/prepare_release.py`、`scripts/add_latest_release_date.py`、README.md、CONTRIBUTING.md。
- 不新增来源说明或任何替代机制。
- 提交消息单行 `chore(tooling): remove upstream template sync mechanism`,无 body、无 trailer;提交前向用户列出完整清单并获确认;禁用 `--no-verify`、`--signoff`、`--trailer`;hook 拒绝时修正消息重试。

## Review Focus

- 残留引用:删除后仍有文件指向 sync-template,形成死链接 → 全仓库 grep(`docs/superpowers` 除外)必须为空(Task 1 Step 3)。
- 误删范围:diff 波及发布流程、历史文档或运行时代码 → `git status` 只含本计划列出的文件(Task 1 Step 4)。
- development.md 结构:相邻章节被合并或留下多余空行 → `.env` 节与 Pre-commit 节之间恰好一个空行(Task 1 Step 2)。
- 提交消息违规:hook 拒绝或存入消息不合规 → `check_commit_message.py` 验证(Task 1 Step 7)。

---

### Task 1: 删除同步机制四处载体并提交

**Files:**
- Delete: `scripts/sync-template.sh`
- Delete: `scripts/tests/test-sync-template.sh`(`scripts/tests/` 随之为空,一并移除)
- Delete: `.idea/runConfigurations/bash_scripts_sync-template_sh.xml`
- Modify: `development.md:119-144`(删除 "## Sync the FastAPI Template" 整节及其后空行)
- 随提交加入(已存在,未跟踪): `docs/superpowers/specs/2026-12-07-remove-template-sync-design.md`、`docs/superpowers/plans/2026-12-07-remove-template-sync.md`

**Interfaces:**
- Consumes: 无(纯删除,无代码接口)
- Produces: 无

- [ ] **Step 1: 删除三个文件**

```bash
git rm scripts/sync-template.sh scripts/tests/test-sync-template.sh .idea/runConfigurations/bash_scripts_sync-template_sh.xml
rmdir scripts/tests 2>/dev/null || true
```

预期:三个文件进入暂存区删除状态;`scripts/tests/` 不存在。

- [ ] **Step 2: 删除 development.md 同步一节**

删除从 `## Sync the FastAPI Template`(119 行)到 `## Pre-commit Hooks and Code Linting`(145 行)之前的全部内容,含节末空行。保留 117 行正文与下一节标题之间恰好一个空行。其余章节一字不动。

- [ ] **Step 3: 验证无残留引用**

```bash
git grep -n -E 'sync-template|sync_template' -- . ':!docs/superpowers'
git grep -n 'Sync the FastAPI Template' -- development.md
```

预期:两条命令均无输出(exit 1)。`docs/superpowers` 历史文档中的提及属预期保留。

- [ ] **Step 4: 验证改动范围**

```bash
git status --porcelain
```

预期:恰好 3 个 `D`(已暂存)、`development.md` 修改、2 个新文档待添加;无其他文件。

- [ ] **Step 5: 运行仓库检查**

根目录运行 `uv run prek run --all-files`。
预期:全部通过,且未自动修改任何文件;若有 hook 改动了文件,停下报告,不混入本次提交。

- [ ] **Step 6: 列提交清单,获用户确认后提交**

向用户列出:消息 `chore(tooling): remove upstream template sync mechanism`,文件为上述 3 个删除 + `development.md` + 2 个新文档。确认后:

```bash
git add development.md docs/superpowers/specs/2026-12-07-remove-template-sync-design.md docs/superpowers/plans/2026-12-07-remove-template-sync.md
git commit -m "chore(tooling): remove upstream template sync mechanism"
```

- [ ] **Step 7: 验证存入的提交消息**

```bash
git log -1 --format=format:%B | python3 scripts/check_commit_message.py -
```

预期:校验通过。违规时立即报告,经用户授权后才可 amend。
