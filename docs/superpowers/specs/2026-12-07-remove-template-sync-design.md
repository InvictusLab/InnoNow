# 移除上游模板同步机制

## 意图

InnoNow 从此独立开发,不再跟进 `fastapi/full-stack-fastapi-template` 的更新。移除按需同步机制,删完即止,不留替代物。

## 目标

- 删除同步机制的全部四处载体(见"改动")。

## 非目标

- 不改写 git 历史;已合入的同步提交 `f283028`(77e550a..f8c6c14)保留。
- 保留 `docs/superpowers/` 下的同步设计与计划文档,作为历史记录。
- 不动 `release-notes.md` 与发布流程(`prepare_release.py` 等),它们不属于同步机制。
- 不顺带重写 README/CONTRIBUTING 的模板遗留内容;如需要,另开任务。
- 不新增来源说明或任何替代机制。

## 约束

- 机制无运行时依赖;CI、pre-commit、AGENTS.md 均无引用,删除不影响功能。
- 提交遵循 AGENTS.md:单行 `<type>(<scope>): <subject>`,提交前列清单经确认。

## 方案选择

- **A 纯删除(选定)**:最小 diff;项目来源与最后同步版本已在 git 历史和保留的设计文档中记录。
- B 删除并在 development.md 留来源说明:信息与历史记录重复,弃用。

## 改动

1. 删除 `scripts/sync-template.sh`。
2. 删除 `scripts/tests/test-sync-template.sh`;`scripts/tests/` 随之为空,一并移除。
3. 删除 `.idea/runConfigurations/bash_scripts_sync-template_sh.xml`。
4. 删除 `development.md` 的 "Sync the FastAPI Template" 一节(119–143 行),其余章节不动。

## 留给执行者

- 验证:全仓库搜索确认无 `sync-template` 残留引用;`uv run prek run --all-files` 通过。
- 提交拆分与消息按 AGENTS.md 在提交前确认。
