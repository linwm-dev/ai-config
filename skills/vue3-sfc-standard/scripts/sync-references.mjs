#!/usr/bin/env node
// 维护时将完整规范分章同步到技能内部；日常执行只依赖技能自身内容。
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { SKILL_DIR } from "./toolchain.mjs";

const [input, ...flags] = process.argv.slice(2);
if (!input) {
  console.error("用法：sync-references.mjs <完整规范.md> [--check]");
  process.exit(2);
}
const checkOnly = flags.includes("--check");
const text = fs.readFileSync(input, "utf8");
if (text.includes("\r")) throw new Error("规范源文件必须使用 LF 换行");
const sourceLines = text.split("\n");
// 只在代码围栏外识别章节，防止示例标题被误认为规范结构。
const starts = new Map([[0, 0]]);
let fenced = false;
sourceLines.forEach((line, i) => {
  if (/^```/.test(line)) fenced = !fenced;
  const m = !fenced && line.match(/^# (\d+)\. /);
  if (m) starts.set(Number(m[1]), i);
});
const numbers = [...starts.keys()].sort((a, b) => a - b);
if (numbers.join(",") !== Array.from({ length: 15 }, (_, i) => i).join(","))
  throw new Error("规范章节结构不符合预期");
const layout = [
  ["00-general.md", [0]],
  ["01-structure-naming.md", [1, 2]],
  ["02-script-composable.md", [3]],
  ["03-component-contract.md", [4]],
  ["04-reactivity-watch.md", [5, 6]],
  ["05-template.md", [7]],
  ["06-style-scss.md", [8]],
  ["07-typescript.md", [9]],
  ["08-quality.md", [10]],
  ["09-code-templates.md", [11, 12]],
  ["10-checklist-sources.md", [13]],
];
const endOf = (n) => starts.get(n + 1) ?? sourceLines.length;
// 保留核验日期；编制署名与外部依据不进入独立技能，内部规则与示例保持同步。
const clean = (body) =>
  body
    .replace(/^> 编制说明：.*\n/gm, "")
    .replace(/相关 Vue Core 一手 issue：[\s\S]*$/, "")
    .trimEnd() + "\n";
const outputs = layout.map(([name, chapters]) => ({
  name,
  body: clean(
    sourceLines
      .slice(starts.get(chapters[0]), endOf(chapters.at(-1)))
      .join("\n"),
  ),
}));
const rules = new Map();
let rule;
for (const line of sourceLines) {
  const h = line.match(/^## (R-[A-Z]+-\d{3})\b/);
  if (h) rule = h[1];
  const level = line.match(/项目级别：\s*\*\*([^*]+)\*\*/);
  if (rule && level && !rules.has(rule))
    rules.set(rule, level[1].replace(/（.*?）/g, "").trim());
}
if (rules.size !== 85) throw new Error("规范必须包含 85 条正式规则");
const skill = fs.readFileSync(path.join(SKILL_DIR, "SKILL.md"), "utf8");
const indexed = new Map(
  [
    ...skill.matchAll(/\*\*(R-[A-Z]+-\d{3}) · ([^*（]+?)(?:（[^*]*）)?\*\*/g),
  ].map((m) => [m[1], m[2].trim()]),
);
if (
  indexed.size !== rules.size ||
  [...rules].some(([id, level]) => indexed.get(id) !== level)
)
  throw new Error("技能规则索引或适用级别与规范不一致");
// 私有校验记录仅用于发现同步遗漏，不进入技能提示或对外显示指纹。
const statePath = path.join(SKILL_DIR, "scripts", ".spec-state.json");
const state = {
  version: text.match(/版本：\s*(V[\d.]+)/)?.[1],
  checksum: createHash("sha256").update(text).digest("hex"),
  sections: Object.fromEntries(
    outputs.map((o) => [
      o.name,
      createHash("sha256").update(o.body).digest("hex"),
    ]),
  ),
};
// 先完整验证，再写入内部章节与规则索引。
if (checkOnly) {
  if (
    !fs.existsSync(statePath) ||
    JSON.stringify(JSON.parse(fs.readFileSync(statePath, "utf8"))) !==
      JSON.stringify(state)
  )
    throw new Error("内部维护校验记录与规范不一致");
  for (const o of outputs)
    if (
      fs.readFileSync(path.join(SKILL_DIR, "references", o.name), "utf8") !==
      o.body
    )
      throw new Error("内部章节内容不一致：" + o.name);
} else {
  for (const o of outputs)
    fs.writeFileSync(path.join(SKILL_DIR, "references", o.name), o.body);
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + "\n");
}
console.log("内部章节内容与全部 85 条规则级别一致。");
