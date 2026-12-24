#!/usr/bin/env node
// 读取公共规范的主分支快照（origin/main），不读工作区，因此不受未提交修改和当前分支影响。
// origin/main 是上次 fetch 时的状态，不等于最新版本，也不是正式发布版。
// 用法：read-standard.mjs <规范> [编号或标题关键字...] [--part=N] [--list] [--fetch]
// 内容较长时分段输出，按结尾提示继续读，直到出现 [读取完毕]。
// 退出码：0 已输出；2 参数错误；3 未读取到（此时不得声称已遵守）
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parsePart, printPart } from './paginate.mjs';

const HOME = process.env.STANDARDS_HOME ?? 'E:/开发目录/公司项目/公共包项目';
const DOCS = {
  ui: ['runtime-kit', 'docs/ui-interaction/界面交互与表单规范.md'],
  structure: ['vue-devkit', 'docs/standards/Vue3项目目录结构与命名规范.md'],
  sfc: ['vue-devkit', 'docs/standards/Vue3单文件组件规范.md'],
};

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const [name, ...keys] = args.filter((a) => !a.startsWith('--'));
const part = parsePart(flags);
if (!Object.hasOwn(DOCS, name) || part === null || [...flags].some((f) => !['--fetch', '--list'].includes(f) && !f.startsWith('--part='))) { console.error(`可用规范：${Object.keys(DOCS).join('、')}；可用参数：--part=N、--list、--fetch`); process.exit(2); }
const [repo, file] = DOCS[name];
const dir = path.join(HOME, repo);
const git = (...a) => spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8', timeout: 15000, maxBuffer: 1 << 24 });

let text, source;
if (fs.existsSync(path.join(dir, '.git'))) {
  // 仅以本次同步成功或 FETCH_HEAD 与 main 的完整提交精确匹配作为时间依据。
  const fetchResult = flags.has('--fetch') ? git('fetch', '--quiet', 'origin', 'refs/heads/main:refs/remotes/origin/main') : null;
  const fetched = !fetchResult || fetchResult.status === 0;
  const rev = git('rev-parse', '--verify', 'refs/remotes/origin/main^{commit}').stdout?.trim();
  const shown = rev && git('show', rev + ':' + file);
  if (shown?.status === 0) {
    text = shown.stdout;
    const info = git('rev-parse', '--git-path', 'FETCH_HEAD');
    const head = path.resolve(dir, info.stdout.trim());
    let time = null;
    if (fetchResult && fetched) time = new Date();
    else if (info.status === 0 && fs.existsSync(head)) {
      const matched = fs.readFileSync(head, 'utf8').split('\n').some((line) =>
        line.startsWith(rev + '\t') && line.includes("branch 'main' of "));
      if (matched) time = fs.statSync(head).mtime;
    }
    const at = time ? time.toLocaleString('zh-CN') : '未知';
    const stale = !time || Date.now() - time.getTime() > 7 * 864e5;
    source = `${repo}@${rev.slice(0, 12)}（上次与远端同步：${at}${fetched ? '' : '；本次同步失败，可能不是最新'}${stale && !flags.has('--fetch') ? '；同步时间未知或超过 7 天，请加 --fetch 重试' : ''}；主分支快照，非正式发布版）`;
  }
}
if (!text) {
  const url = `https://raw.githubusercontent.com/linwm-dev/${repo}/main/${encodeURI(file)}`;
  // 用系统 curl 而不是 Node fetch：后者默认不走代理环境变量
  const res = spawnSync('curl', ['-fsSL', '--max-time', '15', url], { encoding: 'utf8', maxBuffer: 1 << 24 });
  if (res.status === 0 && /^# /m.test(res.stdout)) { text = res.stdout; source = `${url}（在线读取，未锁定提交）`; }
}
if (!text || !/^# /m.test(text)) { console.error(`[未读取] ${file}：本地仓库与网络均不可用`); process.exit(3); }

// 按标题切分，跳过代码围栏内的“标题”
const sections = []; let fence = false;
for (const line of text.split('\n')) {
  if (/^\s*```/.test(line)) fence = !fence;
  if (!fence && /^#{1,3} /.test(line)) sections.push({ title: line, body: [] });
  sections.at(-1)?.body.push(line);
}
const version = text.match(/版本：\s*(V[\d.]+)/)?.[1] ?? '未标注';
console.log(`[规范] ${path.basename(file, '.md')} ${version}\n[来源] ${source}`);
const outline = () => console.log(sections.map((s) => s.title).join('\n'));
if (flags.has('--list')) { outline(); process.exit(0); }
const picked = keys.length ? sections.filter((s) => keys.some((k) => s.title.includes(k))) : sections;
const missed = keys.filter((k) => !sections.some((s) => s.title.includes(k)));
const body = picked.map((s) => s.body.join('\n')).join('\n');
if (missed.length || !picked.length) { console.error(`[未读取] 没有匹配的章节：${missed.join('、')}`); outline(); process.exit(3); }
console.log(`[范围] ${keys.length ? picked.map((s) => s.title.replace(/^#+ /, '')).join('；') : '全文'}`);
// 续读命令不带 --fetch，保证各段来自同一份快照
process.exitCode = printPart(body, part, `node scripts/read-standard.mjs ${[name, ...keys.map((k) => (/\s/.test(k) ? `"${k}"` : k))].join(' ')}`);
