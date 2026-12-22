/**
 * sync.mjs 的自动化测试（Node 内置测试运行器，无需安装依赖）。
 *
 * 运行：node --test scripts/
 * 所有测试都在临时目录里用「假的用户主目录 + 假的仓库」进行（通过 AI_CONFIG_HOME 与 --repo 指定），
 * 不会读写你真实的 ~/.claude、~/.codex、~/.trae-cn。Windows 与 macOS 上都可以运行，可用来验证新设备上的环境。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ENGINE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sync.mjs');
const SKILLS = ['alpha', 'beta'];

function write(root, relative, content) {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf8');
}

/** 创建一套隔离环境：假仓库（1 份规则 + 2 个 skill）和装了三个工具的假主目录。 */
function makeFixture() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-config-test-'));
  const home = path.join(base, 'home');
  const repo = path.join(base, 'repo');

  write(repo, 'rules/global.md', '规则 v1\n');
  write(repo, 'skills/alpha/SKILL.md', 'alpha v1\n');
  write(repo, 'skills/alpha/sub/x.txt', 'x\n');
  write(repo, 'skills/beta/SKILL.md', 'beta v1\n');
  for (const dir of ['.claude/skills', '.codex/skills', '.trae-cn/user_rules', '.trae-cn/skills']) {
    fs.mkdirSync(path.join(home, dir), { recursive: true });
  }

  const fixture = {
    base,
    home,
    repo,
    logs: path.join(base, 'logs'),
    backups: path.join(base, 'backups'),
    ruleEntries: [
      path.join(home, '.claude/CLAUDE.md'),
      path.join(home, '.codex/AGENTS.md'),
      path.join(home, '.trae-cn/user_rules/collaboration.md'),
    ],
    skillEntries: ['.claude/skills', '.codex/skills', '.trae-cn/skills'].flatMap((root) =>
      SKILLS.map((name) => path.join(home, root, name)),
    ),
    cleanup: () => fs.rmSync(base, { recursive: true, force: true }),
    run(args = [], env = {}) {
      const result = spawnSync(
        process.execPath,
        [ENGINE, ...args, '--repo', repo, '--log-dir', fixture.logs, '--backup-dir', fixture.backups],
        { encoding: 'utf8', env: { ...process.env, AI_CONFIG_HOME: home, NO_COLOR: '1', ...env } },
      );
      return { status: result.status, out: `${result.stdout}${result.stderr}` };
    },
  };
  return fixture;
}

/** 每个测试用独立环境，结束后清理。 */
function scenario(name, body) {
  test(name, async (t) => {
    const fixture = makeFixture();
    try {
      await body(fixture, t);
    } finally {
      fixture.cleanup();
    }
  });
}

const allEntries = (f) => [...f.ruleEntries, ...f.skillEntries];
const snapshot = (entries) =>
  Object.fromEntries(entries.map((entry) => {
    const stat = fs.statSync(entry);
    return [entry, `${stat.ino}:${stat.mtimeMs}`];
  }));
const leftovers = (f) => allEntries(f).map((e) => path.dirname(e))
  .flatMap((dir) => fs.readdirSync(dir).filter((name) => name.startsWith('.ai-config-new-')));
const readBackups = (f) => {
  const files = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.push({ file: full, content: fs.readFileSync(full, 'utf8') });
    }
  };
  walk(f.backups);
  return files;
};

// ---------------------------------------------------------------------------

scenario('空环境：检查报告全部未同步（退出码 1），且不创建任何入口', (f) => {
  const result = f.run(['--check']);
  assert.equal(result.status, 1);
  assert.match(result.out, /共 9 个入口，已同步 0，未同步 9/);
  assert.ok(allEntries(f).every((entry) => !fs.existsSync(entry)));
});

scenario('不带参数等同检查，且只读', (f) => {
  const result = f.run([]);
  assert.equal(result.status, 1);
  assert.ok(allEntries(f).every((entry) => !fs.existsSync(entry)));
});

scenario('安装后全部入口是与仓库一致的真实副本，随后检查通过', (f) => {
  assert.equal(f.run(['--apply']).status, 0);
  for (const entry of f.ruleEntries) {
    assert.equal(fs.lstatSync(entry).isSymbolicLink(), false);
    assert.equal(fs.readFileSync(entry, 'utf8'), '规则 v1\n');
  }
  for (const entry of f.skillEntries) {
    assert.equal(fs.lstatSync(entry).isSymbolicLink(), false);
    assert.equal(fs.readFileSync(path.join(entry, 'SKILL.md'), 'utf8').endsWith('v1\n'), true);
  }
  assert.equal(fs.readFileSync(path.join(f.skillEntries[0], 'sub/x.txt'), 'utf8'), 'x\n');
  const check = f.run(['--check']);
  assert.equal(check.status, 0);
  assert.match(check.out, /全部入口已与仓库同步/);
  assert.deepEqual(leftovers(f), []);
});

scenario('再次安装：已同步的入口一个都不会被触碰', (f) => {
  f.run(['--apply']);
  const before = snapshot(allEntries(f));
  const second = f.run(['--apply']);
  assert.equal(second.status, 0);
  assert.match(second.out, /原本已同步 9，本次更新 0，失败 0/);
  assert.deepEqual(snapshot(allEntries(f)), before);
});

scenario('仓库规则变化：只替换 3 个规则入口，skill 入口不动，旧内容被备份', (f) => {
  f.run(['--apply']);
  const skillsBefore = snapshot(f.skillEntries);
  write(f.repo, 'rules/global.md', '规则 v2\n');

  const check = f.run(['--check']);
  assert.equal(check.status, 1);
  assert.match(check.out, /已同步 6，未同步 3/);

  const apply = f.run(['--apply']);
  assert.equal(apply.status, 0);
  assert.match(apply.out, /原本已同步 6，本次更新 3，失败 0/);
  for (const entry of f.ruleEntries) assert.equal(fs.readFileSync(entry, 'utf8'), '规则 v2\n');
  assert.deepEqual(snapshot(f.skillEntries), skillsBefore);
  assert.equal(readBackups(f).filter((b) => b.content === '规则 v1\n').length, 3);
});

scenario('入口目录里多出一个文件：被判为未同步并恢复，多余文件进入备份', (f) => {
  f.run(['--apply']);
  const target = f.skillEntries[0];
  write(target, 'junk.txt', '多余文件\n');

  const check = f.run(['--check']);
  assert.equal(check.status, 1);
  assert.match(check.out, /未同步 1/);

  assert.equal(f.run(['--apply']).status, 0);
  assert.equal(fs.existsSync(path.join(target, 'junk.txt')), false);
  assert.ok(readBackups(f).some((b) => b.content === '多余文件\n'));
});

scenario('入口目录里少了一个文件：被判为未同步并补齐', (f) => {
  f.run(['--apply']);
  const target = path.join(f.skillEntries[0], 'sub/x.txt'); // 只有 alpha 带 sub/x.txt
  fs.rmSync(target);
  assert.equal(f.run(['--check']).status, 1);
  assert.equal(f.run(['--apply']).status, 0);
  assert.equal(fs.readFileSync(target, 'utf8'), 'x\n');
});

scenario('入口被改过一个字节：被判为未同步并恢复', (f) => {
  f.run(['--apply']);
  fs.writeFileSync(f.ruleEntries[1], '规则 v1!\n', 'utf8');
  const check = f.run(['--check']);
  assert.equal(check.status, 1);
  assert.match(check.out, /\[Codex\] 规则/);
  assert.equal(f.run(['--apply']).status, 0);
  assert.equal(fs.readFileSync(f.ruleEntries[1], 'utf8'), '规则 v1\n');
});

scenario('目录联接/符号链接入口：替换为真实副本，且不伤及链接指向的仓库内容', (f) => {
  const entry = f.skillEntries[3]; // .codex/skills/beta
  fs.symlinkSync(path.join(f.repo, 'skills/beta'), entry, 'junction');
  assert.equal(fs.lstatSync(entry).isSymbolicLink(), true);

  const check = f.run(['--check']);
  assert.match(check.out, /未同步  \[Codex\] skill .*beta.*符号链接\/联接/);

  assert.equal(f.run(['--apply']).status, 0);
  assert.equal(fs.lstatSync(entry).isSymbolicLink(), false);
  assert.equal(fs.readFileSync(path.join(entry, 'SKILL.md'), 'utf8'), 'beta v1\n');
  assert.equal(fs.readFileSync(path.join(f.repo, 'skills/beta/SKILL.md'), 'utf8'), 'beta v1\n');
});

scenario('文件符号链接入口：替换为真实副本，仓库原文件保持不变', (f, t) => {
  const entry = f.ruleEntries[0];
  try {
    fs.symlinkSync(path.join(f.repo, 'rules/global.md'), entry, 'file');
  } catch (error) {
    t.skip(`当前环境不允许创建文件符号链接（${error.code}），跳过`);
    return;
  }
  assert.equal(f.run(['--apply']).status, 0);
  assert.equal(fs.lstatSync(entry).isSymbolicLink(), false);
  assert.equal(fs.readFileSync(path.join(f.repo, 'rules/global.md'), 'utf8'), '规则 v1\n');
});

scenario('硬链接入口：即使内容一致也要换成独立副本，另一个硬链接名不受影响', (f) => {
  const other = path.join(f.base, 'other.md');
  write(f.base, 'other.md', '规则 v1\n');
  fs.linkSync(other, f.ruleEntries[0]);
  assert.equal(fs.statSync(f.ruleEntries[0]).nlink, 2);

  const check = f.run(['--check']);
  assert.match(check.out, /未同步  \[Claude\] 规则 .*硬链接/);

  assert.equal(f.run(['--apply']).status, 0);
  assert.equal(fs.statSync(f.ruleEntries[0]).nlink, 1);
  assert.equal(fs.readFileSync(other, 'utf8'), '规则 v1\n');
});

scenario('故障注入（替换之后）：自动回滚，入口保持旧内容，无临时文件残留', (f) => {
  f.run(['--apply']);
  write(f.repo, 'rules/global.md', '规则 v2\n');
  const result = f.run(['--apply'], { AI_CONFIG_TEST_FAULT: 'after-replace' });
  assert.equal(result.status, 1);
  assert.match(result.out, /失败：测试注入故障/);
  assert.match(result.out, /已回滚：旧入口已从备份恢复/);
  for (const entry of f.ruleEntries) assert.equal(fs.readFileSync(entry, 'utf8'), '规则 v1\n');
  assert.deepEqual(leftovers(f), []);
});

scenario('故障注入（备份之后）：自动回滚，入口保持旧内容，无临时文件残留', (f) => {
  f.run(['--apply']);
  write(f.repo, 'skills/alpha/SKILL.md', 'alpha v2\n');
  const result = f.run(['--apply'], { AI_CONFIG_TEST_FAULT: 'after-backup' });
  assert.equal(result.status, 1);
  assert.match(result.out, /失败：测试注入故障/);
  for (const entry of f.skillEntries.filter((e) => e.endsWith('alpha'))) {
    assert.equal(fs.readFileSync(path.join(entry, 'SKILL.md'), 'utf8'), 'alpha v1\n');
  }
  assert.deepEqual(leftovers(f), []);
});

scenario('回滚后重新运行（无故障）可以恢复正常', (f) => {
  f.run(['--apply']);
  write(f.repo, 'rules/global.md', '规则 v2\n');
  f.run(['--apply'], { AI_CONFIG_TEST_FAULT: 'after-replace' });
  assert.equal(f.run(['--apply']).status, 0);
  for (const entry of f.ruleEntries) assert.equal(fs.readFileSync(entry, 'utf8'), '规则 v2\n');
});

scenario('故障注入回滚：旧入口是链接时会重建链接', (f) => {
  const entry = f.skillEntries[3];
  const target = path.join(f.repo, 'skills/beta');
  fs.symlinkSync(target, entry, 'junction');
  const result = f.run(['--apply'], { AI_CONFIG_TEST_FAULT: 'after-replace' });
  assert.equal(result.status, 1);
  assert.match(result.out, /已回滚：旧链接已重建/);
  assert.equal(fs.lstatSync(entry).isSymbolicLink(), true);
});

scenario('没装的工具会被跳过，不报错', (f) => {
  fs.rmSync(path.join(f.home, '.trae-cn'), { recursive: true });
  const result = f.run(['--apply']);
  assert.equal(result.status, 0);
  assert.match(result.out, /跳过（未安装 Trae（\.trae-cn））/);
  assert.match(result.out, /共 6 个入口/);
  assert.ok(!fs.existsSync(path.join(f.home, '.trae-cn')));
});

scenario('一个工具都没装：不报错、不创建目录', (f) => {
  fs.rmSync(f.home, { recursive: true });
  fs.mkdirSync(f.home);
  const result = f.run(['--apply']);
  assert.equal(result.status, 0);
  assert.match(result.out, /没有找到任何已安装的工具入口/);
  assert.deepEqual(fs.readdirSync(f.home), []);
});

scenario('不属于本仓库的其他 skill 不被触碰', (f) => {
  write(f.home, '.codex/skills/.system/keep.txt', '系统自带\n');
  write(f.home, '.codex/skills/playwright/SKILL.md', '别人的 skill\n');
  assert.equal(f.run(['--apply']).status, 0);
  assert.equal(fs.readFileSync(path.join(f.home, '.codex/skills/.system/keep.txt'), 'utf8'), '系统自带\n');
  assert.equal(fs.readFileSync(path.join(f.home, '.codex/skills/playwright/SKILL.md'), 'utf8'), '别人的 skill\n');
});

scenario('重复的 skill（~/.agents/skills 同名）：只警告，不改动，不影响退出码', (f) => {
  write(f.home, '.agents/skills/alpha/SKILL.md', 'alpha 旧版\n');
  write(f.home, '.agents/skills/other/SKILL.md', '别人的 skill\n');
  const apply = f.run(['--apply']);
  assert.equal(apply.status, 0);
  assert.match(apply.out, /重复（.*\[Codex\] skill .*alpha/);
  const check = f.run(['--check']);
  assert.equal(check.status, 0);
  assert.match(check.out, /发现 1 处重复或残留的 skill/);
  assert.equal(fs.readFileSync(path.join(f.home, '.agents/skills/alpha/SKILL.md'), 'utf8'), 'alpha 旧版\n');
});

scenario('重复检查：没装 Codex 时不检查 ~/.agents/skills', (f) => {
  fs.rmSync(path.join(f.home, '.codex'), { recursive: true });
  write(f.home, '.agents/skills/alpha/SKILL.md', 'alpha 旧版\n');
  assert.doesNotMatch(f.run(['--check']).out, /重复或残留/);
});

scenario('残留的 skill（仓库已删除或改名）：只警告，不改动；重新加回后不再警告', (f) => {
  const git = (...args) => {
    const result = spawnSync('git', ['-C', f.repo, '-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  };
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'v1');
  f.run(['--apply']);
  assert.doesNotMatch(f.run(['--check']).out, /重复或残留/);

  fs.renameSync(path.join(f.repo, 'skills/beta'), path.join(f.repo, 'skills/gamma'));
  git('add', '-A');
  git('commit', '-q', '-m', '改名');
  const apply = f.run(['--apply']);
  assert.equal(apply.status, 0);
  assert.match(apply.out, /残留（.*\[Claude\] skill .*beta/);
  assert.match(apply.out, /发现 3 处重复或残留的 skill/);
  assert.ok(f.skillEntries.filter((entry) => entry.endsWith('beta')).every((entry) => fs.existsSync(entry)));

  write(f.repo, 'skills/beta/SKILL.md', 'beta v2\n');
  assert.equal(f.run(['--apply']).status, 0);
  assert.doesNotMatch(f.run(['--check']).out, /重复或残留/);
});

scenario('--pull：目录不是 git 仓库时只警告，继续安装', (f) => {
  const result = f.run(['--apply', '--pull']);
  assert.equal(result.status, 0);
  assert.match(result.out, /git pull 失败，本次将使用本地仓库内容继续安装/);
  assert.equal(fs.readFileSync(f.ruleEntries[0], 'utf8'), '规则 v1\n');
});

scenario('日志文件被写入，并包含汇总与结论', (f) => {
  f.run(['--apply']);
  const logs = fs.readdirSync(f.logs);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /^install-\d{8}-\d{6}\.log$/);
  const content = fs.readFileSync(path.join(f.logs, logs[0]), 'utf8');
  assert.match(content, /汇总：共 9 个入口/);
  assert.match(content, /结论：全部入口已与仓库一致/);
});

scenario('参数错误返回退出码 2', (f) => {
  assert.equal(f.run(['--check', '--apply']).status, 2);
  assert.equal(f.run(['--pull']).status, 2);
  assert.equal(f.run(['--unknown']).status, 2);
});

scenario('仓库缺少规则文件时给出明确错误（退出码 2）', (f) => {
  fs.rmSync(path.join(f.repo, 'rules'), { recursive: true });
  const result = f.run(['--check']);
  assert.equal(result.status, 2);
  assert.match(result.out, /找不到规则源文件/);
});
