<script setup lang="ts">
import { computed, ref, watch } from 'vue'

interface Props {
  initialKeyword?: string
  disabled?: boolean
  minLength?: number
}

const { initialKeyword = '', disabled = false, minLength = 0 } = defineProps<Props>()

const emit = defineEmits<{
  search: [keyword: string]
}>()

const keyword = ref(initialKeyword)

const canSubmit = computed(() => !disabled && keyword.value.trim().length >= minLength)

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
