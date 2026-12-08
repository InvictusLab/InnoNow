# 移除 items 示例功能

## 意图

InnoNow 精简为自有产品的底座。items 是上游模板的示例功能,整体移除,删完即止,不留替代物。

## 目标

- 删除 items 的全栈载体:后端 API、模型、CRUD、迁移、i18n 文案、测试;前端页面、组件、导航、测试;重新生成 client。
- 注销 AGENTS.md 与 `scripts/check_commit_message.py` 中的 `items` 提交 scope。

## 非目标

- 不改写迁移历史;现有 6 个迁移保留,item 表由新增迁移删除。
- 不保留 item 数据(按模板示例数据对待,删表即销毁)。
- 不动其他模板功能(users、auth、private、utils 等)。
- 不新增任何替代功能。

## 约束

- `UserPublic` 不暴露 items,其余测试不依赖 items 页面,删除不破坏其他 API。
- 前端 i18n 通过 `import.meta.glob` 直接加载后端 `.ftl`,文案只需改 `backend/app/locales/` 一处。
- `ui-user-delete-confirmation` 文案提及级联删除 items,需同步改写(两个语言包)。
- CI 要求后端覆盖率 ≥90%。
- 提交遵循 AGENTS.md:单行 `<type>(<scope>): <subject>`,提交前列清单经确认。
- 提交顺序:先以 `items` scope 提交代码移除,再改 AGENTS.md/check_commit_message.py 并以 `agents` scope 提交;否则 hook 会拒绝已注销的 scope。

## 方案选择

- **A 新增 drop table 迁移(选定)**:任何已存在的数据库可正常升级;最小 diff;Alembic 标准做法。
- B 压平迁移历史重写初始迁移:所有已存在数据库因版本对不上而报废,工作量更大,仅换来美观,弃用。

## 改动

后端:

1. 删除 `app/api/routes/items.py`;`app/api/main.py` 去掉 items 导入与 `include_router`。
2. `app/models.py`:删除 ItemBase/ItemCreate/ItemUpdate/Item/ItemPublic/ItemsPublic 及 `User.items` 关系。
3. `app/crud.py`:删除 `create_item` 及相关导入。
4. `app/api/routes/users.py`:删除删用户时级联 `delete(Item)` 语句及 Item 导入。
5. 新增 alembic 迁移:drop `item` 表(含索引与外键);downgrade 重建空表。
6. `app/locales/en.ftl`、`zh-Hans.ftl`:删除 `api-item-*`(3 条)与删除后成为孤儿的 19 条 ui key(含 `ui-item*` 及仅 Items 使用的 `ui-id`、`ui-title`、`ui-description`、`ui-copy-id`、`ui-no-description`、`ui-title-required`);保留共享 key `ui-actions`/`ui-cancel`/`ui-delete`/`ui-save`;改写 `ui-user-delete-confirmation` 去掉 items 子句。
7. 测试:删除 `tests/api/routes/test_items.py`、`tests/utils/item.py`;`tests/conftest.py` 去掉 `delete(Item)` 清理。

前端:

8. 删除 `routes/admin/items.tsx`、`components/Items/`(5 个文件)、`components/Pending/PendingItems.tsx`。
9. `components/Sidebar/AppSidebar.tsx`:移除 items 导航项及不再使用的图标导入。
10. 删除 `tests/items.spec.ts`;`tests/utils/random.ts` 去掉 `randomItemTitle`/`randomItemDescription`。
11. 根目录跑 `bash scripts/generate-client.sh` 重新生成 `frontend/src/client/`;`routeTree.gen.ts` 由构建自动更新。

文档:

12. README.md:删除 "Dashboard - Items" 小节(38–40 行);`git rm img/dashboard-items.png`(仅该处引用)。

治理:

13. AGENTS.md:移除 `items` scope 行,修正 "teardown deletes users and items" 描述;`scripts/check_commit_message.py` 同步移除 `"items"`。

## 留给执行者

- 验证:全仓库搜索确认无 items 残留引用(排除 `.items()`、`menuitem` 等通用词);后端测试通过且覆盖率 ≥90%;`bun run build` 通过;`uv run prek run --all-files` 通过。
- 迁移用 autogenerate 生成后人工核对,只含 item 表变更。
- 提交拆分与消息按 AGENTS.md 在提交前确认;本设计文档随代码移除提交。
