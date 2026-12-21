<script setup lang="ts">
import { computed, ref } from 'vue'

interface User {
  id: string
  name: string
}

const emit = defineEmits<{
  selectionChange: [ids: string[]]
  searchError: [error: unknown]
}>()

// 关注点 1：搜索
const { keyword, results, search } = useUserSearch()
// 关注点 2：选择状态
const { selectedIds, toggleSelection } = useSelection()

const hasSelection = computed(() => selectedIds.value.size > 0)

// R-WATCH-008：异步事件处理明确错误归属
const handleSearch = async () => {
  try {
    await search()
  } catch (error) {
    emit('searchError', error)
  }
}

const handleToggle = (id: string) => {
  toggleSelection(id)
  emit('selectionChange', [...selectedIds.value])
}

function useUserSearch() {
  const searchKeyword = ref('')
  const searchResults = ref<User[]>([])

  const executeSearch = async () => {
    searchResults.value = [{ id: '1', name: searchKeyword.value }]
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
    const next = new Set(selection.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    selection.value = next
  }

  return {
    selectedIds: selection,
    toggleSelection: toggleSelectionById,
  }
}
</script>

<template>
  <section class="user-selection">
    <input
      v-model="keyword"
      type="search"
    />
    <button
      type="button"
      @click="handleSearch"
    >
      搜索
    </button>
    <ul>
      <li
        v-for="user in results"
        :key="user.id"
      >
        <button
          type="button"
          :aria-pressed="selectedIds.has(user.id)"
          @click="handleToggle(user.id)"
        >
          {{ user.name }}
        </button>
      </li>
    </ul>
    <p
      v-if="hasSelection"
      role="status"
    >
      已选择 {{ selectedIds.size }} 项
    </p>
  </section>
</template>

<style scoped lang="scss">
.user-selection {
  display: grid;
  gap: 8px;
}
</style>
