# 11. 通用 `.vue` 代码模板：单一关注点与多关注点

> 模板用于表达**组织原则**，不是要求所有组件拥有同样数量的状态、watch、生命周期或 composable。生产代码必须删除不需要的部分。

## 11.1 单一逻辑关注点组件模板

当一个组件只有一个明确职责时，不需要为了形式拆 composable。此时可以在 `.vue` 内保持紧凑的：

```text
state → computed → handlers → effects
```

例如：

```vue
<script setup lang="ts">
import { computed, ref, watch } from 'vue'

interface Props {
  initialKeyword?: string
  disabled?: boolean
  minLength?: number
}

const {
  initialKeyword = '',
  disabled = false,
  minLength = 0,
} = defineProps<Props>()

const emit = defineEmits<{
  search: [keyword: string]
}>()

const keyword = ref(initialKeyword)

const canSubmit = computed(() => {
  return !disabled && keyword.value.trim().length >= minLength
})

const handleSubmit = () => {
  if (!canSubmit.value) return
  emit('search', keyword.value.trim())
}

watch(
  () => initialKeyword,
  (value) => {
    keyword.value = value
  },
)
</script>

<template>
  <form
    class="search-form"
    @submit.prevent="handleSubmit"
  >
    <input
      v-model="keyword"
      class="search-form__input"
      type="search"
      :disabled="disabled"
    />

    <button
      class="search-form__submit"
      type="submit"
      :disabled="!canSubmit"
    >
      搜索
    </button>
  </form>
</template>

<style scoped lang="scss">
.search-form {
  display: flex;
  gap: 8px;

  &__input {
    flex: 1;
  }
}
</style>
```

这类组件只有“搜索输入”一个关注点，继续拆 `useSearchForm()` 通常只会增加跳转成本。

## 11.2 多逻辑关注点页面 / 业务组件模板

当一个组件同时包含多个可以独立命名的逻辑关注点时，`.vue` 应优先承担**组件契约 + feature composition + 少量跨关注点 glue logic + UI**。

外部 composable 和类型可以被正常导入，但它们放在哪个目录不属于本规范。若某个关注点（如数据加载）只服务当前组件，也可以写成 local composable，完整写法见 11.3 的“带异步加载与竞态控制的局部 Composable”。

```vue
<script setup lang="ts">
import { computed } from 'vue'

import BaseButton from '@/components/BaseButton/BaseButton.vue'

import UserEditor from './components/UserEditor.vue'
import UserSearchPanel from './components/UserSearchPanel.vue'
import { useUserDetail } from './composables/useUserDetail'
import { useUserForm } from './composables/useUserForm'
import { useUserSearch } from './composables/useUserSearch'

import type { Emits, Props } from './types'

const {
  userId,
  title = '用户详情',
  disabled = false,
} = defineProps<Props>()

const emit = defineEmits<Emits>()

// 关注点 1：用户详情
const {
  detail,
  loading: detailLoading,
  error: detailError,
} = useUserDetail(() => userId)

// 关注点 2：用户搜索
const {
  keyword,
  results,
  loading: searchLoading,
  search,
  reset: resetSearch,
} = useUserSearch()

// 关注点 3：编辑表单
const {
  form,
  dirty,
  submitting,
  submit,
  reset: resetForm,
} = useUserForm(detail)

// 跨关注点 glue logic：保留在组件层更清楚
const canSubmit = computed(() => {
  return (
    !disabled &&
    dirty.value &&
    !submitting.value &&
    detail.value !== null
  )
})

const handleSubmit = async () => {
  if (!canSubmit.value) return

  try {
    const user = await submit()
    emit('submitSuccess', user)
  } catch (error) {
    emit('submitError', error)
  }
}

const handleCancel = () => {
  resetForm()
  resetSearch()
  emit('editCancel')
}
</script>

<template>
  <section class="user-detail">
    <header class="user-detail__header">
      <h1 class="user-detail__title">
        {{ title }}
      </h1>
    </header>

    <UserSearchPanel
      v-model="keyword"
      :results="results"
      :loading="searchLoading"
      @search="search"
    />

    <p
      v-if="detailLoading"
      role="status"
    >
      加载中...
    </p>

    <p
      v-else-if="detailError"
      role="alert"
    >
      用户信息加载失败
    </p>

    <UserEditor
      v-else-if="detail"
      v-model="form"
      :disabled="disabled"
    />

    <footer class="user-detail__footer">
      <BaseButton
        type="button"
        :disabled="!canSubmit"
        @click="handleSubmit"
      >
        保存
      </BaseButton>

      <BaseButton
        type="button"
        variant="secondary"
        @click="handleCancel"
      >
        取消
      </BaseButton>
    </footer>
  </section>
</template>

<style scoped lang="scss">
.user-detail {
  display: flex;
  flex-direction: column;
  gap: 16px;

  &__header,
  &__footer {
    display: flex;
    align-items: center;
  }

  &__footer {
    gap: 8px;
    justify-content: flex-end;
  }
}
</style>
```

这里 `.vue` 本身主要负责：

```text
Props / Emits 契约
+ 多个逻辑关注点的组合
+ 少量跨关注点派生状态和协调逻辑
+ Template / Style
```

不要为了“都写在一个文件里”重新把多个关注点的全部 `ref / computed / watch / lifecycle` 混在同一个主体中；也不要为了形式统一把所有小逻辑都抽成外部 composable。

## 11.3 局部 Composable：组合在前，实现靠后

当逻辑已经形成独立关注点，但仍强依赖当前组件、暂时没有拆文件价值时，可以保留为 local composable。

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'

import type { User } from './types'

// 先展示组件由哪些 feature 组成
const { keyword, results, search } = useSearch()
const { selectedIds, toggleSelection } = useSelection()

const hasSelection = computed(() => selectedIds.value.size > 0)

const handleSearch = () => {
  // executeSearch 自己处理错误，这里有意不等待（R-WATCH-008）
  void search()
}

// 实现细节下沉；function declaration 允许上方先调用
function useSearch() {
  const searchKeyword = ref('')
  const searchResults = ref<User[]>([])

  const executeSearch = async () => {
    // 请求与错误处理：失败写入错误状态，不向外抛出
  }

  return {
    keyword: searchKeyword,
    results: searchResults,
    search: executeSearch,
  }
}

function useSelection() {
  const selection = ref(new Set<string>())

  const toggleSelectionById = (id: string) => {
    // ...
  }

  return {
    selectedIds: selection,
    toggleSelection: toggleSelectionById,
  }
}
</script>
```

如果 local composable 已形成稳定、独立边界，而且继续内联会增加阅读成本，可以外置；具体文件位置由项目结构规范决定。

### 带异步加载与竞态控制的局部 Composable

数据加载是最常见的独立关注点。下面把状态、加载、错误、source 监听、请求竞态控制和 Abort cleanup 全部内聚在一个 local composable 中，并以只读形式暴露（`R-SCRIPT-007` / `R-SCRIPT-009` / `R-SCRIPT-011` / `R-WATCH-004` / `R-WATCH-008`）：

```vue
<script setup lang="ts">
import { onWatcherCleanup, readonly, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

import { getUserDetail } from '@/api/modules/user'

import type { UserDetail } from '@/types/user'

interface Props {
  userId: string
}

const { userId } = defineProps<Props>()

// 关注点：用户详情
const { detail, loading, error } = useUserDetail(() => userId)

function useUserDetail(source: MaybeRefOrGetter<string>) {
  const detailState = ref<UserDetail | null>(null)
  const loadingState = ref(false)
  const errorState = ref<Error | null>(null)

  // 只允许最后一次请求写入状态：旧请求即使更晚返回也会被丢弃
  let requestVersion = 0

  watch(
    () => toValue(source),
    async (id) => {
      const version = ++requestVersion
      const controller = new AbortController()

      // 必须在首个 await 之前注册：source 变化或组件卸载时中止上一次请求
      onWatcherCleanup(() => {
        controller.abort()
      })

      loadingState.value = true
      errorState.value = null

      try {
        const nextDetail = await getUserDetail(id, { signal: controller.signal })

        // 已过期或已中止（含组件卸载后迟到的响应）的结果不写入
        if (controller.signal.aborted || version !== requestVersion) return
        detailState.value = nextDetail
      } catch (cause) {
        // 被中止或已过期的请求不写入错误状态
        if (controller.signal.aborted || version !== requestVersion) return

        errorState.value = cause instanceof Error ? cause : new Error('Unknown request error')
      } finally {
        if (version === requestVersion) {
          loadingState.value = false
        }
      }
    },
    { immediate: true },
  )

  return {
    detail: readonly(detailState),
    loading: readonly(loadingState),
    error: readonly(errorState),
  }
}
</script>

<template>
  <section class="user-detail-card">
    <p
      v-if="loading"
      role="status"
    >
      加载中...
    </p>

    <p
      v-else-if="error"
      role="alert"
    >
      用户信息加载失败
    </p>

    <h2
      v-else-if="detail"
      class="user-detail-card__name"
    >
      {{ detail.name }}
    </h2>
  </section>
</template>

<style scoped lang="scss">
.user-detail-card {
  display: grid;
  gap: 8px;
}
</style>
```

这个 local composable 自己拥有：状态、加载、错误、source 监听、请求竞态控制和 Abort cleanup，因此是一个完整、高内聚的逻辑关注点；组件主体只需要消费它的只读结果。

# 12. 版本相关的 SFC 已知边界

> 本章不重复定义规则，只记录随 Vue patch / minor 变化的边界；版本与等价方案总表见 0.7。Vue 3.5 的已知问题只约束相关版本，不能据此排除其他 Vue 3 项目。

| 边界 | 当前结论 | 对应规则 |
| --- | --- | --- |
| `useTemplateRef()` + 普通 `v-for` | Vue 3.5+ 官方支持 | `R-TEMPLATE-006` |
| `useTemplateRef()` + 动态列表 / slot + `v-for` | Vue 3.5 系列存在已知 edge case，应验证当前 patch；必要时函数 ref / 局部 workaround | `R-TEMPLATE-006` |
| `v-for` Template Ref 数组顺序 | **不保证**与源数组顺序一致 | `R-TEMPLATE-006` |
| 顶层 `await` | 会生成 `async setup()`；当前需配合 `<Suspense>`，且 `<Suspense>` 仍为实验能力 | `R-SCRIPT-010` |
| 泛型组件 Template Ref | `InstanceType` 不适用于泛型 SFC，需要 `ComponentExposed` 等辅助类型 | `R-TS-007` |

这些条目属于 Vue 版本相关的 SFC 行为边界；升级 Vue 后应重新核对对应官方文档与当前版本行为。
