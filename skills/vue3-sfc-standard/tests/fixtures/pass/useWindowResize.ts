import { onMounted, onScopeDispose, readonly, ref } from 'vue'

export function useWindowResize() {
  const width = ref<number | null>(null)

  const handleResize = () => {
    width.value = window.innerWidth
  }

  onMounted(() => {
    handleResize()
    window.addEventListener('resize', handleResize)
  })

  onScopeDispose(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', handleResize)
    }
  })

  return {
    width: readonly(width),
  }
}
