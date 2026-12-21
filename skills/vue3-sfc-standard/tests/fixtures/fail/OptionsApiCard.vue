<!-- expect: vue/no-mutating-props -->
<script lang="ts">
export default {
  props: {
    title: { type: String, required: true },
  },
  methods: {
    changeTitle() {
      this.title = 'changed'
    },
  },
}
</script>

<template>
  <div>{{ title }}</div>
</template>
