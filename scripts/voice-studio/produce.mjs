import {existsSync} from 'node:fs';
import {mkdir,readFile,rename,writeFile,unlink,open} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {cast,home,readJSON,saveJSON,readiness,recordsPath,plan,packPlan,render} from './engine.mjs';
import {sunCePlan} from './lead-roles.mjs';
import {productionPlans} from './local-plans.mjs';
import {createPackage} from './zip.mjs';

const runDir=join(home,'local-cast');
const archive=resolve(home,'../../../本地声线试制/名将候选包');
const stateFile=join(runDir,'progress.json'),input=join(runDir,'plans.json');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const roster=new Map(cast.map(o=>[o.id,o.name]));
async function publish(path,data){
 const tmp=path+'.'+process.pid+'.tmp';
 await writeFile(tmp,data);await rename(tmp,path);
}
async function lock(){
 const file=join(runDir,'worker.lock');
 if(existsSync(file)){
  const pid=Number(await readFile(file,'utf8'));
  if(!pid)throw Error('Cannot determine current worker');
  try{process.kill(pid,0);throw Error('A worker is already active');}
  catch(e){if(e.code!=='ESRCH')throw e;}
  await unlink(file);
 }
 const h=await open(file,'wx');await h.writeFile(String(process.pid));await h.close();
 return ()=>unlink(file);
}
export function auditionRecord(record){
 const p=plan(record.config);
 if(record.audition!==p.key)throw Error('Trial identity mismatch');
 const clips=p.clips.map(c=>{
  const match=record.clips.find(v=>v.ref===c.ref&&v.id===c.id&&v.text===c.text);
  if(!match)throw Error('Incomplete trial');
  return {...match};
 });
 return {...p,clips,created:record.created};
}
async function acceptCandidate(p,r){
 const sample=auditionRecord(r);
 const path=join(recordsPath,sample.key+'.json');
 if(!existsSync(path))await saveJSON(path,sample);
 const files=r.clips.map(c=>c.sha256);
 if(r.key!==p.key||r.clips.length!==29||new Set(files).size!==29||
    new Set(r.clips.map(c=>c.reference)).size!==1)throw Error('Inconsistent package');
 const bytes=await createPackage(r);
 const name=roster.get(p.config.id);
 const filename=name+'-'+p.config.id+'-'+p.key.slice(0,8)+'.zip';
 const target=join(archive,filename),sha256=hash(bytes);
 if(!existsSync(target)||hash(await readFile(target))!==sha256)await publish(target,bytes);
 if(hash(await readFile(target))!==sha256)throw Error('Archive verification failed');
 return {id:p.config.id,key:p.key,voice:p.voice,name,filename,sha256,reference:r.clips[0].reference,
  bytes:bytes.length,count:files.length,clipping:r.clips.filter(c=>c.clipped).map(c=>c.id),status:'待听审'};
}
async function start(){
 await mkdir(runDir,{recursive:true});await mkdir(archive,{recursive:true});
 const release=await lock();
 const status={pid:process.pid,state:'running',started:Date.now(),total:cast.length,packages:[],failed:[],active:null};
 let saving=Promise.resolve();
 function update(message){
  const data={...structuredClone(status),message,updated:Date.now()};
  const rows=['名将本地配音 · '+({running:'制作中',finished:'候选已生成',issues:'有待处理项',paused:'已暂停',blocked:'已中断'})[data.state],
    '更新于 '+new Date(data.updated).toLocaleString('zh-CN'),
    '已生成候选 '+data.packages.length+' / '+data.total+' 套，共 '+data.packages.length*29+' / '+data.total*29+' 句',
    data.active?'当前处理 '+data.active+' · '+message:message,
    '生成与听审分别记录，未自动覆盖游戏声音。','',
    ...data.failed.map(r=>'待处理 '+r.name+' '+r.error),
    ...data.packages.map(r=>r.name+'   '+r.count+' 句   '+(r.clipping.length?'需复核削波':'待听审')+'   '+r.filename)];
  saving=saving.then(async()=>{
   await saveJSON(stateFile,data);
   await publish(join(archive,'生成进度.txt'),'\ufeff'+rows.join('\r\n'));
  }).catch(e=>console.error('Progress:',e.message));
  return saving;
 }
 try{
  const env=readiness();if(!env.ready)throw Error('缺少依赖 '+env.missing.join(','));
  if(!existsSync(input)){
   const source=process.argv[2];
   await saveJSON(input,productionPlans(source?await readJSON(resolve(source)):sunCePlan()));
  }
  const plans=await readJSON(input);
  if(plans.length!==cast.length||new Set(plans.map(p=>p.config.id)).size!==cast.length)throw Error('Duplicate or incomplete roster');
  for(const p of plans)if(packPlan(p.config,p.lines,p.directions).key!==p.key)throw Error('Invalid plan '+p.config.id);
  let failures=0;
  for(const p of plans){
   if(existsSync(join(runDir,'pause'))){status.state='paused';await update('在人物之间暂停，已生成的录音均已保留。');return;}
   const id=p.config.id,name=roster.get(id);
   status.active=name;await update('正在核对缓存');
   console.log(new Date().toISOString(),id,name);
   try{
    const record=await render(p.config,stage=>{void update(stage);},p.lines,p.directions);
    const result=await acceptCandidate(p,record);
    if(status.packages.some(r=>r.reference===result.reference))throw Error('声线参考与已完成的人物重复');
    status.packages.push(result);failures=0;
   }catch(e){
    failures++;
    status.failed.push({id,name,error:e.message});console.error(id,e.message);
    if(failures>=3||/显存不足|ENOSPC|已有其他声线任务|CUDA is unavailable/.test(e.message))throw e;
   }
   status.active=null;await update('已记录 '+name+' 的结果');
  }
  status.state=status.failed.length?'issues':'finished';
  await update('本轮制作已结束。');
 }catch(e){
  status.state='blocked';await update(e.message);throw e;
 }finally{await saving;await release();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 start().catch(e=>{console.error(e.message);process.exitCode=1;});
}
