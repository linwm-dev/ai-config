<template>
  <nav class="external-links">
    <a
      href="https://vuejs.org"
      target="_blank"
      rel="noopener noreferrer"
    >
      Vue 官网
    </a>
    <!-- eslint-disable vue/no-template-target-blank -- 归因统计需要保留 Referrer，仍保留 noopener。 -->
    <a
      href="https://example.com"
      target="_blank"
      rel="noopener"
    >
      合作方页面
    </a>
    <!-- eslint-enable vue/no-template-target-blank -->
  </nav>
</template>
