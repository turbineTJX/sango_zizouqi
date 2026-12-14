"""One local status window for independent, registered Codex Cloud jobs."""
import datetime, json, os, queue, subprocess, sys, threading, shutil
from pathlib import Path

project=Path(__file__).resolve().parents[1]
jobs=project/'.local'
watch=jobs/'cloud-watch'
def read(path):
    try:return json.loads(path.read_text(encoding='utf-8-sig'))
    except (OSError,ValueError):return {}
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
        status=read(watch/(reg['thread']+'.json'))
        seen=read(d/'cloud-count.json')
        receipt=read(d/'delivered.json')
        complete=receipt.get('accepted') is True and receipt.get('archive')==reg.get('archive')
        state=status.get('status','pending')
        if complete:state='delivered'
        elif (d/'watch.pause').exists():state='on-hold'
        elif any((d/file).exists() and (d/file).stat().st_size for file in ('delivery.err','portraits.err')):state='review-delivery'
        elif state=='running' and current.get('phase')=='review-final-status':state='review-delivery'
        label={'running':'制作中','cloud-active':'云端执行中','delivered':'已验收并接入','on-hold':'已暂停',
           'pending':'等待巡检','review-delivery':'待验收','blocked':'受阻','check-stall':'检查进度',
           'check-failed':'连接待核对','cloud-progress':'云端有进展','resume-candidate':'等待续跑',
           'observe-again':'等待复查','retry-pending':'等待重连','resume-started':'正在恢复',
           'verify-remote-outcome':'需要核对云端状态'}.get(state,'待检查')
        total=reg.get('total',0)
        n=total if complete else int(seen.get('approved',status.get('approved',current.get('checkpoint',0))))
        if total:n=min(total,max(n,0))
        details=[]
        if 'complete' in seen:details.append('已完成 '+str(seen['complete'])+' 人')
        if complete:
            details.append('已接入 '+str(receipt.get('modelParts',receipt.get('portraits',0)))+(' 个部件' if 'modelParts' in receipt else ' 张头像'))
            details.append(f"{receipt['bytes']:,} 字节")
            details.append('验收于 '+receipt.get('time','')[5:16].replace('T',' '))
        else:
            details.append('上次巡检 '+stamp(status.get('checked')))
            if status.get('deliveryBound'):details.append('回传程序已就绪')
        folder=project.parent/reg.get('destination','')
        data.append(dict(name=reg['name'],label=label,done=complete,count=n,total=total,unit=reg.get('unit','项'),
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
root.title('三国 · 云端任务管理')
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
label(head,'云端任务',16,bold=True).pack(side='left')
line=label(box,'各项独立审核，完成一项回传一项。刷新窗口只读本地记录。',9,'#52685f')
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
    for r in rows:
        card=tk.Frame(content,bg='white',padx=14,pady=12)
        card.pack(fill='x',pady=4)
        title=tk.Frame(card,bg='white');title.pack(fill='x')
        label(title,r['name'],12,bold=True).pack(side='left')
        label(title,r['label'],10,'#147153' if r['done'] else '#8c571c',True).pack(side='right')
        n,total=r['count'],r['total']
        if total:
            label(card,f"{n:,} / {total:,} {r['unit']}       {n/total:.2%}").pack(fill='x',pady=(4,3))
            ttk.Progressbar(card,maximum=total,value=n,length=560).pack(fill='x')
        label(card,r['details'],9,'#496156').pack(fill='x',pady=(7,3))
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
