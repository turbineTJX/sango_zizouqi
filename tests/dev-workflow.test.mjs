import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const setup = ['scripts/setup-dev.mjs'];
const sync = ['scripts/sync-dev.mjs'];
const trees = ['scripts/dev-worktrees.mjs'];
const node = process.execPath;

function run(cwd, command, args, failure) {
  const env = {...process.env, GIT_CONFIG_GLOBAL: join(cwd, '.git/unused-test-config'),
    GIT_AUTHOR_NAME: 'Sango test', GIT_COMMITTER_NAME: 'Sango test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_EMAIL: 'test@example.invalid'};
  for (const key of ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE', 'GIT_COMMON_DIR']) delete env[key];
  const {status, stdout, stderr, error} = spawnSync(command, args, {cwd, encoding: 'utf8', env});
  if (error) throw error;
  if (failure) {
    assert.notEqual(status, 0);
    assert.match(stderr, failure);
  } else assert.equal(status, 0, stdout + stderr);
  return stdout.trim();
}
const git = (cwd, ...args) => run(cwd, 'git', args);
function write(dir, file, content) {
  const target = join(dir, file);
  mkdirSync(dirname(target), {recursive: true});
  writeFileSync(target, content);
}

function sample(t) {
  const base = mkdtempSync(join(tmpdir(), 'sango git '));
  t.after(() => rmSync(base, {recursive: true, force: true, maxRetries: 3}));
  const a = join(base, '开发 A'), b = join(base, '开发 B'), origin = join(base, 'remote.git');
  git(base, 'init', '--bare', '-b', 'main', origin);
  git(base, 'init', '-b', 'main', a);
  git(a, 'remote', 'add', 'origin', origin);
  for (const path of ['.gitignore', '.agents/skills', ...setup, ...sync, ...trees, 'scripts/git-upload-guard.mjs']) {
    cpSync(join(root, path), join(a, path), {recursive: true});
  }
  write(a, 'package.json', '{}');
  write(a, 'package-lock.json', '{"packages":{}}');
  return {a, b, origin, base};
}

function parallel(t) {
  const {a, origin} = sample(t);
  git(a, 'add', '.');
  git(a, 'commit', '-m', 'start');
  git(a, 'push', '-u', 'origin', 'main');
  const operate = (args, error) => run(a, node, [...trees, ...args], error);
  const tree = join(a, '.local/agent-worktree');
  operate(['open', 'review']);
  return {a, origin, tree, operate};
}

test('只开一个并行工作树，离线或未合入远端不能回收，交付后只移除本任务并保留产物', t => {
  const {a, tree, origin, operate} = parallel(t);
  operate(['open', 'another'], /已有并行任务/);
  assert.match(run(a, node, sync), /另有 1 个工作树/);
  write(a, '主目录草稿.txt', 'draft');
  write(tree, '新内容.txt', 'change');
  git(tree, 'add', '新内容.txt');
  git(tree, 'commit', '-m', 'review');
  const head = git(tree, 'rev-parse', 'HEAD');
  const close = ['close', 'review', head];
  assert.match(operate([]), /codex\/parallel\/review .*未合入/);
  operate(close, /尚未合入/);
  git(tree, 'push', 'origin', 'HEAD:main');
  git(a, 'remote', 'set-url', 'origin', join(a, 'missing-remote'));
  operate(close, /fetch/);
  git(a, 'remote', 'set-url', 'origin', origin);
  write(tree, 'outputs/报告.txt', 'evidence');
  write(tree, '.local/notes.txt', 'notes');
  assert.match(operate([]), /已合入 有忽略文件/);
  const result = operate(close);
  const archive = result.match(/本地产物保留在 ([^\r\n]+)/)[1];
  assert.equal(readFileSync(join(archive, 'outputs/报告.txt'), 'utf8'), 'evidence');
  assert.equal(readFileSync(join(archive, '.local/notes.txt'), 'utf8'), 'notes');
  assert.equal(readFileSync(join(a, '主目录草稿.txt'), 'utf8'), 'draft');
  assert.equal(git(a, 'branch', '--list', 'codex/*'), '');
  assert.equal(git(origin, 'rev-parse', 'main'), head);
  assert.ok(!existsSync(tree));
  operate(close, /不匹配/);
});

test('错误任务、过期提交、锁、未提交内容和未知忽略文件均阻止删除，分离工作树也能查到', t => {
  const {a, tree, operate} = parallel(t);
  const head = git(tree, 'rev-parse', 'HEAD');
  const close = ['close', 'review', head];
  operate(['close', 'other', head], /不匹配/);
  operate(['close', 'review', head.slice(0, 8)], /不匹配/);
  git(a, 'worktree', 'lock', tree);
  operate(close, /不匹配/);
  git(a, 'worktree', 'unlock', tree);
  write(tree, '.env', 'keep');
  operate(close, /妥善保留/);
  write(tree, '草稿.txt', 'draft');
  operate(close, /未提交/);
  git(tree, 'add', '草稿.txt');
  operate(close, /未提交/);
  git(tree, 'switch', '--detach');
  operate(close, /不匹配/);
  assert.match(operate([]), /分离 HEAD .*有未提交文件/);
  assert.equal(readFileSync(join(tree, '.env'), 'utf8'), 'keep');
  assert.equal(readFileSync(join(tree, '草稿.txt'), 'utf8'), 'draft');
});

test('受管目录内有其他工作树或 Git 隐藏改动时保留现场', t => {
  const {a, tree, operate} = parallel(t);
  const close = ['close', 'review', git(tree, 'rev-parse', 'HEAD')];
  git(tree, 'update-index', '--assume-unchanged', 'package.json');
  write(tree, 'package.json', '{"draft":true}');
  operate(close, /隐藏的索引改动/);
  const nested = join(tree, '.local/another');
  git(a, 'worktree', 'add', '--detach', nested, 'HEAD');
  operate(close, /不匹配/);
  assert.ok(existsSync(join(nested, '.git')));
  assert.equal(readFileSync(join(tree, 'package.json'), 'utf8'), '{"draft":true}');
});

test('lint 按运行环境检查源码，跳过第三方库、离线清单和本地输出', t => {
  const dir = mkdtempSync(join(tmpdir(), 'sango lint '));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  cpSync(join(root, '.oxlintrc.json'), join(dir, '.oxlintrc.json'));
  const lint = [join(root, 'node_modules/oxlint/bin/oxlint'), '--format', 'json'];
  write(dir, 'app.js', 'document.querySelector("main");');
  write(dir, 'sw.js', 'importScripts("source-offline-files.js");');
  write(dir, 'packaging/preload.cjs', 'require("electron");');
  write(dir, 'scripts/verify-example.mjs', 'console.log(process.argv, document.title);');
  for (const file of ['vendor/lib.js', 'source-offline-files.js', 'work/probe.mjs', 'dist/app.js', '.local/tmp.js']) {
    write(dir, file, 'invalid syntax!');
  }
  run(dir, node, lint);

  write(dir, 'app.js', 'process.exit();');
  write(dir, 'campaign-worker.mjs', 'document.title = "test";');
  write(dir, 'scripts/tool.mjs', 'require("node:fs");');
  write(dir, 'tests/sample.test.mjs', 'missingHelper();');
  write(dir, 'data/design/sample.mjs', 'export const unit = {hp: 1, hp: 2};');
  const {status, stdout, stderr} = spawnSync(node, lint, {cwd: dir, encoding: 'utf8'});
  assert.equal(status, 1, stderr);
  const errors = JSON.parse(stdout).diagnostics;
  assert.deepEqual(Object.fromEntries(errors.map(d => [d.filename.replaceAll('\\', '/'), d.code])), {
    'app.js': 'eslint(no-undef)',
    'campaign-worker.mjs': 'eslint(no-undef)',
    'scripts/tool.mjs': 'eslint(no-restricted-globals)',
    'tests/sample.test.mjs': 'eslint(no-undef)',
    'data/design/sample.mjs': 'eslint(no-dupe-keys)'
  });
});

test('初始化可重复，检查只读，保留个人钩子且不会只安装一半', t => {
  const {a} = sample(t);
  const before = git(a, 'status', '--porcelain');
  run(a, node, [...setup, '--check'], /pre-commit/);
  assert.ok(!existsSync(join(a, '.git/hooks/pre-commit')));
  write(a, '.git/hooks/pre-push', 'custom');
  run(a, node, setup, /自定义 pre-push/);
  assert.equal(readFileSync(join(a, '.git/hooks/pre-push'), 'utf8'), 'custom');
  assert.ok(!existsSync(join(a, '.git/hooks/pre-commit')));
  git(a, 'config', '--local', 'core.hooksPath', '.team-hooks');
  run(a, node, setup, /自定义 Git hooks/);
  assert.ok(!existsSync(join(a, '.team-hooks')));
  git(a, 'config', '--local', '--unset', 'core.hooksPath');
  write(a, '.git/hooks/pre-push', '#!/bin/sh\nexec node "$(git rev-parse --git-path hooks/code-only-guard.cjs)" pre-push "$@"\n');
  run(a, node, setup);
  run(a, node, setup);
  run(a, node, [...setup, '--check']);
  assert.equal(git(a, 'status', '--porcelain'), before);
  write(a, 'package.json', '{"devDependencies":{"missing":"1.0.0"}}');
  run(a, node, [...setup, '--check'], /missing/);
  assert.ok(!existsSync(join(a, 'node_modules')));
});

test('提交允许正式素材和实拍，拦截强制暂存的本机配置、临时目录和散图', t => {
  const {a} = sample(t);
  run(a, node, setup);
  write(a, '.git/info/exclude', '*.png\n*.glb\n*.webp\n');
  for (const path of ['.env.example', 'assets/武将/甲.png', 'art/playtest/模型.glb',
    'docs/images/player-actions/start.webp', 'ui-materials/cloud-jade-frame.png']) write(a, path, 'sample');
  git(a, 'add', '.');
  git(a, 'commit', '-m', 'public');
  assert.match(git(a, 'ls-files'), /playtest/);
  assert.match(git(a, 'ls-files', '--', 'assets'), /\.png/);
  assert.match(git(a, 'ls-files', '--', 'docs'), /\.webp/);
  for (const path of ['.env', '.env.local', '.codex/auth.json', '.local/交接.md', 'outputs/实验.txt',
    'work/报告.json', 'dist/game.js', 'node_modules/package/index.js', '临时 图.png']) {
    write(a, path, 'sample');
    git(a, 'add', '-f', '--', path);
    run(a, 'git', ['commit', '-m', 'reject'], /AGENTS\.md/);
    git(a, 'restore', '--staged', '--', path);
  }
});

test('推送逐提交复核，曾经加入又删除的实验输出也不能进入远端', t => {
  const {a, origin} = sample(t);
  write(a, 'outputs/实验.txt', 'sample');
  git(a, 'add', '.');
  git(a, 'add', '-f', 'outputs/实验.txt');
  git(a, 'commit', '-m', 'before setup');
  git(a, 'rm', 'outputs/实验.txt');
  git(a, 'commit', '-m', 'remove old export');
  run(a, node, setup);
  run(a, 'git', ['push', 'origin', 'main'], /AGENTS\.md/);
  assert.equal(git(origin, 'branch', '--list'), '');
});

test('两处检出只快进干净的 main，保留未提交文件、其他分支及分叉提交', t => {
  const {a, b, origin, base} = sample(t);
  run(a, node, setup);
  git(a, 'add', '.');
  git(a, 'commit', '-m', 'start');
  git(a, 'push', '-u', 'origin', 'main');
  git(base, 'clone', origin, b);
  run(b, node, setup);
  const initial = git(b, 'rev-parse', 'HEAD');
  write(a, '共享.md', 'first');
  git(a, 'add', '.');
  git(a, 'commit', '-m', 'handoff');
  git(a, 'push', 'origin', 'main');
  write(b, '草稿.md', 'local');
  run(b, node, sync, /未提交/);
  assert.equal(git(b, 'rev-parse', 'HEAD'), initial);
  assert.equal(readFileSync(join(b, '草稿.md'), 'utf8'), 'local');
  git(b, 'switch', '-c', 'feature');
  git(b, 'add', '.');
  git(b, 'commit', '-m', 'draft');
  run(b, node, sync, /不在 main/);
  assert.equal(git(b, 'branch', '--show-current'), 'feature');
  git(b, 'switch', 'main');
  run(b, node, sync);
  assert.equal(git(b, 'rev-parse', 'HEAD'), git(a, 'rev-parse', 'HEAD'));
  for (const dir of [a, b]) {
    write(dir, '共享.md', dir === a ? 'from A' : 'from B');
    git(dir, 'commit', '-am', 'next');
  }
  git(a, 'push', 'origin', 'main');
  const local = git(b, 'rev-parse', 'HEAD');
  run(b, node, sync, /未推送/);
  assert.equal(git(b, 'rev-parse', 'HEAD'), local);
  assert.equal(readFileSync(join(b, '共享.md'), 'utf8'), 'from B');
});
