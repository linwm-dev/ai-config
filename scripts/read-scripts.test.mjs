// 规范读取脚本的测试：分段不丢内容、不超限，且能明确区分“未读完”和“读取完毕”。
// 用法：node --test scripts/read-scripts.test.mjs（不联网，不读本机的公共包仓库）
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { MAX_BYTES, paginate, parsePart } from '../skills/vue3-sfc-standard/scripts/paginate.mjs';

const SKILLS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills');
const SFC = path.join(SKILLS, 'vue3-sfc-standard');
const UI = path.join(SKILLS, 'frontend-structure-and-ui-standards');
const TOOL_LIMIT = 30000; // 实测工具开始截断的大致字节数
const run = (script, args, env = {}) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
const reference = (...args) => run(path.join(SFC, 'scripts', 'read-reference.mjs'), args);
// 取出一段输出里的正文
const bodyOf = (output) => output.replace(/^[\s\S]*?\[分段\][^\n]*\n\n/, '').replace(/\n\n\[(未读完|读取完毕)\][^\n]*\n$/, '');

test('两个 skill 的分段模块内容一致', () => {
  assert.equal(fs.readFileSync(path.join(UI, 'scripts', 'paginate.mjs'), 'utf8'), fs.readFileSync(path.join(SFC, 'scripts', 'paginate.mjs'), 'utf8'));
});

test('按字节分段：中文不超限，拼接后与原文一致', () => {
  const text = Array.from({ length: 40 }, (_, i) => `## 第 ${i} 节\n${'规'.repeat(300)}\n\n说明`).join('\n');
  const parts = paginate(text);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((part) => Buffer.byteLength(part) <= MAX_BYTES));
  assert.ok(parts.every((part) => part.startsWith('## ')));
  assert.equal(parts.join('\n'), text);
});

test('单节超限时按行分段，代码围栏内的 # 不当作标题', () => {
  const text = ['## 长章节', '```bash', ...Array.from({ length: 200 }, () => `# ${'注'.repeat(60)}`), '```'].join('\n');
  const parts = paginate(text);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((part) => Buffer.byteLength(part) <= MAX_BYTES));
  assert.equal(parts.join('\n'), text);
});

test('--part 只接受正整数', () => {
  assert.equal(parsePart(new Set()), 1);
  assert.equal(parsePart(new Set(['--part=3'])), 3);
  for (const value of ['0', '-1', '1.5', 'x', '']) assert.equal(parsePart(new Set([`--part=${value}`])), null);
});

test('Vue 规范每一章逐段读取后与原文一致，且每次输出低于工具上限', () => {
  const dir = path.join(SFC, 'references');
  for (const name of fs.readdirSync(dir)) {
    const bodies = [];
    for (let part = 1; ; part += 1) {
      const { status, stdout } = reference(name.slice(0, 2), `--part=${part}`);
      assert.equal(status, 0);
      assert.ok(Buffer.byteLength(stdout) < TOOL_LIMIT, name);
      bodies.push(bodyOf(stdout));
      if (stdout.includes('\n[读取完毕]')) break;
      assert.match(stdout, new RegExp(`\\n\\[未读完\\].*--part=${part + 1}\\n$`));
    }
    assert.equal(bodies.join('\n'), fs.readFileSync(path.join(dir, name), 'utf8').trimEnd(), name);
  }
});

test('Vue 规范可按规则编号读取，编号不存在或参数错误时不输出正文', () => {
  const picked = reference('R-WATCH-004');
  assert.match(picked.stdout, /\[范围\] R-WATCH-004/);
  assert.doesNotMatch(picked.stdout, /## R-WATCH-005/);
  for (const [args, status] of [[['99'], 3], [['R-NONE-001'], 3], [['04', '--part=9'], 3], [[], 2], [['04', '--part=x'], 2], [['04', '--all'], 2]]) {
    const result = reference(...args);
    assert.equal(result.status, status, args.join(' '));
    assert.doesNotMatch(result.stdout, /读取完毕/);
  }
});

test('SKILL.md 索引中的每条规则都能按编号读到', () => {
  const ids = [...fs.readFileSync(path.join(SFC, 'SKILL.md'), 'utf8').matchAll(/\*\*(R-[A-Z]+-\d{3}) ·/g)].map((match) => match[1]);
  const listed = reference('--list').stdout;
  assert.ok(ids.length > 0);
  assert.deepEqual(ids.filter((id) => !listed.includes(`## ${id} `)), []);
});

test('目录规范从提交快照分段读取，不受未提交修改影响', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'read-standard-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const repo = path.join(home, 'vue-devkit');
  const file = path.join(repo, 'docs/standards/Vue3项目目录结构与命名规范.md');
  const text = `# 测试规范\n版本：V1.0.0\n${Array.from({ length: 30 }, (_, i) => `### D-TEST-${String(i).padStart(3, '0')} 标题\n${'规'.repeat(400)}`).join('\n')}`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  const git = (...args) => assert.equal(spawnSync('git', ['-C', repo, '-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'core.autocrlf=false', ...args]).status, 0);
  git('init', '--quiet');
  git('add', '.');
  git('commit', '--quiet', '-m', 'test');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  fs.writeFileSync(file, '# 未提交的内容');
  const read = (...args) => run(path.join(UI, 'scripts', 'read-standard.mjs'), ['structure', ...args], { STANDARDS_HOME: home });

  const bodies = [];
  for (let part = 1; ; part += 1) {
    const { status, stdout } = read(`--part=${part}`);
    assert.equal(status, 0);
    assert.ok(Buffer.byteLength(stdout) < TOOL_LIMIT);
    bodies.push(bodyOf(stdout));
    if (stdout.includes('\n[读取完毕]')) break;
    assert.match(stdout, new RegExp(`--part=${part + 1}\\n$`));
  }
  assert.ok(bodies.length > 1);
  assert.equal(bodies.join('\n'), text);
  assert.match(read('D-TEST-001').stdout, /\[读取完毕\] 第 1\/1 段/);
  assert.match(read('D-TEST-001', 'D-TEST-002', '--part=1').stdout, /\[范围\] D-TEST-001 标题；D-TEST-002 标题/);
  assert.equal(read('D-NONE').status, 3);
  assert.equal(read('--part=0').status, 2);
});
