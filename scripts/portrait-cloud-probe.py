"""Install a copy as the registered watch-probe.py for a three-pose portrait task."""
import hashlib
import inspect
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time


def read_remote(root, kind, scope, thread):
    """Executed read-only inside the pinned workspace. Never return files or prompts."""
    import hashlib
    import json
    from pathlib import Path
    folder = Path(root)
    path = folder / 'progress.json'
    raw = path.read_bytes()
    progress = json.loads(raw)
    if kind == 'sango':
        if progress['manifestBlob'] != scope:
            raise ValueError('Wrong manifest')
        ids = progress['completedIds']
        if not isinstance(ids, list) or len(set(ids)) != len(ids):
            raise ValueError('Invalid completed roster')
        complete = len(ids)
    else:
        if hashlib.sha256((folder / 'scope.json').read_bytes()).hexdigest() != scope:
            raise ValueError('Wrong roster')
        complete = progress['complete']
    data = dict(approved=progress['approved'], complete=complete, mtime=int(path.stat().st_mtime))
    marker = folder / 'next-batch.json'
    try:
        handoff = json.loads(marker.read_bytes())
    except (FileNotFoundError, ValueError):
        return data
    digest = hashlib.sha256(raw).hexdigest()
    if (isinstance(handoff, dict) and handoff.get('thread') == thread
            and handoff.get('ready') is True and type(handoff.get('inFlight')) is int
            and handoff['inFlight'] == 0 and type(handoff.get('approved')) is int
            and handoff['approved'] == data['approved'] and handoff.get('progressSha256') == digest
            and marker.stat().st_mtime_ns >= path.stat().st_mtime_ns
            and path.read_bytes() == raw and json.loads(marker.read_bytes()) == handoff):
        data['handoff'] = digest
    return data


def last_report(path, thread, kind, scope):
    """Progress can carry over. Permission to hand off expires on the next turn."""
    prefix = r'SANGO_PROGRESS (\d+) (\d+) (\d{10}) ' + re.escape(scope) if kind == 'sango' else r'SP11_PROGRESS (\d+) (\d+) (\d{10})'
    active = started = failed = False
    latest = current = final = None
    with path.open(encoding='utf-8-sig') as stream:
        for line in stream:
            try:
                event = json.loads(line)
            except ValueError:
                failed = True
                continue
            typ = event.get('type')
            if typ == 'thread.started':
                active = event.get('thread_id') == thread
                started = failed = False
                current = final = None
            elif active and typ == 'turn.started':
                started, failed = True, False
                current = final = None
            elif active and typ in ('error', 'turn.failed'):
                failed = True
            elif active and started and typ == 'item.completed':
                item = event.get('item', {})
                if item.get('type') != 'agent_message':
                    continue
                message = item.get('text', '').strip()
                final = None
                for text in message.splitlines():
                    match = re.fullmatch(prefix, text.strip())
                    if match:
                        n, c, t = map(int, match.groups())
                        current = latest = dict(approved=n, complete=c, mtime=t)
                if item.get('phase') == 'final_answer' and current:
                    if message.splitlines()[-1:] == ['SANGO_CHECKPOINT ' + str(current['approved'])]:
                        final = current
    if not active:
        raise ValueError('Unrelated session')
    return latest, None if failed else final


def query(base, env_id, kind, scope, thread):
    # Never accept a changed host key automatically, including after a workspace refresh.
    if not re.fullmatch(r'ccarenv_b64_[A-Za-z0-9_=-]+', env_id):
        raise ValueError('Invalid cloud environment')
    pin = base / 'cloud_known_hosts'
    opts = ['ProxyCommand=codex.exe tcp-tunnel --environment-id %n',
            'UserKnownHostsFile="' + pin.as_posix() + '"', 'BatchMode=yes',
            'StrictHostKeyChecking=yes', 'HostKeyAlgorithms=ssh-ed25519', 'ConnectTimeout=15',
            'IdentitiesOnly=yes', 'IdentityFile=none']
    code = inspect.getsource(read_remote) + '\nimport json\nprint(json.dumps(read_remote(%r,%r,%r,%r)))\n' % (
        '/workspace/' + kind, kind, scope, thread)
    result = subprocess.run(['ssh.exe', *[v for opt in opts for v in ('-o',opt)], 'agent@' + env_id, 'python3 -'],
                            input=code.encode('ascii'), capture_output=True, timeout=35,
                            creationflags=subprocess.CREATE_NO_WINDOW)
    if result.returncode == 255:
        if b'REMOTE HOST IDENTIFICATION HAS CHANGED' in result.stderr:
            return None, 'verify-host'
        return None, 'unavailable'
    result.check_returncode()
    return json.loads(result.stdout), None


def inspect_task(base):
    def read(name):
        return json.loads((base / name).read_text(encoding='utf-8-sig'))
    config, state = read('cloud-watch.json'), read('state.json')
    thread, kind = config['thread'], config['portraitQueue']
    if state['thread'] != thread or kind not in ('sango', 'sp11'):
        raise ValueError('Wrong portrait task')
    if kind == 'sango':
        scope = read('scope.json')['baselineManifestGitBlob']
        if scope != config['manifest']:
            raise ValueError('Manifest changed')
    else:
        scope = hashlib.sha256((base / 'scope.json').read_bytes()).hexdigest()
        if scope != config['rosterSha256']:
            raise ValueError('Roster changed')
    latest, final = last_report(base / 'run.jsonl', thread, kind, scope)
    live, channel = query(base, config['environmentId'], kind, scope, thread)
    previous = read('cloud-count.json') if (base / 'cloud-count.json').exists() else {}
    if previous.get('thread',thread) != thread or (kind == 'sango' and previous.get('manifest',scope) != scope):
        raise ValueError('Unrelated cached count')
    if live is None:
        # A newer pinned count may have reached the watcher after the client lost its stream.
        # Only reuse numbers for display, never a past handoff or its authorization.
        cached = max((latest or {},previous),key=lambda entry:entry.get('approved',-1))
        result = {key:cached[key] for key in ('approved','complete','mtime')}
        result['mtime'] = int(result['mtime'])
    else:
        result = dict(live)
    n, c, t = result['approved'], result['complete'], result['mtime']
    if (not all(type(x) is int for x in (n,c,t)) or not 0 <= 3*c <= n <= config['total']
            or n < max(state['checkpoint'], previous.get('approved', 0), (latest or {}).get('approved',0))
            or not 0 < t <= time.time()+300):
        raise ValueError('Inconsistent progress')
    result.update(thread=thread, parts=dict(source='private-progress' if live else 'progress-stream'))
    if kind == 'sango':
        result['manifest'] = scope
    digest = result.pop('handoff', None)
    if live is None:
        result['parts']['channel'] = channel
        result['status'] = 'stream-only'
    elif (digest and state['phase'] == 'interrupted' and state['checkpoint'] < n < config['total']
          and final and (n,c) == (final['approved'],final['complete']) and abs(t-final['mtime']) <= 1):
        result.update(status='idle', handoff=digest)
    else:
        result['status'] = 'unconfirmed'
    # An exclusive local run lock explains an in-progress call, never an idle cloud task.
    try:
        with (base/'run.lock').open('rb'):
            pass
    except PermissionError:
        if state['phase'] in ('working','cloud-active','waiting-existing-cloud-call'):
            result['status'] = 'running'
            result.pop('handoff', None)
    except FileNotFoundError:
        pass
    return result


if __name__ == '__main__':
    if sys.argv[1:] != ['--fetch']:
        raise SystemExit(2)
    directory = Path(__file__).resolve().parent
    text = json.dumps(inspect_task(directory))
    tmp = directory / ('watch-count.' + str(os.getpid()) + '.tmp')
    tmp.write_text(text, encoding='utf-8')
    tmp.replace(directory/'cloud-count.json')
    print(text)
