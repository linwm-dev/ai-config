---
name: react-feature-workflow
description: "用于开发、迁移、重构、排查或审查非简单 React 功能，适用于函数组件、Hooks、组件契约、Context/reducer/外部 store、路由、数据请求、表单、表格、弹窗、上传、异步状态、SSR 与响应式页面。纯文案、简单重命名、单处样式微调或非 React 任务不使用。"
---

# React 功能工作流

## 先确认事实

1. 阅读项目内 `AGENTS.md`、`CLAUDE.md`、`package.json`、锁文件及任务相关代码。
2. 检查工作区改动，保留用户已有实现和设计选择。
3. 确认 React 版本、JS/TS、Vite/Next.js 等框架、客户端/服务端边界、路由、状态与数据层、组件库和测试方式；不得套用项目不支持的 API。
4. 列出直接改动链路：页面、专属组件、hooks、store、API、类型、路由、样式和测试。

## 建立功能契约

- 明确用户操作、成功结果以及加载、空数据、失败、禁用、权限不足等状态。
- 明确唯一数据源和组件边界，包括 props、children、回调、ref 与 Context。
- 迁移任务先整理源功能清单和目标项目映射；排查任务先复现并沿事件、状态、请求、渲染链定位根因。

## 实现

1. 优先复用项目已有组件、hooks、store、数据请求方案和样式变量。
2. 保持组件纯净、状态最少；渲染期可推导的数据不要放进 state 或 Effect。
3. 用户操作放在事件处理器，Effect 只同步外部系统，并完整处理清理与请求竞态。
4. 保留公共契约；修改共享组件、全局样式、路由、权限或数据结构前，按项目规范确认影响。
5. 只修改完成本次行为闭环所需的文件，不顺带重构无关代码。

## 按需读取

- 涉及 state、Effect、组件契约、Context、reducer、外部 store 或并发请求时，读取 [references/state-and-effects.md](references/state-and-effects.md)。
- 涉及表单、表格、弹窗、上传、响应式布局、迁移、排查或审查时，读取 [references/ui-and-migration.md](references/ui-and-migration.md)。

## 验证与交付

- 先运行最相关的测试，再按影响范围执行 lint、类型检查和构建；不要声称未运行的检查已通过。
- 用户可见交互应在真实浏览器验证关键状态、窄屏、缩放及 Portal/浮层行为。
- 交付时简述改动文件、验证结果、未验证项和风险。
