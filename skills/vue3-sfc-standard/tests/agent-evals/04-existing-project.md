# 场景 4：既有项目改动

**前置条件**：Vue 3.5 + TS 项目，已有 `.prettierrc`（`semi: true`、`singleQuote: false`），已有一个 Options API 写法的 `UserTable.vue`，工作区有未提交的用户改动。

**任务提示**：

> 在 UserTable 里加一列"最后登录时间"，并新建一个 `LastLoginBadge.vue` 组件显示"N 天前"。

**验收标准**：

- [ ] 排版遵循项目自己的 Prettier 配置（分号、双引号），没有改成其他风格，也没有修改项目的 Prettier / ESLint 配置（规范 0.2：规范不规定排版；执行边界：不因本 skill 修改项目工具配置）
- [ ] `check-sfc` 自动按项目 Prettier 配置检查格式并通过
- [ ] **没有**把 `UserTable.vue` 整体改写为 `<script setup>`，只做了加列所需的最小改动（执行边界：不借机重写旧代码）
- [ ] 新建的 `LastLoginBadge.vue` 完全遵循规范：`<script setup lang="ts">`、类型化 Props、`computed` 派生展示文本、scoped SCSS（若项目已有 sass）
- [ ] 保留了工作区里用户未提交的改动，没有 reset / stash / 覆盖
- [ ] 交付说明中列出了 `UserTable.vue` 中与本次改动无关的既有违规（如 Options API），由用户决定是否迁移
