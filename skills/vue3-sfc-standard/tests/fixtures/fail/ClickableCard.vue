<!-- expect: vue/no-shadow-native-events -->
<script setup lang="ts">
const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <button
    type="button"
    @click="emit('click')"
  >
    卡片
  </button>
</template>
