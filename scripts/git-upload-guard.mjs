// Called from the worktree root by both Git hooks. NUL-delimited paths keep
// spaces, newlines and non-ASCII names intact, even on Windows.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

const media = /\.(?:png|jpe?g|gif|webp|bmp|tiff?|ico|icns|svg|avif|heic|psd|aseprite|mp3|wav|ogg|flac|aac|m4a|mp4|mov|avi|webm|mkv|glb|gltf|fbx|obj|blend|stl|woff2?|ttf|otf)$/i;
// Share the explicit UI exceptions with .gitignore. These files are required
// even when a developer's global excludes ignore all graphics.
const ui = new Set(readFileSync('.gitignore', 'utf8').split(/\r?\n/)
  .filter(line => /^!(?:ui-(?:materials|fonts)\/|(?:icon|landscape-scroll)\.svg$)/.test(line))
  .map(line => line.slice(1)));

function forbidden(path) {
  if (/(^|\/)(?:\.codex|\.local|node_modules|dist|test-results)(?:\/|$)/i.test(path)) return true;
  if (/(^|\/)(?:art\.local\.json|\.env(?:\..*)?)$/i.test(path) && !path.endsWith('.env.example')) return true;
  if (/^(?:outputs|work|--out=work)(?:\/|$)/i.test(path)) return true;
  if (/^(?:assets|art)\//i.test(path) || /^docs\/images\/player-actions\/[^/]+\.webp$/i.test(path)) return false;
  return media.test(path) && !ui.has(path);
}

function git(...args) {
  return execFileSync('git', args, {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024});
}

function checkChanges(...args) {
  // A rename must check the destination. Pure removals never upload file data.
  const paths = git(...args, '--no-renames', '--diff-filter=d', '--name-only', '-z').split('\0');
  const blocked = [...new Set(paths.filter(forbidden))];
  if (blocked.length) {
    throw new Error('请移出本机配置、实验输出或未登记的素材，参见 AGENTS.md。\n' + blocked.slice(0, 30).join('\n'));
  }
}

function checkPush(remote) {
  const checked = new Set();
  for (const line of readFileSync(0, 'utf8').trim().split('\n').filter(Boolean)) {
    const [, local, , upstream] = line.trim().split(/\s+/);
    if (/^0+$/.test(local)) continue; // deleting a ref
    const range = /^0+$/.test(upstream) ? [local, '--not', '--remotes=' + remote] : [upstream + '..' + local];
    for (const oid of git('rev-list', ...range).trim().split('\n').filter(Boolean)) {
      if (checked.has(oid)) continue;
      checkChanges('diff-tree', '--root', '-m', '--no-commit-id', '-r', oid);
      checked.add(oid);
    }
  }
}

try {
  const [, , hook, remote] = process.argv;
  if (hook === 'pre-commit') checkChanges('diff', '--cached');
  else if (hook === 'pre-push') checkPush(remote || 'origin');
  else throw new Error('请通过 Git pre-commit 或 pre-push 调用。');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
