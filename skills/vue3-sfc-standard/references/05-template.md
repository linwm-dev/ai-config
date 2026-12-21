# 7. Template 规范

## R-TEMPLATE-001 模板表达式保持简单

- 来源：Vue Computed Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD**

推荐：

```vue
<span>{{ displayName }}</span>
```

```ts
const displayName = computed(() => {
  return user.value ? `${user.value.firstName} ${user.value.lastName}` : '—'
})
```

避免复杂模板表达式：

```vue
<span>
  {{ user && user.profile && user.profile.name
    ? `${user.profile.name}-${user.roles.filter(...).map(...).join(',')}`
    : '—' }}
</span>
```

模板允许简单属性读取、简单运算和轻量函数调用，但业务判断、复杂链式计算、重复计算 SHOULD 移到 computed / 函数中。

## R-TEMPLATE-002 `v-if` 与 `v-for` 不得放在同一元素

- 来源：Vue Style Guide ｜ Style Guide：A ｜ 项目级别：**MUST NOT**
- 自动检查：`vue/no-use-v-if-with-v-for`

错误：

```vue
<li
  v-for="user in users"
  v-if="user.active"
  :key="user.id"
>
  {{ user.name }}
</li>
```

推荐先过滤：

```ts
const activeUsers = computed(() => users.value.filter(user => user.active))
```

```vue
<li
  v-for="user in activeUsers"
  :key="user.id"
>
  {{ user.name }}
</li>
```

或者把条件放到外层 `<template>`。

## R-TEMPLATE-003 `v-for` 必须使用稳定 `key`

- 来源：Vue Style Guide ｜ Style Guide：A ｜ 项目级别：**MUST**
- 自动检查：`vue/require-v-for-key`（只检查是否有 key，不检查是否稳定）

```vue
<UserCard
  v-for="user in users"
  :key="user.id"
  :user="user"
/>
```

`key` 应是稳定的 primitive identity（通常为 string / number），不要使用对象本身作为 key。

默认禁止用数组 index：

```vue
<!-- ❌ 列表会排序、插入、删除时容易造成状态复用错误 -->
<UserCard
  v-for="(user, index) in users"
  :key="index"
/>
```

只有列表完全静态、永不排序/插入/删除且没有局部状态时才 MAY 使用 index，但通常仍建议寻找稳定标识。

## R-TEMPLATE-004 Attribute 顺序遵循 Vue 官方推荐顺序

- 来源：Vue Style Guide ｜ Style Guide：C ｜ 项目级别：**MUST**
- 自动检查：`vue/attributes-order`

大体逻辑：

```text
定义 → 列表 → 条件 → 渲染修饰 → 全局属性 → 唯一属性 → slot → v-model → 其他指令 → 普通属性 → 事件 → 内容覆盖
```

示例：

```vue
<UserCard
  v-for="user in activeUsers"
  :key="user.id"
  v-model="selectedUser"
  class="user-card"
  :user-name="user.name"
  @click="handleUserClick(user)"
/>
```

条件渲染需要时，应放在不与 `v-for` 冲突的位置，例如：

```vue
<UserCard
  v-if="visible"
  :user-name="user.name"
  @click="handleUserClick(user)"
/>
```

> 本示例刻意避免把 `v-if` 与 `v-for` 写在同一元素上，参见 `R-TEMPLATE-002`。

完整、精确的顺序以 Vue 官方 Style Guide 的“元素 attribute 顺序”条目为准。

## R-TEMPLATE-005 无内容 Vue 组件使用自闭合

- 来源：Vue Style Guide / Vue Guide ｜ Style Guide：B ｜ 项目级别：**MUST**
- 自动检查：`vue/html-self-closing`

```vue
<BaseIcon name="search" />
<UserAvatar :user="user" />
```

有内容或 slot 时正常闭合：

```vue
<BaseButton>
  保存
</BaseButton>
```

## R-TEMPLATE-006 模板引用按版本选择并正确处理生命周期

- 来源：Vue 3.5 API / Guide ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查（部分）：Vue 3.5+ 的 `<script setup>` 启用 `vue/prefer-use-template-ref`（error）；维护既有写法或明确技术限制时可局部禁用并注明原因，函数 ref 的适用性需人工判断。

**适用条件**：Vue 3.5+ 的新 `<script setup>` 模板引用必须使用 `useTemplateRef()`；较早版本使用与模板 ref 同名的 `ref()` / Options API 的 `$refs`。函数 ref 在需要明确管理 identity 时同样合法。

Vue 3.5+：

```ts
const inputRef = useTemplateRef('input')

onMounted(() => {
  inputRef.value?.focus()
})
```

```vue
<input ref="input" />
```

维护既有的同名 ref 写法，或存在明确技术限制时可以保留并说明原因；较早版本必须采用受支持的等价方案：

```ts
const inputRef = ref<HTMLInputElement | null>(null)
```

### 较早版本的同名 ref

```ts
const input = ref<HTMLInputElement | null>(null)

onMounted(() => {
  input.value?.focus()
})
```

模板使用 `ref="input"`；JavaScript 使用 `ref(null)`。挂载前或条件节点移除后可能为 null，DOM 操作需判空。普通 `setup()` 返回该 ref；Options API 在挂载后读取对应 `$refs`。动态列表按项目 patch 能力选择数组收集或函数 ref，不能假定所有 Vue 3 patch 的收集行为完全相同。

### `v-for`

Vue 3.5+ 官方支持：

```ts
const itemRefs = useTemplateRef('items')
```

```vue
<li
  v-for="item in list"
  ref="items"
  :key="item.id"
/>
```

但需要同时遵守两个边界：

1. **ref 数组顺序不保证与源数组顺序一致。** 不得依赖 `itemRefs.value[index]` 与 `list[index]` 一一对应来建立业务关联；
2. Vue 3.5 系列在部分动态增删、slot + `v-for` 等组合场景存在已知 edge case。若代码依赖 ref 数组的实时更新或复杂 slot 渲染，应结合当前 patch 版本进行验证。

需要按业务 key 稳定关联 DOM 时，优先使用函数 ref 显式建立映射：

```ts
const itemRefMap = new Map<string, HTMLElement>()

const setItemRef = (id: string, el: unknown) => {
  if (el instanceof HTMLElement) {
    itemRefMap.set(id, el)
  } else {
    itemRefMap.delete(id)
  }
}
```

```vue
<li
  v-for="item in list"
  :key="item.id"
  :ref="el => setItemRef(item.id, el)"
/>
```

遇到当前 Vue 版本的框架 edge case 时 MAY 使用函数 ref，或在经过验证后使用旧式同名 `ref()` 方案作为局部 workaround。不要因为少数 edge case 否定 `useTemplateRef()` 在普通场景中的默认推荐地位。

## R-TEMPLATE-007 优先语义化 HTML，不使用 `div` 模拟原生控件

- 来源：Accessibility / HTML 语义 ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查：`vue/html-button-has-type`、eslint-plugin-vuejs-accessibility（部分）

```vue
<button
  type="button"
  @click="handleDelete"
>
  删除
</button>
```

不要：

```vue
<div @click="handleDelete">
  删除
</div>
```

如果由于组件库或特殊交互必须实现自定义控件，必须同时处理：

- 键盘操作；
- 焦点；
- ARIA 语义；
- disabled 状态；
- 屏幕阅读器行为。

## R-TEMPLATE-008 可访问性关联 ID 使用 `useId()`

- 来源：Vue API / Accessibility ｜ Style Guide：— ｜ 项目级别：**SHOULD**

**适用条件**：`useId()` 需 Vue 3.5+；较早版本用显式 id prop 或稳定 ID 方案。服务端渲染时保持两端一致，不能用独立随机值生成 label / input 关联。

```ts
const inputId = useId()
```

```vue
<label :for="inputId">用户名</label>
<input
  :id="inputId"
  type="text"
/>
```

`useId()` 生成应用内唯一、SSR 服务端与客户端稳定的 ID。

不要使用：

```ts
const id = Math.random().toString()
```

也不要在 `computed()` 内部调用 `useId()`。

## R-TEMPLATE-009 图片必须明确 `alt`

- 来源：Accessibility ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查：`vuejs-accessibility/alt-text`（部分：只检查是否有 alt，描述是否恰当需人工）

有信息意义：

```vue
<img
  :src="user.avatar"
  :alt="`${user.name} 的头像`"
/>
```

纯装饰图片：

```vue
<img
  src="/decoration.svg"
  alt=""
/>
```

## R-TEMPLATE-010 默认禁止 `v-html`

- 来源：Vue Security Guide ｜ Style Guide：— ｜ 项目级别：**MUST NOT**
- 自动检查：`vue/no-v-html`

```vue
<!-- ❌ -->
<div v-html="userContent" />
```

必须展示富文本时：

1. 明确内容来源；
2. 服务端优先进行安全处理；
3. 前端必要时使用经过评估的 sanitizer；
4. Code Review 明确标注此处为什么允许；
5. 不允许把用户提供内容作为 Vue template 编译执行。

## R-TEMPLATE-011 `v-if` 与 `v-show` 按切换语义选择

- 来源：Vue Conditional Rendering Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD**

默认：

- 条件很少变化、初始可能不渲染、隐藏时需要销毁子组件 / listener → `v-if`
- 元素需要非常频繁地显示 / 隐藏，且保留 DOM 状态有价值 → `v-show`

`v-if` 的切换成本更高，但初始为 false 时是惰性的；`v-show` 始终渲染，只切换 CSS `display`。

不要把 `v-show` 当成“更快的 v-if”，也不要在大型昂贵子树上仅因为可能切换就机械使用 `v-show`。
