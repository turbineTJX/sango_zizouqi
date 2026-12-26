import {readFile,writeFile,mkdir,copyFile,rename} from 'node:fs/promises';
import {resolve,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {OFFICER_CATALOG,OFFICER_BY_ID} from '../officer-catalog.mjs';
import {OFFICER_ART_SOURCE_KEYS as OFFICER_ART_KEYS,OFFICER_ART_SOURCES as OFFICER_ART_SCENES,OFFICER_ART_FORMAT_VERSION,OFFICER_ART_LEGACY_VERSION} from '../officer-art-scenes.mjs';
import {run,officerArtSnapshot,officerArtJobs,officerArtRole,pngInfo} from './officer-art.mjs';
import {batchPath,currentIndex,openIds,heldJobs} from './officer-art-holds.mjs';
import {OFFICER_ASSET_ROOT,artWorkspacePath,resolveArtWorkspacePath} from '../asset-workspace.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),base=OFFICER_ASSET_ROOT,dir=resolve(base,'batches');
const readJSON=async p=>JSON.parse(await readFile(p,'utf8'));
const optional=async(p,fallback)=>{try{return await readJSON(p);}catch(e){if(e.code==='ENOENT')return fallback;throw e;}};
const writeJSON=async(p,value)=>{await mkdir(dirname(p),{recursive:true});await writeFile(p+'.incoming',JSON.stringify(value,null,2)+'\n');await rename(p+'.incoming',p);};
const hash=b=>createHash('sha256').update(b).digest('hex');
const rel=artWorkspacePath;
export function selectOfficers(manifest,priority,catalog,limit,parked=new Set()){
 if(!Number.isInteger(limit)||limit<1||limit>12)throw Error('每批人数须为1至12');
 const ids=[...new Set([...priority,...catalog.map(o=>o.id)])];
 return ids.filter(id=>!parked.has(id)&&catalog.some(o=>o.id===id)&&!OFFICER_ART_KEYS.every(s=>manifest[id]?.[s])).slice(0,limit);
}
function counts(batch){return batch.jobs.reduce((a,j)=>(a[j.status]=(a[j.status]||0)+1,a),{});}
function reportBatch(b){console.log(JSON.stringify({id:b.id,status:b.status,officerIds:b.officerIds,jobs:b.jobs.length,counts:counts(b),file:rel(batchPath(b.id))},null,2));return b;}
async function loadBatch(id){const b=await readJSON(batchPath(id));if(![OFFICER_ART_FORMAT_VERSION,OFFICER_ART_LEGACY_VERSION].includes(b.formatVersion))throw Error('未知批次规范，先复核旧候选素材');return b;}
export function batchJobStatus(j,manifest,holds=heldJobs([j],manifest)){
 if(manifest[j.officerId]?.[j.scene])return 'complete';
 const held=holds.get(j.officerId+':'+j.scene);
 if(held)return held;
 if(j.roleNeedsReview)return 'blocked-role';
 if(j.candidate)return j.candidate.referenceSha256!==j.referenceSha256?'stale-identity':'candidate';
 return j.scene==='neutral'||manifest[j.officerId]?.neutral?'pending':'blocked-master';
}
export function updateBatchStatus(b,manifest){
 const holds=heldJobs(b.jobs,manifest);
 for(const j of b.jobs)j.status=batchJobStatus(j,manifest,holds);
 const missing=b.jobs.filter(j=>j.status!=='complete');
 b.status=!missing.length?'complete':missing.every(j=>j.status==='deferred'||j.status==='deferred-master')?'deferred':'active';
 return b;
}
function pendingHolds(b){
 return b.jobs.filter(j=>j.status==='deferred').map(j=>({batch:b.id,officerId:j.officerId,name:j.name,scene:j.scene,...j.hold}));
}
async function refreshBatch(b,manifest){
 const fresh=new Map((await officerArtJobs(b.officerIds)).map(j=>[j.id,j]));
 if(b.formatVersion!==OFFICER_ART_FORMAT_VERSION){
  b.previousFormat={formatVersion:b.formatVersion,jobs:b.jobs};
  b.formatVersion=OFFICER_ART_FORMAT_VERSION;b.jobs=[...fresh.values()].map(j=>({...j,candidate:null,attempts:[]}));
 }
 for(const j of b.jobs)Object.assign(j,fresh.get(j.id));
 updateBatchStatus(b,manifest);await writeJSON(batchPath(b.id),b);return b;
}
async function identities(){return optional(resolve(base,'identities.json'),{});}
// Keep the original jobs and their references in the original batch, including across restarts.
async function openBatches(index,manifest){
 const batches=[];
 for(const id of openIds(index)){
  const b=await loadBatch(id);
  if(b.formatVersion!==OFFICER_ART_FORMAT_VERSION)await refreshBatch(b,manifest);
  else updateBatchStatus(b,manifest);
  if(b.status!=='complete')batches.push(b);
 }
 return batches;
}
export async function runBatch(args=process.argv.slice(2)){
 const [command='status',...rest]=args;
 if(command==='plan'){
  const index=await currentIndex(),manifest=await officerArtSnapshot();
  const open=await openBatches(index,manifest);
  const active=open.find(b=>b.status==='active');
  index.active=active?.id||null;
  index.parked=open.filter(b=>b!==active).map(b=>b.id);
  if(active){
   const batch=await refreshBatch(active,manifest);
   await writeJSON(resolve(dir,'index.json'),index);
   return reportBatch(batch);
  }
  const flag=rest.indexOf('--limit'),limit=flag<0?3:Number(rest[flag+1]),direction=await readJSON(resolve(base,'art-direction.json'));
  const officerIds=selectOfficers(manifest,direction.priority,OFFICER_CATALOG,limit,new Set(open.flatMap(b=>b.officerIds)));
  if(!officerIds.length){
   await writeJSON(resolve(dir,'index.json'),index);
   const holds=open.flatMap(pendingHolds);
   console.log(JSON.stringify({status:holds.length?'needs-review':'complete',holds,officers:OFFICER_CATALOG.length,jobs:OFFICER_CATALOG.length*OFFICER_ART_KEYS.length}));
   return null;
  }
  const id='batch-'+String(index.batches.length+1).padStart(4,'0'),jobs=await officerArtJobs(officerIds);
  const b={version:1,id,status:'active',formatVersion:OFFICER_ART_FORMAT_VERSION,styleVersion:direction.styleVersion,officerIds,jobs:jobs.map(j=>({...j,candidate:null,attempts:[]}))};
  await writeJSON(batchPath(id),b);index.active=id;index.batches.push(id);await writeJSON(resolve(dir,'index.json'),index);return reportBatch(b);
 }
 if(command==='defer'||command==='release'){
  const [id,officerId,scene,reason]=rest,index=await currentIndex();
  if(index.active!==id&&!index.parked?.includes(id))throw Error('只能处理进行中或暂缓的批次');
  const manifest=await officerArtSnapshot(),b=await refreshBatch(await loadBatch(id),manifest);
  const j=b.jobs.find(j=>j.officerId===officerId&&j.scene===scene);
  if(!j||j.status==='complete')throw Error('只能处理批次内未完成的母图');
  if(command==='defer'){
   if(!['moderation','quality','reference'].includes(reason))throw Error('只允许暂缓单图审核、质量或参考问题');
   if(j.status==='deferred-master')throw Error('站立图暂缓已包含此动作');
   if(j.hold&&j.hold.reason!==reason)throw Error('该图已有暂缓原因，须先复核');
   j.hold??={reason,since:new Date().toISOString()};
  }else{
   if(!j.hold||reason!=='--reviewed')throw Error('仅在问题已解决并明确复核后使用 --reviewed');
   (j.holdHistory??=[]).push({...j.hold,resolved:new Date().toISOString()});
   delete j.hold;
  }
  updateBatchStatus(b,manifest);
  await writeJSON(batchPath(id),b);return reportBatch(b);
 }
 if(command==='record'){
  const [id,resultFile]=rest,b=await refreshBatch(await loadBatch(id),await officerArtSnapshot()),r=await readJSON(resolve(resultFile));
  const j=b.jobs.find(j=>j.officerId===r.officerId&&j.scene===r.scene);if(!j)throw Error('生成结果不属于此批次');
  if(j.status==='deferred'||j.status==='deferred-master')throw Error('暂缓项及其依赖动作不能登记新候选');
  if(!officerArtRole(j.officerId))throw Error('先依据身份与传记记录该人物美术类型，再生成和登记候选');
  if(j.status==='complete')throw Error('已完成素材不重复生成或覆盖');
  if(typeof r.prompt!=='string'||!r.prompt.trim()||typeof r.file!=='string'||r.file.startsWith('data:'))throw Error('须记录实际提示词和生成器保存的PNG路径；不能把data URL当成路径');
  const bytes=await readFile(resolve(r.file)),info=pngInfo(bytes,j.scene),sha256=hash(bytes),masters=await identities(),master=masters[j.officerId],manifest=await officerArtSnapshot(),referenceSha256=j.scene==='neutral'?master?.sha256||null:manifest[j.officerId]?.neutral?.sha256||null;
  if(j.scene!=='neutral'&&!master?.approved)throw Error('先审阅并接入站立母图');
  if(referenceSha256!==(r.referenceSha256||null))throw Error('生成时的参考哈希与当前身份或站立母图不一致');
  for(const ref of r.referenceInputs||[])if(hash(await readFile(resolve(ref.file)))!==ref.sha256)throw Error('实际生成参考输入的哈希不一致');
  if(j.candidate?.sha256===sha256)return b;
  if(j.candidate&&!rest.includes('--replace'))throw Error('更换候选素材须使用--replace并记录新实际提示词');
  const target=resolve(base,'candidates',id,j.officerId,j.scene+'-'+String(j.attempts.length+1).padStart(2,'0')+'.png');await mkdir(dirname(target),{recursive:true});await copyFile(resolve(r.file),target);
  j.candidate={file:rel(target),sha256,...info,prompt:r.prompt,referenceSha256,resultRecord:resolve(resultFile),referenceInputs:r.referenceInputs||[],...(r.crops?{crops:r.crops}:{}),tool:'built-in-imagegen'};j.attempts.push({sha256,file:rel(target)});j.status='candidate';await writeJSON(batchPath(id),b);console.log(`${j.name} · ${j.label} 已记录候选原图`);return b;
 }
 if(command==='accept'){
  const [id]=rest,b=await refreshBatch(await loadBatch(id),await officerArtSnapshot());if(!rest.includes('--reviewed'))throw Error('目视检查身份、中性神态、自然姿态、画幅和透明边缘后，加--reviewed登记');
  const scope=flag=>{const i=rest.indexOf(flag);return i<0?null:(rest[i+1]||'').split(',');},officers=scope('--officers'),scenes=scope('--scenes');
  const selected=b.jobs.filter(j=>j.status==='candidate'&&(!officers||officers.includes(j.officerId))&&(!scenes||scenes.includes(j.scene))).sort((a,b)=>(a.scene!=='neutral')-(b.scene!=='neutral'));
  for(const j of selected){
   const c=j.candidate,bytes=await readFile(resolveArtWorkspacePath(c.file));if(hash(bytes)!==c.sha256)throw Error('候选图在审阅后被改变');pngInfo(bytes,j.scene);
   const masters=await identities(),manifest=await officerArtSnapshot(),referenceSha256=j.scene==='neutral'?masters[j.officerId]?.sha256||null:manifest[j.officerId]?.neutral?.sha256||null;
   if(referenceSha256!==c.referenceSha256)throw Error('身份或站立母图已改变，先重新审阅候选图');
   const promptFile=resolve(dir,id+'-'+j.officerId+'-'+j.scene+'-prompt.txt');await writeFile(promptFile,c.prompt+'\n');
   const cropFile=resolve(dir,id+'-'+j.officerId+'-'+j.scene+'-crops.json');if(c.crops)await writeJSON(cropFile,c.crops);
   await run(['import',j.officerId,j.scene,resolveArtWorkspacePath(c.file),'--approve','--prompt-file',promptFile,...(c.crops?['--crop-file',cropFile]:[]),...(c.resultRecord?['--source-record',c.resultRecord]:[])]);
   j.status='complete';await writeJSON(batchPath(id),b);
  }
  await refreshBatch(b,await officerArtSnapshot());console.log(JSON.stringify({id:b.id,status:b.status,counts:counts(b)}));return b;
 }
 if(command==='finish'){
  const [id]=rest,b=await refreshBatch(await loadBatch(id),await officerArtSnapshot());if(b.status!=='complete')throw Error('此批次还有未完成任务：'+JSON.stringify(counts(b)));
  const index=await currentIndex();if(index.active===id)index.active=null;index.parked=index.parked?.filter(key=>key!==id);await writeJSON(resolve(dir,'index.json'),index);await run(['plan','--all']);await run(['gallery']);console.log(JSON.stringify({id,status:'complete',images:b.jobs.length}));return b;
 }
 if(command==='review'){
  const [id]=rest,manifest=await officerArtSnapshot(),b=await refreshBatch(await loadBatch(id),manifest),portraits=rest.includes('--portraits'),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
  const cards=b.officerIds.map(officerId=>`<section><h2>${esc(OFFICER_BY_ID[officerId].name)}</h2><div class="grid">${b.jobs.filter(j=>j.officerId===officerId&&(!portraits||j.scene==='neutral')).map(j=>{const e=j.status==='complete'?manifest[officerId]?.[j.scene]:j.candidate,src=e?.url?e.url.replace('./assets/','../../'):e?.file?'../../'+e.file.replace('assets/',''):null,s=OFFICER_ART_SCENES[j.scene];return `<figure class="${s.width>s.height?'wide':s.height/s.width>1.7?'standee':'tall'}"><figcaption>${esc(j.label)} · ${esc(j.status)}${e?' · '+e.width+'×'+e.height:''}</figcaption>${src?`<a class="image ${e.transparent?'alpha':''}" style="aspect-ratio:${e.width}/${e.height}" href="${src}" target="_blank"><img src="${src}" alt="${esc(j.name+' '+j.label)}"></a>`:'<div class="empty">待生成</div>'}</figure>`;}).join('')}</div></section>`).join('');
  const file=resolve(dir,id+'-review.html');await writeFile(file,`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>人物素材审阅</title><style>body{background:#142521;color:#eee1c8;font:15px system-ui;margin:24px}.grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:24px 16px;align-items:start}.tall{grid-column:span 2}.standee{grid-column:span 1}.wide{grid-column:span 3}figure{margin:0}figcaption{padding:10px 0}.image{display:block}.image img{width:100%;height:100%;object-fit:contain;display:block}.alpha{background:repeating-conic-gradient(#ddd 0% 25%,#aaa 0% 50%) 0/20px 20px}.empty{height:80px;background:#213a32;display:grid;place-items:center}${portraits?'.officers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}.officers .grid{display:block}':''}@media(max-width:700px){.grid,.officers{grid-template-columns:repeat(2,1fr)}.wide{grid-column:span 2}.tall{grid-column:span 1}}</style><h1>${id} 人物素材审阅</h1><p>检查身份、自然中性神态、手部与装备、场景构图和完整画幅。候选图不会因生成完成自动进入游戏。</p><main class="officers">${cards}</main></html>`);console.log(rel(file));return file;
 }
 if(command==='status'){
  const manifest=await officerArtSnapshot(),index=await currentIndex(),complete=Object.values(manifest).reduce((n,s)=>n+OFFICER_ART_KEYS.filter(k=>s[k]).length,0),active=index.active?await refreshBatch(await loadBatch(index.active),manifest):null;
  const holds=(await openBatches(index,manifest)).flatMap(pendingHolds);
  const result={officers:OFFICER_CATALOG.length,jobs:OFFICER_CATALOG.length*OFFICER_ART_KEYS.length,complete,remaining:OFFICER_CATALOG.length*OFFICER_ART_KEYS.length-complete,holds,actualImages:new Set(Object.values(manifest).flatMap(s=>Object.values(s).map(e=>e.url))).size,completedOfficers:OFFICER_CATALOG.filter(o=>OFFICER_ART_KEYS.every(s=>manifest[o.id]?.[s])).length,active:active?{id:active.id,officerIds:active.officerIds,counts:counts(active)}:null};console.log(JSON.stringify(result,null,2));return result;
 }
 throw Error('命令：plan [--limit 3] / defer <批次> <人物ID> <母图> <moderation|quality|reference> / release <批次> <人物ID> <母图> --reviewed / record <批次> <结果JSON> / review <批次> / accept <批次> --reviewed [--scenes neutral] / finish <批次> / status');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await runBatch();
