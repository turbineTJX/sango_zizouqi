// One optional checkout for work that really conflicts with main. Audits never
// change Git state. Closing requires the task, its exact tip and a fresh fetch.
import {execFileSync} from 'node:child_process';
import {existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, writeFileSync} from 'node:fs';
import {join, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const local = join(root, '.local');
const checkout = join(local, 'agent-worktree');
const prefix = 'codex/parallel/';
const upstream = 'refs/remotes/origin/main';
const run = (cwd, ...args) => execFileSync('git', args, {cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024});
const git = (...args) => run(root, ...args).trim();
const taskGit = (...args) => run(checkout, ...args).trim();

function inventory() {
  return run(root, 'worktree', 'list', '--porcelain', '-z').split('\0\0').filter(Boolean).map(record => {
    const fields = record.split('\0');
    const field = key => fields.find(s => s.startsWith(key + ' '))?.slice(key.length + 1);
    return {path: resolve(field('worktree')), head: field('HEAD'), branch: field('branch')?.slice('refs/heads/'.length),
      blocked: fields.find(s => /^(locked|prunable)( |$)/.test(s))};
  });
}

function fileStatus(tree) {
  if (tree.blocked) return tree.blocked;
  const flags = new Set();
  for (const row of run(tree.path, '--no-optional-locks', 'status', '--porcelain', '--ignored=matching').split('\n')) {
    if (row) flags.add(row.startsWith('!!') ? '有忽略文件' : '有未提交文件');
  }
  return [...flags].join('、') || '干净';
}

export function reportWorktrees(detail = false) {
  const trees = inventory().slice(1);
  const branches = git('for-each-ref', '--format=%(refname:lstrip=2)', 'refs/heads').split('\n')
    .filter(b => b && b !== 'main');
  if (!detail) {
    if (trees.length || branches.length) console.log(`另有 ${trees.length} 个工作树、${branches.length} 个非主分支。先用 npm run dev:worktrees 核对，勿重复创建。`);
    return;
  }
  console.log('只读检查，按本机 origin/main 判断提交。已合入仍须核对占用和本地文件。');
  const state = oid => git('rev-list', '-1', oid, '--not', upstream) ? '未合入' : '已合入';
  for (const t of trees) {
    console.log(t.path, t.branch || '分离 HEAD', t.head, state(t.head), fileStatus(t));
  }
  for (const b of branches) {
    if (!trees.some(t => t.branch === b)) console.log('本地分支', b, state('refs/heads/' + b));
  }
  console.log(`额外工作树 ${trees.length}，非主分支 ${branches.length}。`);
}

function fetchMain() {
  git('fetch', '--no-write-fetch-head', 'origin', 'refs/heads/main:' + upstream);
  return git('rev-parse', '--verify', upstream);
}

function manage(action, topic, expected) {
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(topic)) throw new Error('任务名请用小写字母、数字和短横线。');
  const branch = prefix + topic;
  const [primary, ...trees] = inventory();
  if (primary.path !== root || primary.branch !== 'main') throw new Error('请从原仓库 main 执行。');
  if (!git('check-ignore', '--', '.local/agent-worktree/')) throw new Error('请先核对 .local 忽略规则。');
  if (lstatSync(local, {throwIfNoEntry: false})?.isSymbolicLink()) throw new Error('拒绝使用链接目录 .local。');
  if (action === 'open') {
    if (trees.some(t => t.path === checkout) || lstatSync(checkout, {throwIfNoEntry: false}) ||
        git('for-each-ref', '--format=%(refname)', 'refs/heads/' + prefix)) {
      throw new Error('已有并行任务或目录，先核对 npm run dev:worktrees。不要另开副本。');
    }
    fetchMain();
    mkdirSync(local, {recursive: true});
    // Reserve the one directory atomically before Git creates any branch.
    mkdirSync(checkout);
    git('worktree', 'add', '--track', '-b', branch, checkout, upstream);
    writeFileSync(join(taskGit('rev-parse', '--absolute-git-dir'), 'sango-task'), branch, {flag: 'wx'});
    console.log(`在 ${checkout} 继续。推送 main 后回原目录执行 npm run dev:worktrees -- close ${topic} <完整提交号>。`);
    return;
  }

  checkTask(branch, expected);
  if (git('rev-list', '-1', expected, '--not', fetchMain())) throw new Error('尚未合入远端 main，保留工作树和分支。');
  checkTask(branch, expected);
  if (taskGit('status', '--porcelain', '--untracked-files=all') || /^[a-z] /m.test(taskGit('ls-files', '-v'))) {
    throw new Error('存在未提交文件或隐藏的索引改动，先核对工作树。');
  }
  archiveOutputs(topic, expected);
  checkTask(branch, expected);
  if (taskGit('status', '--porcelain', '--ignored', '--untracked-files=all')) throw new Error('工作树有变化，停止收尾。');
  git('worktree', 'remove', '--', checkout);
  if (git('rev-parse', 'refs/heads/' + branch) !== expected) throw new Error('分支已变动，保留分支。');
  git('branch', '-d', '--', branch);
  console.log(`远端 main 已包含 ${expected}，已移除临时工作树和本地分支 ${branch}。`);
}

function checkTask(branch, expected) {
  const trees = inventory();
  const task = trees.find(t => t.path === checkout);
  if (!task || task.blocked || task.branch !== branch || task.head !== expected || realpathSync(checkout) !== checkout ||
      trees.some(t => t.path.startsWith(checkout + sep))) {
    throw new Error('工作树、锁、任务名或完整提交号不匹配，保留现场。');
  }
  const dir = taskGit('rev-parse', '--absolute-git-dir');
  if (readFileSync(join(dir, 'sango-task'), 'utf8') !== branch ||
      taskGit('rev-parse', '--symbolic-full-name', '@{upstream}') !== upstream ||
      ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'BISECT_START', 'rebase-merge', 'rebase-apply', 'sequencer', 'index.lock']
        .some(name => existsSync(join(dir, name)))) throw new Error('任务归属、上游或 Git 操作状态异常。');
}

function archiveOutputs(topic, expected) {
  // Git will silently discard ignored files on removal. Preserve complete
  // output directories only. Unknown paths, links and mixed trees need review.
  const ignored = run(checkout, 'status', '--porcelain', '-z', '--ignored=matching').split('\0').filter(Boolean);
  for (const row of ignored) {
    if (!/^!! (work|outputs|test-results|dist|\.local|node_modules)\/$/.test(row) ||
        !lstatSync(join(checkout, row.slice(3, -1))).isDirectory() || taskGit('ls-files', '--', row.slice(3))) {
      throw new Error(`请先妥善保留本地文件再收尾，发现 ${row}。`);
    }
  }
  if (ignored.length) {
    const archive = mkdtempSync(join(local, `archive-${topic}-${expected.slice(0, 8)}-`));
    console.log('本地产物保留在', archive);
    for (const row of ignored) {
      const name = row.slice(3, -1);
      renameSync(join(checkout, name), join(archive, name));
    }
  }
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (!args.length) reportWorktrees(true);
    else if ((args[0] === 'open' && args.length === 2) || (args[0] === 'close' && args.length === 3)) manage(...args);
    else throw new Error('用法：npm run dev:worktrees [-- open 任务名 | -- close 任务名 完整提交号]');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
