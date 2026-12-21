# 13. `.vue` 文件提交前检查清单

提交前快速检查：

- [ ] 脚本形式是否符合项目版本、语言与组件范式，是否没有为规范强行升级或迁移？（R-SFC-001、0.7）
- [ ] Block 是否按 `script → template → style` 排列？（R-SFC-002）
- [ ] 组件文件是否 PascalCase + 多单词？（R-NAME-001、R-NAME-002）
- [ ] Props / Emits / Slots / Model 契约是否明确？（R-CONTRACT-001、005、006、007）
- [ ] 对象类型 `defineModel()` 是否避免无意直接修改父级共享对象的嵌套属性？（R-CONTRACT-010）
- [ ] 可选 Boolean Prop 是否明确“未传”和 `false` 是否同义？（R-CONTRACT-011）
- [ ] `defineModel()` modifiers / get / set 是否只承担清晰、可预测的契约转换？（R-CONTRACT-012）
- [ ] Props / Emits、Provide / Inject、Store 的状态通道是否与作用域匹配？（R-CONTRACT-013）
- [ ] Props / Emits 等类型是否按归属放置，而不是机械全部内联或全部外置？（R-CONTRACT-002）
- [ ] 自定义事件是否无意与原生 DOM 事件重名？（R-NAME-008）
- [ ] 是否存在修改 Props？（R-CONTRACT-004）
- [ ] 是否错误解构了 `reactive()`？（R-REACTIVITY-002）
- [ ] `computed` 是否保持纯函数？（R-REACTIVITY-003）
- [ ] 是否把派生状态错误写成 watch？（R-WATCH-005）
- [ ] 异步 watch 是否处理竞态 / cleanup？（R-WATCH-004）
- [ ] 异步事件处理是否有明确错误归属，避免无意的 unhandled rejection？（R-WATCH-008）
- [ ] Template 是否存在复杂业务表达式？（R-TEMPLATE-001）
- [ ] `v-for` 是否有稳定 key？（R-TEMPLATE-003）
- [ ] 是否出现 `v-if + v-for` 同元素？（R-TEMPLATE-002）
- [ ] Template Ref 是否选择了当前版本支持的方案？`v-for` ref 是否错误依赖数组顺序？（R-TEMPLATE-006）
- [ ] 多根节点 / wrapper 组件的 `$attrs` 是否落在正确位置？（R-CONTRACT-009）
- [ ] 是否存在未经审查的 `v-html` / 动态 URL？`target="_blank"` 是否正确设置 `rel`？（R-TEMPLATE-010、R-QUALITY-002、R-QUALITY-003）
- [ ] 可点击元素是否具有正确语义和键盘可访问性？（R-TEMPLATE-007）
- [ ] 图片是否有正确 `alt`？（R-TEMPLATE-009）
- [ ] 样式是否默认 scoped，是否滥用 `:deep()` / `!important`，是否混入旧式 `>>>` / `/deep/` / `::v-deep`？（R-STYLE-001、004、005、007）
- [ ] `v-if` / `v-show` 是否与实际切换频率和初始化成本匹配？（R-TEMPLATE-011）
- [ ] 高频列表 / 子组件边界的 Props 是否能保持稳定，避免无意义地让所有子项更新？（R-QUALITY-007）
- [ ] 是否存在没有真实瓶颈依据的“性能优化”？（R-QUALITY-004）
- [ ] 组件是否承担过多职责？（R-QUALITY-005）
- [ ] 多关注点组件是否按 logical concern 组织，而不是按 API 类型全局分组？（R-SCRIPT-001、R-SCRIPT-005）
- [ ] 使用 Composition API 时，local `useXxx` 与普通函数是否按语义组织？Options API 方法是否保持所需的 `this` 语义？（R-SCRIPT-013）
- [ ] `useXxx` 是否真的有清晰关注点、最小公开接口和完整 cleanup？（R-SCRIPT-006、R-SCRIPT-009）
- [ ] 若使用顶层 `await`，是否明确配置 `<Suspense>` 边界、fallback 与错误处理？（R-SCRIPT-010）
