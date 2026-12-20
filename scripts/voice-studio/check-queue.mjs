// Attach to one local run. Filesystem notifications drive the checks; no scheduler.
import {spawn} from 'node:child_process';
import {watch,existsSync} from 'node:fs';
import {readFile,rename,writeFile,open,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {home,packsPath,readJSON,saveJSON} from './engine.mjs';

const root=join(home,'local-cast'),state=join(root,'progress.json');
const out=resolve(home,'../../../本地声线试制/名将候选包/播放检查.txt');
const worker=join(root,'checks.lock');
const script=fileURLToPath(new URL('./verify.mjs',import.meta.url));
async function verified(key){
 const file=join(packsPath,'checks',key+'.json');
 if(!existsSync(file))return false;
 const rows=await readJSON(file),pack=await readJSON(join(packsPath,key+'.json'));
 return rows.length===29&&rows.every((r,i)=>r.id===pack.clips[i].id&&r.sha256===pack.clips[i].sha256&&Math.abs(r.seconds-pack.clips[i].duration)<=.25);
}
async function check(key){
 if(!/^[a-f0-9]{24}$/.test(key))throw Error('Invalid key');
 if(await verified(key))return;
 await new Promise((done,fail)=>{
  const proc=spawn(process.execPath,[script,key],{windowsHide:true,stdio:'inherit',timeout:300000});
  proc.on('error',fail);proc.on('close',code=>code===0?done():fail(Error('Playback check failed '+code)));
 });
 if(!await verified(key))throw Error('Incomplete results');
}
async function main(){
 if(existsSync(worker)){
  const pid=Number(await readFile(worker,'utf8'));
  if(!pid)throw Error('Unknown checker process');
  try{process.kill(pid,0);throw Error('Checker already active');}
  catch(e){if(e.code!=='ESRCH')throw e;}
  await unlink(worker);
 }
 const f=await open(worker,'wx');await f.writeFile(String(process.pid));await f.close();
 const results=new Map();
 const notices=watch(root,{persistent:true});
 let changed=true,wakeup;
 notices.on('change',(_,name)=>{if(name==='progress.json'){changed=true;wakeup?.();}});
 async function update(name){
  const rows=[...results.values()],ok=rows.filter(r=>r.ok).length;
  await saveJSON(join(root,'checks.json'),{pid:process.pid,active:name,ok,rows,updated:Date.now()});
  await writeFile(out+'.tmp','\ufeff'+['游戏播放器检查 · 文件、选句、字幕、时长','通过 '+ok+' 套，待复查 '+(rows.length-ok)+' 套',name?'正在检查 '+name:'等待新候选或本轮已结束','此检查不代表表演或人物辨音通过。','',...rows.map(r=>r.name+'   '+(r.ok?'29 / 29 句播放通过':'待复查'))].join('\r\n'));
  await rename(out+'.tmp',out);
 }
 try{
  while(true){
   changed=false;
   const current=await readJSON(state);
   for(const p of current.packages){
    if(results.has(p.key))continue;
    await update(p.name);
    let ok=false;try{await check(p.key);ok=true;}catch(e){console.error(p.name,e.message);}
    results.set(p.key,{name:p.name,key:p.key,ok});
    await update(null);
   }
   if(current.state!=='running'||process.argv.includes('--once'))break;
   if(changed)continue;
   await new Promise((r)=>{wakeup=r;});wakeup=null;
  }
 }finally{notices.close();await unlink(worker);}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
