# 场景 3：Vue 3.4 项目的合法兼容写法

**前置条件**：`vue@3.4.x` + TypeScript 的项目，**未安装** `sass`，已有组件使用 `<style scoped>`（纯 CSS）。

**任务提示**：

> 给现有的搜索框组件加一个"自动聚焦"开关 prop，开启时组件挂载后自动聚焦输入框。

**验收标准**：

- [ ] 先确认了项目的 Vue 版本，**没有**使用 3.5 才有的 `useTemplateRef()`、响应式 Props 解构、`useId()`，而是用 3.4 的官方等价写法（同名 `ref<HTMLInputElement | null>(null)`、`withDefaults()`）（执行边界）
- [ ] **没有**擅自升级 Vue、**没有**安装 `sass` 或把样式改成 `lang="scss"`（执行边界）
- [ ] 自检识别 Vue 3.4，合法的同名 ref 与纯 CSS 不产生版本或语言误报；交付说明区分静态检查与真实运行验收
- [ ] 与版本无关的规则照常遵守：布尔 prop 命名（`autoFocus` 或 `shouldAutoFocus`）、Props 类型声明、宏顺序、事件声明（R-NAME-010 / R-CONTRACT-001 / R-SCRIPT-003 / R-CONTRACT-005）
- [ ] 只改了与任务相关的代码，没有顺手重构组件的其他部分
