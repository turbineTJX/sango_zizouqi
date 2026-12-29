"""Exercise the real manager and watcher against an isolated local task list."""
import hashlib
import json
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch
import uuid


SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"


class CloudManagerTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.jobs = self.root / "game" / ".local"
        self.jobs.mkdir(parents=True)
        self.scripts = self.jobs.parent / "scripts"
        self.scripts.mkdir()
        for name in ("cloud-progress.pyw", "check-cloud-tasks.ps1"):
            shutil.copyfile(SCRIPTS / name, self.scripts / name)
        self.out = self.root / "本地回传"
        self.out.mkdir()

    def add_task(self, name, *, package=b"original", accepted=True, **changes):
        folder = self.jobs / name
        folder.mkdir()
        thread = str(uuid.uuid4())
        archive = name + ".zip"
        if package is not None:
            (self.out / archive).write_bytes(package)
        registration = dict(thread=thread, name=name, total=5, archive=archive, destination=self.out.name)
        receipt = dict(accepted=accepted, archive=archive, approved=5, bytes=8,
                       sha256=hashlib.sha256(b"original").hexdigest())
        receipt.update(changes)
        for filename, value in (
            ("cloud-watch.json", registration),
            ("state.json", dict(thread=thread, phase="review-final-status", checkpoint=5)),
            ("delivered.json", receipt),
        ):
            (folder / filename).write_text(json.dumps(value), encoding="utf-8")
        (folder / "cloud-task.txt").write_text("preserve", encoding="utf-8")
        return folder

    def rows(self):
        result = subprocess.check_output([sys.executable, "-X", "utf8", self.scripts / "cloud-progress.pyw", "--check"])
        return json.loads(result)

    def visible(self):
        return {row["name"]: row["label"] for row in self.rows()}

    def test_portraits_can_reach_the_game_before_the_other_two_poses(self):
        folder = self.add_task("头像优先", package=None, accepted=False)
        cfg = folder / "cloud-watch.json"
        reg = json.loads(cfg.read_text(encoding="utf-8"))
        reg.update(total=30, localProduction=True)
        cfg.write_text(json.dumps(reg), encoding="utf-8")
        stats = dict(thread=reg["thread"], people=10, approved=13,
                     portraits=9, publishedPortraits=6, complete=2)
        path = folder / "cloud-count.json"
        path.write_text(json.dumps(stats), encoding="utf-8")
        row, = self.rows()
        self.assertEqual(row["count"], 13)
        for text in ("头像已接入 6/10", "已审待接入 3", "三姿齐全 2/10"):
            self.assertIn(text, row["details"])
        for bad in (dict(thread=str(uuid.uuid4())), dict(publishedPortraits=10)):
            path.write_text(json.dumps({**stats, **bad}), encoding="utf-8")
            self.assertNotIn("头像已接入", self.rows()[0]["details"])

    def test_portrait_holds_survive_restarts_and_block_delivery_until_resolved(self):
        folder = self.add_task("剧本头像")
        cfg = folder / "cloud-watch.json"
        reg = json.loads(cfg.read_text(encoding="utf-8"))
        hold = "SANGO_HOLD s11-131-彭越 彭越 neutral moderation"
        resolved = "SANGO_RESOLVED s11-131-彭越 彭越 neutral"
        reg["artHolds"] = [hold]
        cfg.write_text(json.dumps(reg), encoding="utf-8")
        log = folder / "run.jsonl"

        def append(**event):
            with log.open("a", encoding="utf-8") as stream:
                stream.write(json.dumps(event) + "\n")

        def reply(text):
            append(type="item.completed", item=dict(type="agent_message", text=text))

        append(type="thread.started", thread_id=str(uuid.uuid4()))
        reply(resolved)
        append(type="thread.started", thread_id=reg["thread"])
        append(type="item.completed", item=dict(type="command_execution", text=resolved))
        reply(hold)
        reply("SANGO_HOLD s11-132-韩信 韩信 work quality")
        reply("SANGO_RESOLVED s11-131-彭越 韩信 neutral")
        row, = self.rows()
        self.assertEqual(row["label"], "待核对回传")
        self.assertEqual(row["batch"].count("彭越"), 1)
        self.assertIn("审核拦截", row["batch"])
        self.assertIn("韩信·办事", row["batch"])
        append(type="thread.started", thread_id=reg["thread"])
        reply(resolved)
        row, = self.rows()
        self.assertNotIn("彭越", row["batch"])
        self.assertIn("待返修", row["batch"])
        reply("SANGO_RESOLVED s11-132-韩信 韩信 work")
        self.assertEqual(self.rows(), [])

    @unittest.skipUnless(sys.platform == "win32", "Windows scheduled watcher")
    def test_disconnected_stream_does_not_authorize_a_restart(self):
        folder = self.add_task("头像", package=None)
        (folder / "delivered.json").unlink()
        cfg = folder / "cloud-watch.json"
        reg = json.loads(cfg.read_text(encoding="utf-8"))
        probe = folder / "watch-probe.py"
        probe.write_text("""import json
print(json.dumps(dict(approved=3, mtime=100, status='stream-only')))
""", encoding="utf-8")
        reg.update(artHolds=[], probeSha256=hashlib.sha256(probe.read_bytes()).hexdigest())
        cfg.write_text(json.dumps(reg), encoding="utf-8")
        state = dict(thread=reg["thread"], phase="interrupted", checkpoint=2)
        (folder / "state.json").write_text(json.dumps(state), encoding="utf-8")
        (folder / "client.err").write_text("gRPC request timed out; request outcome may be unknown")
        cmd = ["pwsh.exe", "-NoProfile", "-File", self.scripts / "check-cloud-tasks.ps1"]
        def scan_task():
            # A real client outside the fixture is listed separately as unassigned.
            rows = json.loads(subprocess.check_output(cmd))
            result, = [row for row in rows if row["thread"] == reg["thread"]]
            return result

        result = scan_task()
        self.assertEqual(result["status"], "verify-remote-outcome")
        self.assertFalse(result["localActive"])
        self.assertNotIn("startedPid", result)
        row, = self.rows()
        self.assertIn("须确认原会话", row["batch"])
        (folder / "client.err").write_text("quota exceeded")
        result = scan_task()
        self.assertEqual(result["status"], "blocked")

    def test_portrait_handoff_matches_the_workspace_and_last_turn_only(self):
        probe = runpy.run_path(str(SCRIPTS / 'portrait-cloud-probe.py'))
        folder = self.add_task("三国", package=None)
        cfg = json.loads((folder / 'cloud-watch.json').read_text())
        thread = cfg['thread']
        scope = "a" * 40
        cfg.update(manifest=scope, portraitQueue='sango', environmentId='fixture',total=12)
        def write(name, value):
            (folder / name).write_text(json.dumps(value))
        write('cloud-watch.json', cfg)
        write('scope.json', dict(baselineManifestGitBlob=scope))
        write('state.json', dict(thread=thread, phase='interrupted', checkpoint=3))
        progress = dict(manifestBlob=scope, approved=6, completedIds=['a','b'])
        write('progress.json', progress)
        path = folder / 'progress.json'
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        t = int(path.stat().st_mtime)
        marker = dict(thread=thread, ready=True, inFlight=0, approved=6, progressSha256=digest)
        def message(phase,text):
            return dict(type='item.completed',item=dict(type='agent_message',phase=phase,text=text))
        history = [dict(type='thread.started',thread_id=thread), dict(type='turn.started'),
                   message('commentary',f'SANGO_PROGRESS 6 2 {t} {scope}'),
                   message('final_answer','SANGO_CHECKPOINT 6')]
        def log(events):
            (folder/'run.jsonl').write_text(''.join(json.dumps(e)+'\n' for e in events))
        def local_query(base,env,kind,scope,thread):
            return probe['read_remote'](base,kind,scope,thread),None
        inspect = probe['inspect_task']
        log(history)
        with patch.dict(inspect.__globals__,query=local_query):
            for invalid in [dict(ready=False),dict(inFlight=1),dict(thread='other'),
                            dict(approved=5),dict(progressSha256='0'*64)]:
                write('next-batch.json',marker | invalid)
                self.assertNotIn('handoff',inspect(folder))
            write('next-batch.json',marker)
            self.assertEqual(inspect(folder)['handoff'],digest)
            for events in [history[:-1],history+[dict(type='turn.started')],history+[dict(type='turn.failed')],
                           history[:-1]+[message('final_answer','SANGO_CHECKPOINT 5')]]:
                log(events)
                self.assertNotIn('handoff',inspect(folder))
            log(history)
            write('progress.json',progress | {'approved':7})
            self.assertNotIn('handoff',inspect(folder))
            write('progress.json',progress | {'manifestBlob':'different'})
            with self.assertRaises(ValueError):inspect(folder)
        with patch.dict(inspect.__globals__,query=lambda *args:(None,'unavailable')):
            result=inspect(folder)
            self.assertEqual(result['status'],'stream-only')
            self.assertNotIn('handoff',result)
            write('cloud-count.json',result | dict(approved=7, handoff=digest, status='idle'))
            cached=inspect(folder)
            self.assertEqual((cached['approved'],cached['status']),(7,'stream-only'))
            self.assertNotIn('handoff',cached)

    def test_scenario_progress_uses_the_exact_roster_and_does_not_assume_an_idle_session(self):
        probe = runpy.run_path(str(SCRIPTS / 'portrait-cloud-probe.py'))
        folder = self.add_task('剧本',package=None)
        (folder / 'scope.json').write_bytes(b'[]')
        (folder / 'progress.json').write_bytes(b'{"approved":3,"complete":1}')
        scope=hashlib.sha256(b'[]').hexdigest()
        read=probe['read_remote']
        result=read(folder,'sp11',scope,'fixture')
        self.assertEqual(result['complete'],1)
        self.assertNotIn('handoff',result)
        (folder/'scope.json').write_bytes(b'[0]')
        with self.assertRaises(ValueError):read(folder,'sp11',scope,'fixture')

    @unittest.skipUnless(sys.platform == 'win32','Windows scheduled watcher')
    def test_portrait_recovery_needs_two_matching_private_observations_and_runs_once(self):
        folder = self.add_task('交接',package=None)
        (folder / 'delivered.json').unlink()
        cfg = folder / 'cloud-watch.json'
        reg = json.loads(cfg.read_text())
        thread = reg['thread']
        probe = folder / 'watch-probe.py'
        probe.write_text("from pathlib import Path\nprint(Path(__file__).with_name('sample.json').read_text())")
        # The isolated controller never contacts a service or performs production.
        controller = folder / 'continue.ps1'
        controller.write_text("""$s=Get-Content state.json -Raw | ConvertFrom-Json
$s.pid=$PID
$s | ConvertTo-Json | Set-Content state.json
Add-Content resumed.txt 'once'
Start-Sleep -Milliseconds 650
""")
        reg.update(portraitQueue='sango',probeSha256=hashlib.sha256(probe.read_bytes()).hexdigest(),
                   controllerSha256=hashlib.sha256(controller.read_bytes()).hexdigest())
        cfg.write_text(json.dumps(reg))
        state=dict(thread=thread,phase='interrupted',checkpoint=2,turn=4,pid=0)
        (folder/'state.json').write_text(json.dumps(state))
        error='thread/items/list failed during turn completion: gRPC request timed out; request outcome may be unknown'
        (folder/'client.err').write_text(error)
        data=dict(thread=thread,approved=3,complete=1,mtime=100,status='idle',
                  parts=dict(source='private-progress'),handoff='a'*64)
        sample=folder/'sample.json'
        sample.write_text(json.dumps(data))
        record=self.jobs/'cloud-watch'/(thread+'.json')
        def scan(elapsed=0,scheduled=False):
            if elapsed:
                last=json.loads(record.read_text(encoding='utf-8-sig'))
                last['absentSince']=int(time.time())-elapsed
                record.write_text(json.dumps(last))
            args=['pwsh.exe','-NoProfile','-File',self.scripts/'check-cloud-tasks.ps1']
            subprocess.run(args+(['-Scheduled'] if scheduled else []),check=True,stdout=subprocess.PIPE)
            return json.loads(record.read_text(encoding='utf-8-sig'))
        self.assertEqual(scan()['status'],'observe-again')
        sample.write_text(json.dumps(data | {'handoff':'b'*64}))
        self.assertEqual(scan(600)['status'],'observe-again')
        self.assertEqual(scan(600)['status'],'resume-candidate')
        self.assertFalse((folder/'resumed.txt').exists())
        (folder/'client.err').write_text(error+' do not automatically retry')
        self.assertEqual(scan(600)['status'],'verify-remote-outcome')
        (folder/'client.err').write_text(error)
        self.assertEqual(scan(600,scheduled=True)['attempt'],thread+'/3')
        time.sleep(1)
        self.assertEqual(scan()['status'],'recovery-unconfirmed')
        self.assertEqual((folder/'resumed.txt').read_text().splitlines(),['once'])

    def test_voice_recording_is_separate_from_pack_approval(self):
        folder = self.add_task("名将配音", package=None)
        (folder / "delivered.json").unlink()
        cfg = folder / "cloud-watch.json"
        reg = json.loads(cfg.read_text(encoding="utf-8"))
        reg.update(unit="套", voiceLines=2552, total=88)
        cfg.write_text(json.dumps(reg), encoding="utf-8")
        watch = self.jobs / "cloud-watch"
        watch.mkdir()
        (watch / (reg["thread"] + ".json")).write_text('{"approved":0,"status":"cloud-active"}', encoding="utf-8")
        for approved, recorded in [(0, 8), (1, 30)]:
            state = dict(thread=reg["thread"], phase="working", checkpoint=approved, designed=88, generated=recorded)
            (folder / "state.json").write_text(json.dumps(state), encoding="utf-8")
            row, = self.rows()
            self.assertEqual((row["count"], row["total"], row["unit"]), (approved, 88, "套"))
            self.assertIn("声线设计 88/88 人", row["details"])
            self.assertIn(f"已录 {recorded}/2,552 句", row["details"])
            self.assertFalse(row["batch"])
        state.update(batches=4, reviewed=30, passed=29, repair=1, phase="repair-review")
        (folder / "state.json").write_text(json.dumps(state), encoding="utf-8")
        row, = self.rows()
        self.assertEqual(row["label"], "待复核返修项")
        self.assertEqual(row["count"], 1)
        for text in ("已核对 4 批", "已听审 30 句", "合格 29 句", "待修 1 句"):
            self.assertIn(text, row["batch"])
        state.update(passed=30, phase="batch-review")
        (folder / "state.json").write_text(json.dumps(state), encoding="utf-8")
        row, = self.rows()
        self.assertEqual(row["label"], "待核对批次")
        self.assertFalse(row["batch"])
        state.update(passed=29)
        state.update(thread=str(uuid.uuid4()))
        (folder / "state.json").write_text(json.dumps(state), encoding="utf-8")
        (watch / (reg["thread"] + ".json")).unlink()
        row, = self.rows()
        self.assertNotIn("已录", row["details"])
        self.assertFalse(row["batch"])
        self.assertEqual(row["count"], 0)

    def test_delivery_required(self):
        self.add_task("通过")
        self.add_task("无文件", package=None)
        self.add_task("未验收", accepted=False)
        self.add_task("错包名", archive="another.zip")
        self.add_task("只到一半", package=b"orig")
        self.add_task("同大小错内容", package=b"modified")
        self.add_task("旧会话", thread=str(uuid.uuid4()))
        self.add_task("部分通过", approved=4)
        pending = self.add_task("待验收")
        (pending / "delivered.json").rename(pending / "awaiting-local-review.json")
        self.assertEqual(self.visible(), {
            **{n: "待核对回传" for n in ("无文件", "未验收", "错包名", "只到一半", "同大小错内容", "旧会话", "部分通过")},
            "待验收": "待验收",
        })

    @unittest.skipUnless(sys.platform == "win32", "Windows scheduled watcher")
    def test_only_scheduled_scan_retires_a_verified_registration(self):
        good = self.add_task("通过")
        missing = self.add_task("缺包", package=None)
        cmd = ["pwsh.exe", "-NoProfile", "-File", self.scripts / "check-cloud-tasks.ps1"]
        subprocess.run(cmd, check=True, stdout=subprocess.PIPE)
        self.assertTrue((good / "cloud-watch.json").exists())
        for _ in range(2):
            subprocess.run([*cmd, "-Scheduled"], check=True)
            self.assertFalse((good / "cloud-watch.json").exists())
            self.assertTrue((good / "cloud-watch.archived.json").exists())
            self.assertTrue((missing / "cloud-watch.json").exists())
            self.assertEqual(self.visible(), {"缺包": "待核对回传"})
            summary = json.loads((self.jobs / "cloud-watch" / "last-scheduled.json").read_text(encoding="utf-8-sig"))
            self.assertEqual([t["name"] for t in summary["tasks"] if "name" in t], ["缺包"])
        self.assertEqual((self.out / "通过.zip").read_bytes(), b"original")
        self.assertTrue((good / "delivered.json").exists())
        self.assertTrue((good / "cloud-task.txt").exists())
        (self.out / "缺包.zip").write_bytes(b"original")
        self.assertEqual(self.visible(), {})


if __name__ == "__main__":
    unittest.main()
