<!-- expect: max-nesting-depth -->
<template>
  <div class="deep-nesting-card" />
</template>

<style scoped lang="scss">
.deep-nesting-card {
  .level-2 {
    .level-3 {
      .level-4 {
        color: red;
      }
    }
  }
}
</style>
