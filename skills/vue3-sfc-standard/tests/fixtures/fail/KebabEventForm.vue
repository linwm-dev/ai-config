<!-- expect: vue/custom-event-name-casing -->
<script setup lang="ts">
const emit = defineEmits(['submit-success'])
</script>

<template>
  <button
    type="button"
    @click="emit('submit-success')"
  >
    提交
  </button>
</template>
