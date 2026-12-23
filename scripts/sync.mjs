#!/usr/bin/env node
/**
 * 同步引擎（Windows / macOS / Linux 通用，仅依赖 Node.js 内置模块，无需安装依赖）。
 *
 * 作用：把仓库中的全局规则与 skills 复制到本机各 AI 工具（Claude / Codex / Trae / Antigravity）的入口位置，
 * 或只读检查这些入口是否已与仓库一致。入口放的是仓库内容的「独立副本」（不是链接，也不是引用）。
 *
 * 日常不要直接运行本脚本，双击仓库根目录的入口即可：
 *   Windows：install.bat / check.bat      macOS：install.command / check.command
 *
 * 命令行用法：
 *   node scripts/sync.mjs --check          只读检查；全部一致退出码 0，有不一致 1，参数错误 2
 *   node scripts/sync.mjs                  不带参数等同 --check
 *   node scripts/sync.mjs --apply          安装：把不一致的入口更新为仓库内容
 *   node scripts/sync.mjs --apply --pull   安装前先 git pull --ff-only（拉取失败只警告，继续用本地内容）
 *
 * 其他选项：--repo <目录> --log-dir <目录> --backup-dir <目录>（主要供测试使用）
 * 环境变量：AI_CONFIG_HOME 覆盖用户主目录（测试用）；NO_COLOR 关闭彩色输出。
 *
 * 判定「已同步」的方法：文件比较 SHA256；目录比较「相对路径 + 类型 + 文件哈希」清单的整体哈希。
 * 只替换不一致的入口，已同步的入口不会被触碰。入口是符号链接、联接或硬链接时一律视为未同步并替换为真实副本。
 *
 * 安装时的安全措施：
 *   1. 先复制到入口同目录下的临时位置，读回校验与仓库一致后才动旧入口；
 *   2. 旧入口整体移到 <备份目录>/<时间戳>/，不直接删除；旧入口若是链接，只摘除链接本身；
 *   3. 换上新内容后再读回校验，不一致则自动回滚到旧入口；
 *   4. 全程写日志（终端 + 日志文件），任一入口失败时退出码为 1。
 *
 * 只处理仓库 skills/ 下列出的 skill，不触碰入口目录里的其他 skill；某个工具没装（目录不存在）时自动跳过。
 * 另外会提示「重复」（工具还会从别的目录加载同名 skill）和「残留」（仓库已删除或改名的 skill 仍留在入口目录），
 * 只警告、不改动，也不影响退出码。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------------------
// 参数解析
// ---------------------------------------------------------------------------
const EXIT_OK = 0;
const EXIT_PROBLEM = 1; // 检查发现不一致 / 安装有入口失败
const EXIT_USAGE = 2; // 参数或环境错误

function usageError(message) {
  process.stderr.write(`[参数错误] ${message}\n运行 node scripts/sync.mjs --help 查看用法。\n`);
  process.exit(EXIT_USAGE);
}

function parseArgs(argv) {
  const options = { check: false, apply: false, pull: false, help: false, repo: null, logDir: null, backupDir: null };
  const takeValue = (i, name) => {
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) usageError(`${name} 需要一个目录参数。`);
    return value;
  };
  for (let i = 0; i < argv.length; i++) {
    switch (argv[i]) {
      case '--check': options.check = true; break;
      case '--apply': options.apply = true; break;
      case '--pull': options.pull = true; break;
      case '-h':
      case '--help': options.help = true; break;
      case '--repo': options.repo = takeValue(i, '--repo'); i++; break;
      case '--log-dir': options.logDir = takeValue(i, '--log-dir'); i++; break;
      case '--backup-dir': options.backupDir = takeValue(i, '--backup-dir'); i++; break;
      default: usageError(`未知参数：${argv[i]}`);
    }
  }
  if (options.check && options.apply) usageError('--check 与 --apply 不能同时使用。');
  if (options.pull && !options.apply) usageError('--pull 只能与 --apply 一起使用（检查模式不改动仓库）。');
  return options;
}

const options = parseArgs(process.argv.slice(2));

if (options.help) {
  process.stdout.write('用法：node scripts/sync.mjs [--check | --apply [--pull]] [--repo 目录] [--log-dir 目录] [--backup-dir 目录]\n详细说明见文件头部注释与 README.md。\n');
  process.exit(EXIT_OK);
}

// ---------------------------------------------------------------------------
// 基本路径与常量
// ---------------------------------------------------------------------------
const APPLY = options.apply;
const HOME = process.env.AI_CONFIG_HOME || os.homedir();
const REPO = path.resolve(options.repo ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const STAMP = formatStamp(new Date());
const LOG_DIR = path.resolve(options.logDir ?? path.join(HOME, '.ai-config-logs'));
const BACKUP_ROOT = path.join(path.resolve(options.backupDir ?? path.join(HOME, '.ai-config-backup')), STAMP);
const LOG_FILE = path.join(LOG_DIR, `${APPLY ? 'install' : 'check'}-${STAMP}.log`);
const STAGING_PREFIX = '.ai-config-new-';
const KEEP_LOGS = 30;

// 仅供自动化测试使用：在指定位置注入故障，用来验证回滚逻辑（正常使用永远不要设置）
const TEST_FAULT = process.env.AI_CONFIG_TEST_FAULT || '';

// 各工具的入口位置（相对用户主目录）。
//  - rule：全局规则文件的路径片段；其所在目录不存在时视为没装该工具并跳过。
//  - skills：skills 根目录；不存在时默认跳过，createSkills 为 true 时由安装流程创建。
//  - markers：共用根目录时，至少有一个工具专属目录才视为已安装。
//  - extraSkills：该工具还会加载、但本引擎不写入的 skills 根目录（相对用户主目录），仅用于检查重复与残留。
//    Codex 会同时加载 ~/.agents/skills 与 ~/.codex/skills，同名 skill 不合并，可能用到旧版。
// Trae 有国内版（.trae-cn）与国际版（.trae）两种目录，存在哪个就同步哪个；
// macOS 上的实际目录请以本机为准，不存在的目录会被自动跳过，不会报错。
const TOOLS = [
  { name: 'Claude', root: '.claude', rule: ['CLAUDE.md'], skills: ['skills'] },
  { name: 'Codex', root: '.codex', rule: ['AGENTS.md'], skills: ['skills'], extraSkills: [['.agents', 'skills']] },
  { name: 'Trae', root: '.trae-cn', rule: ['user_rules', 'collaboration.md'], skills: ['skills'] },
  { name: 'Trae', root: '.trae', rule: ['user_rules', 'collaboration.md'], skills: ['skills'] },
  {
    name: 'Antigravity', root: '.gemini', markers: ['antigravity', 'antigravity-cli'],
    rule: ['AGENTS.md'], skills: ['config', 'skills'], createSkills: true,
    extraSkills: [['.agents', 'skills'], ['.gemini', 'antigravity', 'skills'],
      ['.gemini', 'antigravity-cli', 'skills'], ['.gemini', 'skills']],
  },
];

function isInstalled(tool, root) {
  if (!tool.markers) return Boolean(lstatOrNull(root));
  return tool.markers.some((name) => lstatOrNull(path.join(root, name))?.isDirectory());
}

// ---------------------------------------------------------------------------
// 日志：同时输出到终端和日志文件
// ---------------------------------------------------------------------------
const USE_COLOR = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const COLORS = { INFO: '', OK: '\x1b[32m', WARN: '\x1b[33m', ERROR: '\x1b[31m', SKIP: '\x1b[90m' };
let logDirReady = false;

function formatStamp(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function formatTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function log(message, level = 'INFO') {
  const line = `${formatTime(new Date())} [${level.padEnd(5)}] ${message}`;
  try {
    if (!logDirReady) {
      fs.mkdirSync(LOG_DIR, { recursive: true });
      logDirReady = true;
    }
    fs.appendFileSync(LOG_FILE, `${line}\n`, 'utf8');
  } catch (error) {
    // 日志写不进去不应该阻止同步，但要让用户知道
    process.stderr.write(`[警告] 无法写入日志文件 ${LOG_FILE}：${error.message}\n`);
  }
  const color = USE_COLOR ? COLORS[level] ?? '' : '';
  process.stdout.write(color ? `${color}${line}\x1b[0m\n` : `${line}\n`);
}

// ---------------------------------------------------------------------------
// 文件系统辅助
// ---------------------------------------------------------------------------

/** lstat：不跟随链接；不存在返回 null（悬空链接也算存在）。 */
function lstatOrNull(target) {
  try {
    return fs.lstatSync(target);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex').toUpperCase();
}

/**
 * 目录指纹清单：每一项是「相对路径|类型|内容」，类型 F=文件（内容为 SHA256）、D=目录、L=符号链接（内容为链接目标）。
 * 排序后整体哈希；多一个/少一个文件、空目录差异、任何字节的改动都会让指纹变化。
 */
function treeSignature(root) {
  const lines = [];
  const walk = (absolute, relative) => {
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
      const childAbsolute = path.join(absolute, entry.name);
      const childRelative = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) {
        lines.push(`${childRelative}|L|${fs.readlinkSync(childAbsolute)}`);
      } else if (entry.isDirectory()) {
        lines.push(`${childRelative}|D|`);
        walk(childAbsolute, childRelative);
      } else if (entry.isFile()) {
        lines.push(`${childRelative}|F|${sha256(fs.readFileSync(childAbsolute))}`);
      } else {
        lines.push(`${childRelative}|?|`);
      }
    }
  };
  walk(root, '');
  return lines.sort();
}

/** 内容指纹：文件为 SHA256；目录为「N 项 / 整体 SHA256」。两边指纹相同即内容逐字节一致。 */
function contentId(target, isDir) {
  if (!isDir) return sha256(fs.readFileSync(target));
  const signature = treeSignature(target);
  return `${signature.length} 项 / ${sha256(signature.join('\n'))}`;
}

/** 移动文件或目录；跨磁盘（EXDEV）时退化为「复制后删除」。 */
function moveSync(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try {
    fs.renameSync(from, to);
  } catch (error) {
    if (error.code !== 'EXDEV') throw error;
    fs.cpSync(from, to, { recursive: true, preserveTimestamps: true });
    fs.rmSync(from, { recursive: true, force: true });
  }
}

/** 摘除链接本身（符号链接 / Windows 联接），不影响链接指向的真实内容。 */
function removeLink(target) {
  try {
    fs.unlinkSync(target);
  } catch (error) {
    // 个别平台上目录链接需要按目录方式摘除；rmdir 不递归，只会删链接本身
    fs.rmdirSync(target);
  }
}

function copyToStaging(source, staging, isDir) {
  if (isDir) fs.cpSync(source, staging, { recursive: true, errorOnExist: true, preserveTimestamps: true });
  else fs.copyFileSync(source, staging, fs.constants.COPYFILE_EXCL);
}

// ---------------------------------------------------------------------------
// 入口状态判定
//   UpToDate      普通文件/目录，且内容与仓库一致
//   Missing       不存在
//   Stale         普通文件/目录，但内容与仓库不一致
//   Link          是符号链接/联接/硬链接：内容可能一致，但不是独立副本，统一替换为真实副本
//   TypeMismatch  文件与目录类型不符
// ---------------------------------------------------------------------------
function getEntryState(spec) {
  const stat = lstatOrNull(spec.entry);
  if (!stat) return { state: 'Missing', detail: '入口不存在' };

  if (stat.isSymbolicLink()) {
    let linkTarget = '?';
    try { linkTarget = fs.readlinkSync(spec.entry); } catch { /* 悬空或不可读，保持 ? */ }
    return { state: 'Link', detail: `当前是符号链接/联接 -> ${linkTarget}` };
  }
  if (stat.isDirectory() !== spec.isDir) {
    return { state: 'TypeMismatch', detail: '入口的文件/目录类型与仓库不符' };
  }
  if (!spec.isDir && stat.nlink > 1) {
    return { state: 'Link', detail: `当前是硬链接（链接数 ${stat.nlink}）` };
  }

  const entryId = contentId(spec.entry, spec.isDir);
  if (entryId === spec.sourceId) return { state: 'UpToDate', detail: '内容与仓库一致' };
  return { state: 'Stale', detail: `内容与仓库不一致（入口 ${entryId}；仓库 ${spec.sourceId}）` };
}

// ---------------------------------------------------------------------------
// 安全替换单个入口，返回 true / false
// ---------------------------------------------------------------------------
function updateEntry(spec) {
  const parent = path.dirname(spec.entry);
  const staging = path.join(parent, `${STAGING_PREFIX}${STAMP}-${path.basename(spec.entry)}`);
  const context = { staging, backupPath: null, removedLink: null, replaced: false };

  try {
    // 1. 复制到临时位置并读回校验，通过后才动旧入口
    if (spec.isDir) fs.mkdirSync(parent, { recursive: true });
    copyToStaging(spec.source, staging, spec.isDir);
    if (contentId(staging, spec.isDir) !== spec.sourceId) throw new Error('临时副本与仓库内容不一致');
    log(`  临时副本已就绪并校验一致：${staging}`);

    // 2. 处理旧入口：链接只摘除链接本身；其余整体移到备份目录
    const oldStat = lstatOrNull(spec.entry);
    if (oldStat) {
      if (oldStat.isSymbolicLink()) {
        let isDirLink = spec.isDir;
        try { isDirLink = fs.statSync(spec.entry).isDirectory(); } catch { /* 悬空链接，沿用仓库类型 */ }
        context.removedLink = { target: fs.readlinkSync(spec.entry), isDir: isDirLink };
        log(`  旧入口是符号链接/联接，指向 ${context.removedLink.target}，仅摘除链接本身（不影响指向的内容）`);
        removeLink(spec.entry);
      } else {
        context.backupPath = path.join(BACKUP_ROOT, spec.backupKey, path.basename(spec.entry));
        moveSync(spec.entry, context.backupPath);
        log(`  旧入口已备份：${context.backupPath}`);
      }
    }
    if (TEST_FAULT === 'after-backup') throw new Error('测试注入故障：备份旧入口之后');

    // 3. 换上新内容（同目录内重命名，几乎瞬间完成）
    fs.renameSync(staging, spec.entry);
    context.replaced = true;
    if (TEST_FAULT === 'after-replace') throw new Error('测试注入故障：替换之后');

    // 4. 读回校验：入口必须是普通文件/目录且与仓库逐字节一致
    const after = getEntryState(spec);
    if (after.state !== 'UpToDate') throw new Error(`替换后读回校验未通过：${after.detail}`);
    log(`  读回校验一致：${spec.sourceId}`, 'OK');
    return true;
  } catch (error) {
    log(`  失败：${error.message}`, 'ERROR');
    rollback(spec, context);
    return false;
  }
}

/** 回滚：清理临时副本，尽量把入口恢复成替换前的样子。 */
function rollback(spec, context) {
  try {
    if (lstatOrNull(context.staging)) fs.rmSync(context.staging, { recursive: true, force: true });

    // 新内容已放到入口但后续失败：先撤掉它，再恢复旧入口
    if (context.replaced && lstatOrNull(spec.entry)) fs.rmSync(spec.entry, { recursive: true, force: true });

    if (context.backupPath && lstatOrNull(context.backupPath) && !lstatOrNull(spec.entry)) {
      moveSync(context.backupPath, spec.entry);
      log(`  已回滚：旧入口已从备份恢复到 ${spec.entry}`, 'WARN');
    } else if (context.removedLink && !lstatOrNull(spec.entry)) {
      fs.symlinkSync(context.removedLink.target, spec.entry, context.removedLink.isDir ? 'junction' : 'file');
      log(`  已回滚：旧链接已重建 ${spec.entry} -> ${context.removedLink.target}`, 'WARN');
    } else {
      log('  回滚：入口保持替换前的状态，无需恢复', 'WARN');
    }
  } catch (error) {
    log(`  回滚本身也失败，请手动检查入口与备份：${error.message}`, 'ERROR');
    if (context.backupPath) log(`  旧内容备份位于：${context.backupPath}`, 'ERROR');
  }
}

// ---------------------------------------------------------------------------
// Git 辅助
// ---------------------------------------------------------------------------
function git(...gitArgs) {
  const result = spawnSync('git', ['-C', REPO, ...gitArgs], { encoding: 'utf8' });
  return { ok: !result.error && result.status === 0, output: `${result.stdout ?? ''}${result.stderr ?? ''}`.trim(), error: result.error };
}

function pullLatest() {
  const result = git('pull', '--ff-only');
  const flat = result.output.replace(/\s+/g, ' ');
  if (result.ok) log(`已拉取最新仓库内容：${flat}`, 'OK');
  else log(`git pull 失败，本次将使用本地仓库内容继续安装（可能不是最新）：${result.error ? result.error.message : flat}`, 'WARN');
}

function logRepoVersion() {
  const head = git('rev-parse', '--short', 'HEAD');
  const status = git('status', '--porcelain');
  if (!head.ok || !status.ok) {
    log('未能读取仓库的 Git 版本信息（可能未安装 git 或目录不是仓库），不影响检查与安装', 'WARN');
    return;
  }
  const dirty = status.output ? status.output.split('\n').length : 0;
  log(`仓库版本：${head.output}，未提交改动文件数：${dirty}`);
  if (dirty > 0) log('仓库工作区有未提交改动，将以工作区当前内容为准', 'WARN');
}

// ---------------------------------------------------------------------------
// 组装入口清单
// ---------------------------------------------------------------------------
function listSkillNames(skillsSource) {
  return fs
    .readdirSync(skillsSource, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
}

/**
 * 仓库曾经有、现在已删除或改名的 skill 名称，从 Git 历史推断，不需要额外的状态文件。
 * 没有 Git、不是仓库或浅克隆缺少历史时得不到结果，只会少报残留，不影响同步。
 */
function listRemovedSkillNames(skillNames) {
  const result = git('-c', 'core.quotePath=false', 'log', '--no-renames', '--diff-filter=D', '--name-only', '--format=', '--', 'skills/*/SKILL.md');
  if (!result.ok) return [];
  const removed = result.output.split(/\r?\n/).map((line) => /^skills\/([^/]+)\/SKILL\.md$/.exec(line)?.[1]);
  return [...new Set(removed)].filter((name) => name && !skillNames.includes(name)).sort();
}

/** 同一 skill 路径可能被多个工具加载。按路径合并警告，不改动文件，返回独立路径数。 */
function warnStraySkills(skillNames) {
  const removedNames = listRemovedSkillNames(skillNames);
  const warnings = new Map();
  const collectIfExists = (tool, root, name, reason) => {
    const target = path.join(root, name);
    const existing = warnings.get(target);
    if (existing) {
      existing.tools.add(tool.name);
    } else if (lstatOrNull(target)) {
      warnings.set(target, { reason, tools: new Set([tool.name]) });
    }
  };

  for (const tool of TOOLS) {
    const toolRoot = path.join(HOME, tool.root);
    if (!isInstalled(tool, toolRoot)) continue;
    const extraRoots = (tool.extraSkills ?? []).map((segments) => path.join(HOME, ...segments));
    for (const root of extraRoots) {
      for (const name of skillNames) collectIfExists(tool, root, name, '重复（与同步入口同名，可能被误用）');
    }
    for (const root of [path.join(toolRoot, ...tool.skills), ...extraRoots]) {
      for (const name of removedNames) collectIfExists(tool, root, name, '残留（仓库中已删除或改名）');
    }
  }
  for (const [target, { reason, tools }] of warnings) {
    log(`${reason}  [${[...tools].join(' / ')}] skill ${target}`, 'WARN');
  }
  return warnings.size;
}

function buildSpecs(ruleSource, skillsSource, skillNames) {
  const specs = [];

  for (const tool of TOOLS) {
    const toolRoot = path.join(HOME, tool.root);
    const ruleEntry = path.join(toolRoot, ...tool.rule);
    const skillsRoot = path.join(toolRoot, ...tool.skills);
    const label = `${tool.name}（${tool.root}）`;
    // 备份子目录按「工具目录名」区分，避免国内版/国际版 Trae 的同名文件互相覆盖
    const backupKey = tool.root.replace(/^\./, '');

    if (!isInstalled(tool, toolRoot)) {
      // 国内/国际版 Trae 等候选目录不存在是常态，只记录不提示
      log(`跳过（未安装 ${label}）：${toolRoot}`, 'SKIP');
      continue;
    }
    if (lstatOrNull(path.dirname(ruleEntry))) {
      specs.push({ tool: tool.name, backupKey, kind: '规则', entry: ruleEntry, source: ruleSource, isDir: false });
    } else {
      log(`跳过规则入口（目录不存在）：${ruleEntry}`, 'SKIP');
    }
    if (tool.createSkills || lstatOrNull(skillsRoot)) {
      for (const name of skillNames) {
        specs.push({ tool: tool.name, backupKey, kind: 'skill', entry: path.join(skillsRoot, name), source: path.join(skillsSource, name), isDir: true });
      }
    } else {
      log(`跳过 skills 入口（目录不存在）：${skillsRoot}`, 'SKIP');
    }
  }
  return specs;
}

function pruneLogs() {
  try {
    const logs = fs.readdirSync(LOG_DIR)
      .filter((name) => name.endsWith('.log'))
      .map((name) => ({ name, time: fs.statSync(path.join(LOG_DIR, name)).mtimeMs }))
      .sort((a, b) => b.time - a.time);
    for (const old of logs.slice(KEEP_LOGS)) fs.rmSync(path.join(LOG_DIR, old.name), { force: true });
  } catch { /* 清理日志失败不影响主流程 */ }
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------
function main() {
  const ruleSource = path.join(REPO, 'rules', 'global.md');
  const skillsSource = path.join(REPO, 'skills');
  if (!fs.existsSync(ruleSource)) usageError(`找不到规则源文件：${ruleSource}`);
  if (!fs.existsSync(skillsSource)) usageError(`找不到 skills 目录：${skillsSource}`);

  const installerName = process.platform === 'win32' ? 'install.bat' : 'install.command';

  log(`开始：${APPLY ? '执行安装（--apply）' : '只读检查（--check）'}`);
  log(`仓库：${REPO}`);
  log(`环境：Node ${process.versions.node}，${process.platform}/${process.arch}，用户主目录 ${HOME}`);

  if (APPLY && options.pull) pullLatest();
  logRepoVersion();

  const skillNames = listSkillNames(skillsSource);
  const specs = buildSpecs(ruleSource, skillsSource, skillNames);
  const counts = { upToDate: 0, updated: 0, needUpdate: 0, failed: 0 };

  for (const spec of specs) {
    spec.sourceId = contentId(spec.source, spec.isDir);
    const label = `[${spec.tool}] ${spec.kind} ${spec.entry}`;
    const state = getEntryState(spec);

    if (state.state === 'UpToDate') {
      counts.upToDate++;
      log(`已同步  ${label}`, 'OK');
      continue;
    }

    log(`未同步  ${label}  —— ${state.detail}`, 'WARN');
    if (!APPLY) {
      counts.needUpdate++;
      continue;
    }

    log('  开始替换...');
    if (updateEntry(spec)) counts.updated++;
    else counts.failed++;
  }

  if (APPLY) {
    log(`汇总：共 ${specs.length} 个入口，原本已同步 ${counts.upToDate}，本次更新 ${counts.updated}，失败 ${counts.failed}`);
  } else {
    log(`汇总：共 ${specs.length} 个入口，已同步 ${counts.upToDate}，未同步 ${counts.needUpdate}`);
  }
  const strayCount = warnStraySkills(skillNames);
  if (strayCount > 0) log(`发现 ${strayCount} 处重复或残留的 skill（见上方）。脚本不会自动处理，请确认后手动移走。`, 'WARN');
  if (lstatOrNull(BACKUP_ROOT)) log(`旧入口备份目录：${BACKUP_ROOT}（确认无误后可自行删除）`);
  log(`日志文件：${LOG_FILE}`);
  pruneLogs();

  if (specs.length === 0) {
    log('结论：没有找到任何已安装的工具入口，未做任何事。', 'WARN');
    return EXIT_OK;
  }
  if (APPLY) {
    if (counts.failed > 0) {
      log('结论：有入口更新失败，请查看上方 ERROR 行，修复后重新运行。', 'ERROR');
      return EXIT_PROBLEM;
    }
    log('结论：全部入口已与仓库一致。已打开的工具会话需要新开才会读到新内容。', 'OK');
    return EXIT_OK;
  }
  if (counts.needUpdate > 0) {
    log(`结论：有入口未与仓库同步。双击 ${installerName} 即可更新。`, 'WARN');
    return EXIT_PROBLEM;
  }
  log('结论：全部入口已与仓库同步。', 'OK');
  return EXIT_OK;
}

try {
  process.exitCode = main();
} catch (error) {
  log(`未预期的错误：${error.stack ?? error.message}`, 'ERROR');
  process.exitCode = EXIT_PROBLEM;
}
