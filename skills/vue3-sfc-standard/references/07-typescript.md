# 9. SFC 中的 TypeScript（TS 项目适用）

> 本章只约束 TypeScript 代码；JavaScript 项目不要求引入 TS，可用 runtime props、类型判断与 JSDoc 表达边界。Props / Emits / Slots 写法以第 4 章为准。

## R-TS-001 `.vue` 中的 TypeScript 代码应保持明确、可推断的类型语义

- 来源：Vue TypeScript Guide / TypeScript ｜ Style Guide：— ｜ 项目级别：**MUST**

`.vue` 中的 Props、Emits、Template Ref、DOM Event、Provide / Inject 等边界应具有明确类型，不依赖隐式 `any`、不安全断言或“先写了再说”的宽泛类型兜底。

具体 `tsconfig`、TypeScript 版本、类型检查命令属于项目级工具链，不由本规范规定。

## R-TS-002 禁止无理由使用 `any`

- 来源：TypeScript 工程规范 ｜ Style Guide：— ｜ 项目级别：**MUST NOT**
- 自动检查：`@typescript-eslint/no-explicit-any`

优先：

- 明确类型；
- 泛型；
- `unknown` + type guard；
- 库已有类型；
- `ComponentPublicInstance` 等 Vue 类型。

确实无法避免 `any` 时，需要局部使用，不能扩大污染范围。

## R-TS-003 优先类型推断，不写重复类型

- 来源：TypeScript 工程实践 ｜ Style Guide：— ｜ 项目级别：**SHOULD**
- 自动检查：`@typescript-eslint/no-inferrable-types`（部分）

推荐：

```ts
const loading = ref(false)
const total = computed(() => list.value.length)
```

不需要：

```ts
const loading = ref<boolean>(false)
const total = computed<number>(() => list.value.length)
```

只有推断不准确、需要限制联合类型、复杂公共边界时显式写类型。

## R-TS-004 DOM Event Handler 必须有正确事件类型

- 来源：Vue TypeScript Guide ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查：TypeScript `noImplicitAny`

```ts
const handleInput = (event: Event) => {
  if (!(event.currentTarget instanceof HTMLInputElement)) return
  keyword.value = event.currentTarget.value
}
```

用 `currentTarget`（绑定监听器的元素）而不是 `target`（实际触发事件的元素，可能是子元素），并用 `instanceof` 收窄类型，不使用 `as` 断言（`R-TS-001`）。Vue 官方 TypeScript 指南中的 `event.target as HTMLInputElement` 写法只在确定 `target` 就是该元素时成立；原生输入优先直接使用 `v-model`。

禁止隐式 `any`：

```ts
const handleInput = (event) => {
  // ...
}
```

## R-TS-005 `provide` / `inject` 使用 `InjectionKey<T>`

- 来源：Vue TypeScript Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD**

**适用条件**：TypeScript 可使用 `InjectionKey<T>`；JavaScript 使用共享 Symbol / key 和明确的 provider 契约，不引入类型语法。

Key 放在独立文件：

```ts
import type { InjectionKey, Ref } from 'vue'

export const userContextKey = Symbol('userContext') as InjectionKey<Ref<User | null>>
```

这样 provider / consumer 可以共享同一类型契约。

## R-TS-006 Template Ref 优先依赖 Vue 3.5+ 自动类型推断

- 来源：Vue TypeScript Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD**

**适用条件**：自动推断依赖 Vue 3.5+ 与对应语言工具支持；较早版本 TS 项目显式声明 `ref<T | null>`，JavaScript 用 `ref(null)`，均符合规范。

```ts
const inputRef = useTemplateRef('input')
```

静态 SFC ref 通常可由 `@vue/language-tools` 自动推断。

只有无法推断时显式指定：

```ts
const inputRef = useTemplateRef<HTMLInputElement>('input')
```

动态组件实例：

```ts
type ChildInstance = InstanceType<typeof ChildComponent>
const childRef = useTemplateRef<ChildInstance>('child')
```

## R-TS-007 需要真正泛型契约时 MAY 使用 SFC `generic`

- 来源：Vue `<script setup>` / TypeScript ｜ Style Guide：— ｜ 项目级别：**MAY**

**适用条件**：SFC `generic` 需 Vue 3.3+ 及对应 TS 工具支持；较早版本或 JavaScript 使用具体契约、runtime 校验或 JSDoc，不要求泛型化。

当组件的 Props / Emits / Slots 之间存在真实的类型关联，普通联合类型无法准确表达时，可以使用 SFC 泛型：

```vue
<script setup lang="ts" generic="T extends { id: string }">
defineProps<{
  items: T[]
  selected?: T
}>()

const emit = defineEmits<{
  itemSelect: [item: T]
}>()
</script>
```

不要为了“类型更高级”把普通组件泛型化。泛型组件会增加调用方类型理解、IDE 推断和 Template Ref 类型处理成本。

如果需要获取泛型组件实例类型，不能机械使用 `InstanceType<typeof Component>`；按照 Vue 官方说明，需使用 `vue-component-type-helpers` 提供的 `ComponentExposed` 等辅助类型。
