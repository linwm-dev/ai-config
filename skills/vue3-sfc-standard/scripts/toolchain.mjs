// 共享工具链模块：锁定一组经过实测可协同工作的版本，并在系统临时目录中按需安装。
// 这些工具与版本只服务于 skill 自检，不是规范内容，也不代表对用户项目工具链的任何要求。
//
// 依赖放在 os.tmpdir() 下的独立工作区，避免污染 skill 目录并拖慢加载。
// 目录名带版本指纹，版本变化时自动换新目录；临时目录被清理后首次运行会自动重装（需要网络，约 1 分钟）。
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** skill 根目录（scripts/ 的上一级） */
export const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
/** 自检内部配置目录（不是规范内容，不得复制到用户项目） */
export const LIB_DIR = path.join(SKILL_DIR, 'scripts', 'lib')

/**
 * 锁定版本（2026-09-24 实测）。
 * TypeScript 锁 6.0.x：npm latest 已是 7.x，但 typescript-eslint（<6.1.0）与 vue-tsc 3.3.x 尚不支持 TS 7，
 * 这是自检工具能正常运行的实现细节，与规范无关。
 * 升级任意一项前，先运行 scripts/run-tests.mjs 与 scripts/validate-spec.mjs 确认全部通过。
 */
export const TOOLCHAIN_VERSIONS = {
  vue: '3.5.43',
  '@vue/compiler-sfc': '3.5.43',
  typescript: '6.0.3',
  'vue-tsc': '3.3.11',
  eslint: '10.11.0',
  'eslint-plugin-vue': '10.11.0',
  'typescript-eslint': '8.70.1',
  '@vue/eslint-config-typescript': '14.9.0',
  '@vue/eslint-config-prettier': '10.2.0',
  'eslint-config-prettier': '10.1.8',
  jiti: '2.7.0',
  prettier: '3.9.8',
  stylelint: '17.15.0',
  'stylelint-config-recommended-scss': '17.0.1',
  'stylelint-config-recommended-vue': '2.0.0',
  'postcss-html': '2.0.0',
}

/** 需要复制进工作区的配置文件：配置里的 import / extends 要从工作区的 node_modules 解析 */
const CONFIG_FILES = ['eslint.config.ts', 'stylelint.config.mjs', 'tsconfig.base.json', 'compatibility.mjs']

const versionFingerprint = createHash('sha256')
  .update(JSON.stringify(TOOLCHAIN_VERSIONS))
  .digest('hex')
  .slice(0, 12)

export const WORKSPACE_DIR = path.join(
  os.tmpdir(),
  `vue3-sfc-standard-toolchain-${versionFingerprint}`,
)
const INSTALLED_MARKER = path.join(WORKSPACE_DIR, '.installed')

/** 各工具的 JS 入口，直接用 node 调用，避免 Windows 下 .cmd 包装与 shell 转义问题 */
const BIN_ENTRIES = {
  eslint: 'node_modules/eslint/bin/eslint.js',
  prettier: 'node_modules/prettier/bin/prettier.cjs',
  stylelint: 'node_modules/stylelint/bin/stylelint.mjs',
  'vue-tsc': 'node_modules/vue-tsc/bin/vue-tsc.js',
}

const hasCommand = (command) =>
  spawnSync(command, ['--version'], { shell: true, stdio: 'ignore' }).status === 0

/**
 * 确保工作区已安装锁定版本，并把 scripts/lib 中的自检配置同步进去。
 * @param {{ quiet?: boolean }} [options]
 * @returns {{ dir: string, config: (name: string) => string }}
 */
export function ensureToolchain({ quiet = false } = {}) {
  if (!fs.existsSync(INSTALLED_MARKER)) {
    fs.mkdirSync(WORKSPACE_DIR, { recursive: true })
    const pkg = {
      name: 'vue3-sfc-standard-toolchain',
      private: true,
      type: 'module',
      devDependencies: TOOLCHAIN_VERSIONS,
    }
    fs.writeFileSync(path.join(WORKSPACE_DIR, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`)

    // 包管理器：优先 pnpm（与用户全局约定一致），不可用时退回 npm
    const manager = hasCommand('pnpm') ? 'pnpm' : 'npm'
    if (!quiet) {
      console.error(`[toolchain] 首次使用，正在用 ${manager} 安装锁定版本到 ${WORKSPACE_DIR} ...`)
    }
    const result = spawnSync(manager, ['install'], {
      cwd: WORKSPACE_DIR,
      shell: true,
      stdio: quiet ? 'ignore' : ['ignore', 'ignore', 'inherit'],
    })
    if (result.status !== 0) {
      throw new Error(
        `[toolchain] 依赖安装失败（${manager} install 退出码 ${result.status}），请检查网络或代理后重试`,
      )
    }
    fs.writeFileSync(INSTALLED_MARKER, new Date().toISOString())
  }

  // 每次运行都重新复制配置，保证 scripts/lib 修改后立即生效
  for (const file of CONFIG_FILES) {
    fs.copyFileSync(path.join(LIB_DIR, file), path.join(WORKSPACE_DIR, file))
  }

  return {
    dir: WORKSPACE_DIR,
    config: (name) => path.join(WORKSPACE_DIR, name),
  }
}

/**
 * 在工作区中运行某个工具。
 * @param {keyof typeof BIN_ENTRIES} tool
 * @param {string[]} args
 * @param {{ cwd?: string }} [options]
 * @returns {{ status: number, stdout: string, stderr: string }}
 */
export function runTool(tool, args, { cwd = WORKSPACE_DIR } = {}) {
  const vueFiles = tool === 'eslint' ? args.filter(arg => arg.endsWith('.vue') && fs.existsSync(arg)).map(arg => path.resolve(arg)) : []
  const targetFile = vueFiles.length ? path.join(WORKSPACE_DIR, `lint-targets-${process.pid}-${Date.now()}.json`) : undefined
  if (targetFile) fs.writeFileSync(targetFile, JSON.stringify(vueFiles))
  const entry = path.join(WORKSPACE_DIR, BIN_ENTRIES[tool])
  const result = spawnSync(process.execPath, [entry, ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    // 让 ESLint / Stylelint 能从工作区解析插件
    env: { ...process.env, NODE_PATH: path.join(WORKSPACE_DIR, 'node_modules'), ...(targetFile ? { VUE_SFC_CHECK_TARGETS: targetFile } : {}) },
  })
  if (targetFile) fs.unlinkSync(targetFile)
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }
}
