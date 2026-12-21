<!-- expect: vue/require-explicit-emits -->
<script setup lang="ts">
const emit = defineEmits<{ saveRequest: [] }>()
</script>

<template>
  <button
    type="button"
    @click="$emit('itemRemove')"
  >
    {{ emit }}
  </button>
</template>
