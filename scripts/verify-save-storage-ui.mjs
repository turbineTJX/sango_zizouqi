import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {chromium} from 'playwright';
import {newCampaign,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';

const out=resolve('.local/save-storage-verification-'+Date.now());await mkdir(out,{recursive:true});
const input=process.argv.find(a=>a.startsWith('--save='))?.slice(7);
const state=input?validateCampaign(JSON.parse(await readFile(input,'utf8'))):newCampaign(20261024,'guandu-200','cao',{allAI:true});
// Compaction can keep the day-41 snapshot well below localStorage's quota.
// Continue the same unmodified game, then check the actual limit in the browser.
let raw=serializeCampaign(state);
if(!input){
 while(state.campaign.day<41||raw.length<=5*1024*1024){
  const day=state.campaign.day;
  assert.ok(day<1081&&!state.finished,'No naturally oversized save in the observation window');
  advanceCampaignDay(state);assert.equal(state.campaign.day,day+1);
  if(state.campaign.day>=41)raw=serializeCampaign(state);
 }
}
validateCampaign(JSON.parse(raw));
const continued=validateCampaign(JSON.parse(raw)),copy=validateCampaign(JSON.parse(raw));advanceCampaignDay(continued);advanceCampaignDay(copy);assert.equal(serializeCampaign(continued),serializeCampaign(copy));
const file=join(out,'campaign.json');await writeFile(file,raw);
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4328',SANGO_ART:'off',SANGO_ASSET_ROOT:join(out,'no-art')},stdio:'pipe',windowsHide:true});
let browser;
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:960},serviceWorkers:'block'}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const initial=serializeCampaign(newCampaign(7));
 await addSaveFixture(context, (initial, seedSave)=>{localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));if(!sessionStorage.getItem('storage-seeded')){seedSave('sango-sovereign-v2',initial);localStorage.setItem('sango-effects-mode','full');sessionStorage.setItem('storage-seeded','1');}},initial);
 await page.goto('http://127.0.0.1:4328/#strategy');await page.locator('.sovereign-hud').waitFor();
 const checks=await page.evaluate(async({raw,initial})=>{
  const {openSaveStorage}=await import('./save-storage.mjs');
  const {writeArchive,readArchive,deleteArchive,listArchives}=await import('./save-archives.mjs');
  const {validateCampaign,serializeCampaign}=await import('./strategic-campaign.mjs');
  const check=(condition,message)=>{if(!condition)throw Error(message);};
  const database='sango-saves-regression';
  localStorage.setItem('sango-sovereign-v2',initial);
  await new Promise((resolve,reject)=>{
   const request=indexedDB.open(database,1);
   request.onupgradeneeded=()=>request.result.createObjectStore('slots').put(initial,'sango-sovereign-v2');
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{request.result.close();resolve();};
  });
  let store=await openSaveStorage({database});
  check(await store.getItem('sango-sovereign-v2')===null&&(await store.keys()).length===0,'legacy localStorage and unversioned database slots are not imported');
  check(localStorage.getItem('sango-sovereign-v2')===initial,'opening storage leaves unrelated bytes untouched');
  check(localStorage.getItem('sango-effects-mode')==='full','preferences retained');
  let quota=false;try{localStorage.setItem('sango-sovereign-v2',raw);}catch(e){quota=e.name==='QuotaExceededError';}
  check(quota&&localStorage.getItem('sango-sovereign-v2')===initial,'one unmodified save must exceed localStorage quota and preserve the previous value');
  await store.setItem('sango-sovereign-v2',raw);
  const one=await writeArchive(store,{name:'自然长局甲',data:raw},validateCampaign),two=await writeArchive(store,{name:'自然长局乙',data:raw},validateCampaign);
  check((await listArchives(store,validateCampaign)).length===3,'automatic and two full manual saves coexist');
  store.close();store=await openSaveStorage({database});
  check(await store.getItem('sango-sovereign-v2')===raw,'automatic survives connection restart');
  check(serializeCampaign(await readArchive(store,one,validateCampaign))===raw,'full history survives manual reload');
  const put=IDBObjectStore.prototype.put;
  const priorToken=(await store.entryVersions()).get('sango-sovereign-v2');
  IDBObjectStore.prototype.put=function(value,key){if(this.name==='slot-versions'){this.transaction.abort();throw new DOMException('injected metadata abort','AbortError');}return put.call(this,value,key);};
  let metadataFailed=false;try{await store.setItem('sango-sovereign-v2',initial);}catch{metadataFailed=true;}finally{IDBObjectStore.prototype.put=put;}
  check(metadataFailed&&await store.getItem('sango-sovereign-v2')===raw&&(await store.entryVersions()).get('sango-sovereign-v2')===priorToken,'metadata and game bytes roll back in the same transaction');
  IDBObjectStore.prototype.put=function(){this.transaction.abort();throw new DOMException('injected abort','AbortError');};
  let failed=false;try{await store.setItem('sango-sovereign-v2',initial);}catch{failed=true;}finally{IDBObjectStore.prototype.put=put;}
  check(failed&&await store.getItem('sango-sovereign-v2')===raw,'aborted overwrite keeps durable data');
  await listArchives(store,validateCampaign);const other=await openSaveStorage({database});
  await writeArchive(other,{key:two,name:'另一窗口覆盖',data:initial},validateCampaign);check((await listArchives(store,validateCampaign)).find(row=>row.key===two)?.name==='另一窗口覆盖','cached summaries notice another connection overwrite');
  const selectedVersion=(await store.entryVersions()).get(two);
  const edits=await Promise.allSettled([store,other].map((connection,i)=>writeArchive(connection,{key:two,name:'同时覆盖'+i,data:initial,expectedVersion:selectedVersion},validateCampaign)));
  check(edits.filter(result=>result.status==='fulfilled').length===1,'only the first overwrite of the same selected revision commits');
  const winner=await store.getItem(two);
  check(JSON.parse(winner).name==='同时覆盖'+edits.findIndex(result=>result.status==='fulfilled'),'the committed name belongs to the winning write');
  const removed=await Promise.allSettled([deleteArchive(other,two,{expectedVersion:selectedVersion})]);
  check(removed[0].status==='rejected'&&await store.getItem(two)===winner,'stale confirmation preserves the newer save');
  other.close();
  await deleteArchive(store,one);check(await store.getItem(one)===null&&await store.getItem(two)!==null,'delete affects only selected slot');
  store.close();return ['no legacy slot migration','metadata and payload atomic rollback','cross-window summary invalidation','small preferences retained','localStorage quota reproduced','large automatic and multiple manual slots','restart and complete history','aborted overwrite rollback','selected-slot deletion'];
 },{raw,initial});
 // Exercise the application path, not just the storage API.
 await page.locator('[data-action="settings"]').first().click();await page.locator('#import-file').setInputFiles(file);
 await page.getByText('存档导入成功',{exact:true}).waitFor();
 await page.reload();await page.locator('.sovereign-hud').waitFor();
 const persisted=await page.evaluate(async()=>{const {openSaveStorage}=await import('./save-storage.mjs');const store=await openSaveStorage();try{return await store.getItem('sango-sovereign-v2');}finally{store.close();}});
 assert.equal(persisted,raw);
 await page.locator('[data-action="settings"]').first().click();await page.locator('[data-action="save"]').click();
 await page.locator('#archive-name').fill('界面长局');await page.locator('[data-action="archive-create"]').click();await page.getByRole('heading',{name:'界面长局',exact:true}).waitFor();
 await page.screenshot({path:join(out,'archives.png'),fullPage:true});assert.deepEqual(errors,[]);
 // An actual application write failure must not produce an import-success toast.
 const nextFile=join(out,'next-day.json');await writeFile(nextFile,serializeCampaign(continued));
 await page.locator('#overlay-root [data-action="settings"]').click();
 const readSlot=()=>page.evaluate(async()=>{
  const {openSaveStorage}=await import('./save-storage.mjs'),store=await openSaveStorage();
  try{return await store.getItemWithVersion('sango-sovereign-v2');}finally{store.close();}
 });
 const original=await readSlot();assert.ok(original.version&&original.raw===raw);
 await page.evaluate(()=>{const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(value,key){if(key==='sango-sovereign-v2'){IDBObjectStore.prototype.put=original;this.transaction.abort();throw new DOMException('injected application abort','AbortError');}return original.call(this,value,key);};});
 await page.locator('#import-file').setInputFiles(nextFile);await page.getByText('本机存档写入失败，原存档已保留，请在设置中导出当前进度',{exact:true}).waitFor();
 const checkRetained=async()=>{
  const saved=await readSlot();
  assert.equal(saved.version,original.version,'failed overwrite must preserve the committed version');
  assert.ok(saved.raw===raw,'failed overwrite must preserve the complete prior day');
 };
 await checkRetained();
 await page.evaluate(()=>{
  Object.defineProperty(document,'hidden',{configurable:true,value:true});
  try{document.dispatchEvent(new Event('visibilitychange'));}finally{delete document.hidden;}
  document.dispatchEvent(new Event('visibilitychange'));
 });
 await checkRetained();
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));
 await checkRetained();
 // The failure only blocks passive retries. The player can still save and leave.
 await page.locator('[data-action="lobby"]').first().click();await page.locator('.mode-lobby').waitFor();
 const retried=await readSlot();assert.notEqual(retried.version,original.version);
 assert.ok(retried.raw===serializeCampaign(continued),'explicit retry commits the paused progress');
 assert.deepEqual(errors,[]);
 await writeFile(join(out,'result.json'),JSON.stringify({passed:true,campaignVersion:state.campaign.version,day:state.campaign.day,bytes:Buffer.byteLength(raw),characters:raw.length,checks:[...checks,'current application import, reload and manual save','failed UI write preserves bytes and version across background and pagehide','explicit save retries after failure','natural deterministic continuation'],errors},null,2));
 console.log('Large-save browser verification passed: '+out);
}finally{await browser?.close();server.kill();}
