<!-- expect: vue/no-use-v-if-with-v-for -->
<script setup lang="ts">
const users = [{ id: '1', active: true }]
</script>

<template>
  <ul>
    <li
      v-for="user in users"
      v-if="user.active"
      :key="user.id"
    >
      {{ user.id }}
    </li>
  </ul>
</template>
