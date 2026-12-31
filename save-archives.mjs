import {toolFace} from './page-visuals.mjs';
import {battleDay} from './player-time.mjs';
import {NATIONAL_FACTIONS,nationalScenario,campaignDate} from './national-scenarios.mjs';
import {savedBattleScenario} from './scenario-catalog.mjs';

import {ARCHIVE_PREFIX,HISTORY_SAVE_KEY,SAVE_KEY,isSaveKey} from './save-storage.mjs';
export {ARCHIVE_PREFIX};
export const AUTOMATIC_SAVES=[
 {key:SAVE_KEY,name:'普通模式 · 自动存档'},
 {key:HISTORY_SAVE_KEY,name:'战役模式 · 自动存档'},
];
const cleanName=name=>String(name??'').trim().slice(0,40);
// Retain small validated summaries, never manual save payloads. The storage
// token changes atomically with its bytes, including writes from other windows.
const summaryCaches=new WeakMap();
export function archiveSummary(state){
 if(state.campaign){
  const c=state.campaign,stage=state.finished?'已结束':state.battle?'交战第 '+battleDay(state.battle.tick)+' 天':c.phase==='planning'?'筹划中':'执行中';
  return {mode:'普通模式',scenario:nationalScenario(c.scenarioId)?.name||'中原征途',faction:NATIONAL_FACTIONS[c.playerFaction]?.name||'曹操',progress:`${campaignDate(state)} · ${stage}`};
 }
 const scenario=savedBattleScenario(state.testScenario);
 return {mode:'战役模式',scenario:scenario?.name||'独立战斗',faction:'',progress:state.report?'战役结束':state.battle?`${state.battle.deploymentLocked?'战斗':'布阵'} · 第 ${battleDay(state.battle.tick)} 天`:'待命'};
}
export function inspectArchiveRaw(raw,manual,validate){
 const value=JSON.parse(raw);let payload=value,name,savedAt;
 if(manual){
  if(value?.version!==1||typeof value.name!=='string'||!Number.isFinite(value.savedAt)||typeof value.data!=='string')throw Error('存档不兼容或已损坏，请重新开始');
  payload=JSON.parse(value.data);name=cleanName(value.name)||'未命名存档';savedAt=value.savedAt;
 }
 const state=validate(payload);return {state,summary:archiveSummary(state),...(manual?{name,savedAt}:{})};
}
export async function readArchiveBytes(storage,key,expectedVersion){
 if(!isSaveKey(key))throw new Error('无效存档');
 const {raw,version}=await storage.getItemWithVersion(key);
 if(raw==null||expectedVersion!==undefined&&expectedVersion!==version)throw new Error('存档已更新，请重新选择');
 return raw;
}
export async function readArchiveSnapshot(storage,key,validate,{inspect,expectedVersion}={}){
 const raw=await readArchiveBytes(storage,key,expectedVersion);
 const manual=key.startsWith(ARCHIVE_PREFIX);
 const {state}=inspect?await inspect(raw,manual,true):inspectArchiveRaw(raw,manual,validate);
 if(expectedVersion!==undefined&&(await storage.entryVersions()).get(key)!==expectedVersion)throw new Error('存档已更新，请重新选择');
 return {state,raw};
}
export async function readArchive(storage,key,validate,options){
 return (await readArchiveSnapshot(storage,key,validate,options)).state;
}
export async function listArchives(storage,validate,{inspect}={}){
 const versions=await storage.entryVersions();
 let validators=summaryCaches.get(storage);
 if(!validators)summaryCaches.set(storage,validators=new WeakMap());
 let cache=validators.get(validate);
 if(!cache)validators.set(validate,cache=new Map());
 for(const key of cache.keys())if(!versions.has(key))cache.delete(key);

 const rows=await Promise.all([...versions].filter(([key])=>isSaveKey(key)).map(async ([key,token])=>{
  const cached=cache.get(key);
  if(cached?.token===token)return {...await cached.row};
  const automatic=AUTOMATIC_SAVES.find(x=>x.key===key);
  const entry={key,automatic:!!automatic,name:automatic?.name||'无法识别的手动存档',savedAt:null,version:token};
  const row=(async()=>{
   try{
    const {raw,version}=await storage.getItemWithVersion(key);
    entry.version=version;
    const checked=inspect?await inspect(raw,!automatic,false):inspectArchiveRaw(raw,!automatic,validate);
    return {...entry,...(!automatic?{name:checked.name,savedAt:checked.savedAt}:{}),...checked.summary,error:null};
   }catch{return {...entry,error:'版本不兼容或数据损坏，请重新开始'};}
  })();
  cache.set(key,{token,row});
  const result=await row;
  if((result.error||result.version!==token)&&cache.get(key)?.row===row)cache.delete(key);
  return {...result};
 }));
 return rows.sort((a,b)=>Number(b.automatic)-Number(a.automatic)||(b.savedAt||0)-(a.savedAt||0)||a.key.localeCompare(b.key));
}
export async function writeArchive(storage,{name,data,key=null,expectedVersion},validate,{inspect}={}){
 const title=cleanName(name);if(!title)throw new Error('请输入存档名称');
 if(inspect)await inspect(data,false,false);else validate(JSON.parse(data));
 if(key&&(!isSaveKey(key)||!key.startsWith(ARCHIVE_PREFIX)))throw new Error('请选择已有手动存档');
 if(key&&expectedVersion===null)throw new Error('请选择已有手动存档');
 if(key&&expectedVersion===undefined){
  expectedVersion=(await storage.entryVersions()).get(key);
  if(expectedVersion===undefined)throw new Error('请选择已有手动存档');
 }
 const target=key||ARCHIVE_PREFIX+crypto.randomUUID();
 // One atomic write: quota failures leave the previous save intact.
 await storage.setItem(target,JSON.stringify({version:1,name:title,savedAt:Date.now(),data}),{expectedVersion});
 return target;
}
export async function deleteArchive(storage,key,{expectedVersion}={}){
 if(!isSaveKey(key)||!key.startsWith(ARCHIVE_PREFIX))throw new Error('只能删除手动存档');
 await storage.removeItem(key,{expectedVersion});
}
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function archivesMarkup(entries,{canSave=false,exporting=false,name=''}={}){
 const exportButton=row=>row.error?`<button class="button secondary" data-action="archive-backup" data-key="${esc(row.key)}">备份原件</button>`:`<button class="button primary" data-action="archive-export" data-key="${esc(row.key)}">${toolFace('导出')}</button>`;
 const buttons=row=>exporting?exportButton(row):`<button class="button primary" data-action="archive-load" data-key="${esc(row.key)}" ${row.error?'disabled':''}>读取</button>${row.error?exportButton(row):''}${!row.automatic?`${canSave?`<button class="button secondary" data-action="archive-overwrite" data-key="${esc(row.key)}">覆盖保存</button>`:''}<button class="text-button" data-action="archive-delete" data-key="${esc(row.key)}">删除</button>`:''}`;
 const cards=rows=>rows.map(row=>`<article class="archive-card" data-archive-key="${esc(row.key)}"><div><h3>${esc(row.name)}</h3><p>${row.error?esc(row.error):`${esc(row.mode)} · ${esc(row.scenario)}${row.faction?' · '+esc(row.faction):''}<br>${esc(row.progress)}`}</p>${row.automatic?'':`<small>${row.savedAt?esc(new Date(row.savedAt).toLocaleString('zh-CN')):'保存时间未知'}</small>`}</div><div class="archive-buttons">${buttons(row)}</div></article>`).join('');
 return `${canSave?`<div class="archive-create"><label for="archive-name">新存档名称</label><input id="archive-name" maxlength="40" value="${esc(name)}"><button class="button primary" data-action="archive-create">新建存档</button></div>`:''}<h3>手动存档</h3><div class="archive-list">${cards(entries.filter(e=>!e.automatic))||'<p class="archive-empty">暂无手动存档</p>'}</div><h3>自动存档</h3><div class="archive-list">${cards(entries.filter(e=>e.automatic))||'<p class="archive-empty">暂无自动存档</p>'}</div>`;
}
