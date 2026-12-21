import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { findVueVersion, supports } from "../scripts/lib/compatibility.mjs";
import { ensureToolchain, runTool } from "../scripts/toolchain.mjs";

const toolchain = ensureToolchain({ quiet: true });
const root = fs.mkdtempSync(path.join(os.tmpdir(), "vue3-capability-tests-"));
const example = (version, name, body) => {
  const dir = path.join(root, version);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ dependencies: { vue: version } }),
  );
  const file = path.join(dir, name + ".vue");
  fs.writeFileSync(file, body);
  return file;
};
const findings = (file) => {
  const result = runTool(
    "eslint",
    [
      "--config",
      toolchain.config("eslint.config.ts"),
      "--format",
      "json",
      file,
    ],
    { cwd: root },
  );
  assert.ok(result.status === 0 || result.status === 1, result.stderr);
  return JSON.parse(result.stdout).flatMap((entry) => entry.messages);
};

test("legal Vue 3 variants and unsupported APIs", () => {
  try {
    assert.equal(supports("3.2.47", 5), false);
    assert.equal(supports("3.5.43", 5), true);
    const legacy = example(
      "3.2.47",
      "LegacyTemplateInput",
      `<script setup>
import { onMounted, ref } from 'vue'
const input = ref(null)
onMounted(() => { input.value?.focus() })
</script>
<template><input ref="input" /></template>
<style scoped>.legacy-template-input { display: block; }</style>`,
    );
    assert.equal(findVueVersion(legacy), "3.2.47");
    assert.deepEqual(findings(legacy), []);

    const classic = example(
      "3.0.11",
      "ClassicSetupCard",
      `<script>
export default {
  props: { title: { type: String, required: true } },
  setup(props) { return { props } },
}
</script>
<template><div class="classic-setup-card">{{ props.title }}</div></template>
<style scoped>.classic-setup-card { display: block; }</style>`,
    );
    assert.deepEqual(findings(classic), []);

    const modules = example(
      "3.5.43",
      "ModuleStyleCard",
      `<script setup>
const props = defineProps({ title: { type: String, required: true } })
</script>
<template><div :class="$style.card">{{ props.title }}</div></template>
<style module>.card { display: block; }</style>`,
    );
    assert.deepEqual(findings(modules), []);

    // 支持新 API 的项目必须执行 error，不能只给出不影响退出码的 warning。
    const modernOldRef = example(
      "3.5.43",
      "ModernLegacyInput",
      `<script setup>
import { ref } from 'vue'
const input = ref(null)
</script>
<template><input ref="input" :disabled="!input" /></template>`,
    );
    assert.ok(
      findings(modernOldRef).some(
        (item) =>
          item.ruleId === "vue/prefer-use-template-ref" && item.severity === 2,
      ),
    );

    const modernRef = example(
      "3.5.43",
      "ModernTemplateInput",
      `<script setup>
import { useTemplateRef } from 'vue'
const input = useTemplateRef('input')
</script>
<template><input ref="input" :disabled="!input" /></template>`,
    );
    assert.deepEqual(findings(modernRef), []);

    // 保留既有契约时通过局部说明豁免，不关闭整个项目的规则。
    const retained = example(
      "3.5.43",
      "RetainedTemplateInput",
      `<script setup>
import { ref } from 'vue'
// eslint-disable-next-line vue/prefer-use-template-ref -- 维护既有的可写 ref 契约，迁移不属于本次范围。
const input = ref(null)
</script>
<template><input ref="input" :disabled="!input" /></template>`,
    );
    assert.deepEqual(findings(retained), []);

    const options = example(
      "3.5.43",
      "ExistingOptionsCard",
      `<script>
export default { props: { title: { type: String, required: true } } }
</script>
<template><div>{{ title }}</div></template>`,
    );
    assert.deepEqual(findings(options), []);

    const modernModel = example(
      "3.4.0",
      "ModernModelField",
      `<script setup>
const model = defineModel({ type: String })
</script>
<template><input v-model="model" /></template>`,
    );
    assert.deepEqual(findings(modernModel), []);

    const unavailable = example(
      "3.2.47",
      "UnavailableTemplateInput",
      `<script setup>
import { useTemplateRef } from 'vue'
const input = useTemplateRef('input')
</script>
<template><input ref="input" :disabled="!input" /></template>`,
    );
    assert.ok(
      findings(unavailable).some(
        (item) => item.ruleId === "no-restricted-imports",
      ),
    );

    const model = example(
      "3.3.0",
      "UnavailableModelField",
      `<script setup>
const model = defineModel()
</script>
<template><input v-model="model" /></template>`,
    );
    assert.ok(
      findings(model).some(
        (item) => item.ruleId === "vue/no-unsupported-features",
      ),
    );
  } finally {
    const temp = path.resolve(os.tmpdir()) + path.sep;
    assert.ok(
      path.resolve(root).startsWith(temp) &&
        path.basename(root).startsWith("vue3-capability-tests-"),
    );
    fs.rmSync(root, { recursive: true, force: true });
  }
});
