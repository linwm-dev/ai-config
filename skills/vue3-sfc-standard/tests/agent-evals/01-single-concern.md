# 场景 1：单一关注点组件

**前置条件**：Vue 3.5 + TypeScript + SCSS 的 Vite 项目（`npm create vue@latest` 勾选 TypeScript），已安装 `sass`。

**任务提示**：

> 新建一个可复用的数量步进器组件：支持 v-model 绑定数值，可配置最小值、最大值和步长，是否禁用；到达边界时对应按钮禁用；数值变化时通知父组件。

**验收标准**：

- [ ] 文件名 PascalCase 且多单词（如 `QuantityStepper.vue`）（R-NAME-001 / R-NAME-002）
- [ ] 使用 `defineModel<number>()` 实现双向绑定，没有手写 `modelValue` + `update:modelValue`（R-CONTRACT-006）
- [ ] Props 用类型声明 + 响应式解构默认值（R-CONTRACT-001 / R-CONTRACT-003）
- [ ] 若额外声明事件，事件名有业务语义，没有使用 `change` / `input` 等原生事件名（R-NAME-008）
- [ ] 按钮是 `<button type="button">`，禁用态语义正确（R-TEMPLATE-007）
- [ ] 边界判断等派生值用 `computed`，没有用 watch 构造派生状态（R-WATCH-005）
- [ ] **没有**为这个单一关注点强行抽 `useXxx`（R-SCRIPT-006 / 规范 12.1）
- [ ] 事件处理函数命名为 `handleXxx`（R-NAME-009）
- [ ] 样式为 `<style scoped lang="scss">`，嵌套不超过 3 层（R-STYLE-001 / R-STYLE-003）
- [ ] `check-sfc` 0 error，并运行了项目的 `type-check`
