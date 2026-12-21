// ⚠️ 本文件是 skill 自检脚本（check-sfc / run-tests / validate-spec）的内部实现，不是规范内容：
// - 规范只规定 .vue 文件怎么写，不规定项目的 ESLint 配置；
// - 不得把本文件复制到用户项目，也不得向用户声称"规范要求这样配置 ESLint"。
//
// 这里只启用能直接对应规范条文的检查（注释中标注 R- 编号），用于在任意项目中按规范自检 .vue 文件。
// 级别映射（仅用于自检输出）：规范 MUST / MUST NOT → 'error'；SHOULD / SHOULD NOT → 'warn'。
import { globalIgnores } from "eslint/config";
import pluginVue from "eslint-plugin-vue";
import {
  defineConfigWithVueTs,
  vueTsConfigs,
} from "@vue/eslint-config-typescript";
import skipFormatting from "@vue/eslint-config-prettier/skip-formatting";
import { configuredTargets } from "./compatibility.mjs";

export default defineConfigWithVueTs(
  {
    name: "vue3-sfc-standard/files",
    files: ["**/*.{ts,mts,tsx,vue}"],
  },

  globalIgnores([
    "**/dist/**",
    "**/dist-ssr/**",
    "**/coverage/**",
    "**/node_modules/**",
  ]),

  // 规范 0.3：Vue 编码风格以官方 Style Guide 为依据；flat/recommended 即官方 Style Guide A/B/C 的自动化
  pluginVue.configs["flat/recommended"],
  // 只提供 TypeScript 解析能力，不附带规范之外的 TS 规则
  vueTsConfigs.base,

  {
    name: "vue3-sfc-standard/rules",
    rules: {
      // ---------- 1. SFC 整体结构 ----------
      // R-SFC-001（部分）：保留合法既有范式；新组件是否符合项目范式与脚本语言需人工审查
      "vue/component-api-style": [
        "error",
        ["script-setup", "composition", "options"],
      ],
      "vue/prefer-define-options": "off",
      // R-SFC-001 / R-STYLE-001：语言按项目选择，不强制 TS 或 SCSS
      "vue/block-lang": "off",
      // R-SFC-002 MUST：顶层 block 固定 script → template → style
      "vue/block-order": ["error", { order: ["script", "template", "style"] }],

      // ---------- 2. 命名 ----------
      // R-NAME-002 MUST：多单词组件名
      "vue/multi-word-component-names": "error",
      // R-NAME-005 MUST：模板中自定义组件使用 PascalCase（原生 Web Components 等可在调用处局部豁免）
      "vue/component-name-in-template-casing": [
        "error",
        "PascalCase",
        { registeredComponentsOnly: false },
      ],
      // R-NAME-006 MUST：Props 声明 camelCase，模板传参 kebab-case
      "vue/prop-name-casing": ["error", "camelCase"],
      "vue/attribute-hyphenation": ["error", "always"],
      // R-NAME-007 MUST：事件声明 / emit() camelCase，模板监听 kebab-case
      "vue/custom-event-name-casing": ["error", "camelCase"],
      "vue/v-on-event-hyphenation": ["error", "always", { autofix: true }],
      // R-NAME-008 SHOULD NOT：自定义事件不要无意与原生 DOM 事件同名
      "vue/no-shadow-native-events": "warn",

      // ---------- 3. <script setup> 组织 ----------
      // R-SCRIPT-003 MUST：编译宏顺序 defineOptions → defineModel → defineProps → defineEmits → defineSlots，defineExpose 最后
      "vue/define-macros-order": [
        "error",
        {
          order: [
            "defineOptions",
            "defineModel",
            "defineProps",
            "defineEmits",
            "defineSlots",
          ],
          defineExposeLast: true,
        },
      ],
      // R-SCRIPT-002 / R-CONTRACT-002 的“纯类型使用 import type”由 tsconfig.base.json 的
      // verbatimModuleSyntax + vue-tsc 检查（TS1484）；在 ESLint 中检查需要类型信息，会让不在 tsconfig 内的文件无法解析

      // ---------- 4. 组件契约 ----------
      // R-CONTRACT-004 MUST NOT：禁止修改 Props
      "vue/no-mutating-props": "error",
      // R-CONTRACT-005 MUST：所有组件事件都必须声明
      "vue/require-explicit-emits": "error",
      // 规范允许“可选且没有默认值”的 Props（含 R-CONTRACT-011 三态），关闭 Style Guide 的该默认检查以免误报
      "vue/require-default-prop": "off",

      // ---------- 5. 响应式 ----------
      // R-REACTIVITY-003 MUST：computed 保持纯计算
      "vue/no-side-effects-in-computed-properties": "error",

      // ---------- 7. Template ----------
      // R-TEMPLATE-002 MUST NOT：v-if 与 v-for 不得同元素
      "vue/no-use-v-if-with-v-for": "error",
      // R-TEMPLATE-003 MUST：v-for 必须有 key
      "vue/require-v-for-key": "error",
      // R-TEMPLATE-004 MUST：属性顺序遵循官方推荐顺序
      "vue/attributes-order": "error",
      // R-TEMPLATE-006 MUST：在支持且使用 script setup 时执行，合理例外须局部说明
      "vue/prefer-use-template-ref": "off",
      // R-TEMPLATE-007 MUST：语义化 <button> 需显式 type
      "vue/html-button-has-type": "error",
      // R-TEMPLATE-010 MUST NOT：默认禁止 v-html
      "vue/no-v-html": "error",

      // ---------- 8. Style ----------
      // R-STYLE-001：scoped 与 CSS Modules 都实现隔离
      "vue/enforce-style-attribute": ["error", { allow: ["scoped", "module"] }],

      // ---------- 9. TypeScript ----------
      // R-TS-002 MUST NOT：禁止无理由使用 any
      "@typescript-eslint/no-explicit-any": "error",

      // ---------- 10. 质量与安全 ----------
      // R-QUALITY-003 MUST：target="_blank" 必须 rel="noopener noreferrer"（保留 Referrer 属于需局部豁免的例外）
      "vue/no-template-target-blank": [
        "error",
        { allowReferrer: false, enforceDynamicLinks: "always" },
      ],
    },
  },

  // 规范不规定排版：关闭所有纯格式规则，排版以项目自己的格式化约定为准
  skipFormatting,

  {
    name: "vue3-sfc-standard/after-format-off",
    rules: {
      // R-TEMPLATE-005 MUST：无内容的 Vue 组件自闭合；原生 void 元素不做要求
      "vue/html-self-closing": [
        "error",
        {
          html: { void: "any", normal: "any", component: "always" },
          svg: "any",
          math: "any",
        },
      ],
    },
  },
  ...configuredTargets(),
);
