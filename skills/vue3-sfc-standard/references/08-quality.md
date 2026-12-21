# 10. 质量、安全、性能与拆分

## R-QUALITY-001 不允许把不可信字符串作为 Vue Template

- 来源：Vue Security Guide ｜ Style Guide：— ｜ 项目级别：**MUST NOT**

任何用户输入、服务端富文本或外部字符串都不得拼接成组件 `template` 后交给 Vue 编译。

## R-QUALITY-002 用户可控 URL 必须有安全边界

- 来源：Vue Security Guide ｜ Style Guide：— ｜ 项目级别：**MUST**

```vue
<a :href="sanitizedUrl">查看</a>
```

用户提交 URL 的安全处理应优先在服务端完成。前端不能默认认为 `:href` 的自动 attribute escape 可以阻止 `javascript:` 等语义级风险。

## R-QUALITY-003 `target="_blank"` 必须明确处理 opener / referrer 边界

- 来源：Web 安全实践 ｜ Style Guide：— ｜ 项目级别：**MUST**
- 自动检查：`vue/no-template-target-blank`

默认：

```vue
<a
  href="https://example.com"
  target="_blank"
  rel="noopener noreferrer"
>
  打开外部页面
</a>
```

如果业务确实需要保留 Referrer，可经过明确安全评估后使用：

```vue
<a
  href="https://example.com"
  target="_blank"
  rel="noopener"
>
  打开外部页面
</a>
```

例外应限制在最小范围并写明原因。无论是否保留 Referrer，都不要移除 `noopener`。

## R-QUALITY-004 性能优化必须基于真实瓶颈

- 来源：Vue Performance Guide ｜ Style Guide：— ｜ 项目级别：**MUST**

以下能力不是日常“默认优化”：

- `shallowRef()` / `shallowReactive()`；
- `markRaw()`；
- `v-memo`；
- `v-once`；
- 手工缓存；
- 复杂 memoization。

使用前应能回答：

1. 当前瓶颈是什么？
2. profiling / 数据说明在哪里？
3. 优化是否显著增加维护复杂度？

### 不属于本条的情况

当 `shallowRef()` / `markRaw()` 用于**保持外部对象原始 identity、避免代理复杂第三方实例、与外部状态系统集成**时，这是响应式语义 / 正确性边界，参见 `R-REACTIVITY-005`，不要求性能 profiling。

## R-QUALITY-005 组件 SHOULD 按职责与逻辑关注点拆分，而不是按行数

- 来源：Vue Composition API FAQ / Vue Composables Guide / 工程实践 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

`.vue` 文件的理想职责通常是：

```text
组件公共契约
+ UI / Template
+ Feature 组合
+ 少量跨 Feature glue logic
```

优先按职责拆：

- 独立 UI 结构 → 子组件；
- 单一 stateful logical concern → composable；
- 全局 / 跨页面共享状态 → Store；
- 无状态纯逻辑 → utils；
- 数据访问 → API / service 层。

**MUST NOT** 把“超过 N 行”作为唯一或主要拆分依据（`R-SFC-004`）；同样，也不要为了让 `.vue` 看起来很短，就把全部逻辑搬进一个 `useUserPage()`。

可作为 SHOULD 拆分信号：

- 一个组件承担两个以上独立业务职责，或出现两个以上可独立命名的 logical concern；
- 某块 UI 可以独立理解、测试或复用；
- 一组 state / computed / side effects 拥有清晰输入输出和生命周期；
- 状态和副作用被分成多组几乎互不相关的逻辑；
- 需要频繁上下滚动才能理解一个业务流程；
- 修改某一关注点频繁误伤其他关注点（“改 A 容易误伤 B”）。

具体 Composable 组织规则见 `R-SCRIPT-005` ～ `R-SCRIPT-012`。

## R-QUALITY-006 注释解释“为什么”，不要翻译代码

- 来源：项目工程规范 ｜ Style Guide：— ｜ 项目级别：**SHOULD**

不推荐：

```ts
// 设置 loading 为 true
loading.value = true
```

推荐：

```ts
// 请求切换用户时保留旧数据，避免列表闪空；仅更新 loading 状态。
loading.value = true
```

对于复杂兼容逻辑、框架限制、临时 workaround，应注明原因和移除条件。

## R-QUALITY-007 高频列表 / 子组件边界 SHOULD 保持 Props 稳定

- 来源：Vue Performance Guide ｜ Style Guide：— ｜ 项目级别：**SHOULD**

Vue 子组件通常只在接收到的 props 发生变化时更新。对于大列表或高频更新区域，应尽量让传给每个子项的 props 保持稳定。

不理想：

```vue
<ListItem
  v-for="item in list"
  :id="item.id"
  :key="item.id"
  :active-id="activeId"
/>
```

`activeId` 每次变化都会让所有子项接收到变化的 prop。

更稳定：

```vue
<ListItem
  v-for="item in list"
  :id="item.id"
  :key="item.id"
  :active="item.id === activeId"
/>
```

这属于**正向的默认性能设计**，与 `v-memo` / 手工缓存等高级优化不同，不需要先引入复杂度再证明收益。
