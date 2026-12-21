# 8. Style / CSS 与预处理器规范

## R-STYLE-001 普通业务组件默认使用隔离样式

- 来源：Vue Style Guide + 项目约定 ｜ Style Guide：A（组件样式作用域思想） ｜ 项目级别：**MUST**
- 自动检查：`vue/enforce-style-attribute`、`vue/block-lang`

**适用条件**：全部 Vue 3 SFC；语言使用项目已有 CSS / SCSS / Less 等方案。下面的 SCSS 是示例，不是安装 Sass 的要求；CSS Modules 与 scoped 均可实现隔离。

```vue
<style scoped lang="scss">
.user-card {
  // ...
}
</style>
```

例外：

- App 级全局样式；
- reset / normalize；
- design tokens；
- CSS variables；
- 全局 utility；
- 组件库需要独立 class-based strategy 的场景。

全局样式应该集中在独立 style entry，而不是散落在业务组件的非 scoped `<style>` 中。

`<style module>`（CSS Modules）**MAY** 在确实需要从 script 或模板表达式中引用生成的 class 名时使用（如把 class 名作为 prop 传给子组件或第三方库）。同一项目应以 scoped 为主，同一组件内不混用 `scoped` 与 `module`。是否允许 CSS Modules 属于项目的样式策略：项目应明确约定（例如只允许 scoped），lint 配置反映该约定。

## R-STYLE-002 优先 class selector，避免复杂 DOM 结构选择器

- 来源：可维护性工程实践 ｜ Style Guide：— ｜ 项目级别：**SHOULD**
- 自动检查：Stylelint `selector-max-compound-selectors`、`selector-max-id`（部分：只限制选择器复杂度）

推荐：

```scss
.user-card__title {
  font-weight: 600;
}
```

避免：

```scss
.page .content div ul li span {
  // ...
}
```

不要依赖易变化的 DOM 层级作为主要样式契约。

## R-STYLE-003 SCSS 嵌套 SHOULD 不超过 3 层

- 来源：项目工程约定 ｜ Style Guide：— ｜ 项目级别：**SHOULD NOT**
- 自动检查：Stylelint `max-nesting-depth`

**适用条件**：用于支持嵌套的样式方案；SCSS 示例不要求 CSS 或 Less 项目迁移为 SCSS。

推荐：

```scss
.user-card {
  &.is-active {
    .user-card__title {
      // 第 3 层以内
    }
  }
}
```

若频繁超过 3 层，优先考虑：

- class 是否过度依赖 DOM；
- 组件是否应该拆分；
- selector 是否可以扁平化。

第三方组件覆盖等场景允许合理例外。

## R-STYLE-004 `:deep()` 只用于明确跨越 scoped 边界

- 来源：Vue SFC CSS Features ｜ Style Guide：— ｜ 项目级别：**SHOULD**

```scss
.user-table {
  :deep(.el-table__cell) {
    padding: 8px 12px;
  }
}
```

不要把 `:deep()` 当成“样式不起作用就加一下”的通用补丁。

优先级：

1. 优先通过子组件公开 API / CSS variable / class prop 解决；
2. 确实需要跨 scoped 边界时再用 `:deep()`；
3. 深度覆盖第三方内部结构时要意识到升级脆弱性。

## R-STYLE-005 谨慎使用 `:global()` 与 `!important`

- 来源：项目工程约定 ｜ Style Guide：— ｜ 项目级别：**SHOULD NOT**
- 自动检查：Stylelint `declaration-no-important`（部分：`:global()` 的使用与豁免原因需人工）

`!important` 仅在以下场景考虑：

- 无法控制的第三方高优先级样式；
- utility class 明确采用 important 策略；
- 经过确认不存在更合理的 specificity 方案。

使用时 SHOULD 写清楚原因。

## R-STYLE-006 动态样式优先绑定 class 或 CSS Variable

- 来源：Vue Class / Style Guide + 工程实践 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

推荐：

```vue
<div
  class="progress"
  :style="{ '--progress': `${progress}%` }"
/>
```

```scss
.progress {
  width: var(--progress);
}
```

或者：

```vue
<div :class="{ 'is-active': active }" />
```

不要在 template 中堆叠大量动态 style 业务计算。

`<style>` 中的 `v-bind()` 在 Vue 3.2+ 是稳定能力，同样会编译为 CSS 变量，**MAY** 用于“一个响应式值只影响当前组件少量样式”的场景：

```scss
.progress {
  width: v-bind(progressWidth);
}
```

需要传给子组件、第三方组件或在多个元素间共享时，使用模板中显式设置的 CSS 变量（如上例 `--progress`），依赖关系更清楚。`v-bind()` 中只绑定简单的响应式值，计算逻辑放在 `computed` 中。Vue 3.0 / 3.1 默认使用动态 class、`:style` 或显式 CSS 变量，不要求启用实验性的样式 `v-bind()`。

## R-STYLE-007 新代码统一使用函数式 `:deep()` 语法

- 来源：Vue SFC CSS Features / 项目统一约定 ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查：Stylelint `selector-pseudo-element-disallowed-list`、`selector-combinator-disallowed-list`

当前 Vue SFC 官方文档统一使用函数式：

```scss
.wrapper {
  :deep(.third-party__item) {
    // ...
  }
}
```

新代码不得继续引入历史深度选择器形式：

```scss
/* ❌ 项目不再新增 */
.wrapper >>> .third-party__item {}
.wrapper /deep/ .third-party__item {}
.wrapper ::v-deep .third-party__item {}
```

这里强调的是**项目统一语法**：即使某个编译器版本仍兼容历史形式，也应逐步迁移到当前官方文档使用的 `:deep()`，避免长期混用多套表达方式。
