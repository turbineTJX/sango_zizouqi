import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {defaultCustomBattle,customReserveTroops,validateCustomBattle} from '../custom-battle.mjs';
import {validateSave} from '../engine.mjs';
import {highestAptitudeTroop,battleTroopTypes} from '../troop-choice.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const port=process.env.BATTLE_BUDGET_PORT||'4221',url='http://127.0.0.1:'+port+'/';
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port},stdio:'pipe',windowsHide:true});
const output=process.env.BATTLE_BUDGET_OUT||'outputs/battle-troop-budget/ui';mkdirSync(output,{recursive:true});let browser,page;
const save=()=>page.evaluate(async()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-historical-battle-v1')));
const troops=id=>page.locator('[data-scenario-troops="'+id+'"]');
const next=()=>page.locator('[data-action="scenario-setup-next"]');
async function openArmy(){
 const army=page.locator('#deployment-guide [data-action="army"]');
 if(!await army.isVisible())await page.locator('[data-action="show-council"]:visible').first().click();
 await army.click();await page.locator('.unit-muster').waitFor();
}
async function distribute(id,n,remaining){
 const input=troops(id);
 await input.fill(String(n));await input.press('Enter');
 await page.locator('.command-reserves').filter({hasText:'本军待分配 '+remaining.toLocaleString('en-US')+' 人'}).waitFor();
 assert.equal(await next().isDisabled(),remaining!==0);
}
async function confirmArmy(id,troops){
 for(let i=0;i<3;i++)await next().click();
 const confirm=page.locator('[data-action="scenario-setup-confirm"]');
 await confirm.click();await confirm.waitFor({state:'hidden'});
 // Closing the council schedules a save. Wait for its IndexedDB transaction before reloading.
 await page.waitForFunction(async({id,troops})=>{
  const raw=await (await import('/save-storage.mjs')).readSavedGame('sango-historical-battle-v1');
  return JSON.parse(raw)?.testScenario?.customBattle.ownTeam.find(u=>u.id===id)?.troops===troops;
 },{id,troops});
}
async function verifyXiapi(){
 const lu='person-661',hou='person-174';
 await page.goto(url);await page.locator('[data-action="campaign-lobby"]').click();
 await page.locator('[data-action="begin-lesson"][data-lesson="xiapi"]').click();
 await page.locator('.lesson-instruction').waitFor();await openArmy();
 const original=await save();validateSave(original);
 assert.equal(original.testScenario.lessonId,'xiapi');
 assert.equal(original.testScenario.customBattle.ownTroopBudget,38000);
 assert.equal(await page.locator('[data-scenario-troops]').count(),10);
 assert.equal(await page.locator('[data-action="scenario-unit-new"],[data-action="scenario-unit-disband"]').count(),0);
 assert.equal(await troops(lu).getAttribute('max'),'5000');
 await distribute(lu,5001,-1);
 assert.equal(await troops(lu).getAttribute('aria-invalid'),'true');
 await page.locator('[data-action="scenario-setup-cancel"]').click();await openArmy();
 assert.equal(await troops(lu).inputValue(),'5000');
 await distribute(hou,2000,2000);
 assert.equal(await troops(lu).getAttribute('max'),'7000');
 await troops(lu).click();
 await page.screenshot({path:output+'/redistribute.webp',type:'webp',quality:88,animations:'disabled'});
 await distribute(lu,7000,0);
 await page.screenshot({path:output+'/redistributed.webp',type:'webp',quality:88,animations:'disabled'});
 await confirmArmy(lu,7000);
 await page.reload();await page.locator('.lesson-instruction').waitFor();await openArmy();
 const edited=await save();validateSave(edited);
 assert.equal(edited.testScenario.lessonId,'xiapi');
 const draft=edited.testScenario.customBattle;
 assert.equal(draft.ownTroopBudget,38000);assert.equal(customReserveTroops(draft),0);
 assert.deepEqual(draft.reinforcements,original.testScenario.customBattle.reinforcements);
 assert.deepEqual(edited.battle.sides[1],original.battle.sides[1]);
 for(const u of original.testScenario.customBattle.ownTeam){
  const expected=u.id===lu?7000:u.id===hou?2000:u.troops;
  assert.equal(await troops(u.id).inputValue(),String(expected));
  assert.equal(draft.ownTeam.find(t=>t.id===u.id).troops,expected);
  const t=edited.battle.sides[0].units.find(t=>t.id===u.id);
  assert.deepEqual([t.initial,t.hp,t.maxHp],[expected,expected,expected]);
 }
 console.log('PASS Xiapi original council: 10 officers, 38,000 troops, over-budget and remaining troops blocked, cancellation, 2,000 Hou Cheng to Lu Bu, confirmed and reloaded');
}
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('Server exited '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const action=id=>page.locator(`[data-action="${id}"]`);
 await page.addInitScript(()=>localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]})));
 await verifyXiapi();
 const d=defaultCustomBattle();d.ownTroopBudget=7000;d.ownTeam.push({id:'yu',type:'crossbow',troops:1000,level:5});
 d.reinforcements=[{side:0,name:'我军后援',tick:24,team:[{id:'liao',type:'cavalry',troops:1000,level:5}]}];
 await page.addInitScript(d=>{if(!sessionStorage.getItem('budget-fixture')){localStorage.setItem('sango-custom-draft-v46',JSON.stringify(d));sessionStorage.setItem('budget-fixture','1');}},d);
 await page.addInitScript(()=>localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0})));
 await page.goto(url);await action('campaign-lobby').click();
 const own=()=>page.locator('[data-action="scenario-setup-open"][data-team="ownTeam"]:not([data-reinforcement])');
 const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sango-custom-draft-v46')));
 const budget=()=>page.locator('[data-custom-option="ownTroopBudget"]');
 const addOfficer=async()=>{
  await action('scenario-unit-new').first().click();await action('scenario-unit-choose').click();
  await page.locator('[data-scenario-query]').fill('荀彧');await page.locator('[data-scenario-choice="person-255"]').click();
 };
 assert.equal(await budget().inputValue(),'7000');assert.deepEqual(await page.locator('[data-custom-budget-summary] strong').allTextContents(),['7,000','5,000','2,000']);
 await own().click();await addOfficer();assert.equal(await page.locator('[data-scenario-type="person-255"]').inputValue(),'halberd');
 const slider=()=>page.locator('[data-scenario-troops="person-255"]');assert.equal(await slider().getAttribute('max'),'2000');
 await action('troop-min').click();assert.equal(await slider().inputValue(),'1000');await action('troop-max').click();assert.equal(await slider().inputValue(),'2000');
 await action('scenario-unit-save').click();assert.equal(await page.locator('[data-scenario-budget] strong').last().innerText(),'0');assert.ok(await action('scenario-unit-new').first().isDisabled());
 await action('scenario-setup-cancel').click();assert.equal((await stored()).ownTeam.length,2);
 await own().click();await addOfficer();await page.locator('[data-scenario-type="person-255"]').selectOption('archer');await action('scenario-unit-save').click();
 for(let i=0;i<3;i++)await action('scenario-setup-next').click();await action('scenario-setup-confirm').click();
 let draft=await stored();validateCustomBattle(draft);assert.equal(customReserveTroops(draft),0);assert.equal(draft.ownTeam.at(-1).type,'archer');
 await page.locator('[data-reinforcement="0"]').click();await action('scenario-unit-edit').first().click();assert.equal(await page.locator('[data-scenario-troops="liao"]').getAttribute('max'),'1000');await action('scenario-setup-cancel').click();
 await budget().fill('6999');await budget().press('Tab');assert.ok(await action('launch-custom').isDisabled());assert.match(await page.locator('.custom-launch [role="alert"]').innerText(),/超过总预备兵/);
 await budget().fill('8000');await budget().press('Tab');assert.equal(customReserveTroops(await stored()),1000);
 await action('custom-reinforcement-add').click();draft=await stored();const u=draft.reinforcements.at(-1).team[0];assert.equal(u.type,highestAptitudeTroop(OFFICER_BY_ID[u.id],battleTroopTypes(draft.terrain)));
 await page.locator('[data-action="custom-reinforcement-remove"][data-index="1"]').click();
 await page.reload();await action('campaign-lobby').click();assert.equal(await budget().inputValue(),'8000');assert.equal(await page.locator('[data-custom-budget-summary] strong').last().innerText(),'1,000');
 await page.locator('.custom-battle').screenshot({path:output+'/editor-desktop.png',animations:'disabled'});
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await page.locator('.custom-battle').screenshot({path:output+'/editor-mobile.png',animations:'disabled'});
 await action('launch-custom').click();assert.deepEqual(await page.locator('.modal .troop-budget strong').allTextContents(),['8,000','7,000','1,000']);assert.equal(await page.locator('.modal .battle-schedule').count(),0);await page.setViewportSize({width:844,height:390});await action('scenario-launch-confirm').click();await page.locator('#battle-board').waitFor();
 const initial=await save();validateSave(initial);assert.equal(initial.testScenario.customBattle.ownTroopBudget,8000);
 await page.reload();await page.locator('#battle-board').waitFor();validateSave(await save());assert.equal((await save()).testScenario.customBattle.ownTroopBudget,8000);
 // Neither the 1,000 unassigned soldiers nor Zhang Liao's reinforcement are transferable here.
 await openArmy();assert.equal(await troops('liao').count(),0);
 assert.equal(await troops('cao').getAttribute('max'),'3000');
 await distribute('cao',4000,-1000);await action('scenario-setup-cancel').click();
 assert.deepEqual((await save()).testScenario.customBattle,initial.testScenario.customBattle);
 await openArmy();await distribute('cao',2000,1000);
 assert.equal(await troops('yu').getAttribute('max'),'2000');
 await distribute('yu',2000,0);
 await confirmArmy('yu',2000);
 const updated=await save();validateSave(updated);
 assert.equal(updated.testScenario.customBattle.ownTeam.find(u=>u.id==='yu').troops,2000);
 assert.equal(customReserveTroops(updated.testScenario.customBattle),1000);
 assert.deepEqual(updated.testScenario.customBattle.reinforcements,initial.testScenario.customBattle.reinforcements);
 assert.deepEqual(errors,[]);console.log('PASS shared finite pool, aptitude defaults, manual choices, bounded sliders, cancellation, reinforcement quota, launch validation, reload, desktop/mobile and battle saves');
}catch(e){if(page)await page.screenshot({path:output+'/failure.png',fullPage:true,animations:'disabled'});throw e;}
finally{await browser?.close();server.kill();}
