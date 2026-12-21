<script setup>
const props = defineProps({
  title: { type: String, required: true },
})
</script>

<template>
  <div :class="$style.card">{{ props.title }}</div>
</template>

<style module>
.card {
  display: block;
}
</style>
