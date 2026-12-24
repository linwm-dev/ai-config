---
name: vue3-sfc-standard
description: "Vue 3 单文件组件的开发、重构与审查规范。凡新建、修改、重构、迁移、审查或排查 Vue 3 .vue 文件及其中的局部 composable、组件契约，都必须先加载，小改动也适用；按项目 Vue 版本、JS / TS、组件范式和样式策略选择合法写法。不规定项目目录或工具链配置。"
---

# Vue 3 单文件组件开发与审查

版本：V2.1.2。技能内包含完整规则与示例，独立使用；规则索引用于定位内部章节，不要求读取任何项目中的规范文件。

## 一、执行流程

1. 确认项目实际 Vue 版本、组件范式、脚本语言、样式方案与已有工具配置。当前明确要求和更具体的项目约定优先，不重复询问已有授权。
2. 按“五、内部章节”的必读清单，用 `scripts/read-reference.mjs` 读完对应章节再写代码。规则索引只用于定位，不能代替章节正文。
3. 遵守适用的规则。能力可用且范式适用的新代码按 MUST 执行，不因存在等价写法而降级；既有实现、明确项目约定或技术限制的例外说明原因。组件只携带实际需要的复杂度；业务按逻辑关注点内聚。旧组件保持既有范式，不为遵守默认风格强制迁移。
4. 写完后读取 `10` 章的检查清单，逐条核对本次改动，再对改动的文件运行 `scripts/check-sfc.mjs`。error 须修复，warning 修复或说明理由。
5. 根据任务范围运行项目检查；明确列出通过、未执行和待真实环境验收的内容。交付时写明规范版本、实际读完的章节和自检结果，没有读完的如实说明。

## 二、适用边界

- 新代码优先采用项目支持、稳定且官方推荐的现代 API 与 SFC 语法，以实际收益为准；保留适用的 MUST 要求，不为追新擅自升级依赖或引入实验性能力。
- 面向全部 Vue 3 SFC。Vue 3.2+ 新 Composition API 组件必须使用 script setup；3.0 / 3.1 使用普通 setup；Options API 适用通用契约、响应式、模板、清理和质量规则。
- JavaScript / TypeScript、CSS / SCSS / Less 根据项目选择。类型规则只适用于 TS；不为规范新增 TS、Sass、升级 Vue 或修改项目 lint。
- 版本相关 API 必须先确认可用性。合法的旧版本等价方案属于合规实现，不是豁免：defineOptions / defineSlots / toValue 需 3.3+，defineModel 需 3.4+，响应式 Props 解构 / useTemplateRef / onWatcherCleanup / useId 需 3.5+。
- 新代码遵守适用规则；修改既有代码只处理本次范围，不借机重写无关组件。默认推荐方法与项目明确选择冲突时按项目约定执行；仅在实质需求无法确定时询问。
- 外部 composable 与类型文件按公开契约调用，其实现和目录不由本技能规定。
- 副作用由创建方清理；void 不处理拒绝。预期失败可由当前层或 composable 处理，适合统一处理的 Promise 返回给 Vue；不得无意丢弃错误。

## 三、规则索引

级别只在对应适用范围内生效；MUST / MUST NOT = 必须 / 禁止，SHOULD / SHOULD NOT = 推荐 / 不推荐，MAY = 可选。TS、script setup、SCSS 专属规则不约束其他范式。

### 1. SFC 整体结构 → `01-structure-naming.md`

- **R-SFC-001 · MUST** 按项目版本、语言与范式选择脚本；Vue 3.2+ 新 Composition API 组件使用 script setup；旧版本普通 setup，JS / 既有或项目约定的 Options API 合法。
- **R-SFC-002 · MUST（C）** 顶层 block 顺序为 script → template → style。
- **R-SFC-003 · MUST（B）** 一个组件一个 `.vue` 文件。
- **R-SFC-004 · SHOULD** 不以文件行数作为硬性拆分标准（拆分信号见 R-QUALITY-005）。

### 2. 命名 → `01-structure-naming.md`

- **R-NAME-001 · MUST（B）** SFC 文件名使用 PascalCase（入口型 `index.vue` 例外，需要时用 `defineOptions` 命名）。
- **R-NAME-002 · MUST（A）** 组件名使用多单词。
- **R-NAME-003 · SHOULD（B）** 基础组件使用 `Base` 前缀，不耦合业务 Store。
- **R-NAME-004 · SHOULD（B）** 强耦合子组件携带父组件语义。
- **R-NAME-005 · MUST（B）** 模板中的组件使用 PascalCase。
- **R-NAME-006 · MUST（B）** Props 声明 camelCase，模板传参 kebab-case。
- **R-NAME-007 · MUST** 事件声明与 `emit()` 用 camelCase，模板监听用 kebab-case。
- **R-NAME-008 · SHOULD NOT** 自定义事件不要无意与原生 DOM 事件同名（声明后会被组件消费，不再透传）。
- **R-NAME-009 · SHOULD** 内部事件处理函数使用 `handleXxx`。
- **R-NAME-010 · SHOULD** 布尔变量和布尔 Props 使用 `is` / `has` / `can` / `should` 等前缀。

### 3. `<script setup>` 组织与局部 Composable → `02-script-composable.md`

- **R-SCRIPT-001 · MUST** 固定顺序：imports → 类型 → 编译宏 → 运行时逻辑 → `defineExpose`；主体不按 API 类型机械分区。
- **R-SCRIPT-002 · SHOULD** import 顺序稳定（Vue → 生态 → 第三方 → alias → 相对路径 → 纯类型），纯类型用 `import type`。
- **R-SCRIPT-003 · MUST** 只对 script setup 中实际可用的宏排序；旧版本不声明不存在的宏，普通 setup / Options API 无宏布局要求。
- **R-SCRIPT-004 · MUST（项目使用 Pinia 时）** 解构 Store 的 state / getter 使用 `storeToRefs()`。
- **R-SCRIPT-005 · SHOULD** 按逻辑关注点组织代码，同一关注点的状态、派生、行为与副作用放在一起。
- **R-SCRIPT-006 · SHOULD / SHOULD NOT** 只有形成可独立命名、高内聚的关注点时才抽 `useXxx`，不为形式包装简单逻辑。
- **R-SCRIPT-007 · SHOULD** 局部 composable 输入依赖显式；toValue / MaybeRefOrGetter 需 Vue 3.3+，旧版本接受 getter 或使用 unref。
- **R-SCRIPT-008 · SHOULD** 局部 composable 返回普通对象 + refs / functions，便于安全解构。
- **R-SCRIPT-009 · MUST** 局部 composable 创建的监听、定时器、订阅、请求、watcher 由它自己清理。
- **R-SCRIPT-010 · MUST** 需要组件上下文的 composable 只在 setup 同步阶段调用；顶层 `await` 须明确 `<Suspense>` 边界与错误处理。
- **R-SCRIPT-011 · SHOULD** 不应被调用方直接修改的状态用 `readonly()` 暴露。
- **R-SCRIPT-012 · SHOULD** 局部 composable 是否外置，以职责边界和阅读成本决定。
- **R-SCRIPT-013 · SHOULD** 局部 composable 用 `function useXxx()` 声明并放在末尾，其余函数用 `const` + 箭头函数；内部命名不遮蔽外层变量。

### 4. 组件契约 → `03-component-contract.md`

- **R-CONTRACT-001 · SHOULD（A）** Props 优先使用类型声明。
- **R-CONTRACT-002 · SHOULD** 契约类型可内联也可导入，归属清晰即可。
- **R-CONTRACT-003 · SHOULD** Props 默认值按版本选择：Vue 3.5+ 可用响应式解构，旧版本保留 props 并使用 withDefaults / runtime defaults。
- **R-CONTRACT-004 · MUST NOT** 禁止修改 Props（对象 / 数组的嵌套内容默认也不改）。
- **R-CONTRACT-005 · MUST** 所有组件事件都必须声明，优先具名元组。
- **R-CONTRACT-006 · MUST** 双向绑定契约清晰；Vue 3.4+ 新 script setup 使用 defineModel，旧版本、其他范式或明确例外用 prop + update 事件；API 选择需人工审查。
- **R-CONTRACT-007 · SHOULD** 插槽契约明确；Vue 3.3+ TS script setup 可用 defineSlots，旧版本或 JS 使用 slots / useSlots。
- **R-CONTRACT-008 · SHOULD** `defineExpose()` 只暴露父组件确实需要的命令式能力。
- **R-CONTRACT-009 · MUST** 多根节点组件必须明确 `$attrs` 的落点。
- **R-CONTRACT-010 · SHOULD NOT** 对象类型 `defineModel()` 默认不直接修改嵌套属性，整体替换。
- **R-CONTRACT-011 · SHOULD** Boolean 三态默认值明确；解构默认值需 Vue 3.5+，旧版本使用 runtime default: undefined。
- **R-CONTRACT-012 · MAY** model 转换只承担明确输入契约；defineModel 需 Vue 3.4+，旧版本显式实现 prop / emit 转换。
- **R-CONTRACT-013 · SHOULD** 父子用 Props / Emits，子树上下文用 provide / inject，跨页面共享用 Store。

### 5. 响应式 → `04-reactivity-watch.md`

- **R-REACTIVITY-001 · SHOULD** 默认优先使用 `ref()`。
- **R-REACTIVITY-002 · MUST NOT** 不直接解构 `reactive()` 后继续当响应式状态（用 `toRefs`）。
- **R-REACTIVITY-003 · MUST** `computed()` 保持纯计算。
- **R-REACTIVITY-004 · MUST NOT** 不修改 computed 返回的派生状态。
- **R-REACTIVITY-005 · SHOULD** 区分 shallow API 的“语义逃生口”（第三方实例，无需 profiling）与“性能优化”（需真实瓶颈）。

### 6. Watch、异步与副作用 → `04-reactivity-watch.md`

- **R-WATCH-001 · SHOULD** `watch` 与 `watchEffect` 按依赖语义选择；异步 `watchEffect` 只在首个 `await` 前收集依赖。
- **R-WATCH-002 · MUST** 监听 reactive 属性必须通过 getter。
- **R-WATCH-003 · SHOULD NOT** 谨慎使用 `deep: true`。
- **R-WATCH-004 · MUST（存在竞态风险时）** 异步 watcher 处理过期副作用：`onWatcherCleanup` 在首个 `await` 前注册，写入前确认请求未过期或中止。
- **R-WATCH-005 · MUST NOT** 不用 watch 代替 computed。
- **R-WATCH-006 · SHOULD** 生命周期钩子只表达时机，业务逻辑抽成命名函数。
- **R-WATCH-007 · SHOULD** 只有确实依赖更新后的 DOM 才调整 `flush`。
- **R-WATCH-008 · MUST** 异步处理必须明确错误归属：就地处理、composable 的 `error` 状态，或把 Promise 交给 Vue 的全局 `errorHandler`；`void promise` 只在被调用函数已处理错误时使用。

### 7. Template → `05-template.md`

- **R-TEMPLATE-001 · SHOULD** 模板表达式保持简单。
- **R-TEMPLATE-002 · MUST NOT（A）** `v-if` 与 `v-for` 不放在同一元素。
- **R-TEMPLATE-003 · MUST（A）** `v-for` 使用稳定的 primitive key，默认不用 index。
- **R-TEMPLATE-004 · MUST（C）** 属性按 Vue 官方推荐顺序排列。
- **R-TEMPLATE-005 · MUST（B）** 无内容的组件使用自闭合。
- **R-TEMPLATE-006 · MUST** 模板引用按版本选择，正确处理 null、生命周期和列表 identity；Vue 3.5+ 新 script setup 使用 useTemplateRef；旧版本同名 ref，函数 ref 或既有实现按适用条件说明例外。
- **R-TEMPLATE-007 · MUST** 使用语义化 HTML，不用 `div` 模拟原生控件。
- **R-TEMPLATE-008 · SHOULD** label 与表单控件关联；useId 需 Vue 3.5+，旧版本使用显式或稳定 id，SSR 保持两端一致。
- **R-TEMPLATE-009 · MUST** 图片必须明确 `alt`（装饰图 `alt=""`）。
- **R-TEMPLATE-010 · MUST NOT** 默认禁止 `v-html`。
- **R-TEMPLATE-011 · SHOULD** `v-if` 与 `v-show` 按切换语义选择。

### 8. Style / CSS 与预处理器 → `06-style-scss.md`

- **R-STYLE-001 · MUST（A）** 组件样式隔离；CSS、SCSS、Less 按项目选择，scoped / CSS Modules 均可，保留明确全局样式例外。
- **R-STYLE-002 · SHOULD** 优先 class 选择器，避免依赖 DOM 结构。
- **R-STYLE-003 · SHOULD NOT** SCSS 嵌套不超过 3 层。
- **R-STYLE-004 · SHOULD** `:deep()` 只用于明确跨越 scoped 边界。
- **R-STYLE-005 · SHOULD NOT** 谨慎使用 `:global()` 与 `!important`，使用时写明原因。
- **R-STYLE-006 · SHOULD** 动态样式优先 class / CSS 变量；样式 v-bind 稳定支持需 Vue 3.2+，旧版本采用显式绑定。
- **R-STYLE-007 · MUST** 统一使用函数式 `:deep()`，不新增 `>>>`、`/deep/`、`::v-deep`。

### 9. TypeScript → `07-typescript.md`

- **R-TS-001 · MUST** TS 组件边界类型明确；JS 项目使用清晰运行时契约 / JSDoc，不强行引入 TS。
- **R-TS-002 · MUST NOT** 禁止无理由使用 `any`。
- **R-TS-003 · SHOULD** 优先类型推断，不写重复类型。
- **R-TS-004 · MUST** DOM 事件处理函数有正确事件类型，用 `instanceof` 收窄而不是 `as`。
- **R-TS-005 · SHOULD** TS provide / inject 优先 InjectionKey；JS 使用共享 key / Symbol 与明确契约。
- **R-TS-006 · SHOULD** 模板引用自动类型推断需对应版本与语言工具；旧版本 TS 使用显式 ref 类型，JS 使用 ref(null)。
- **R-TS-007 · MAY** 真实泛型契约才用 SFC generic（Vue 3.3+ TS）；旧版本或 JS 使用具体契约。

### 10. 质量、安全、性能与拆分 → `08-quality.md`

- **R-QUALITY-001 · MUST NOT** 不把不可信字符串作为 Vue template 编译。
- **R-QUALITY-002 · MUST** 用户可控 URL 必须有安全边界。
- **R-QUALITY-003 · MUST** `target="_blank"` 默认写 `rel="noopener noreferrer"`，任何情况下不移除 `noopener`。
- **R-QUALITY-004 · MUST** 性能优化必须基于真实瓶颈。
- **R-QUALITY-005 · SHOULD** 按职责与逻辑关注点拆分组件，不按行数；也不把全部逻辑塞进一个“上帝 composable”。
- **R-QUALITY-006 · SHOULD** 注释解释“为什么”，不翻译代码。
- **R-QUALITY-007 · SHOULD** 高频列表 / 子组件边界保持 Props 稳定。

## 四、维护与自检

- `scripts/read-reference.mjs`：分段读取内部章节，结尾标明是否读完。
- `scripts/check-sfc.mjs`：版本适配的静态自检；工具配置只用于本技能，不复制进项目。
- `scripts/validate-spec.mjs`：按示例类型检查语法、lint 和类型；不代表每个片段都执行全部检查，也不证明所有 Vue 版本的运行行为。
- `scripts/sync-references.mjs`：维护更新时把完整规则文本同步到内部章节，校验内容、规则索引与级别；常规开发不需要外部文本。完整规范的维护来源为 vue-devkit 仓库的 `docs/standards/Vue3单文件组件规范.md`。
- `scripts/run-tests.mjs` 与 `tests/`：自检回归与行为场景；实际行为验证与静态校验分开报告。

维护更新时先验证示例，更新内部章节及规则索引，再运行同步检查与自检回归。日常执行不加载维护校验记录。

## 五、内部章节

### 必读清单

命中多行时都要读，已读完的章节不必重复。

| 改动 | 必读章节 |
| --- | --- |
| 新建、重写或迁移组件 | `01`～`09`，版本或适用范围不明确时加 `00` |
| 修改脚本逻辑、局部 composable | `02`、`04` |
| 修改 Props / Emits / Model / Slots | `03` |
| 修改状态、请求、监听或副作用 | `04` |
| 修改模板或交互 | `05` |
| 只改样式 | `06` |
| 修改类型 | `07` |
| 审查或重构 | 被审查内容对应的章节，加 `08` |
| 只涉及单条规则的小改动 | 可按编号读取，如 `R-WATCH-004` |
| 交付前复核 | `10` |

### 读取方式

在本技能目录执行：

```bash
node scripts/read-reference.mjs 04
node scripts/read-reference.mjs 02 --part=2
node scripts/read-reference.mjs R-WATCH-004 R-WATCH-008
node scripts/read-reference.mjs --list
```

- **一次命令只运行一次读取脚本**，不与其他命令拼接，也不接 `head`、`tail` 或重定向；不直接用 `cat` 读 `references/`，否则输出可能被工具截断。
- 结尾是 `[未读完]` 时，按提示的 `--part` 继续读。各段都读到，且最后一段以 `[读取完毕]` 结尾，才算读完。看不到结尾标记说明输出被截断，须重读。
- 会话上下文被压缩后，摘要不能代替原文。继续写代码前，重读与剩余改动相关的章节。

### 章节说明

| 文件 | 内容 | 使用时机 |
| --- | --- | --- |
| `references/00-general.md` | 范围、版本条件、核心选择 | 判断适用范围与兼容方案 |
| `references/01-structure-naming.md` | SFC 结构与命名 | 新建组件或命名 |
| `references/02-script-composable.md` | 组合式逻辑组织与生命周期 | 脚本、局部 composable |
| `references/03-component-contract.md` | Props / Emits / Model / Slots | 公共契约 |
| `references/04-reactivity-watch.md` | 响应式、异步与清理 | 状态、请求与副作用 |
| `references/05-template.md` | 模板、引用与可访问性 | 模板与交互 |
| `references/06-style-scss.md` | 样式隔离、CSS 与预处理器 | 样式 |
| `references/07-typescript.md` | TS 条件规则 | 类型边界 |
| `references/08-quality.md` | 安全、性能与职责 | 质量审查 |
| `references/09-code-templates.md` | 示例及版本边界 | 新建组件或复杂关注点 |
| `references/10-checklist-sources.md` | 提交前检查清单 | 交付前复核 |
