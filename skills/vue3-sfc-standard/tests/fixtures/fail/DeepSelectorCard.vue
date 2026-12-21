<!-- expect: selector-pseudo-element-disallowed-list, selector-disallowed-list -->
<template>
  <div class="deep-selector-card" />
</template>

<style scoped lang="scss">
.deep-selector-card ::v-deep .inner {
  color: red;
}

.deep-selector-card >>> .other {
  color: blue;
}
</style>
