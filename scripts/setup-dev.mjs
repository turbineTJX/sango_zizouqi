import {execFileSync} from 'node:child_process';
import {accessSync, chmodSync, constants, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, {cwd: root, encoding: 'utf8'}).trim();
const read = path => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n');
const checkOnly = process.argv[2] === '--check';

function checkSkills() {
  for (const name of ['sango-iterate', 'sango-officer-art']) {
    const dir = `.agents/skills/${name}`;
    if (!read(`${dir}/SKILL.md`).split('\n').includes(`name: ${name}`) ||
        !read(`${dir}/agents/openai.yaml`).includes('display_name:')) {
      throw new Error(`请核对仓库技能 ${dir}。`);
    }
  }
  console.log('项目技能已就绪，直接在 Codex 中打开游戏仓库即可。');
}

function checkDependencies() {
  const manifest = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const deps = {...manifest.dependencies, ...manifest.devDependencies};
  const missing = () => Object.keys(deps).filter(name => {
    const folder = 'node_modules/' + name;
    const file = folder + '/package.json';
    return !existsSync(join(root, file)) ||
      JSON.parse(read(file)).version !== lock.packages[folder]?.version;
  });
  let remaining = missing();
  if (remaining.length && !checkOnly) {
    if (!process.env.npm_execpath) throw new Error('请用 npm run dev:setup 安装依赖。');
    execFileSync(process.execPath, [process.env.npm_execpath, 'ci', '--include=dev', '--no-audit', '--no-fund'],
      {cwd: root, stdio: 'inherit'});
    remaining = missing();
  }
  if (remaining.length) throw new Error('直接依赖缺失或版本不符，请运行 npm run dev:setup。\n' + remaining.join(', '));
  console.log('直接依赖已与 package-lock.json 核对。');
}

// Keep core.hooksPath and all unrelated hooks untouched. Old linked worktrees
// still use the original local guard when they lack the tracked implementation.
function planHooks() {
  const dir = resolve(root, git('rev-parse', '--git-path', 'hooks'));
  const common = resolve(root, git('rev-parse', '--git-common-dir'), 'hooks');
  if (dir !== common || lstatSync(dir, {throwIfNoEntry: false})?.isSymbolicLink()) {
    throw new Error('已有自定义 Git hooks 目录，未改写。请按跨电脑开发说明接入检查。');
  }
  accessSync(join(root, 'scripts/git-upload-guard.mjs'));
  return ['pre-commit', 'pre-push'].map(name => {
    const file = join(dir, name);
    const stat = lstatSync(file, {throwIfNoEntry: false});
    if (stat && !stat.isFile()) throw new Error(`${name} 不是普通文件，未改写。`);
    const old = stat && readFileSync(file, 'utf8');
    const args = name === 'pre-push' ? 'pre-push "$@"' : 'pre-commit';
    const previous = `exec node "$(git rev-parse --git-path hooks/code-only-guard.cjs)" ${args}\n`;
    const body = '#!/bin/sh\n' +
      `if test -f scripts/git-upload-guard.mjs; then exec node scripts/git-upload-guard.mjs ${args}; fi\n` + previous;
    if (stat && old !== body && old !== '#!/bin/sh\n' + previous) {
      throw new Error(`发现自定义 ${name}，保留原文件。请按跨电脑开发说明接入检查。`);
    }
    return () => {
      if (old !== body) {
        if (checkOnly) throw new Error(`${name} 尚未接入仓库检查，请运行 npm run dev:setup。`);
        mkdirSync(dir, {recursive: true});
        writeFileSync(file, body, {flag: stat ? 'w' : 'wx', mode: 0o755});
      }
      if (!checkOnly && process.platform !== 'win32') chmodSync(file, 0o755);
      accessSync(file, constants.X_OK);
    };
  });
}

try {
  if (process.argv.length > (checkOnly ? 3 : 2)) throw new Error('可用参数为 --check。');
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 12)) throw new Error('开发环境需要 Node.js 22.12 或以上。');
  if (git('rev-parse', '--show-prefix')) throw new Error('请在独立的游戏 Git 仓库中运行。');
  checkSkills();
  checkDependencies();
  const hooks = planHooks();
  for (const apply of hooks) apply();
  console.log('Git 提交与推送检查已就绪。未更改个人 Codex 配置或云端巡检。');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
