#!/usr/bin/env node
// 自检回归测试：验证 scripts/lib 中的内部检查配置确实能识别规范要求（这些配置不是规范内容）。
// - tests/fixtures/pass/：符合规范的写法，必须在 ESLint / Stylelint / vue-tsc 下零 error、零 warning（规范不规定排版，不检查格式）
// - tests/fixtures/fail/：每个文件第 2 行 `<!-- expect: 规则A, 规则B -->` 声明必须命中的规则（ESLint / Stylelint 规则名或 TS 错误码）
//
// 用法：node run-tests.mjs [--verbose]
// 修改 scripts/lib 配置或升级 scripts/toolchain.mjs 中的版本后必须运行，全部通过才能交付。
import fs from 'node:fs'
import path from 'node:path'
import { SKILL_DIR, ensureToolchain, runTool } from './toolchain.mjs'

const verbose = process.argv.includes('--verbose')
const toolchain = ensureToolchain()

// 复制到工作区再检查：vue-tsc 需要 tsconfig，且不能在 skill 目录中留下任何生成文件
const runDir = path.join(toolchain.dir, 'tests-run')
fs.rmSync(runDir, { recursive: true, force: true })
fs.cpSync(path.join(SKILL_DIR, 'tests', 'fixtures'), runDir, { recursive: true })
fs.writeFileSync(
  path.join(runDir, 'tsconfig.json'),
  JSON.stringify({ extends: '../tsconfig.base.json', include: ['**/*.ts', '**/*.vue'] }, null, 2),
)

const listFiles = (dir) =>
  fs
    .readdirSync(path.join(runDir, dir))
    .filter((name) => /\.(vue|ts)$/.test(name))
    .map((name) => path.join(runDir, dir, name))

const passFiles = listFiles('pass')
const failFiles = listFiles('fail')
const allFiles = [...passFiles, ...failFiles]

/** @type {Map<string, { rule: string, message: string, line: number, severity: string }[]>} */
const findings = new Map(allFiles.map((file) => [path.normalize(file), []]))
const addFinding = (file, finding) =>
  findings.get(path.normalize(path.resolve(runDir, file)))?.push(finding)

// ESLint
{
  const result = runTool(
    'eslint',
    [
      '--config',
      toolchain.config('eslint.config.ts'),
      '--no-warn-ignored',
      '--format',
      'json',
      ...allFiles,
    ],
    { cwd: runDir },
  )
  for (const fileResult of JSON.parse(result.stdout || '[]')) {
    for (const message of fileResult.messages) {
      addFinding(fileResult.filePath, {
        rule: message.ruleId ?? 'eslint',
        message: message.message,
        line: message.line,
        severity: message.severity === 2 ? 'error' : 'warning',
      })
    }
  }
}

// Stylelint
{
  const result = runTool(
    'stylelint',
    [
      '--config',
      toolchain.config('stylelint.config.mjs'),
      '--formatter',
      'json',
      '--allow-empty-input',
      ...allFiles.filter((file) => file.endsWith('.vue')),
    ],
    { cwd: runDir },
  )
  const raw = result.stdout.trim().startsWith('[') ? result.stdout : result.stderr
  for (const fileResult of JSON.parse(raw || '[]')) {
    for (const warning of fileResult.warnings) {
      addFinding(fileResult.source, {
        rule: warning.rule,
        message: warning.text,
        line: warning.line,
        severity: warning.severity,
      })
    }
  }
}

// vue-tsc
{
  const result = runTool('vue-tsc', ['--noEmit', '-p', 'tsconfig.json'], { cwd: runDir })
  for (const line of `${result.stdout}\n${result.stderr}`.split(/\r?\n/)) {
    const match = line.match(/^(.+?)\((\d+),\d+\):\s+error\s+(TS\d+):\s*(.*)$/)
    if (match)
      addFinding(match[1], {
        rule: match[3],
        message: match[4],
        line: Number(match[2]),
        severity: 'error',
      })
  }
}

// ---------- 断言 ----------
let failed = 0
const relative = (file) => path.relative(runDir, file).replaceAll('\\', '/')

for (const file of passFiles) {
  const list = findings.get(path.normalize(file))
  if (list.length === 0) {
    console.log(`✅ pass  ${relative(file)}`)
    continue
  }
  failed++
  console.log(`✖ pass  ${relative(file)} 应零问题，实际：`)
  for (const item of list)
    console.log(`      L${item.line} ${item.severity} [${item.rule}] ${item.message}`)
}

for (const file of failFiles) {
  const expected = fs
    .readFileSync(file, 'utf8')
    .match(/<!--\s*expect:\s*(.+?)\s*-->/)?.[1]
    .split(',')
    .map((rule) => rule.trim())
  const list = findings.get(path.normalize(file))
  const hitRules = new Set(list.map((item) => item.rule))
  const missing = (expected ?? []).filter((rule) => !hitRules.has(rule))
  if (!expected) {
    failed++
    console.log(`✖ fail  ${relative(file)} 缺少 <!-- expect: ... --> 声明`)
  } else if (missing.length > 0) {
    failed++
    console.log(
      `✖ fail  ${relative(file)} 未命中：${missing.join(', ')}；实际命中：${[...hitRules].join(', ') || '无'}`,
    )
  } else {
    console.log(`✅ fail  ${relative(file)} 命中 ${expected.join(', ')}`)
    if (verbose) {
      const extra = [...hitRules].filter((rule) => !expected.includes(rule))
      if (extra.length > 0) console.log(`      另外命中：${extra.join(', ')}`)
    }
  }
}

console.log(`\n共 ${passFiles.length + failFiles.length} 个用例，失败 ${failed} 个`)
process.exit(failed > 0 ? 1 : 0)
