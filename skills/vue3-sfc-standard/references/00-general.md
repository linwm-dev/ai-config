# Vue 单文件组件（`.vue`）代码规范

> 版本：V2.1.2（Vue 3 通用版，修订日期：2026-10-14）  
> 修订：补充现代 API 与语法的选用原则；保留 85 条规则编号、级别及版本适用边界。  
> 适用范围：Vue 3 SFC；JavaScript / TypeScript、Composition API / Options API 与样式方案按项目实际选择  
> 默认示例：现代 Composition API + TypeScript；样式示例采用 scoped CSS / SCSS，不要求项目新增预处理器  
> 上游 Vue 官方文档核验日期：2026-09-24（沿用原规范记录，不代表本次新增内容在该日期核验）  
> 规范边界：仅约束 `.vue` 单文件组件本身，不包含项目级格式化、静态检查、CI、依赖版本与工具链配置  


## 0. 总则

### 0.1 目标

本规范用于统一 Vue 3 项目中 `.vue` 单文件组件（Single-File Component，SFC）的代码组织、组件契约、响应式状态、模板、样式、类型、安全、可访问性和组件质量要求。

目标按优先级排序：

1. **正确性优先**：优先避免响应式失效、状态污染、隐式副作用、事件/属性透传错误等真实 Bug。
2. **遵循官方优先**：Vue 官方 API、Guide、Style Guide 有明确结论时，优先采用官方结论。
3. **可维护性优先于形式统一**：不为了“格式漂亮”牺牲组件职责、可读性或类型安全。
4. **组件边界优先**：规范只约束当前 `.vue` 能直接表达或判断的组件行为，不替项目级工具链和目录规范做决定。
5. **避免过度规范**：官方没有规定、工程收益很低、只属于个人审美的内容，不轻易升级为强制规则。
6. **一条规则只定义一次**：跨章节出现时引用规则编号，避免重复定义导致规范漂移。

### 0.2 适用范围

本规范适用于 Vue 3 的 `.vue` 单文件组件，不以 Vue 3.5 作为整个规范的最低版本。

- **组件范式**：新组件默认推荐 Composition API；Vue 3.2+ 的新 Composition API 组件使用 `<script setup>`，Vue 3.0 / 3.1 使用普通 `<script>` 中的 `setup()`。既有或明确采用 Options API 的项目保持该范式，不为形式统一强制迁移。
- **脚本语言**：JavaScript 与 TypeScript 均可。类型声明、类型导入、泛型、TS 编译宏写法只适用于 TypeScript；JavaScript 仍需清晰的运行时契约，必要时使用 JSDoc。
- **样式**：按项目既有 CSS、SCSS、Less 或其他方案选择，不为遵守本规范安装预处理器。普通组件默认使用 scoped 或项目明确采用的 CSS Modules；全局样式例外见 R-STYLE-001。
- **工具链**：使用能处理 Vue SFC 的构建环境，不限定为 Vite。
- **适用判断**：通用质量规则适用于全部 Vue 3 SFC；`<script setup>`、TypeScript、SCSS 专属规则只约束对应代码。未使用该范式或能力时，该条专属写法不适用。

本规范不覆盖 Vue 2，也不约束不使用 SFC 的 in-DOM template。Options API 组件仍遵守组件契约、响应式正确性、模板、安全、样式隔离与异步清理规则；第 3 章的局部 composable 和编译宏布局不用于机械重排 `data / computed / methods`。

本规范只约束 `.vue` SFC 本身：组件契约、`<script setup>` 组织、响应式逻辑、模板、样式，以及直接写在 `.vue` 中的局部 composable。外部 composable、类型文件可以被 `.vue` 导入，但其目录布局、共享层级和项目组织方式不由本规范规定。

本规范也**不按 API 清单穷举 Vue 的全部能力**。测试、i18n，以及 `Teleport` / `Transition` / `KeepAlive` / `defineAsyncComponent` 等专项能力，若项目大量使用，应由对应专项规范补充；没有形成跨项目稳定工程约束的内容直接遵循 Vue 官方文档。这样避免为了“覆盖率”让 SFC 主规范无限膨胀。

> **排版说明：** 文档中的换行与缩进主要用于表达结构，具体排版以项目既有格式化约定为准；本规范不规定项目级格式化配置。

### 0.3 规则来源

规范依据按“问题所属领域”选择权威来源，而不是简单地用一条固定优先级链覆盖所有问题。

| 领域 | 首选依据 |
| --- | --- |
| Vue API 行为 | Vue API Reference / Vue Guide |
| Vue 编码风格 | Vue Official Style Guide |
| SFC 语法 | Vue SFC Spec / `<script setup>` 文档 |
| TypeScript | TypeScript 官方能力 + Vue TypeScript Guide |
| HTML 语义 | HTML 标准 / MDN / Vue Template 约束 |
| Accessibility | W3C / WCAG / Vue Accessibility Guide |
| 安全 | Vue Security Guide / Web 安全最佳实践 |
| 官方未覆盖部分 | 成熟工程实践 + 项目统一约定 |

### 0.4 规则级别

项目执行级别只保留三档：

- **MUST / MUST NOT**：必须 / 禁止。违反通常会带来真实错误、明显维护成本或破坏项目一致性。
- **SHOULD / SHOULD NOT**：推荐 / 不推荐。允许有充分理由的例外。
- **MAY**：可选。按具体场景决定。

Vue Style Guide 的官方等级单独记录：

- A：Essential
- B：Strongly Recommended
- C：Recommended
- D：Use with Caution
- `—`：该规则不来自 Vue Style Guide，因此没有 A/B/C/D 等级

### 0.5 核心决策速查

以下约定是本规范经过多轮官方文档核验和工程权衡后确定的默认方案：

| 项目 | 最终约定 |
| --- | --- |
| SFC 组件文件名 | `PascalCase.vue` |
| SFC Template 自定义组件 | `<PascalCase />` |
| Props / Emits / Model 在 TS 中 | `camelCase` |
| Props / Events / 命名 v-model 在 Template 中 | `kebab-case` |
| 组件内部事件处理函数 | `handleXxx` |
| 默认组件范式 | Composition API；Vue 3.2+ 新组件使用 `<script setup>`，旧版本用普通 `setup()`；语言按项目选择 |
| 代码组织 | 优先按 logical concern（逻辑关注点）内聚 |
| `.vue` 内局部 Composable | `useXxx` + `function` declaration |
| `useXxx` 抽取条件 | 仅在形成明确逻辑关注点、存在内聚价值时使用；简单局部逻辑保持内联 |
| 普通组件函数 / Handler | 默认 `const xxx = () => {}` |
| Composable 是否外置 | 以职责边界和阅读成本决定；具体目录不在本规范范围内 |
| Props / Emits / Slots 等类型 | 可内联，也可从外部类型文件导入；不规定外部目录布局 |
| Props 默认值 | Vue 3.5+ 可用响应式解构；较早版本用 `props.xxx` + `withDefaults` 或 runtime defaults |
| Template Ref | Vue 3.5+ 新 script setup 使用 `useTemplateRef()`；旧版本及既有范式按 R-TEMPLATE-006 使用等价方案 |
| 样式 | 默认隔离样式；CSS / SCSS / Less 与 CSS Modules 按项目策略选择 |

> 这些约定的目标不是追求形式统一，而是让组件边界、依赖方向和阅读入口尽可能清晰。

### 0.6 规则条目模板

正式规则尽量使用下面的表达方式：

```md
### R-XXX-001 规则名称

- 来源：Vue Guide / Vue Style Guide / 项目约定 ｜ Style Guide：A / B / C / D / — ｜ 项目级别：MUST / SHOULD / MAY
- 自动检查：可检查该规则的 lint 规则名（没有则省略本行）

规则：一句话说明必须做什么或禁止做什么。

✅ 推荐
...

❌ 不推荐
...

原因：...

例外：...
```

简单规则不强制写满所有字段，避免文档臃肿。

“自动检查”列出的是 ESLint（eslint-plugin-vue、typescript-eslint 等）与 Stylelint 中能检查该规则的规则名，只说明“可以自动化”，不规定项目必须启用哪些工具。标注“（部分）”的只能检查可机械判断的部分，其余（语义、安全、可访问性是否恰当等）仍需人工判断；未列出“自动检查”的规则需要人工判断。

### 0.7 版本与能力适用表

**现代 API 与语法（SHOULD）**：在项目版本、组件范式及工具链支持的前提下，新代码优先采用稳定、官方推荐且有实际收益的 Vue API 与 SFC 语法。已有 MUST 要求仍须执行；既有代码按修改范围和收益迁移，不为追新擅自升级依赖或引入实验性能力。

先确认项目实际版本、脚本语言与组件范式，再选择写法。**能力不可用时采用官方等价方案仍符合规范，不属于违规或需要豁免的例外，不要求升级依赖。** 同一组件不重复维护两套实现。

能力可用且适用于所选范式时，新写代码按对应规则的级别执行；MUST 不能仅因存在旧写法而降为推荐。等价写法用于能力不可用、维护既有范式，或明确的项目约定及技术限制；后两类不能由智能体临时自行选择来规避要求，必要的偏离应就近说明原因和范围。自动检查只覆盖可静态判断的部分，是否为新组件、既有范式或合理例外仍需人工审查。

| 能力 | 稳定支持版本 | 较早版本或其他范式的写法 |
| --- | --- | --- |
| `<script setup>`、样式 `v-bind()` | Vue 3.2+ | 普通 `setup()`；动态 class / `:style` / 显式 CSS 变量 |
| `defineOptions()` | Vue 3.3+ | 普通 `<script>` 的组件选项；Options API 直接声明选项 |
| `defineSlots()`、具名元组 emits、SFC `generic`、Props 宏导入类型 | Vue 3.3+（对应 TS 能力） | `useSlots()` / setup slots；调用签名 emits；局部接口或 runtime props；具体组件契约 |
| `toValue()`、`MaybeRefOrGetter` | Vue 3.3+ | 接受显式 getter，或按参数契约使用 `unref()` / `isRef()` |
| `defineModel()` | Vue 3.4+ | `modelValue` prop + `update:modelValue` emit；命名 model 同理 |
| Props 解构默认具有响应性 | Vue 3.5+ | 保持 `props.xxx` 或使用 `toRefs(props)`；类型默认值使用 `withDefaults` |
| `useTemplateRef()` | Vue 3.5+ | 与模板 ref 同名的 `ref()`；动态列表可用函数 ref 按 identity 管理 |
| `onWatcherCleanup()`、数字深度 watch | Vue 3.5+ | watcher 回调的 `onCleanup`；监听具体 getter / 字段 |
| `useId()` | Vue 3.5+ | 显式 id prop 或适合部署模式的稳定 ID 方案；SSR 需保证服务端与客户端一致 |

除单独注明兼容版本的示例外，完整示例主要使用 Vue 3.5+ 的现代写法；它们不把 Vue 3.5 设为规范门槛。复制到较早版本时按本表选择等价方案。示例包含新 API 时遵循表中的最低版本。实验功能不作为旧版本默认依赖；框架、编译器与语言工具的 patch 边界仍应按项目实际版本核对。JavaScript 不照抄 TS 类型语法，Options API 不照抄 `<script setup>` 宏；规则关注的契约和行为保持一致。
