# 4. 组件契约：Props / Emits / Model / Slots / Expose / Attrs

## R-CONTRACT-001 Props 优先使用类型声明

- 来源：Vue TypeScript Guide ｜ Style Guide：A（详细 Props 定义原则） ｜ 项目级别：**SHOULD**
- 自动检查：`vue/define-props-declaration`

对于 TypeScript SFC，优先：

```ts
interface Props {
  userId: string
  disabled?: boolean
}

const props = defineProps<Props>()
```

若需要运行时 validator，则 MAY 使用 runtime declaration：

```ts
const props = defineProps({
  status: {
    type: String as PropType<'draft' | 'published'>,
    required: true,
    validator: (value: string) => ['draft', 'published'].includes(value),
  },
})
```

## R-CONTRACT-002 组件契约类型可内联，也可从外部类型文件导入

- 来源：Vue TypeScript Guide / 项目约定 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

**适用条件**：Vue 3.3+ 的类型 Props 宏支持导入类型；Vue 3.2 保持本地接口 / 类型字面量或 runtime props。JavaScript 使用 runtime props，不能照抄 TS 宏类型参数。

Props、Emits、Slots、Model 等契约类型**不强制全部写在 `.vue` 内，也不强制全部外置**。

类型简单、仅当前组件使用时，可以直接内联：

```ts
interface Props {
  title: string
  disabled?: boolean
}

const props = defineProps<Props>()
```

类型较多、被当前组件的多个逻辑块共同使用，或已经由外部模块定义时，可以直接导入：

```ts
import type { Props } from './types'

const props = defineProps<Props>()
```

本规范只要求：

- 类型归属清晰；
- 纯类型使用 `import type`；
- Props 默认值等运行时行为仍在 `.vue` 中表达；
- 不为了“统一形式”强制内联或外置。

外部类型文件具体放在哪个目录，属于项目结构规范，不在本规范范围内。

### `defineProps<T>()` 的 AST 类型转换边界

Vue 支持导入类型和有限的复杂类型，但 type-to-runtime 转换仍基于 AST。

可以：

```ts
interface Props {
  value: SomeConditionalType<string>
}
```

但不要让整个 Props 根类型依赖需要完整 TypeScript 类型分析的条件类型、复杂映射类型等能力。复杂契约应以实际 SFC 编译行为为准。

## R-CONTRACT-003 Vue 3.5+ 默认值优先使用响应式 Props 解构

- 来源：Vue 3.5 Reactive Props Destructure ｜ Style Guide：— ｜ 项目级别：**SHOULD**

```ts
interface Props {
  title?: string
}

const {
  title = '',
} = defineProps<Props>()
```

Vue 3.5+ 中，这类由 `defineProps()` 解构出的变量仍具有响应式编译转换。

### 何时保留 `props`

当需要：

- 大量 props；
- 需要把整个 props 对象传递；
- 代码中使用 `props.xxx` 更清楚；
- 需要避免过度解构；

则使用：

```ts
const props = defineProps<Props>()
```

### 注意

Reactive Props Destructure 是编译器对 `defineProps()` 的特殊处理，**不代表普通 `reactive()` 可以安全解构**。

当解构后的 prop 作为 `watch()` source 或传给需要响应式 source 的 composable 时，必须传 getter / ref 语义，而不是传当前普通值：

```ts
const { userId } = defineProps<Props>()

// ✅
watch(() => userId, handleUserIdChange)
useFeature(() => userId)

// ❌ 传入的是当前值，而不是响应式 source
watch(userId, handleUserIdChange)
```

`withDefaults` 仍是合法方案。Vue 3.2～3.4 的类型声明默认值使用它，并保持 `props.xxx` 的响应性：

```ts
interface Props {
  title?: string
  labels?: string[]
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  labels: () => [],
})
```

数组 / 对象默认值用工厂函数，避免实例共享。JavaScript 的 `<script setup>` 或普通组件选项使用 runtime props 的 `default`。Vue 3.5+ 的响应式解构默认值不需要数组 / 对象工厂；较早版本不要直接解构 Props 后期待自动响应。

## R-CONTRACT-004 禁止修改 Props

- 来源：Vue 单向数据流原则 ｜ Style Guide：— ｜ 项目级别：**MUST NOT**
- 自动检查：`vue/no-mutating-props`

```ts
// ❌
props.title = 'new title'
```

对于对象 / 数组 Props，虽然 JS 技术上允许修改嵌套内容，但默认也 SHOULD NOT 修改，因为这会破坏父子组件单向数据流。

需要修改时：

- emit 给父组件；
- 使用 `defineModel()`；
- 创建局部副本；
- 将共享状态提升到 Store / 父组件。

## R-CONTRACT-005 所有组件事件都必须声明

- 来源：Vue Guide ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查：`vue/require-explicit-emits`、`vue/define-emits-declaration`

```ts
const emit = defineEmits<{
  saveRequest: [payload: FormPayload]
  editCancel: []
}>()
```

优先使用 Vue 3.3+ named tuple：

```ts
const emit = defineEmits<{
  selectionChange: [id: number]
  valueUpdate: [value: string]
}>()
```

这样既是类型契约，也可以让 Vue 正确识别已声明事件，避免监听器错误地作为 fallthrough attribute 继续向 DOM 透传。

## R-CONTRACT-006 双向绑定按版本定义明确的 model 契约

- 来源：Vue Component v-model Guide ｜ Style Guide：— ｜ 项目级别：**MUST**

Vue 3.4+ 的新 `<script setup>` 双向绑定契约必须使用 `defineModel()`；维护既有手写契约或存在明确技术限制时可保留等价方案并说明原因：

```ts
const modelValue = defineModel<string>()
```

命名 model：

```ts
const title = defineModel<string>('title')
```

Vue 3.3 及以下、普通 `setup()` / Options API，或维护既有手写契约、有明确项目约定及技术限制时，使用对应 prop 与 `update:*` 事件。以下 TS 调用签名也适用于 Vue 3.2：

```ts
const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{
  (event: 'update:modelValue', value: string): void
}>()

const modelValue = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})
```

JavaScript 使用 runtime props 与 `defineEmits(['update:modelValue'])`；普通组件使用 `props / emits` 选项与 setup context 的 `emit`。这些等价方案在上述适用范围内合规；不能据此在受支持的新 `<script setup>` 代码中任意放弃 `defineModel()`。该 API 选择目前需人工检查，自检通过不代表已覆盖此要求。

### 注意默认值

`defineModel({ default: ... })` 可能在父组件没有传值时造成父子初始状态不同步。对于真正的双向数据源，应明确谁拥有默认值。

## R-CONTRACT-007 TypeScript Slots 使用 `defineSlots()` 声明契约

- 来源：Vue API ｜ Style Guide：— ｜ 项目级别：**SHOULD**
- 自动检查：`vue/require-explicit-slots`

**适用条件**：`defineSlots()` 仅用于 Vue 3.3+ 的 TS `<script setup>`。较早版本或 JavaScript 使用 `useSlots()` / setup context 的 `slots`；可用类型工具或 JSDoc 表达插槽契约，不要求不受支持的宏。

```ts
defineSlots<{
  default(props: { item: User }): unknown
  footer(props: { count: number }): unknown
}>()
```

如果需要在脚本中调用 slot：

```ts
const slots = defineSlots<{
  default(props: { item: User }): unknown
}>()

const hasDefault = Boolean(slots.default)
```

通常不需要再额外调用 `useSlots()`。

版本、语言或组件范式不适合 `defineSlots()` 时，使用 `useSlots()` / setup context；Vue 3.3+ 的 TS SFC 仍可以因明确的运行时需求采用它们。

## R-CONTRACT-008 `defineExpose()` 保持最小公共 API

- 来源：Vue API / 组件 API 设计原则 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

`<script setup>` 组件默认是封闭的。只有父组件确实需要通过 template ref 命令式调用时才暴露：

```ts
const open = () => {}
const close = () => {}

defineExpose({
  open,
  close,
})
```

不要：

```ts
defineExpose({
  loading,
  formState,
  internalCache,
  request,
  resetInternalState,
  // ...几乎把内部全部暴露
})
```

**MUST NOT** 为了“以后可能会用”而批量暴露内部实现细节。只有存在真实外部消费者的命令式能力才应进入 public API。

如果父组件需要读取大量内部状态，通常意味着组件边界设计存在问题。

## R-CONTRACT-009 多根节点组件必须明确处理 `$attrs`

- 来源：Vue Fallthrough Attributes Guide ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查：`vue/no-duplicate-attr-inheritance`（部分）

多根节点不会自动决定 attribute 应落在哪个元素：

```vue
<template>
  <header />
  <main v-bind="$attrs" />
  <footer />
</template>
```

若需要精确控制透传：

```ts
defineOptions({
  inheritAttrs: false,
})
```

```vue
<template>
  <div class="field-wrapper">
    <input v-bind="$attrs" />
  </div>
</template>
```

不要无意识地把外部 `class`、`style`、监听器透传到错误 DOM 节点。

## R-CONTRACT-010 对象类型 `defineModel()` 默认不要直接修改嵌套属性

- 来源：Vue Component v-model / Props 单向数据流 ｜ Style Guide：— ｜ 项目级别：**SHOULD NOT**

**适用条件**：全部对象 model 契约均应避免隐式父状态修改；`defineModel()` 示例仅适用于 Vue 3.4+，手写 prop / emit 同样适用该原则。

`defineModel()` 返回的 ref 会在对 `.value` **重新赋值**时触发 `update:*`。如果 model 是对象，直接修改嵌套属性：

```ts
const user = defineModel<User>({ required: true })

// ❌ 默认避免：直接修改了父组件传入对象的嵌套状态，
// 且不会经过 model ref 的 setter 发出一次新的 update:modelValue
user.value.name = 'Alice'
```

这本质上仍然共享同一个对象引用，容易形成隐式父状态修改。

优先替换整个值：

```ts
user.value = {
  ...user.value,
  name: 'Alice',
}
```

或把真正需要独立双向绑定的字段拆成更小的 model。

只有父子组件**明确设计为共享可变对象**且团队理解这一语义时，才 MAY 直接修改嵌套属性。

## R-CONTRACT-011 可选 Boolean Prop 要明确“未传”和 `false` 是否同义

- 来源：Vue Props Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD**

**适用条件**：响应式解构的 `= undefined` 仅适用于 Vue 3.5+；较早版本与 JavaScript 使用下文 runtime props 的 `default: undefined`，或 TS `withDefaults` 显式配置默认值。

Vue 对 `Boolean` prop 有特殊 casting：未传递的可选 Boolean prop 默认会得到 `false`，而不是普通可选 prop 的 `undefined`。

因此：

```ts
interface Props {
  disabled?: boolean
}
```

适用于“未传 = false”的常规布尔开关。

如果业务必须区分：

```text
未传
false
true
```

则不要依赖 Boolean casting 的默认行为。Vue 3.5+ 项目优先继续使用类型声明 + Reactive Props Destructure，并显式把默认值设为 `undefined`：

```ts
interface Props {
  disabled?: boolean
}

const { disabled = undefined } = defineProps<Props>()
```

Vue 3.5+ 会把响应式 Props 解构默认值编译为对应的 runtime default，因此该写法可以保留三态语义，同时不必为了这一点退回整对象 runtime props 声明。

这里的 `= undefined` 具有明确的组件 API 语义，不应被当作可删除的冗余代码。

如果项目确实需要 validator、运行时构造器组合等能力，也 MAY 使用等价的 runtime props 声明：

```ts
const props = defineProps({
  disabled: {
    type: Boolean,
    default: undefined,
  },
})
```

三态语义应当是有意识的组件 API 设计，而不是 Boolean casting 的偶然结果。

## R-CONTRACT-012 `defineModel()` modifiers / get / set 只用于明确的输入契约转换

- 来源：Vue Component v-model Guide / `<script setup>` API ｜ Style Guide：— ｜ 项目级别：**MAY**

**适用条件**：`defineModel()` 需 Vue 3.4+；较早版本按 v-model 的 prop、事件与 modifiers prop 契约显式转换，不新增不受支持的宏。

自定义组件确实需要支持 modifier 时，可以：

```ts
const [modelValue, modifiers] = defineModel<string, 'trim'>({
  set(value) {
    return modifiers.trim
      ? value.trim()
      : value
  },
})
```

不要把任意业务转换悄悄塞进 `get` / `set`，让父组件难以理解真实数据流。若转换属于领域逻辑，优先使用明确函数 / composable。

## R-CONTRACT-013 Props / Emits、Provide / Inject 与 Store 按作用域选择

- 来源：Vue Components / Dependency Injection Guide + 工程实践 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

默认选择：

```text
直接父子组件契约
→ Props / Emits / defineModel

同一组件子树中的上下文依赖，层级较深且逐层传递没有业务价值
→ provide / inject

跨页面、跨独立组件树或真正的应用级共享可变状态
→ Store
```

不要把 `provide / inject` 当成“隐形全局 Store”，也不要为了避免一个普通 prop 就引入依赖注入。

使用 provide / inject 时，类型参见 `R-TS-005`；共享状态的修改入口应尽量集中在 provider / action 一侧。
