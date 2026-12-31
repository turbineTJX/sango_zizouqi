// Only advance a clean main. Never stash, rebase, switch branches or push.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {reportWorktrees} from './dev-worktrees.mjs';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, {cwd, encoding: 'utf8'}).trim();

try {
  if (git('rev-parse', '--show-prefix')) throw new Error('请在独立的游戏 Git 仓库中运行。');
  reportWorktrees();
  git('fetch', 'origin', 'refs/heads/main:refs/remotes/origin/main');
  if (git('branch', '--show-current') !== 'main') {
    throw new Error('已取回 origin/main。当前不在 main，保留原分支和工作区。');
  }
  if (git('status', '--porcelain', '--untracked-files=normal')) {
    throw new Error('有未提交文件。请先检查 git status，保留其他会话的改动。');
  }
  const [ahead, behind] = git('rev-list', '--left-right', '--count', 'HEAD...origin/main').split(/\s+/).map(Number);
  if (ahead) {
    throw new Error(`本机有 ${ahead} 个未推送提交，远端另有 ${behind} 个。请先核对 git log --left-right --oneline HEAD...origin/main。`);
  }
  if (behind) git('merge', '--ff-only', '--no-overwrite-ignore', 'origin/main');
  console.log(`main 已同步到 ${git('rev-parse', '--short', 'HEAD')}。接续工作请读 docs/协作/项目交接.md。`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
