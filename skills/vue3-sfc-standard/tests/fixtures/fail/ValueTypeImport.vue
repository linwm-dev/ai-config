<!-- expect: TS1484 -->
<script setup lang="ts">
import { Ref } from 'vue'

const value: Ref<number> | null = null
</script>

<template>
  <span>{{ value }}</span>
</template>
