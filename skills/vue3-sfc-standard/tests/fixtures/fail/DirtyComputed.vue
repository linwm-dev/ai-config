<!-- expect: vue/no-side-effects-in-computed-properties -->
<script setup lang="ts">
import { computed, ref } from 'vue'

const count = ref(0)
const loading = ref(false)
const doubled = computed(() => {
  loading.value = true
  return count.value * 2
})
</script>

<template>
  <span>{{ doubled }}{{ loading }}</span>
</template>
