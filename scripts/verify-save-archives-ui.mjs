import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({channel:'msedge',headless:true});
const server=process.env.GAME_URL?null:spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4329',SANGO_ART:'off'},stdio:'pipe',windowsHide:true});
if(server)await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
const context=await browser.newContext({viewport:{width:1440,height:1050}}),page=await context.newPage(),errors=[];
await context.addInitScript(()=>localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]})));
page.on('pageerror',e=>errors.push(e.message));const action=n=>page.locator(`[data-action="${n}"]`),out='outputs/save-archives-ui';await mkdir(out,{recursive:true});
const snapshot=()=>page.evaluate(async()=>{const {openSaveStorage}=await import('/save-storage.mjs'),store=await openSaveStorage();try{return Object.fromEntries(await Promise.all((await store.keys()).map(async k=>[k,await store.getItem(k)])));}finally{store.close();}});
const start=async(scenario,faction)=>{await action('strategy').click();await page.locator(`[data-action="select-national-scenario"][data-scenario="${scenario}"]`).click();await page.locator(`button[data-action="select-national-faction"][data-faction="${faction}"]`).click();await action('launch-national').click();await page.locator('.strategy-page').waitFor();};
const archives=async()=>{await action('settings').first().click();await action('save').click();};
const create=async name=>{await page.locator('#archive-name').fill(name);await action('archive-create').click();await row(name).waitFor();};
const row=name=>page.locator('.archive-card').filter({has:page.locator('h3',{hasText:name})});
async function returnFromArchives(page,fromSettings=false){
 const back=page.locator('.modal-footer button');
 assert.equal(await back.innerText(),fromSettings?'返回设置':'返回');
 await back.click();
 if(fromSettings)await page.getByRole('dialog',{name:'游戏设置'}).waitFor();
 else assert.equal(await page.locator('#overlay-root [role="dialog"]').count(),0);
}
async function checkLobbyArchives(){
 const direct=async()=>{
  await action('load').click();
  await page.locator('.archive-empty').first().waitFor();
  assert.equal(await page.locator('.archive-empty').count(),2);
  await returnFromArchives(page);
  assert.ok(await action('load').evaluate(button=>document.activeElement===button));
 };
 await direct();
 await action('settings').click();
 for(const entry of ['load','export']){
  await page.locator(`.settings-actions [data-action="${entry}"]`).click();
  await page.locator('.archive-empty').first().waitFor();
  await returnFromArchives(page,true);
 }
 await page.locator('.settings-actions [data-action="load"]').click();
 await page.keyboard.press('Escape');
 await page.locator('.main-menu [data-action="load"]').click();
 await page.getByRole('button',{name:'关闭弹窗'}).click();
 await action('strategy').click();
 const scenario=page.locator('.scenario-ribbon[data-scenario="coalition-190"]');
 await scenario.hover();
 assert.equal(await scenario.getAttribute('aria-current'),'true');
 await direct();
 assert.equal(await scenario.getAttribute('aria-current'),'true');
 assert.equal(await page.locator('.scenario-landscape').getAttribute('data-scenario-preview'),'coalition-190');
 await scenario.click();
 const faction=page.locator('button[data-action="select-national-faction"][data-faction="cao"]');
 await faction.click();
 await page.locator('#national-observer').check();
 await direct();
 assert.equal(await faction.getAttribute('aria-pressed'),'true');
 assert.ok(await page.locator('#national-observer').isChecked());
 await page.locator('#national-observer').uncheck();
 await action('national-back').click();
 await action('lobby').click();
}
const loaded=async(faction,name)=>{await page.locator('.sovereign-identity h1').filter({hasText:name}).waitFor();await page.locator('.archive-card').first().waitFor({state:'detached'});await page.waitForFunction(async faction=>{const {readSavedGame}=await import('/save-storage.mjs');return JSON.parse(await readSavedGame('sango-sovereign-v2')).campaign.playerFaction===faction;},faction);assert.equal(await page.locator('.sovereign-identity h1').innerText(),name);};
try{
 const base=process.env.GAME_URL||'http://127.0.0.1:4329';
 const idle=await context.newPage();
 idle.on('pageerror',e=>errors.push(e.message));
 await idle.goto(base);await idle.locator('[data-action="exit-game"]').click();
 await idle.getByText('请关闭当前游戏标签页',{exact:true}).waitFor();
 await page.goto(base);await checkLobbyArchives();
 await start('guandu-200','yuan');await archives();await create('袁绍 · 北方开局');assert.equal(await row('袁绍 · 北方开局').count(),1);
 const first=await snapshot(),key=Object.keys(first).find(k=>k.startsWith('sango-manual-save-v1:'));
 const nationalKey='sango-sovereign-v2';
 await idle.locator('[data-action="exit-game"]').click();
 await idle.getByText('请关闭当前游戏标签页',{exact:true}).waitFor();
 assert.ok((await snapshot())[nationalKey]===first[nationalKey],'exiting a second title screen preserves the played campaign byte for byte');
 await idle.locator('[data-action="strategy"]').click();
 const resume=idle.locator('[data-action="continue-national"]');
 await resume.waitFor();assert.match(await resume.innerText(),/袁绍/);
 await action('close').click();await action('lobby').first().click();await start('heroes-251','sunce');await archives();await create('孙策 · 江东开局');assert.equal(await page.locator('.archive-card').count(),3);
 await resume.click();
 await idle.locator('.sovereign-identity h1').filter({hasText:'孙策'}).waitFor();
 await idle.locator('[data-action="lobby"]').first().click();
 await idle.locator('[data-action="strategy"]').waitFor();
 const nationalVersion=()=>idle.evaluate(async key=>{
  const {openSaveStorage}=await import('/save-storage.mjs'),store=await openSaveStorage();
  try{return (await store.entryVersions()).get(key);}finally{store.close();}
 },nationalKey);
 const versionBeforeLoad=await nationalVersion();
 await idle.locator('[data-action="load"]').click();
 await idle.locator(`[data-action="archive-delete"][data-key="${key}"]`).click();
 await idle.keyboard.press('Escape');
 await returnFromArchives(idle);
 await idle.locator('[data-action="load"]').click();
 await idle.locator('[data-action="archive-load"][data-key="'+nationalKey+'"]').click();
 await idle.getByText('已读取所选存档，游戏已暂停',{exact:true}).waitFor();
 assert.equal(await nationalVersion(),versionBeforeLoad,'loading an automatic slot retains its committed revision');
 await idle.locator('[data-action="lobby"]').first().click();await idle.locator('.mode-lobby').waitFor();
 assert.equal(await nationalVersion(),versionBeforeLoad,'leaving an unchanged restored slot retains its revision');
 assert.equal((await snapshot())[key],first[key]);await page.screenshot({path:`${out}/desktop.png`,fullPage:true});
 await row('袁绍 · 北方开局').locator('[data-action="archive-overwrite"]').click();await action('archive-cancel').click();assert.equal((await snapshot())[key],first[key]);
 // A checked overwrite writes the payload first. Reject the following revision
 // update synchronously and verify that neither store commits the replacement.
 const manualVersion=()=>page.evaluate(async key=>{
  const {openSaveStorage}=await import('/save-storage.mjs'),store=await openSaveStorage();
  try{return (await store.entryVersions()).get(key);}finally{store.close();}
 },key);
 const originalRevision=await manualVersion();assert.ok(originalRevision);
 await row('袁绍 · 北方开局').locator('[data-action="archive-overwrite"]').click();
 await page.evaluate(target=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,key){
   if(this.name==='slot-versions'&&key===target){
    IDBObjectStore.prototype.put=put;
    throw new DOMException('injected metadata quota error','QuotaExceededError');
   }
   return put.call(this,value,key);
  };
 },key);
 await action('archive-confirm').click();
 await page.locator('#toast[data-cue="error"].show').waitFor();
 assert.deepEqual(errors,[]);
 assert.equal(await manualVersion(),originalRevision);
 assert.ok((await snapshot())[key]===first[key],'interrupted manual overwrite preserves the original bytes');
 await returnFromArchives(page,true);
 await page.locator('.settings-actions [data-action="load"]').click();
 await row('袁绍 · 北方开局').locator('[data-action="archive-load"]').click();await loaded('yuan','袁绍');
 const currentNational=(await snapshot())[nationalKey];
 await idle.locator('[data-action="campaign-lobby"]').click();
 await idle.locator('[data-action="launch-custom"]').click();
 await idle.locator('[data-action="scenario-launch-confirm"]').click();
 await idle.locator('#battle-board').waitFor();
 const afterBattle=await snapshot();
 assert.ok(afterBattle[nationalKey]===currentNational,'starting a separate battle from the lobby preserves the national save');
 assert.ok(JSON.parse(afterBattle['sango-historical-battle-v1']).battle,'the new battle has its own automatic slot');
 await page.reload();await page.locator('.strategy-page').waitFor();assert.equal(await page.locator('.sovereign-identity h1').innerText(),'袁绍');
 await action('lobby').first().click();await action('load').click();assert.equal(await action('archive-create').count(),0);await row('孙策 · 江东开局').locator('[data-action="archive-load"]').click();await loaded('sunce','孙策');
 await archives();await row('袁绍 · 北方开局').locator('[data-action="archive-overwrite"]').click();await action('archive-confirm').click();await page.getByText('手动存档已更新',{exact:true}).waitFor();assert.equal(JSON.parse(JSON.parse((await snapshot())[key]).data).campaign.playerFaction,'sunce');
 await row('袁绍 · 北方开局').locator('[data-action="archive-delete"]').click();await action('archive-cancel').click();assert.ok((await snapshot())[key]);
 await row('袁绍 · 北方开局').locator('[data-action="archive-delete"]').click();await action('archive-confirm').click();assert.equal((await snapshot())[key],undefined);
 const brokenKey='sango-manual-save-v1:broken',truncated='{"name":"残存进度","data":\r\n';
 await page.evaluate(async({key,raw})=>{const {writeSavedGame}=await import('/save-storage.mjs');await writeSavedGame(key,raw);},{key:brokenKey,raw:truncated});
 await action('close').click();await archives();assert.equal(await row('无法识别').locator('[data-action="archive-load"]').isDisabled(),true);
 const original=page.waitForEvent('download');
 await row('无法识别').locator('[data-action="archive-backup"]').click();
 assert.deepEqual(await readFile(await (await original).path()),Buffer.from(truncated));
 assert.equal((await snapshot())[brokenKey],truncated);
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:`${out}/mobile.png`,fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await action('close').click();await action('settings').first().click();const downloadPromise=page.waitForEvent('download');await action('export').click();const download=await downloadPromise;await download.saveAs(`${out}/export.json`);await page.locator('#import-file').setInputFiles(`${out}/export.json`);await page.locator('.strategy-page').waitFor();assert.equal(await page.locator('.sovereign-identity h1').innerText(),'孙策');
 const separate=await browser.newPage({viewport:{width:1440,height:1050}});
 separate.on('pageerror',e=>errors.push(e.message));
 const oldWorld=JSON.stringify({version:-1});
 await addSaveFixture(separate,({oldWorld,battle},seedSave)=>{
  localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  seedSave('sango-sovereign-v2',oldWorld);
  seedSave('sango-historical-battle-v1',battle);
 },{oldWorld,battle:afterBattle['sango-historical-battle-v1']});
 await separate.goto(base+'/#historical-battle');
 await separate.getByRole('button',{name:'保存并返回模式首页'}).click();
 await separate.locator('[data-action="load"]').click();
 const broken=separate.locator('.archive-card[data-archive-key="sango-sovereign-v2"]');
 await broken.locator('[data-action="archive-backup"]').waitFor();
 assert.equal(await broken.locator('[data-action="archive-load"]').isDisabled(),true);
 const backup=separate.waitForEvent('download');
 await broken.locator('[data-action="archive-backup"]').click();
 assert.equal(await readFile(await (await backup).path(),'utf8'),oldWorld);
 assert.deepEqual(errors,[]);console.log('PASS: independent window and mode saves, latest campaign resume, named saves, reload, overwrite/delete, corrupt save, mobile, export/import, leaving a battle preserves an unreadable world for backup');
}finally{await browser.close();server?.kill();}
