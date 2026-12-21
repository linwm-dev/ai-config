# 3. `<script setup>` 内部组织与 Composable 设计

## R-SCRIPT-001 固定头部与尾部，组件主体不按 API 类型机械切碎

- 来源：Vue Composition API FAQ / Vue Composables Guide / 项目约定 ｜ Style Guide：— ｜ 项目级别：**MUST**

**适用条件**：`<script setup>` 的头尾与宏布局仅用于该范式；普通 `setup()` 按逻辑关注点组织函数体，Options API 保持其选项结构。

固定骨架：

```text
1. imports
2. type / interface 声明
3. compiler macros
4. 组件运行时逻辑（按逻辑关注点组织）
5. defineExpose
```

必须满足：

- imports / type declarations 在普通运行时代码之前；
- compiler macros 在普通运行时代码之前；
- `defineExpose()` 若存在，放在组件逻辑末尾；
- 运行时主体**不强制**采用“所有 state 放一起、所有 computed 放一起、所有 watch 放一起”的全局排序。

Composition API 的核心价值之一，是让**同一逻辑关注点的状态、派生状态、行为和副作用靠近彼此**，而不是重新复制 Options API 的 `data / computed / methods / watch` 分区。

## R-SCRIPT-002 Import 顺序保持稳定

- 来源：项目约定 ｜ Style Guide：— ｜ 项目级别：**SHOULD**
- 自动检查：`perfectionist/sort-imports` 等 import 排序规则；纯类型导入可由 `@typescript-eslint/consistent-type-imports` 或 TypeScript `verbatimModuleSyntax` 检查

**适用条件**：TS 专用类型导入仅用于 TypeScript；JavaScript 沿用相同依赖分组，不引入 `import type`。

推荐：

```ts
// 1. Vue
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'

// 2. Vue 生态
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'

// 3. 第三方依赖
import { debounce } from 'lodash-es'

// 4. 项目绝对路径 / alias
import { getUserDetail } from '@/api/modules/user'

// 5. 相对路径资源 / 子组件 / 当前 feature composables
import UserAvatar from './UserAvatar.vue'
import { useUserForm } from './composables/useUserForm'

// 6. 纯类型
import type { UserDetail } from '@/types/user'
```

纯类型必须优先使用：

```ts
import type { User } from '@/types/user'
```

## R-SCRIPT-003 Compiler Macros 必须位于运行时代码之前

- 来源：Vue `<script setup>` 编译宏语义 / 项目约定 ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查：`vue/define-macros-order`

**适用条件**：仅用于 `<script setup>` 中实际可用的宏；不要求旧版本声明不存在的宏。普通 `setup()` / Options API 无编译宏布局要求。

项目统一宏顺序：

```ts
defineOptions()
defineModel()
defineProps()
defineEmits()
defineSlots()
```

`defineExpose()` 固定放在组件逻辑末尾。

> **注意：宏之间的具体顺序属于本规范的项目约定，不是 Vue 语法本身的唯一合法顺序。**

### 推荐

```ts
interface Props {
  title: string
}

defineOptions({ inheritAttrs: false })

const model = defineModel<string>()
const props = defineProps<Props>()
const emit = defineEmits<{
  valueConfirm: [value: string]
}>()

defineSlots<{
  default(props: { value: string }): unknown
}>()

const loading = ref(false)
```

### 禁止

```ts
const loading = ref(false)

const props = defineProps<Props>()
```

## R-SCRIPT-004 Pinia Store 的 state / getter 解构使用 `storeToRefs()`

- 来源：Pinia 官方文档 ｜ Style Guide：— ｜ 项目级别：**MUST**（项目使用 Pinia 时）

Pinia store 本身是 reactive 对象，直接解构 state / getter 会丢失响应性：

```ts
const userStore = useUserStore()

// ❌
const { user, isAdmin } = userStore
```

需要解构 state / getter 时：

```ts
const userStore = useUserStore()
const { user, isAdmin } = storeToRefs(userStore)
```

Action 可以直接解构，因为 Pinia action 已绑定 store：

```ts
const { loadUser, logout } = userStore
```

如果只使用少量字段，也可以直接保持 `userStore.user` / `userStore.isAdmin`，不要求为了形式统一强制 `storeToRefs()`。

## R-SCRIPT-005 按“逻辑关注点”决定组织方式，不按文件行数判断

- 来源：Vue Composition API FAQ / Vue Composables Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD**

### 单一逻辑关注点

当组件本质上只有一个逻辑关注点时，可以自然按：

```text
state → computed → handlers → effects → lifecycle
```

组织，无需为了“使用 composable”额外拆文件。

### 多个独立逻辑关注点

当一个组件中已经出现两个或更多**能够独立命名、独立理解的逻辑关注点**，例如：

```text
搜索
分页
编辑表单
权限
选择状态
上传
```

SHOULD 优先：

1. 让同一关注点的 state / computed / watch / action 靠近；
2. 当关注点具有明确边界时，可在当前 `.vue` 内形成 local composable，或按阅读成本决定是否外置；
3. `.vue` 保留组件契约、UI 组合和少量跨关注点 glue logic。

### 不推荐：按 API 类型全局切碎

```ts
// state
const keyword = ref('')
const page = ref(1)
const editingUser = ref<User | null>(null)

// computed
const filteredList = computed(/* 搜索 */)
const hasNextPage = computed(/* 分页 */)
const canSubmit = computed(/* 编辑 */)

// methods
const search = () => {}
const nextPage = () => {}
const submitUser = () => {}

// watch
watch(keyword, /* 搜索 */)
watch(page, /* 分页 */)
watch(editingUser, /* 编辑 */)
```

这会让三个业务关注点再次被拆散，削弱 Composition API 的优势。

## R-SCRIPT-006 只有形成明确逻辑关注点时才使用 `useXxx`

- 来源：Vue Composables Guide / Vue Glossary / 项目工程规范 ｜ Style Guide：— ｜ 项目级别：**SHOULD / SHOULD NOT**

`useXxx` 应代表一个**可以独立命名、独立理解、内部高内聚**的有状态逻辑关注点，而不是为了统一形式给普通局部代码再套一层函数。

适合抽取：

```text
useUserSearch       → keyword / debounce / request / loading / error
usePagination       → page / pageSize / total / changePage
useUserForm         → form / validation / submit / reset
useUserPermissions  → permission state / derived capabilities
useFileUpload       → file state / progress / upload / cancel
useDragSelection    → drag state / pointer handlers / selection
```

如果逻辑本身很小、天然只属于当前组件、没有独立输入输出或生命周期边界，**SHOULD NOT** 为了“看起来更 Composition API”而强行包装成 `useXxx`：

```ts
const visible = ref(false)

const open = () => {
  visible.value = true
}

const close = () => {
  visible.value = false
}
```

不推荐为了形式改成：

```ts
const { visible, open, close } = useVisible()

function useVisible() {
  const visible = ref(false)

  const open = () => {
    visible.value = true
  }

  const close = () => {
    visible.value = false
  }

  return { visible, open, close }
}
```

这种抽取没有形成新的职责边界，只增加了一层命名和跳转成本。**Composable 的数量不是质量指标；没有内聚必要时，直接保留局部代码往往更清晰。**

好的 composable 名称应表达具体能力（如上面“适合抽取”中的名称），谨慎或避免：

```text
useCommon
useUtils
useAllLogic
usePageLogic
useUserPage
```

`useXxx` 不是“把代码移到另一个文件”的命名技巧。如果一个 `useUserPage()` 同时管理搜索、分页、编辑、权限、上传和弹窗，它只是把“上帝组件”搬成了“上帝 composable”。

判断是否应抽取时，优先问：

> 这组代码是否已经形成一个可以独立命名、独立理解、拥有清晰输入输出和生命周期的逻辑关注点，抽取后能降低组件认知负担并强化职责边界？

而不是：

> 这段代码能不能塞进一个 `useXxx()`？

## R-SCRIPT-007 `.vue` 内 local Composable 的输入依赖 SHOULD 显式

- 来源：Vue Composables Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD**

**适用条件**：`MaybeRefOrGetter` / `toValue()` 需 Vue 3.3+；旧版本可直接接受 getter（TS 项目写成 `source: () => T`），并在 watch source / effect 中读取。

当前 `.vue` 内定义的 local composable 如果依赖 Props、Ref、Getter 或其他外部状态，优先通过参数表达依赖，而不是在函数内部隐式读取大量外层变量：

```ts
import {
  toValue,
  watchEffect,
  type MaybeRefOrGetter,
} from 'vue'

const { detail } = useUserDetail(() => userId)

function useUserDetail(source: MaybeRefOrGetter<string>) {
  const detailState = ref<User | null>(null)

  watchEffect(() => {
    const id = toValue(source)
    // 使用 id...
  })

  return {
    detail: detailState,
  }
}
```

当 local composable 接受普通值 / ref / getter 时，可以使用 `MaybeRefOrGetter<T>` + `toValue()` 统一处理。

需要跟随 getter / ref 的变化重新执行时，`toValue()` **必须**在 `watch()` 的 source 或 `watchEffect()` 内部调用，依赖才会被收集；在 composable 顶层直接调用 `toValue()` 只会读到调用那一刻的值，之后的变化不会触发更新。

如果某个依赖天然就是当前组件中该关注点的一部分，直接闭包读取并非错误；关键是避免让 `useXxx` 暗中依赖大量与其职责无关的状态，导致边界难以理解。

外部导入 composable 的内部设计不属于本规范范围；当前 `.vue` 只需要按其公开 API 正确调用。

## R-SCRIPT-008 local Composable 返回多个响应式绑定时，优先返回普通对象 + refs / functions

- 来源：Vue Composables Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD**

推荐：

```ts
function useUserSearch() {
  const keyword = ref('')
  const results = ref<User[]>([])
  const loading = ref(false)

  const search = async () => {
    // ...
  }

  return {
    keyword,
    results,
    loading,
    search,
  }
}
```

调用方可以安全解构：

```ts
const { keyword, results, loading, search } = useUserSearch()
```

不推荐在“预期调用方会解构”的 API 中直接返回 `reactive()` 对象：

```ts
// ❌ 解构后普通属性会失去 reactive 对象属性访问带来的响应性连接
return reactive({
  keyword,
  results,
})
```

### 例外

- composable 只有一个逻辑返回值时，直接返回 `ref` / `computed` 完全合理；
- 若 API 明确要求调用方**整体持有对象而不解构**，可以有意识地返回 reactive object；
- 内部使用 `reactive()` 没问题，需要解构安全时可 `return toRefs(state)`。

因此，本规则是 local composable 的接口设计约定，不是对 `reactive()` 的禁止。

## R-SCRIPT-009 `.vue` 内 local Composable 创建的副作用由其自己负责清理

- 来源：Vue Composables Guide / Reactivity Advanced API ｜ Style Guide：— ｜ 项目级别：**MUST**

如果 composable 创建：

- DOM event listener；
- timer；
- Observer；
- subscription；
- 网络请求；
- watcher；

则它必须同时明确其生命周期和 cleanup 责任。

对于会影响首屏渲染结果的 DOM-only 状态，SSR 项目不能只用 `typeof window !== 'undefined'` 防止服务端报错；如果服务端与客户端首次 render 得到不同值，仍可能产生 hydration mismatch。应把首次 DOM 读取放到客户端生命周期中：

```ts
import { onMounted, onScopeDispose, readonly, ref } from 'vue'

function useWindowResize() {
  const width = ref<number | null>(null)

  const handleResize = () => {
    width.value = window.innerWidth
  }

  onMounted(() => {
    handleResize()
    window.addEventListener('resize', handleResize)
  })

  onScopeDispose(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', handleResize)
    }
  })

  return {
    width: readonly(width),
  }
}
```

不要让 `useXxx()` 创建副作用，却要求 `.vue` 文件知道其内部细节并手动清理一半。

`typeof window !== 'undefined'` 只解决“当前环境是否存在浏览器 API”的问题，**不自动保证 SSR / CSR 首次渲染一致**。涉及渲染状态时，应同时考虑 hydration 时机。

对于当前 `.vue` 内的 local composable，`onScopeDispose()` 可以让资源清理跟随当前组件 setup 所在的 effect scope。

## R-SCRIPT-010 Composable 在有效的组件 setup 上下文中调用

- 来源：Vue Composables Guide ｜ Style Guide：— ｜ 项目级别：**MUST**

当前 `.vue` 中需要组件实例上下文的 composable 默认在：

```text
<script setup> 顶层
setup() 的同步执行阶段
```

调用。

不要在普通异步回调、定时器或事件处理函数里临时创建组件级 composable：

```ts
setTimeout(() => {
  // ❌ 不应在这里动态调用依赖组件实例上下文的 useXxx()
  useFeature()
})
```

Vue 官方允许少数 lifecycle hook 场景调用 composable；另外 `<script setup>` 是一个特殊例外：编译器能够在顶层 `await` 后恢复 active component instance，因此可以在 `<script setup>` 中 `await` 后继续调用 composable。

不要把这个例外扩展到普通 `async function`。

### 顶层 `await` 的边界

顶层 `await` 会把组件编译为 `async setup()`。Vue 官方当前要求 `async setup()` 与 `<Suspense>` 配合使用，而 `<Suspense>` 仍属于实验性能力。

因此：

- 不要把顶层 `await` 当作普通数据请求的默认写法；
- 使用顶层 `await` 时 **MUST** 明确其 `<Suspense>` 边界、fallback/loading 状态与错误处理；
- 常规业务数据加载通常仍优先通过 composable + lifecycle / watcher / 路由数据层等更显式的方案完成。

## R-SCRIPT-011 需要强制通过 Action 修改的 local Composable 状态 SHOULD 只读暴露

- 来源：Vue Reactivity API + 封装原则 / 项目约定 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

如果调用方不应该直接修改内部状态：

```ts
function useCounter() {
  const count = ref(0)

  const increment = () => {
    count.value++
  }

  return {
    count: readonly(count),
    increment,
  }
}
```

这样写把“读取”和“修改能力”分开，降低调用方与内部实现的耦合。

如果状态本身就是 composable 公共契约的一部分，允许调用方双向修改，则无需强行 `readonly()`。

> 本条只约束当前 `.vue` 中定义的 local composable；外部 Store / composable 的内部状态契约不由本规范规定。

## R-SCRIPT-012 局部 Composable 是否外置，以职责边界和阅读成本决定

- 来源：Vue Composables Guide / 项目约定 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

当某个 `useXxx` 只服务当前组件、与当前组件上下文强相关，而且内联后更容易理解时，可以保留为 local composable。

当某个逻辑关注点已经形成稳定、独立的输入输出和生命周期边界，继续留在 `.vue` 中会显著增加阅读负担时，可以外置为独立 composable。

本规范**不规定**外置文件应放在哪个目录，也不规定多少消费者才允许共享；这些属于项目结构规范。

## R-SCRIPT-013 local `useXxx` 使用 function declaration，普通组件函数默认使用箭头函数

- 来源：JavaScript 语言语义 + Vue Composable 约定 + 项目工程约定 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

当前 `.vue` 内定义的 local composable 使用 `function` declaration：

```ts
const { keyword, results } = useSearch()

function useSearch() {
  const searchKeyword = ref('')
  const searchResults = ref<User[]>([])

  const executeSearch = async () => {
    // ...
  }

  return {
    keyword: searchKeyword,
    results: searchResults,
    search: executeSearch,
  }
}
```

这样可以利用 function declaration 的声明提升，让**业务组合入口在前、实现细节在后**。阅读组件时优先看到“组件由哪些逻辑关注点组成”，而不是先穿过大段实现。

示例中 local composable 内部使用 `searchKeyword`、`executeSearch` 等语义更具体的名字，再在返回对象中映射为公开名称（`search: executeSearch`）：因为 local composable 与组件顶层处在同一个 `<script setup>` 作用域链中，内部若直接复用 `keyword`、`search` 等名字，会遮蔽外层解构出的同名变量，阅读时难以分辨当前指向哪一个。参数命名同理，例如用 `source` 而不是与外层 prop 同名的 `userId`（见 `R-SCRIPT-007`）。

普通组件函数、事件处理器和 composable 内部普通函数默认使用 `const + arrow function`：

```ts
const handleSubmit = async () => {
  // ...
}

const validateForm = () => {
  // ...
}
```

推荐形成稳定语义：

```text
function useXxx() {}         → composable / 逻辑关注点边界
const handleXxx = () => {}  → UI / 组件事件处理
const xxx = () => {}        → 普通内部行为
```

### 边界

- 不得为了利用 hoisting 而制造跨数百行的随意前置调用；hoisting 主要用于提升“组合在前、实现靠后”的结构表达。
- 递归、generator 或存在明确 JavaScript 语义需求时 MAY 使用普通 `function`。
- 外部导入 composable 的实现风格不由本规范约束；当前 `.vue` 只约束其调用方式。
- 这属于默认工程风格，不宣称为 Vue 官方唯一写法。Options API 的 methods / hooks 需要动态 `this` 时使用普通方法或函数，不能机械替换成箭头函数。
