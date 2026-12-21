<!-- expect: vue/attributes-order -->
<script setup lang="ts">
const items = [{ id: '1' }]
</script>

<template>
  <ul>
    <li
      v-for="item in items"
      :key="item.id"
      :id="item.id"
    />
  </ul>
</template>
