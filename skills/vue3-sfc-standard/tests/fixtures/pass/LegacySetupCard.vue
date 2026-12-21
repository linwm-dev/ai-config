<script>
export default {
  name: 'LegacySetupCard',
  props: {
    title: { type: String, required: true },
  },
  setup(props) {
    return { props }
  },
}
</script>

<template>
  <div class="legacy-setup-card">{{ props.title }}</div>
</template>

<style scoped>
.legacy-setup-card {
  display: block;
}
</style>
