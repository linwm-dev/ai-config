# 1. SFC 整体结构

## R-SFC-001 按项目版本与语言选择 SFC 脚本形式

- 来源：Vue `<script setup>` 官方文档 ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查（部分）：`vue/component-api-style`、`vue/prefer-define-options`、`vue/block-lang`；语言与组件范式按项目策略配置，新旧组件的适用范围需人工判断。

**适用条件**：全部 Vue 3 SFC；具体语法按 0.7 的版本与语言条件选择。

Vue 3.2+ 的新 Composition API 组件必须使用 `<script setup>`；TypeScript 项目加 `lang="ts"`，JavaScript 项目省略。下面是现代 TS + SCSS 示例，语言和样式不是强制前提。**组件只携带它实际需要的复杂度**：

```vue
<script setup lang="ts">
interface Props {
  title: string
}

const props = defineProps<Props>()
</script>

<template>
  <div class="example-component">
    {{ props.title }}
  </div>
</template>

<style scoped lang="scss">
.example-component {
  // styles
}
</style>
```

Vue 3.0 / 3.1 的组合式逻辑放在普通 `<script>` 的 `setup()` 中。仅展示 Props 时直接使用组件选项，最小组件例如：

```vue
<script>
export default {
  props: {
    title: { type: String, required: true },
  },
}
</script>

<template>
  <div class="example-component">{{ title }}</div>
</template>

<style scoped>
.example-component {
  display: block;
}
</style>
```

既有或明确选择 Options API 的组件同样合法；组件职责与公共契约仍遵守本规范。不得仅为采用新 API 擅自迁移组件范式、升级 Vue 或新增 TypeScript / Sass。

### 例外

允许普通 `<script>` 与 `<script setup>` 共存，但仅限以下场景：

- 模块级、仅执行一次的逻辑；
- named export；
- 某些确实无法由 `<script setup>` / `defineOptions()` 表达的框架或插件要求。

Vue 3.3+ 能用 `defineOptions()` 表达的 `name`、`inheritAttrs` 等配置，不额外增加普通 `<script>`。Vue 3.2 可通过普通 `<script>` 声明这些选项；普通 `setup()` / Options API 直接使用组件选项，均为合法方案。

当确实需要显式稳定组件名时，Vue 3.3+ 的 `<script setup>` 使用下列写法；较早版本在普通 `<script>` 的组件选项中声明 `name`：

```ts
defineOptions({
  name: 'UserDetailPage',
})
```

SFC 在大多数场景可由文件名推导组件名，不要无意义重复声明 `name`。

## R-SFC-002 顶层 Block 顺序固定为 script → template → style

- 来源：Vue Style Guide ｜ Style Guide：C ｜ 项目级别：**MUST**
- 自动检查：`vue/block-order`

```vue
<script setup lang="ts">
// ...
</script>

<template>
  <!-- ... -->
</template>

<style scoped lang="scss">
/* ... */
</style>
```

Vue 官方允许两种一致性顺序；本规范默认采用前者，项目若明确采用另一种，应保持项目内一致。

## R-SFC-003 一个组件一个 `.vue` 文件

- 来源：Vue Style Guide ｜ Style Guide：B ｜ 项目级别：**MUST**

组件应独立成文件。不要在一个 `.vue` 文件里人为承载多个彼此独立的组件职责。

对于极小型、只服务当前组件且无需独立模板的渲染逻辑，也不建议为了“组件化”强行拆分。

## R-SFC-004 不以文件行数作为硬性拆分标准

- 来源：项目工程约定 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

文件 300 行、500 行只能作为认知复杂度信号，**不是强制阈值**。拆分信号与拆分方向统一在 `R-QUALITY-005` 定义；`.vue` 内部按逻辑关注点组织见 `R-SCRIPT-005`。

# 2. 命名规范

## R-NAME-001 SFC 文件名使用 PascalCase

- 来源：Vue Style Guide ｜ Style Guide：B ｜ 项目级别：**MUST**

```text
✅ UserProfile.vue
✅ OrderDetailPanel.vue
❌ userProfile.vue
❌ user-profile.vue   // Vue 官方允许；采用本规范默认命名时统一 PascalCase
❌ profile.vue
```

PascalCase 与 JS/TS 导入名及 SFC 模板中的组件名保持一致，也更利于 IDE 自动补全。

### `index.vue` 入口文件例外

当既有项目或框架明确把 `index.vue` 作为模块 / 路由入口文件时，该入口 SFC **MAY** 使用 `index.vue`。

该例外只适用于明确的入口文件；普通页面和可复用组件仍 MUST 使用 PascalCase 文件名。

需要注意：SFC 会从文件名推导组件名，因此 `index.vue` 默认会得到 `Index` 这一单词名。若组件名会影响 DevTools、递归引用、`KeepAlive include/exclude` 或多单词组件名要求（`R-NAME-002`），应优先：

```ts
defineOptions({
  name: 'UserDetailPage',
})
```

或者直接使用 `UserDetailPage.vue` 等具名文件。不要为了保留 `index.vue` 而牺牲组件名的可读性和可识别性。

## R-NAME-002 组件名使用多单词

- 来源：Vue Style Guide ｜ Style Guide：A ｜ 项目级别：**MUST**
- 自动检查：`vue/multi-word-component-names`

```text
✅ UserCard.vue
✅ SearchInput.vue
❌ User.vue
❌ Item.vue
```

根组件 `App.vue`、Vue 内置组件等官方例外除外。

## R-NAME-003 基础组件统一使用 `Base` 前缀

- 来源：Vue Style Guide + 项目约定 ｜ Style Guide：B ｜ 项目级别：**SHOULD**

```text
BaseButton.vue
BaseInput.vue
BaseDialog.vue
BaseIcon.vue
```

基础组件原则上不依赖具体业务状态，不直接耦合 Pinia 业务 Store。

## R-NAME-004 强耦合子组件携带父组件语义

- 来源：Vue Style Guide ｜ Style Guide：B ｜ 项目级别：**SHOULD**

```text
TodoList.vue
TodoListItem.vue
TodoListItemButton.vue
```

优于：

```text
TodoList.vue
Item.vue
Button.vue
```

子组件已放在父组件的组件模块目录中（如 `TodoList/components/`）时，目录已经表达了父级语义，可以使用最近有意义的父级语义作为前缀（如 `ListItem.vue`），不机械复制完整祖先名称；具体目录组织由项目结构规范决定。

## R-NAME-005 SFC 模板中的组件使用 PascalCase

- 来源：Vue Style Guide / Vue Guide ｜ Style Guide：B ｜ 项目级别：**MUST**
- 自动检查：`vue/component-name-in-template-casing`

```vue
<UserProfile />
<BaseButton />
```

不要写：

```vue
<user-profile />
<base-button />
```

> 本规则只针对 SFC / string template；in-DOM template 受 HTML 解析限制，需要 kebab-case，但不属于本规范目标场景。

## R-NAME-006 Props 声明使用 camelCase，模板传参使用 kebab-case

- 来源：Vue Guide / Vue Style Guide ｜ Style Guide：B ｜ 项目级别：**MUST**
- 自动检查：`vue/prop-name-casing`、`vue/attribute-hyphenation`

```ts
interface Props {
  userName: string
  isDisabled?: boolean
}
```

```vue
<UserCard
  :user-name="userName"
  :is-disabled="disabled"
/>
```

不要在同一项目中混用：

```vue
<UserCard :userName="userName" />
<UserCard :user-name="userName" />
```

## R-NAME-007 事件定义使用 camelCase，模板监听使用 kebab-case

- 来源：Vue Guide ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查：`vue/custom-event-name-casing`、`vue/v-on-event-hyphenation`

```ts
const emit = defineEmits<{
  submitSuccess: [id: string]
}>()

emit('submitSuccess', id)
```

```vue
<MyForm @submit-success="handleSubmitSuccess" />
```

Vue 3 会处理自定义事件名的大小写转换。本规范默认采用：

```text
JS / TS 声明与 emit()：camelCase
SFC Template 监听：kebab-case
```

## R-NAME-008 自定义事件 SHOULD NOT 与原生 DOM 事件无意同名

- 来源：Vue Component Events Guide / Fallthrough Attributes Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD NOT**
- 自动检查：`vue/no-shadow-native-events`

普通业务组件避免定义：

```ts
const emit = defineEmits<{
  click: []
  input: [value: string]
  change: [value: string]
}>()
```

原因：当组件把某个事件声明在 `emits` 中后，对应监听器会被该组件“消费”，不再作为 fallthrough listener 自动传递给根 DOM。以 `click` 为例，父组件的 `@click` 将只监听组件显式 `emit('click')` 的事件，而不再自动监听根元素的原生 click。

应优先使用具有业务语义的事件名：

```ts
submitSuccess
selectionChange
itemRemove
valueConfirm
```

### 允许的例外

基础封装组件可以有意保持 DOM 语义：

```vue
<BaseButton @click="handleClick" />
<BaseInput @input="handleInput" />
```

此时必须明确这是组件公共 API 的设计，而不是无意撞名。

## R-NAME-009 事件处理函数统一使用 `handleXxx`

- 来源：项目约定 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

```ts
const handleSubmit = () => {}
const handleInput = () => {}
const handleDialogClose = () => {}
```

`onXxx` 更适合作为“外部回调 / 参数 / 注册项”的命名；组件内部事件处理器优先 `handleXxx`。

## R-NAME-010 布尔变量和布尔 Props 使用可读前缀

- 来源：项目约定 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

推荐：

```ts
isLoading
isVisible
hasPermission
canSubmit
shouldRefresh
```

避免语义模糊：

```ts
loadingFlag
visibleStatus
checkPermission
```

## 2.1 命名速查表

| 对象 | JS / TS 声明 | SFC Template 使用 |
| --- | --- | --- |
| 组件文件 | `UserCard.vue` | — |
| 组件标识符 | `UserCard` | `<UserCard />` |
| Prop | `userId` | `:user-id="userId"` |
| 自定义事件 | `submitSuccess` | `@submit-success="handleSubmitSuccess"` |
| 命名 `v-model` | `defineModel('firstName')` | `v-model:first-name="firstName"` |
| 内部事件处理函数 | `handleSubmitSuccess` | `@submit-success="handleSubmitSuccess"` |

> 原则：**JavaScript / TypeScript 遵循 camelCase / PascalCase；HTML attribute / event listener 位置遵循 kebab-case。**
