#!/usr/bin/env node
// 读取本技能 references/ 下的章节，分段输出并标明是否读完；不要用 cat 等方式直接读，过长会被工具截断。
// 用法：read-reference.mjs <章节号或规则编号...> [--part=N]，如 02 04、R-WATCH、R-WATCH-004；--list 列出章节
// 退出码：0 已输出；2 参数错误；3 未读取到（此时不得声称已遵守）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePart, printPart } from './paginate.mjs';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'references');
const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith('--')));
const keys = args.filter((arg) => !arg.startsWith('--'));
const part = parsePart(flags);
const listing = flags.has('--list');
if (part === null || [...flags].some((flag) => flag !== '--list' && !flag.startsWith('--part=')) || (!keys.length && !listing)) {
  console.error('用法：read-reference.mjs <章节号或规则编号...> [--part=N] | --list');
  process.exit(2);
}

// 每章按二级标题（一条规则一节）切分，跳过代码围栏内的“标题”
const chapters = fs.readdirSync(DIR).filter((name) => /^\d{2}-.*\.md$/.test(name)).sort().map((name) => {
  const text = fs.readFileSync(path.join(DIR, name), 'utf8').trimEnd();
  const sections = [[]];
  let fenced = false;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (!fenced && /^#{1,2} /.test(line)) sections.push([]);
    sections.at(-1).push(line);
  }
  return { id: name.slice(0, 2), name, text, sections: sections.filter((lines) => lines.length).map((lines) => ({ title: lines[0], text: lines.join('\n').trimEnd() })) };
});
const list = () => chapters.map(({ name, sections }) => `${name}\n${sections.map(({ title }) => `  ${title}`).join('\n')}`).join('\n');
if (listing) {
  console.log(list());
  process.exit(0);
}

const isRule = (key) => /^R-[A-Z]+(-\d{3})?$/.test(key);
const matches = (key, title) => title.startsWith(`## ${key}`);
const missed = keys.filter((key) => !(isRule(key)
  ? chapters.some(({ sections }) => sections.some(({ title }) => matches(key, title)))
  : chapters.some(({ id }) => id === key)));
if (missed.length) {
  console.error(`[未读取] 没有匹配的章节或规则：${missed.join('、')}，用 --list 查看全部`);
  process.exit(3);
}

const scope = [];
const body = [];
for (const { id, name, text, sections } of chapters) {
  if (keys.includes(id)) {
    scope.push(name);
    body.push(text);
    continue;
  }
  const picked = sections.filter(({ title }) => keys.some((key) => isRule(key) && matches(key, title)));
  scope.push(...picked.map(({ title }) => title.replace(/^## /, '')));
  body.push(...picked.map((section) => section.text));
}
const version = fs.readFileSync(path.join(DIR, '..', 'SKILL.md'), 'utf8').match(/^版本：(V[\d.]+\d)/m)?.[1] ?? '未标注';
console.log(`[规范] Vue 3 单文件组件规范 ${version}\n[范围] ${scope.join('；')}`);
process.exitCode = printPart(body.join('\n\n'), part, `node scripts/read-reference.mjs ${keys.join(' ')}`);
