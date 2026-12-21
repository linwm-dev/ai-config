<!-- expect: vue/define-macros-order -->
<script setup lang="ts">
const emit = defineEmits<{ valueConfirm: [] }>()
const props = defineProps<{ title: string }>()
</script>

<template>
  <button
    type="button"
    @click="emit('valueConfirm')"
  >
    {{ props.title }}
  </button>
</template>
