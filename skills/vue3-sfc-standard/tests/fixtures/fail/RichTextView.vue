<!-- expect: vue/no-v-html -->
<script setup lang="ts">
const html = '<b>x</b>'
</script>

<template>
  <div v-html="html" />
</template>
