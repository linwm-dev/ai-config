#!/usr/bin/env node
// 规范自身的回归测试：抽取规范 Markdown 中的全部代码示例，用 skill 内部的自检配置（scripts/lib）逐一验证。
// 每次修改规范后运行，全部通过才能更新 references/。规范不规定排版，因此只检查示例的语法与语义，不检查格式。
//
// 用法：node validate-spec.mjs <规范.md> [--verbose]
//
// 示例分类（启发式，规则见 classifyBlock）：
// - 反例：代码块前 3 行内出现 ❌ / 不要 / 禁止 / 不推荐 / 避免 / 不理想 等字样 → 不检查（它们本来就应该违规）
// - 例外示例：代码块前出现“例外 / 安全评估后使用”等字样 → 不检查（规范允许、但需要在项目中局部豁免的写法）
// - 示意骨架：含 `<!-- ... -->`、`/* ... */` 等占位 → 只检查能否解析
// - 完整 SFC（以 <script / <template / <style 开头）→ 语法 + ESLint + Stylelint + vue-tsc
// - 模板片段（其余 vue 块）→ 包进 <template> 后跑 ESLint 模板规则
// - 标题为文件路径（### `types/index.ts`）的 ts 块 → 作为同一小节多文件示例的一部分，参与 ESLint + vue-tsc
// - 其余 ts / js 片段 → 只检查能否解析；无法解析的伪代码片段记为跳过
import fs from 'node:fs'
import path from 'node:path'
import { ensureToolchain, runTool } from './toolchain.mjs'

const [specPath, ...rest] = process.argv.slice(2)
const verbose = rest.includes('--verbose')
if (!specPath) {
  console.error('用法：node validate-spec.mjs <规范.md> [--verbose]')
  process.exit(2)
}

const NEGATIVE_HINT =
  /❌|不要|禁止|不推荐|避免|不理想|不应|不再默认写|不再手写|不需要|错误写法|错误：/
const EXCEPTION_HINT = /例外|安全评估后使用/
const SKELETON_HINT = /<!-- \.\.\. -->|\/\* \.\.\. \*\/|^\s*\/\/ \.\.\.\s*$/m
const FILE_HEADING = /^###\s+`([\w./-]+\.(?:vue|ts))`\s*$/

// ---------- 1. 解析 Markdown 代码块 ----------
const specLines = fs.readFileSync(specPath, 'utf8').split('\n')
/** @type {{ id: number, lang: string, body: string, line: number, section: string, fileHeading?: string, context: string[] }[]} */
const blocks = []
{
  let current = null
  let section = ''
  let fileHeading
  let context = []
  specLines.forEach((text, index) => {
    const fence = text.match(/^```(\w*)\s*$/)
    if (!current && fence && fence[1]) {
      current = {
        id: blocks.length + 1,
        lang: fence[1],
        lines: [],
        line: index + 2,
        section,
        fileHeading,
        context: [...context],
      }
      return
    }
    if (current && /^```\s*$/.test(text)) {
      blocks.push({ ...current, body: current.lines.join('\n') })
      current = null
      fileHeading = undefined
      context = []
      return
    }
    if (current) {
      current.lines.push(text)
      return
    }
    const heading = text.match(/^(#{1,3})\s+(.*)$/)
    if (heading) {
      const fileMatch = text.match(FILE_HEADING)
      if (heading[1].length <= 2) section = heading[2].replace(/`/g, '')
      fileHeading = fileMatch ? fileMatch[1] : undefined
      // 标题本身也可能表明反例（如“### 不推荐：按 API 类型全局切碎”）
      context = heading[1].length === 3 ? [heading[2]] : []
      return
    }
    if (text.trim()) context = [...context, text].slice(-3)
  })
}

const classifyBlock = (block) => {
  const firstLine = block.body.split('\n').find((line) => line.trim()) ?? ''
  if (block.context.some((line) => NEGATIVE_HINT.test(line)) || firstLine.includes('❌'))
    return 'negative'
  if (block.context.some((line) => EXCEPTION_HINT.test(line))) return 'exception'
  if (!['vue', 'ts', 'js'].includes(block.lang)) return 'other'
  if (SKELETON_HINT.test(block.body)) return 'skeleton'
  if (block.lang === 'vue')
    return /^\s*<(script|template|style)\b/.test(block.body) ? 'sfc' : 'fragment'
  if (block.fileHeading) return 'module'
  return 'snippet'
}

for (const block of blocks) block.kind = classifyBlock(block)

// ---------- 2. 生成临时校验工程 ----------
const toolchain = ensureToolchain()
const runDir = path.join(toolchain.dir, 'spec-check')
fs.rmSync(runDir, { recursive: true, force: true })
fs.mkdirSync(runDir, { recursive: true })

const pad = (value) => String(value).padStart(3, '0')
/** 记录生成文件 → 原文行号偏移，便于把工具报错映射回规范原文 */
const fileOrigin = new Map()

const writeExample = (relativeFile, content, block, lineOffset = 0) => {
  const absolute = path.join(runDir, relativeFile)
  fs.mkdirSync(path.dirname(absolute), { recursive: true })
  fs.writeFileSync(absolute, content.endsWith('\n') ? content : `${content}\n`)
  fileOrigin.set(path.normalize(absolute), { block, lineOffset })
  return absolute
}

const sfcFiles = []
const scriptOnlySfcFiles = []
const moduleFiles = []
const fragmentFiles = []
const snippetFiles = []
const styleFiles = []

// 同一小节中以文件路径为标题的多个代码块，视为同一个多文件示例（如 12.2 的 types/index.ts + UserDetailPage.vue）
const sectionDir = (block) => `ex-${pad(blocks.filter((b) => b.section === block.section)[0].id)}`

for (const block of blocks) {
  if (block.kind === 'sfc' || (block.kind === 'module' && block.lang === 'ts')) {
    const relativeFile = block.fileHeading
      ? path.join(sectionDir(block), block.fileHeading)
      : path.join(`ex-${pad(block.id)}`, `SpecExample${pad(block.id)}.vue`)
    const file = writeExample(relativeFile, block.body, block)
    if (block.kind === 'module') moduleFiles.push(file)
    else if (/<template\b/.test(block.body)) sfcFiles.push(file)
    else scriptOnlySfcFiles.push(file)
    if (/<style\b/.test(block.body)) styleFiles.push(file)
  } else if (block.kind === 'fragment') {
    const wrapped = `<template>\n  <div>\n${block.body}\n  </div>\n</template>\n`
    fragmentFiles.push(
      writeExample(path.join('fragments', `SpecFragment${pad(block.id)}.vue`), wrapped, block, 2),
    )
  } else if (block.kind === 'snippet' || block.kind === 'skeleton') {
    const extension = block.lang === 'vue' ? 'vue' : block.lang === 'js' ? 'mjs' : 'ts'
    snippetFiles.push(
      writeExample(
        path.join('snippets', `Snippet${pad(block.id)}.${extension}`),
        block.body,
        block,
      ),
    )
  }
}

// 为示例中引用但规范没有给出的模块生成 any 类型桩，只为让 vue-tsc 聚焦于示例本身
const INSTALLED = new Set(['vue'])
const stubs = new Map()
const ambientModules = new Set()
const addStub = (stubFile, names, typeNames, hasDefault) => {
  const entry = stubs.get(stubFile) ?? { names: new Set(), typeNames: new Set(), hasDefault: false }
  names.forEach((name) => entry.names.add(name))
  typeNames.forEach((name) => entry.typeNames.add(name))
  entry.hasDefault ||= hasDefault
  stubs.set(stubFile, entry)
}
for (const file of [...sfcFiles, ...scriptOnlySfcFiles, ...moduleFiles]) {
  const source = fs.readFileSync(file, 'utf8')
  for (const match of source.matchAll(/import\s+(type\s+)?([\s\S]*?)\s+from\s+'([^']+)'/g)) {
    const [, typeOnly, clause, specifier] = match
    if (specifier.endsWith('.vue') || INSTALLED.has(specifier)) continue
    const named = clause.match(/\{([\s\S]*)\}/)?.[1] ?? ''
    const names = []
    const typeNames = []
    for (const part of named
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)) {
      const isType = Boolean(typeOnly) || part.startsWith('type ')
      const localName = part
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)[0]
        .trim()
      ;(isType ? typeNames : names).push(localName)
    }
    const hasDefault = /^\s*[A-Za-z_$][\w$]*\s*(,|$)/.test(clause.replace(/\{[\s\S]*\}/, ''))
    if (specifier.startsWith('@/')) {
      addStub(path.join(runDir, 'stubs', `${specifier.slice(2)}.ts`), names, typeNames, hasDefault)
    } else if (specifier.startsWith('.')) {
      const target = path.resolve(path.dirname(file), specifier)
      const exists = ['.ts', '/index.ts'].some((suffix) => fs.existsSync(`${target}${suffix}`))
      if (!exists) addStub(`${target}.ts`, names, typeNames, hasDefault)
    } else {
      ambientModules.add(specifier)
    }
  }
}
for (const [stubFile, entry] of stubs) {
  const lines = ['// 自动生成的类型桩：规范示例引用但未给出的模块']
  for (const name of entry.names) lines.push(`export declare const ${name}: any`)
  for (const name of entry.typeNames) lines.push(`export type ${name} = any`)
  if (entry.hasDefault)
    lines.push('declare const defaultExport: any', 'export default defaultExport')
  fs.mkdirSync(path.dirname(stubFile), { recursive: true })
  fs.writeFileSync(stubFile, `${lines.join('\n')}\n`)
}
fs.writeFileSync(
  path.join(runDir, 'shims.d.ts'),
  [
    "declare module '*.vue' {",
    "  import type { DefineComponent } from 'vue'",
    '  const component: DefineComponent<any, any, any>',
    '  export default component',
    '}',
    ...[...ambientModules].map((specifier) => `declare module '${specifier}'`),
    '',
  ].join('\n'),
)
fs.writeFileSync(
  path.join(runDir, 'tsconfig.json'),
  JSON.stringify(
    {
      extends: '../tsconfig.base.json',
      compilerOptions: { baseUrl: '.', paths: { '@/*': ['stubs/*'] } },
      include: ['ex-*/**/*.ts', 'ex-*/**/*.vue', 'stubs/**/*.ts', 'shims.d.ts'],
    },
    null,
    2,
  ),
)

// ---------- 3. 运行工具 ----------
/** @type {Map<number, { tool: string, message: string, line: number }[]>} */
const failures = new Map()
const skipped = new Map()
const recordFailure = (file, tool, message, line = 0) => {
  const origin = fileOrigin.get(path.normalize(file))
  if (!origin) return
  const specLine = line ? origin.block.line + line - 1 - origin.lineOffset : origin.block.line
  const list = failures.get(origin.block.id) ?? []
  list.push({ tool, message, line: specLine })
  failures.set(origin.block.id, list)
}

// 语法：借 Prettier 的解析器判断示例能否解析（不使用任何格式配置，也不比较格式）
{
  const targets = [...sfcFiles, ...scriptOnlySfcFiles, ...moduleFiles, ...snippetFiles]
  const result = runTool(
    'prettier',
    ['--no-config', '--list-different', ...targets],
    {
      cwd: runDir,
    },
  )
  const unparsable = new Set()
  // Prettier 在非 TTY 下也可能输出颜色码，先去掉再匹配；任何解析类错误都视为“无法解析的片段”
  const plainStderr = result.stderr.replace(/\u001b\[[0-9;]*m/g, '')
  for (const line of plainStderr.split(/\r?\n/)) {
    const match = line.match(/\[error\]\s+(.+?):\s+\w*Error\b/)
    if (match) unparsable.add(path.normalize(path.resolve(runDir, match[1])))
  }
  for (const file of unparsable) {
    const origin = fileOrigin.get(file)
    if (!origin) continue
    // 片段本来就可能是伪代码，记为跳过；完整 SFC / 多文件模块无法解析则是示例错误
    if (['snippet', 'skeleton'].includes(origin.block.kind)) {
      skipped.set(origin.block.id, '伪代码 / 不完整片段，无法解析')
    } else {
      recordFailure(file, 'syntax', '示例无法被解析')
    }
  }
}

// ESLint：完整 SFC、多文件模块、模板片段
const runEslint = (files, extraArgs = []) => {
  if (files.length === 0) return
  const result = runTool(
    'eslint',
    [
      '--config',
      toolchain.config('eslint.config.ts'),
      '--no-warn-ignored',
      '--format',
      'json',
      ...extraArgs,
      ...files,
    ],
    { cwd: runDir },
  )
  for (const fileResult of JSON.parse(result.stdout || '[]')) {
    for (const message of fileResult.messages) {
      recordFailure(
        fileResult.filePath,
        'eslint',
        `${message.message} [${message.ruleId}]`,
        message.line,
      )
    }
  }
}
runEslint([...sfcFiles, ...moduleFiles])
// 只有 <script> 的示例省略了模板，模板中使用的变量会被误判为未使用，因此只在这类示例中关闭 no-unused-vars
runEslint(scriptOnlySfcFiles, ['--rule', '@typescript-eslint/no-unused-vars: off'])
// 模板片段只检查模板层规则：片段中引用的变量没有声明，脚本层规则不适用
runEslint(fragmentFiles)

// Stylelint
if (styleFiles.length > 0) {
  const result = runTool(
    'stylelint',
    ['--config', toolchain.config('stylelint.config.mjs'), '--formatter', 'json', ...styleFiles],
    { cwd: runDir },
  )
  const raw = result.stdout.trim().startsWith('[') ? result.stdout : result.stderr
  for (const fileResult of JSON.parse(raw || '[]')) {
    for (const warning of fileResult.warnings) {
      recordFailure(fileResult.source, 'stylelint', warning.text, warning.line)
    }
  }
}

// vue-tsc：完整 SFC 与多文件模块
{
  const result = runTool('vue-tsc', ['--noEmit', '-p', 'tsconfig.json'], { cwd: runDir })
  for (const line of `${result.stdout}\n${result.stderr}`.split(/\r?\n/)) {
    const match = line.match(/^(.+?)\((\d+),\d+\):\s+error\s+(TS\d+:.*)$/)
    if (match) recordFailure(path.resolve(runDir, match[1]), 'vue-tsc', match[3], Number(match[2]))
  }
}

// ---------- 4. 报告 ----------
const KIND_LABEL = {
  sfc: '完整 SFC',
  module: '多文件模块',
  fragment: '模板片段',
  snippet: '代码片段',
  skeleton: '示意骨架',
  negative: '反例（不检查）',
  exception: '例外示例（不检查）',
  other: '其他语言（不检查）',
}
const counts = Map.groupBy(blocks, (block) => block.kind)
console.log(`规范：${path.basename(specPath)}，共 ${blocks.length} 个代码块`)
for (const [kind, list] of counts) console.log(`  ${KIND_LABEL[kind].padEnd(12)} ${list.length}`)

const checked = blocks.filter(
  (block) => !['negative', 'exception', 'other'].includes(block.kind),
)
console.log(
  `\n受检示例 ${checked.length} 个，跳过无法解析的片段 ${skipped.size} 个，失败 ${failures.size} 个`,
)

if (verbose && skipped.size > 0) {
  console.log('\n跳过的片段：')
  for (const [id, reason] of skipped) {
    const block = blocks[id - 1]
    console.log(`  L${block.line}  ${block.section}  ${reason}`)
  }
}

for (const [id, list] of failures) {
  const block = blocks[id - 1]
  console.log(`\n✖ 原文 L${block.line}（${block.section}，${KIND_LABEL[block.kind]}）`)
  for (const failure of list)
    console.log(`    L${failure.line}  [${failure.tool}] ${failure.message}`)
}

if (failures.size === 0)
  console.log('\n✅ 全部受检示例通过语法 / ESLint / Stylelint / vue-tsc 检查')
process.exit(failures.size > 0 ? 1 : 0)
