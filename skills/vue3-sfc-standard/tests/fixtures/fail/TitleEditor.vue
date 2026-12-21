<!-- expect: vue/no-mutating-props -->
<script setup lang="ts">
const props = defineProps<{ title: string }>()

const handleReset = () => {
  props.title = ''
}
</script>

<template>
  <button
    type="button"
    @click="handleReset"
  >
    {{ props.title }}
  </button>
</template>
