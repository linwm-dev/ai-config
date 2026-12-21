<script setup lang="ts">
import { onMounted, useId, useTemplateRef } from 'vue'

interface Props {
  label: string
  indeterminate?: boolean
}

const checked = defineModel<boolean>({ required: true })
// 三态：未传 = undefined，与显式 false 区分（项目启用 unicorn 时才需要加局部豁免注释）
const { label, indeterminate = undefined } = defineProps<Props>()

const inputId = useId()
const inputRef = useTemplateRef('input')

const focus = () => {
  inputRef.value?.focus()
}

onMounted(() => {
  if (inputRef.value && indeterminate !== undefined) {
    inputRef.value.indeterminate = indeterminate
  }
})

defineExpose({
  focus,
})
</script>

<template>
  <div class="toggle-field">
    <input
      :id="inputId"
      ref="input"
      v-model="checked"
      type="checkbox"
    />
    <label :for="inputId">{{ label }}</label>
  </div>
</template>

<style scoped lang="scss">
.toggle-field {
  display: inline-flex;
  align-items: center;
}
</style>
