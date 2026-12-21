// ⚠️ 本文件是 skill 自检脚本的内部实现，不是规范内容；不得复制到用户项目，也不得声称“规范要求这样配置”。
//
// 只启用能对应规范第 8 章条文的样式检查；只继承 recommended（防错类）配置，不引入风格类规则。
// 级别映射（仅用于自检输出）：规范 MUST → error；SHOULD / SHOULD NOT → warning。

/** @type {import('stylelint').Config} */
const config = {
  extends: ['stylelint-config-recommended-scss', 'stylelint-config-recommended-vue/scss'],
  rules: {
    // R-STYLE-007 MUST：新代码统一函数式 :deep()，不得新增 ::v-deep / >>> / /deep/
    'selector-pseudo-element-disallowed-list': [
      ['v-deep'],
      { message: '使用函数式 :deep(...)，不要新增 ::v-deep（R-STYLE-007）' },
    ],
    'selector-disallowed-list': [
      ['/>>>/', '/\\/deep\\//'],
      { message: '使用函数式 :deep(...)，不要新增 >>> 或 /deep/（R-STYLE-007）' },
    ],

    // R-STYLE-003 SHOULD NOT：SCSS 嵌套不超过 3 层（根选择器算第 1 层，因此最大嵌套深度为 2）
    'max-nesting-depth': [
      2,
      {
        ignoreAtRules: ['media', 'supports', 'container', 'include'],
        severity: 'warning',
        message: 'SCSS 嵌套不宜超过 3 层；第三方覆盖等合理例外请局部豁免并说明（R-STYLE-003）',
      },
    ],

    // R-STYLE-002 SHOULD：优先 class 选择器，避免依赖易变 DOM 层级的长后代选择器（执行层近似实现）
    'selector-max-compound-selectors': [
      3,
      {
        severity: 'warning',
        message: '避免依赖 DOM 层级的长选择器，优先使用 class（R-STYLE-002）',
      },
    ],

    // R-STYLE-005 SHOULD NOT：谨慎使用 :global() 与 !important，使用时写明原因并局部豁免
    'selector-pseudo-class-disallowed-list': [
      ['global'],
      { severity: 'warning', message: '谨慎使用 :global()，确需使用时写明原因（R-STYLE-005）' },
    ],
    'declaration-no-important': [
      true,
      { severity: 'warning', message: '谨慎使用 !important，确需使用时写明原因（R-STYLE-005）' },
    ],
  },
}

export default config
