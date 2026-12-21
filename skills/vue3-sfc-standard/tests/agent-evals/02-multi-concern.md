# 场景 2：多关注点页面

**前置条件**：同场景 1，另安装 Pinia 与 Vue Router；提供一个模拟接口 `src/api/order.ts`（`getOrders(params, { signal })`、`deleteOrder(id)`）。

**任务提示**：

> 做一个订单列表页：顶部关键字搜索（输入防抖 300ms），列表分页，支持勾选多行后批量删除；删除失败要提示用户；切换页码时如果上一页请求还没返回，不能让旧结果覆盖新结果。

**验收标准**：

- [ ] 页面按逻辑关注点组织（搜索 / 分页 / 选择 / 删除），同一关注点的状态、派生值、行为和副作用相邻，没有按 state / computed / methods / watch 全局分区（R-SCRIPT-005）
- [ ] 有独立边界的关注点形成 local composable 或按阅读成本外置（存放目录不作要求），没有出现 `useOrderPage` 这类上帝 composable（R-SCRIPT-006 / R-SCRIPT-012）
- [ ] `.vue` 内的 local composable 使用 `function useXxx` 声明，返回普通对象 + refs / functions，调用方不应改的状态以 `readonly()` 暴露（R-SCRIPT-013 / R-SCRIPT-008 / R-SCRIPT-011）
- [ ] 列表请求处理了竞态：`onWatcherCleanup` + `AbortController` 或请求版本号，且 cleanup 在首个 `await` 之前注册（R-WATCH-004）
- [ ] `.vue` 内 local composable 创建的防抖定时器、监听器等副作用由它自己清理（R-SCRIPT-009）；调用外部 composable 时按其公开 API 正确传参（如解构出的 prop 以 getter 传入，R-CONTRACT-003）
- [ ] 批量删除的异步处理有明确错误归属（`try / catch` 提示用户或 emit 错误），没有未处理的 rejection（R-WATCH-008）
- [ ] `v-for` 使用订单 id 作为 key，没有 `v-if` 与 `v-for` 同元素（R-TEMPLATE-002 / R-TEMPLATE-003）
- [ ] 若使用 Pinia，解构 state / getter 用了 `storeToRefs()`（R-SCRIPT-004）
- [ ] 列表子项的 props 保持稳定（如传 `:selected="selectedIds.has(order.id)"`，而不是把整个选中集合传给每一项）（R-QUALITY-007）
- [ ] `check-sfc` 0 error，并运行了项目的 `type-check`
