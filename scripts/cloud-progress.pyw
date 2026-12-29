"""Active Codex Cloud tasks and local delivery verification for the watcher."""
import datetime, hashlib, json, os, queue, re, subprocess, sys, threading, shutil
from pathlib import Path

project=Path(__file__).resolve().parents[1]
jobs=project/'.local'
watch=jobs/'cloud-watch'
def read(path):
    try:
        data=json.loads(path.read_text(encoding='utf-8-sig'))
        return data if isinstance(data,dict) else {}
    except (OSError,ValueError):return {}

art_event=re.compile(r'SANGO_(HOLD|RESOLVED) ([\w.-]{1,100}) ([\w·]{1,40}) (neutral|work|command)(?: (moderation|quality|reference))?')
def art_holds(directory,reg):
    """Only replay typed, completed messages from the original thread. Never issue work here."""
    holds={}
    if 'artHolds' not in reg:return holds
    def apply(line):
        match=art_event.fullmatch(line.strip())
        if not match:return
        action,key,name,scene,reason=match.groups()
        if action=='HOLD' and reason:holds[key,scene]=(name,reason)
        elif action=='RESOLVED' and not reason and holds.get((key,scene),(None,))[0]==name:
            del holds[key,scene]
    for line in reg['artHolds']:apply(line)
    try:
        with (directory/'run.jsonl').open(encoding='utf-8-sig',errors='replace') as stream:
            active=False
            for raw in stream:
                try:event=json.loads(raw)
                except ValueError:continue
                if not isinstance(event,dict):continue
                if event.get('type')=='thread.started':
                    active=event.get('thread_id')==reg['thread']
                item=event.get('item')
                if active and event.get('type')=='item.completed' and isinstance(item,dict) and item.get('type')=='agent_message':
                    for line in str(item.get('text','')).splitlines():apply(line)
    except FileNotFoundError:pass
    return holds

def hold_summary(holds):
    scenes={'neutral':'站立及依赖动作','work':'办事','command':'指挥'}
    reasons={'moderation':'审核拦截','quality':'待返修','reference':'缺参考'}
    entries=[f'{name}·{scenes[scene]}（{reasons[reason]}）' for (_,scene),(name,reason) in holds.items()]
    return '暂缓 '+ '、'.join(entries[:2])+(f' 等 {len(entries)} 项' if len(entries)>2 else '')

def returned(directory,reg,receipt):
    """Require local proof for this exact delivery. Never contact the cloud."""
    thread=reg.get('thread')
    if not thread or read(directory/'state.json').get('thread')!=thread:
        return False
    if receipt.get('accepted') is not True or receipt.get('thread',thread)!=thread:
        return False
    if art_holds(directory,reg):return False
    if reg.get('total') and receipt.get('approved',reg['total'])!=reg['total']:
        return False
    name=reg.get('archive')
    size=receipt.get('bytes')
    digest=receipt.get('sha256')
    if not isinstance(name,str) or not name or name!=receipt.get('archive') or Path(name).name!=name:
        return False
    if type(size) is not int or size<=0 or not isinstance(digest,str) or len(digest)!=64:
        return False
    try:
        base=project.parent
        folder=Path(reg.get('destination',receipt.get('destination','')))
        if folder.anchor or '..' in folder.parts:
            return False
        package=(base/folder/name).resolve(strict=True)
        if not package.is_relative_to(base) or not package.is_file() or package.stat().st_size!=size:
            return False
        with package.open('rb') as stream:
            return hashlib.file_digest(stream,'sha256').hexdigest()==digest.lower()
    except (OSError,ValueError,TypeError,RuntimeError):
        return False

if sys.argv[1:2]==['--verify-delivery']:
    directory=Path(sys.argv[2])
    registration=read(directory/'cloud-watch.json')
    ok=registration.get('thread')==sys.argv[3] and returned(directory,registration,read(directory/'delivered.json'))
    print('verified' if ok else 'unverified')
    sys.exit()
def scan():
    runtime=read(watch/'progress-runtime.json')
    cmd=shutil.which('pwsh.exe')
    if not cmd:
        cmd=runtime.get('pwsh')
    if not cmd:raise RuntimeError('找不到 PowerShell 7')
    env=os.environ.copy()
    if not shutil.which('codex.exe') and runtime.get('codex'):
        env['PATH']=str(Path(runtime['codex']).parent)+os.pathsep+env.get('PATH','')
    result=subprocess.run([cmd,'-NoProfile','-NonInteractive','-File',str(project/'scripts/check-cloud-tasks.ps1')],
        cwd=project,env=env,timeout=120,capture_output=True,creationflags=subprocess.CREATE_NO_WINDOW)
    if result.returncode:raise RuntimeError('巡检未完成，已保留最近一次记录')
    try:return result.stdout.decode('utf-8-sig')
    except UnicodeDecodeError:return result.stdout.decode('mbcs',errors='replace')
def stamp(t):
    return datetime.datetime.fromtimestamp(t).strftime('%m-%d %H:%M') if t else '等待核对'
def records():
    data=[]
    for cfg in sorted(jobs.glob('*/cloud-watch.json')):
        reg=read(cfg);d=cfg.parent
        if not reg.get('thread'):continue
        current=read(d/'state.json')
        same_thread=current.get('thread')==reg['thread']
        status=read(watch/(reg['thread']+'.json'))
        seen=read(d/'cloud-count.json')
        receipt=read(d/'delivered.json')
        if returned(d,reg,receipt):continue
        state=status.get('status','pending')
        if (d/'delivered.json').exists():state='verify-return'
        elif (d/'awaiting-local-review.json').exists():state='review-delivery'
        elif current.get('phase')=='blocked':state='blocked'
        elif (d/'watch.pause').exists():state='on-hold'
        elif same_thread and reg.get('voiceLines') and current.get('phase') in ('batch-review','repair-review'):
            state=current['phase']
        elif any((d/file).exists() and (d/file).stat().st_size for file in ('delivery.err','portraits.err')):state='review-delivery'
        elif state=='running' and current.get('phase')=='review-final-status':state='review-delivery'
        label={'running':'制作中','cloud-active':'云端执行中','verify-return':'待核对回传','on-hold':'已暂停',
           'batch-review':'待核对批次','repair-review':'待复核返修项',
           'delivered':'待核对回传','running-local-only':'等待云端进度','needs-review':'待复核',
           'pending':'等待巡检','review-delivery':'待验收','blocked':'受阻','check-stall':'检查进度',
           'check-failed':'连接待核对','cloud-progress':'云端有进展','resume-candidate':'等待续跑',
           'observe-again':'等待复查','retry-pending':'等待重连','resume-started':'正在恢复',
           'verify-remote-outcome':'需要核对云端状态'}.get(state,'待检查')
        total=reg.get('total',0)
        checkpoint=current.get('checkpoint',0) if same_thread else 0
        n=int(seen.get('approved',status.get('approved',checkpoint)))
        details=[]
        batch=''
        if same_thread and 'artHolds' in reg:
            holds=art_holds(d,reg)
            if holds:
                batch=hold_summary(holds)
                if current.get('phase')=='review-final-status' and state in ('needs-review','review-delivery'):
                    label='暂缓项待复核'
            if state=='verify-remote-outcome':batch='连接中断，须确认原会话是否已结束。'+batch
        # Voice sessions update their own checkpoints between scheduled scans.
        # Only complete, approved packs advance the main progress bar.
        lines=reg.get('voiceLines')
        if type(lines) is int and lines>0 and same_thread:
            for key,title,limit,unit in (('designed','声线设计',total,'人'),('generated','已录',lines,'句')):
                value=current.get(key)
                if type(value) is int and 0<=value<=limit:
                    details.append(f'{title} {value:,}/{limit:,} {unit}')
            if 'checkpoint' in current and type(checkpoint) is int and 0<=checkpoint<=total:n=checkpoint
            batches,recorded,heard,passed,repair=(current.get(k) for k in ('batches','generated','reviewed','passed','repair'))
            if (all(type(v) is int and v>=0 for v in (batches,recorded,heard,passed,repair))
                    and batches and passed+repair==heard<=recorded<=lines):
                batch=f'已核对 {batches} 批   ·   已听审 {heard:,} 句   ·   合格 {passed:,} 句   ·   待修 {repair:,} 句'
        if total:n=min(total,max(n,0))
        people=seen.get('complete',status.get('complete'))
        approved=seen.get('portraits')
        published=seen.get('publishedPortraits')
        roster=seen.get('people')
        if (same_thread and reg.get('localProduction') and seen.get('thread')==reg['thread']
                and all(type(v) is int for v in (people,approved,published,roster))
                and 0<=people<=approved<=roster and 0<=published<=approved and 3*roster==total):
            details.extend([f'头像已接入 {published}/{roster}',f'已审待接入 {approved-published}',f'三姿齐全 {people}/{roster}'])
        elif people is not None:details.append('已完成 '+str(people)+' 人')
        details.append('上次巡检 '+stamp(status.get('checked')))
        channel=status.get('parts',{}).get('channel')
        if channel=='verify-host':details.append('回传主机身份待核对')
        elif channel=='unavailable':details.append('回传通道暂不可用')
        elif status.get('deliveryBound'):details.append('回传程序已就绪')
        folder=project.parent/reg.get('destination',receipt.get('destination',''))
        data.append(dict(name=reg['name'],label=label,active=state in ('running','cloud-active'),count=n,total=total,unit=reg.get('unit','项'),batch=batch,
             details='   ·   '.join(details),folder=str(folder),archive=reg.get('archive',''),directory=str(d),id=reg['thread']))
    return data
if '--fetch' in sys.argv:print(scan());sys.exit()
if '--check' in sys.argv:print(json.dumps(records(),ensure_ascii=False));sys.exit()
import tkinter as tk
from tkinter import ttk
import ctypes
ctypes.windll.user32.SetProcessDPIAware()
root=tk.Tk()
testing='--test' in sys.argv
if testing:root.withdraw()
root.title('三国 · 云端任务管理器')
root.configure(bg='#eef1eb')
root.resizable(False,False)
style=ttk.Style()
style.theme_use('clam')
style.configure('TButton',padding=(10,5),font=('Microsoft YaHei UI',9),background='#f4f5ef',foreground='#244538')
style.configure('TProgressbar',troughcolor='#e4e9e0',background='#247458',borderwidth=0,lightcolor='#247458',darkcolor='#247458')
def label(box,text='',size=10,color='#233c31',bold=False):
    return tk.Label(box,anchor='w',text=text,font=('Microsoft YaHei UI',size,'bold' if bold else 'normal'),
                    bg=box.cget('bg'),fg=color,justify='left')
box=tk.Frame(root,bg='#eef1eb',padx=20,pady=15)
box.pack(fill='both',expand=True)
head=tk.Frame(box,bg='#eef1eb');head.pack(fill='x')
label(head,'云端任务管理器',16,bold=True).pack(side='left')
line=label(box,'成品回传并验收通过后，任务自动移出列表。成品和验收记录保留。',9,'#52685f')
line.pack(fill='x',pady=(3,10))
content=tk.Frame(box,bg='#eef1eb');content.pack(fill='x')
note=label(box,'',9,'#50665c');note.pack(fill='x',pady=(6,0))
last=None
def refresh():
    global last
    rows=records()
    if rows==last:return
    last=rows
    for child in content.winfo_children():child.destroy()
    if not rows:
        label(content,'暂无待处理任务',12,bold=True).pack(pady=24)
    for r in rows:
        card=tk.Frame(content,bg='white',padx=14,pady=12)
        card.pack(fill='x',pady=4)
        title=tk.Frame(card,bg='white');title.pack(fill='x')
        label(title,r['name'],12,bold=True).pack(side='left')
        label(title,r['label'],10,'#147153' if r['active'] else '#8c571c',True).pack(side='right')
        n,total=r['count'],r['total']
        if total:
            label(card,f"{n:,} / {total:,} {r['unit']}       {n/total:.2%}").pack(fill='x',pady=(4,3))
            ttk.Progressbar(card,maximum=total,value=n,length=560).pack(fill='x')
        label(card,r['details'],9,'#496156').pack(fill='x',pady=(7,3))
        if r['batch']:label(card,r['batch'],9,'#496156').pack(fill='x',pady=(0,3))
        tools=tk.Frame(card,bg='white');tools.pack(fill='x')
        label(tools,r['archive'],9,'#52685f').pack(side='left')
        if r['archive'] and Path(r['folder']).is_dir():
            ttk.Button(tools,text='打开回传目录',command=lambda path=r['folder']:os.startfile(path)).pack(side='right')
        log=Path(r['directory'])/'run.jsonl'
        if log.exists():ttk.Button(tools,text='查看日志',command=lambda path=log:subprocess.Popen(['notepad.exe',str(path)])).pack(side='right',padx=5)
    note.configure(text='共 '+str(len(rows))+' 项    ·    每 15 秒刷新本地记录，关闭窗口不影响任务')
def manual():
    button.configure(state='disabled',text='核对中…')
    q=queue.Queue()
    def go():
        try:
            result=scan()
            q.put('部分任务连接待核对，进度保留' if 'check-failed' in result else '巡检已更新，未下载素材')
        except Exception as e:q.put(str(e))
    def finish():
        if q.empty():root.after(150,finish);return
        refresh();button.configure(text='核对云端',state='normal')
        note.configure(text=q.get())
    threading.Thread(target=go,daemon=True).start();finish()
button=ttk.Button(head,text='核对云端',command=manual);button.pack(side='right')
def poll():
    refresh();root.after(15000,poll)
poll()
if testing:
    root.update_idletasks()
    print(len(last),root.winfo_reqwidth(),root.winfo_reqheight())
    root.destroy()
else:root.mainloop()
