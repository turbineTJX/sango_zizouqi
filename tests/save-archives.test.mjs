import test from 'node:test';
import assert from 'node:assert/strict';
import {ARCHIVE_PREFIX,AUTOMATIC_SAVES,writeArchive,readArchive,readArchiveBytes,listArchives,deleteArchive,archivesMarkup} from '../save-archives.mjs';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay} from './helpers/auto-domestic-campaign.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {historicalBattleDraft} from '../historical-battle-library.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {createMapDocument} from '../battle-map-document.mjs';
import {BATTLE_MAPS} from '../data/design/battle-maps.mjs';
import {applyMapToDraft} from '../battle-map-library.mjs';
import {createScenario} from './helpers/scenarios.mjs';
import {validateSave,lockDeployment,stepBattle} from '../engine.mjs';
function memory(){
 const entries=new Map();let revision=0;
 return {
  entryVersions:()=>new Map([...entries].map(([k,e])=>[k,e.version])),
  getItemWithVersion:k=>entries.get(k)??{raw:null,version:null},
  getItem:k=>entries.get(k)?.raw??null,
  setItem:(k,raw)=>entries.set(k,{raw,version:String(++revision)}),removeItem:k=>entries.delete(k)
 };
}
const validate=value=>value.campaign?validateCampaign(value):validateSave(value);
test('named snapshots survive automatic saves, new games and independent loads',async()=>{
 const storage=memory(),a=newCampaign(1,'guandu-200','yuan'),b=newCampaign(2,'heroes-251','sunce');
 const one=await writeArchive(storage,{name:'河北开局',data:serializeCampaign(a)},validate),two=await writeArchive(storage,{name:'江东开局',data:serializeCampaign(b)},validate);
 storage.setItem(AUTOMATIC_SAVES[0].key,serializeCampaign(b));
 const rows=await listArchives(storage,validate);assert.equal(rows.length,3);assert.equal(rows[0].automatic,true);
 assert.equal(rows.find(x=>x.key===one).faction,'袁绍');assert.equal(rows.find(x=>x.key===two).scenario,'英雄集结');
 assert.equal((await readArchive(storage,one,validate)).campaign.playerFaction,'yuan');assert.equal((await readArchive(storage,two,validate)).campaign.playerFaction,'sunce');
 const loaded=await readArchive(storage,one,validate);loaded.gold=0;assert.equal((await readArchive(storage,one,validate)).gold,a.gold);
});
test('overwrite and deletion affect only the selected manual slot',async()=>{
 const storage=memory(),a=newCampaign(3,'guandu-200'),data=serializeCampaign(a);
 const one=await writeArchive(storage,{name:'甲',data},validate),two=await writeArchive(storage,{name:'乙',data},validate),before=storage.getItem(two);
 beginExecution(a);advanceCampaignDay(a);await writeArchive(storage,{key:one,name:'甲',data:serializeCampaign(a)},validate);
 assert.equal((await readArchive(storage,one,validate)).campaign.day,2);assert.equal(storage.getItem(two),before);
 await deleteArchive(storage,one);assert.equal(storage.getItem(one),null);assert.equal(storage.getItem(two),before);
 await assert.rejects(async()=>await deleteArchive(storage,AUTOMATIC_SAVES[0].key));
});
test('storage quota failure and invalid input preserve an existing slot',async()=>{
 const storage=memory(),data=serializeCampaign(newCampaign(4,'guandu-200')),key=await writeArchive(storage,{name:'保留',data},validate),before=storage.getItem(key);
 await assert.rejects(async()=>await writeArchive(storage,{key,name:'',data},validate));await assert.rejects(async()=>await writeArchive(storage,{key,name:'损坏',data:'{}'},validate));
 storage.setItem=()=>{throw new DOMException('full','QuotaExceededError');};await assert.rejects(async()=>await writeArchive(storage,{key,name:'新名称',data},validate),/full/);assert.equal(storage.getItem(key),before);
});
test('corrupt and incompatible entries remain listed without hiding valid saves',async()=>{
 const storage=memory(),data=serializeCampaign(newCampaign(5,'guandu-200'));await writeArchive(storage,{name:'正常',data},validate);
 storage.setItem(ARCHIVE_PREFIX+'broken','{');const old=JSON.parse(data);old.campaign.version=0;
 storage.setItem(AUTOMATIC_SAVES[0].key,JSON.stringify(old));const rows=await listArchives(storage,validate);
 assert.equal(rows.filter(x=>x.error).length,2);assert.equal(rows.filter(x=>!x.error).length,1);
 await assert.rejects(async()=>await readArchive(storage,ARCHIVE_PREFIX+'broken',validate));await assert.rejects(async()=>await readArchive(storage,'unrelated-key',validate));
 assert.match(archivesMarkup(rows),/data-action="archive-load"[^>]*disabled/);
});
test('names are escaped in the archive interface',async()=>{
 const storage=memory(),data=serializeCampaign(newCampaign(6,'guandu-200'));await writeArchive(storage,{name:'<img src=x onerror=alert(1)>',data},validate);
 const html=archivesMarkup(await listArchives(storage,validate),{canSave:true,name:'" autofocus onfocus="alert(1)'});assert.ok(!html.includes('<img'));assert.ok(html.includes('&lt;img'));assert.ok(html.includes('&quot; autofocus'));
});

test('首页导出按所选记录读取，其他窗口换档后重新选择，损坏原件保持原样',async()=>{
 const key=ARCHIVE_PREFIX+'picked',broken=AUTOMATIC_SAVES[0].key;
 const payload=serializeCampaign(newCampaign(7,'guandu-200','yuan'));
 const wrapped=JSON.stringify({version:1,name:'袁绍备份',savedAt:1,data:payload});
 const values=new Map([[key,{raw:wrapped,version:'a'}],[broken,{raw:'{',version:'b'}]]);
 const storage={entryVersions:async()=>new Map([...values].map(([id,v])=>[id,v.version])),getItemWithVersion:async id=>values.get(id)||{raw:null,version:null}};
 const rows=await listArchives(storage,validate),selected=rows.find(row=>row.key===key);
 const markup=archivesMarkup(rows,{exporting:true});
 assert.match(markup,/data-action="archive-export"/);assert.match(markup,/data-action="archive-backup"/);
 assert.doesNotMatch(markup,/data-action="archive-(load|delete|create|overwrite)"/);
 assert.equal(JSON.parse(await readArchiveBytes(storage,key,selected.version)).data,payload);
 assert.equal(await readArchiveBytes(storage,broken,rows.find(row=>row.key===broken).version),'{');
 values.set(key,{raw:wrapped,version:'c'});
 await assert.rejects(readArchiveBytes(storage,key,selected.version));
 await assert.rejects(readArchive(storage,key,validate,{expectedVersion:selected.version}));
 const updated=(await listArchives(storage,validate)).find(row=>row.key===key);
 assert.equal((await readArchive(storage,key,validate,{expectedVersion:updated.version})).campaign.playerFaction,'yuan');
 values.delete(key);await assert.rejects(readArchiveBytes(storage,key,updated.version));
});
test('a manual battle snapshot resumes the current real engine deterministically',async()=>{
 const storage=memory(),state=createScenario('field',917);lockDeployment(state.battle);for(let i=0;i<18;i++)stepBattle(state.battle);
 const key=await writeArchive(storage,{name:'战中',data:JSON.stringify(state)},validate),loaded=await readArchive(storage,key,validate);
 for(let i=0;i<20;i++){stepBattle(state.battle);stepBattle(loaded.battle);}assert.deepEqual(loaded.battle,state.battle);
});

test('slow validation rejects an automatic or named slot replaced after its initial read',async()=>{
 const raw=JSON.stringify(generateBattle(defaultCustomBattle()));
 for(const [key,bytes] of [[AUTOMATIC_SAVES[1].key,raw],[ARCHIVE_PREFIX+'race',JSON.stringify({version:1,name:'战役',savedAt:1,data:raw})]]){
  let version='a';
  const storage={getItemWithVersion:async()=>({raw:bytes,version}),entryVersions:async()=>new Map([[key,version]])};
  const inspect=async(data,manual)=>{
   const state=validate(JSON.parse(manual?JSON.parse(data).data:data));
   version='b';return {state};
  };
  await assert.rejects(readArchive(storage,key,validate,{inspect,expectedVersion:'a'}),/存档已更新/);
  assert.ok((await readArchive(storage,key,validate,{expectedVersion:'b'})).battle);
 }
});

test('archive summaries reuse only committed unchanged slots and notice another connection changing bytes',async()=>{
 const data=new Map(),versions=new Map(),reads=new Map();let revision=0,validations=0;
 const storage={entryVersions:async()=>new Map(versions),getItemWithVersion:async key=>{reads.set(key,(reads.get(key)||0)+1);await Promise.resolve();return {raw:data.get(key),version:versions.get(key)};}};
 const validator=value=>{validations++;if(!value?.campaign)throw Error('invalid');return value;};
 const put=(key,day)=>{data.set(key,JSON.stringify({version:1,name:key,savedAt:day,data:JSON.stringify({campaign:{scenarioId:'guandu-200',playerFaction:'cao',day},turn:1})}));versions.set(key,String(++revision));};
 const one=ARCHIVE_PREFIX+'one',two=ARCHIVE_PREFIX+'two';put(one,1);put(two,2);
 const [a,b]=await Promise.all([listArchives(storage,validator),listArchives(storage,validator)]);
 assert.equal(validations,2);assert.equal(reads.get(one),1);assert.equal(reads.get(two),1);a[0].name='poison';assert.notEqual(b[0].name,'poison');
 put(one,3);const rows=await listArchives(storage,validator);assert.equal(validations,3);assert.match(rows.find(r=>r.key===one).progress,/200年1月3日/);assert.equal(reads.get(two),1);
 data.set(two,'{');versions.set(two,String(++revision));assert.ok((await listArchives(storage,validator)).find(r=>r.key===two).error);
 data.delete(one);versions.delete(one);assert.deepEqual((await listArchives(storage,validator)).map(r=>r.key),[two]);
});

test('历史战役与自建地图的旧命名档按保存地图显示，保留玩家原名与原始数据',async()=>{
 const storage=memory();
 const document=createMapDocument(BATTLE_MAPS['plain-open']);document.name='东岸 & 西港';
 const drafts=[historicalBattleDraft('chibi'),historicalBattleDraft('hefei'),applyMapToDraft(defaultCustomBattle(),document),defaultCustomBattle()];
 const names=[BATTLE_MAPS.chibi.name,BATTLE_MAPS.hefei.name,document.name,'自由对战'];
 for(const [i,draft] of drafts.entries()){
  const state=generateBattle(draft),raw=JSON.stringify(state);
  const key=ARCHIVE_PREFIX+'older-'+i,oldName='布阵方案 '+(i+1);
  const stored=JSON.stringify({version:1,name:oldName,savedAt:1,data:raw});storage.setItem(key,stored);
  const row=(await listArchives(storage,validate)).find(r=>r.key===key);
  assert.equal(row.name,oldName);assert.equal(row.scenario,names[i]);assert.equal(row.error,null);
  assert.deepEqual((await readArchive(storage,key,validate)).testScenario,state.testScenario);
  assert.equal(storage.getItem(key),stored);
 }
});
