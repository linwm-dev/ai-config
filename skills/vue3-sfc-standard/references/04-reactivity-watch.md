# 5. 响应式系统

## R-REACTIVITY-001 默认优先使用 `ref()`

- 来源：Vue Reactivity Fundamentals ｜ Style Guide：— ｜ 项目级别：**SHOULD**

Vue 官方明确指出，由于 `reactive()` 不能处理 primitive、整体替换和解构不友好等限制，推荐 `ref()` 作为声明响应式状态的主要 API。

```ts
const loading = ref(false)
const count = ref(0)
const user = ref<User | null>(null)
```

### 适合 `reactive()` 的场景

明确需要一个稳定引用的聚合对象：

```ts
const form = reactive({
  username: '',
  password: '',
  remember: false,
})
```

不要把“对象就 reactive、基本类型就 ref”当作绝对规则。

## R-REACTIVITY-002 禁止直接解构 `reactive()` 的 primitive 属性继续作为响应式状态

- 来源：Vue Reactivity Fundamentals ｜ Style Guide：— ｜ 项目级别：**MUST NOT**
- 自动检查：`vue/no-ref-object-reactivity-loss`（部分）

```ts
const state = reactive({ count: 0 })

// ❌ count 与 state.count 的响应式连接断开
const { count } = state
```

需要解构时：

```ts
const { count } = toRefs(state)
```

或直接保持：

```ts
state.count
```

再次强调：`defineProps()` 的 Vue 3.5+ 响应式解构属于编译器特殊能力，不等价于普通 `reactive()` 解构。

## R-REACTIVITY-003 `computed()` 必须保持纯计算

- 来源：Vue Computed Guide ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查：`vue/no-side-effects-in-computed-properties`

```ts
const fullName = computed(() => `${firstName.value} ${lastName.value}`)
```

禁止：

```ts
const result = computed(() => {
  loading.value = true // ❌ 修改其他状态
  fetchData()          // ❌ 请求
  element.focus()      // ❌ DOM 副作用
  return source.value
})
```

副作用应放到事件函数、watch 或 lifecycle 中。

## R-REACTIVITY-004 不修改 computed 返回的派生状态

- 来源：Vue Computed Guide ｜ Style Guide：— ｜ 项目级别：**MUST NOT**

派生状态应被视为只读快照。

如果确实需要双向派生，可使用 writable computed，但 MUST 有明确语义，不应为了绕过状态设计随意添加 setter。

## R-REACTIVITY-005 正确区分 shallow API 的“语义逃生口”与“性能优化”用途

- 来源：Vue Reactivity Advanced / Reactivity in Depth / Performance Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD**

`shallowRef()` / `markRaw()` 有两类完全不同的用途，不能混为一谈。

### A. 外部 / 不透明实例：优先保证语义正确

对于**内部状态由第三方库管理、依赖对象身份、或明确不应该被 Vue 深度代理**的对象，例如复杂第三方 class 实例、编辑器实例、图表实例、外部状态对象：

```ts
const editor = shallowRef<EditorInstance | null>(null)
```

或在需要嵌入其他 reactive state 时：

```ts
const editor = markRaw(createEditor())
```

这类使用是**响应式边界 / 正确性设计**，不是“性能优化”，不要求先提供 profiling 数据。

不要把“所有第三方对象”机械标记为 raw；判断依据是该值是否应由 Vue 深度代理、是否依赖原始 identity、以及内部状态是否由外部系统管理。

### B. 大型不可变数据：性能优化

对于非常大的不可变数据结构，只有在深层响应式成本成为真实问题时才考虑 `shallowRef()` / `shallowReactive()`。

不要因为“对象很大”就机械改成 shallow API。

原则：

> **先确定响应式语义，再测量性能；不要把 correctness escape hatch 和 performance optimization 混为一谈。**

# 6. Watch、异步与副作用

## R-WATCH-001 `watch` 与 `watchEffect` 按依赖语义选择

- 来源：Vue Watchers Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD**

优先 `watch`：

- 依赖源明确；
- 需要 `newValue` / `oldValue`；
- 需要精确控制触发；
- 不希望隐式依赖增加后改变行为。

适合 `watchEffect`：

- 副作用天然依赖函数体中读取的多个响应式值；
- 需要立即执行；
- 自动依赖收集能明显简化代码。

不要制定“任何情况下都优先 watch”或“任何情况下都优先 watchEffect”的绝对规则。

对于异步 `watchEffect(async () => { ... })`，自动依赖收集只发生在同步执行阶段；首次 `await` 之后访问到的响应式状态不会作为同一轮自动依赖收集的依据。因此依赖复杂或异步边界明显时，优先改成显式 `watch()`。

## R-WATCH-002 监听 reactive 属性必须通过 getter

- 来源：Vue Watchers Guide ｜ Style Guide：— ｜ 项目级别：**MUST**

```ts
const state = reactive({ count: 0 })

watch(
  () => state.count,
  (count) => {
    // ...
  },
)
```

不要：

```ts
watch(state.count, () => {})
```

## R-WATCH-003 谨慎使用 `deep: true`

- 来源：Vue Watchers Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD NOT**

深度 watch 会遍历嵌套结构，复杂数据上成本较高，也容易让依赖边界变得模糊。

优先：

- watch 具体字段；
- watch getter；
- 重新设计数据流；
- 必要时 Vue 3.5+ 可按场景使用数字深度能力，而不是无限深遍历。

## R-WATCH-004 异步 watcher 必须处理过期副作用

- 来源：Vue 3.5 `onWatcherCleanup()` ｜ Style Guide：— ｜ 项目级别：**MUST**（存在竞态风险时）

**适用条件**：全部 Vue 3 异步 watcher；下列 `onWatcherCleanup()` 写法需 Vue 3.5+，较早版本用本条的 `onCleanup` 等价方案。

```ts
watch(userId, async (id) => {
  const controller = new AbortController()

  // 在首个 await 之前注册：userId 变化或组件卸载时中止上一次请求
  onWatcherCleanup(() => {
    controller.abort()
  })

  try {
    const nextUser = await loadUser(id, controller.signal)
    // 不依赖 loadUser 完整遵守中止信号：写入前再确认请求未被中止
    if (controller.signal.aborted) return
    user.value = nextUser
  } catch (error) {
    // 被中止的旧请求不算失败；其余错误在这里明确归属（R-WATCH-008）
    if (!controller.signal.aborted) notifyLoadError(error)
  }
})
```

`onWatcherCleanup()` 必须在 watcher 回调 / effect 的**同步执行阶段**注册，不能放到 `await` 之后。

```ts
watch(userId, async (id) => {
  await something()

  // ❌ 太晚
  onWatcherCleanup(() => {})
})
```

Vue 3.0～3.4 使用 watcher 回调第三个参数的 `onCleanup`，同样负责取消与阻止过期写入：

```ts
watch(userId, async (id, _previousId, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())

  try {
    const nextUser = await loadUser(id, controller.signal)
    if (controller.signal.aborted) return
    user.value = nextUser
  } catch (error) {
    if (!controller.signal.aborted) notifyLoadError(error)
  }
})
```

`onCleanup` 也可用于新版本，不要求换成 `onWatcherCleanup()`。取消请求是资源清理手段，写入前的取消 / 请求代次检查是正确性保护。

## R-WATCH-005 不用 watch 代替 computed

- 来源：响应式设计原则 ｜ Style Guide：— ｜ 项目级别：**MUST NOT**

```ts
// ❌
const fullName = ref('')
watch([firstName, lastName], () => {
  fullName.value = `${firstName.value} ${lastName.value}`
})
```

应该：

```ts
const fullName = computed(() => `${firstName.value} ${lastName.value}`)
```

watch 用于副作用，不用于构造普通派生状态。

## R-WATCH-006 生命周期函数只承载“时机语义”

- 来源：项目工程约定 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

不推荐：

```ts
onMounted(async () => {
  // 80 行初始化逻辑
})
```

推荐：

```ts
const initPage = async () => {
  try {
    await loadDetail()
    initShortcuts()
  } catch (error) {
    notifyLoadError(error)
  }
}

onMounted(() => {
  // initPage 自己处理错误，这里有意不等待（R-WATCH-008）
  void initPage()
})
```

生命周期钩子应该让读者快速知道“什么时候做什么”，而不是成为业务逻辑垃圾桶。

## R-WATCH-007 只有确实依赖 DOM 更新时才调整 watcher flush 时机

- 来源：Vue Watchers Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD**

默认 watcher 时机满足绝大多数业务逻辑。

需要读取**组件更新后的 DOM**时，可使用：

```ts
watch(source, callback, {
  flush: 'post',
})
```

`flush: 'sync'` 会在 Vue 批处理之前同步触发，应视为特殊工具，SHOULD NOT 用于可能高频变化的数据源或普通业务监听。

## R-WATCH-008 异步事件处理必须明确错误归属

- 来源：JavaScript Promise 语义 + Vue 错误处理能力 + 工程实践 ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查：`@typescript-eslint/no-floating-promises`、`@typescript-eslint/no-misused-promises`（部分：类型感知；默认 `ignoreVoid: true` 会放行 `void promise`，被调用函数是否处理了错误需人工判断）

Template event handler、生命周期调用或组件 glue logic 中触发异步任务时，不应留下未处理的 Promise rejection。

可以由当前层处理：

```ts
const handleSubmit = async () => {
  try {
    await submit()
  } catch (error) {
    notifySubmitError(error)
  }
}
```

也可以由 composable 统一维护 `error` 状态，但调用方必须清楚其错误契约。

还可以把 Promise **交给 Vue 统一处理**：模板事件处理函数、生命周期钩子和 watcher 回调返回的 Promise 被拒绝时，Vue 会把错误交给 `app.config.errorHandler`。项目已配置全局 `errorHandler` 统一提示或上报，且该错误确实适合统一处理时，可以直接返回 Promise（如 `onMounted(initPage)`、`@click="handleSubmit"` 绑定 async 函数），不必在每个处理函数内部 `try / catch`。

`void promise` 只表示“有意不等待”，**不等于处理了错误**，而且被丢弃的 Promise 不会再交给 Vue 的 `errorHandler`。只有被调用的异步函数自己已经捕获并处理错误（或 composable 已把错误写入 `error` 状态）时，才可以在调用处用 `void` 丢弃 Promise；否则必须 `await` 并处理、用 `.catch()` 明确归属，或把 Promise 返回给 Vue。

`onErrorCaptured()` 适合作为**组件子树错误边界**，不应替代每个异步业务动作自己的错误归属设计。
