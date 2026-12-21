#!/usr/bin/env node
// 按《Vue 单文件组件（.vue）代码规范》自检指定文件，不依赖目标项目是否配置了 lint：
// - 语义与结构：ESLint（scripts/lib/eslint.config.ts，只启用能对应规范条文的检查）
// - 样式：Stylelint（scripts/lib/stylelint.config.mjs，对应规范第 8 章）
// - 排版：规范不规定排版，只有项目自己存在 Prettier 配置时，才按项目配置检查格式
// 工具由 scripts/toolchain.mjs 在系统临时目录中按锁定版本提供；它们是自检手段，不是对用户项目工具链的要求。
//
// 用法：
//   node check-sfc.mjs <文件或目录...> [--fix] [--no-format] [--no-style]
//     --fix        自动修复可修复项（按项目 Prettier 配置格式化、eslint --fix、stylelint --fix），会修改文件
//     --no-format  跳过项目 Prettier 格式检查
//     --no-style   跳过 Stylelint
//
// 退出码：存在 error 时为 1；只有 warning（对应规范 SHOULD）时为 0，但每条 warning 都应修复或写明例外理由。
// 类型检查依赖项目自身的 tsconfig 与路径别名，请另行运行项目的类型检查脚本。
import fs from 'node:fs'
import path from 'node:path'
import { RULE_TO_SPEC } from './lib/rule-map.mjs'
import { findVueVersion } from './lib/compatibility.mjs'
import { ensureToolchain, runTool } from './toolchain.mjs'

const SUPPORTED_EXTENSIONS = new Set(['.vue', '.ts', '.mts', '.tsx', '.js', '.mjs'])
const STYLE_EXTENSIONS = new Set(['.vue', '.scss', '.css'])
const SKIPPED_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  'dist-ssr',
  'coverage',
  '.git',
  '.nuxt',
  '.output',
])

const argv = process.argv.slice(2)
const flags = new Set(argv.filter((arg) => arg.startsWith('--')))
const targets = argv.filter((arg) => !arg.startsWith('--'))

if (targets.length === 0) {
  console.error('用法：node check-sfc.mjs <文件或目录...> [--fix] [--no-format] [--no-style]')
  process.exit(2)
}

/** 递归收集待检查文件，跳过依赖与构建产物目录 */
const collectFiles = (target) => {
  const absolute = path.resolve(target)
  if (!fs.existsSync(absolute)) {
    console.error(`找不到路径：${target}`)
    process.exit(2)
  }
  if (fs.statSync(absolute).isFile()) return [absolute]

  return fs.readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      return SKIPPED_DIRECTORIES.has(entry.name)
        ? []
        : collectFiles(path.join(absolute, entry.name))
    }
    const file = path.join(absolute, entry.name)
    const extension = path.extname(entry.name)
    return SUPPORTED_EXTENSIONS.has(extension) || STYLE_EXTENSIONS.has(extension) ? [file] : []
  })
}

const files = [...new Set(targets.flatMap(collectFiles))]
if (files.length === 0) {
  console.log('没有找到可检查的 Vue / JS / TS / CSS / SCSS 文件。')
  process.exit(0)
}

/** 所有目标文件的最近公共父目录，作为 ESLint 的工作目录（--config 模式下 ESLint 以 cwd 作为 base path） */
const commonRoot = files
  .map((file) => path.dirname(file))
  .reduce((root, dir) => {
    while (!dir.startsWith(root + path.sep) && dir !== root) root = path.dirname(root)
    return root
  })

const toolchain = ensureToolchain()
const shouldFix = flags.has('--fix')
const notes = []
const unknownVersions = files.filter(file => file.endsWith('.vue') && !findVueVersion(file))
if (unknownVersions.length) notes.push(`${unknownVersions.length} 个组件未确定 Vue 版本，已跳过版本相关提示；请结合项目依赖、类型检查与构建确认能力。`)

/** @type {{ file: string, line: number, column: number, severity: 'error' | 'warning', rule: string, message: string }[]} */
const problems = []

// ---------- 排版：仅当项目自己有 Prettier 配置时检查 ----------
if (!flags.has('--no-format')) {
  // --find-config-path 会从文件所在目录向上查找 .prettierrc / prettier.config.* / package.json#prettier
  const formattedFiles = files.filter((file) => {
    const result = runTool('prettier', ['--find-config-path', file], { cwd: path.dirname(file) })
    return result.status === 0 && result.stdout.trim() !== ''
  })
  if (formattedFiles.length < files.length) {
    notes.push(
      `${files.length - formattedFiles.length} 个文件所在项目没有 Prettier 配置，已跳过排版检查（规范不规定排版）。`,
    )
  }
  if (formattedFiles.length > 0) {
    const result = runTool(
      'prettier',
      [shouldFix ? '--write' : '--list-different', ...formattedFiles],
      { cwd: commonRoot },
    )
    if (!shouldFix) {
      for (const line of result.stdout.split(/\r?\n/).filter(Boolean)) {
        problems.push({
          file: path.resolve(commonRoot, line.trim()),
          line: 0,
          column: 0,
          severity: 'error',
          rule: 'prettier',
          message: '格式与项目自己的 Prettier 配置不一致，可用 --fix 按项目配置格式化',
        })
      }
    }
  }
}

// ---------- ESLint：语义与结构 ----------
const lintableFiles = files.filter((file) => SUPPORTED_EXTENSIONS.has(path.extname(file)))
if (lintableFiles.length > 0) {
  const result = runTool(
    'eslint',
    [
      '--config',
      toolchain.config('eslint.config.ts'),
      '--no-warn-ignored',
      '--format',
      'json',
      ...(shouldFix ? ['--fix'] : []),
      ...lintableFiles,
    ],
    { cwd: commonRoot },
  )
  let report = []
  try {
    report = JSON.parse(result.stdout || '[]')
  } catch {
    console.error(result.stdout || result.stderr)
    process.exit(2)
  }
  for (const fileResult of report) {
    for (const message of fileResult.messages) {
      problems.push({
        file: fileResult.filePath,
        line: message.line ?? 0,
        column: message.column ?? 0,
        severity: message.severity === 2 ? 'error' : 'warning',
        rule: message.ruleId ?? 'eslint',
        message: message.message,
      })
    }
  }
}

// ---------- Stylelint：样式 ----------
const styleFiles = files.filter((file) => {
  if (!STYLE_EXTENSIONS.has(path.extname(file))) return false
  if (file.endsWith('.vue')) {
    const langs = [...fs.readFileSync(file, 'utf8').matchAll(/<style\b[^>]*\blang=["']([^"']+)["']/g)].map(m => m[1])
    if (langs.some(lang => !['css', 'scss'].includes(lang))) {
      notes.push(`${file}: 该预处理器请使用项目样式检查，自检未检查此文件样式。`)
      return false
    }
  }
  return true
})
if (!flags.has('--no-style') && styleFiles.length > 0) {
  const result = runTool(
    'stylelint',
    [
      '--config',
      toolchain.config('stylelint.config.mjs'),
      '--formatter',
      'json',
      '--allow-empty-input',
      ...(shouldFix ? ['--fix'] : []),
      ...styleFiles,
    ],
    { cwd: commonRoot },
  )
  // Stylelint 16+ 把 JSON 报告写到 stderr
  const raw = result.stdout.trim().startsWith('[') ? result.stdout : result.stderr
  let report = []
  try {
    report = JSON.parse(raw || '[]')
  } catch {
    console.error(raw)
    process.exit(2)
  }
  for (const fileResult of report) {
    for (const warning of fileResult.warnings) {
      problems.push({
        file: fileResult.source,
        line: warning.line ?? 0,
        column: warning.column ?? 0,
        severity: warning.severity === 'error' ? 'error' : 'warning',
        rule: warning.rule,
        message: warning.text.replace(` (${warning.rule})`, ''),
      })
    }
  }
}

// ---------- 输出 ----------
const errorCount = problems.filter((problem) => problem.severity === 'error').length
const warningCount = problems.length - errorCount
for (const note of notes) console.log(`ℹ ${note}`)

if (problems.length === 0) {
  console.log(
    `✅ ${files.length} 个文件通过《Vue 单文件组件（.vue）代码规范》自检${shouldFix ? '（已自动修复可修复项）' : ''}`,
  )
  process.exit(0)
}

const byFile = Map.groupBy(problems, (problem) => problem.file)
for (const [file, fileProblems] of byFile) {
  console.log(`\n${path.relative(process.cwd(), file) || file}`)
  for (const problem of fileProblems.sort((a, b) => a.line - b.line || a.column - b.column)) {
    const position = problem.line ? `${problem.line}:${problem.column}` : '-'
    const level = problem.severity === 'error' ? '✖ error  ' : '⚠ warning'
    const spec = RULE_TO_SPEC[problem.rule] ? ` → ${RULE_TO_SPEC[problem.rule]}` : ''
    console.log(`  ${position.padEnd(8)} ${level} ${problem.message}  [${problem.rule}${spec}]`)
  }
}
console.log(`\n共 ${errorCount} 个 error，${warningCount} 个 warning。`)
if (warningCount > 0) {
  console.log(
    'warning 对应规范 SHOULD：应修复；确属合理例外时，在最小范围内豁免并写明原因（规范要求）。',
  )
}
process.exit(errorCount > 0 ? 1 : 0)
