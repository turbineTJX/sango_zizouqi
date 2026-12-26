"""Exercise the real manager and watcher against an isolated local task list."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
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
