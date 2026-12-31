import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {busyFixture} from '../tests/helpers/domestic-orders.mjs';
import {serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay} from '../strategic-campaign.mjs';
import {acknowledgeActivityReports,pendingActivityReports} from '../activity-nodes.mjs';
import {requestFactionOrder} from '../strategic-orders.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=process.env.GAME_URL||'http://127.0.0.1:4347',out='outputs/domestic-orders-ui';
const server=process.env.GAME_URL?null:spawn(process.execPath,['server.mjs'],{
 env:{...process.env,PORT:'4347',SANGO_ART:'on'},stdio:'pipe',windowsHide:true
});
const ready=server?new Promise((resolve,reject)=>{
 server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('server '+code)));
}):Promise.resolve();
const errors=[];
let browser,page;
const action=name=>page.locator(`[data-action="${name}"]`);
const saved=()=>page.evaluate(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
const clickCity=()=>page.locator('.strategy-world [data-city="xuchang"]').click();
async function checkPending(){
 const pending=page.locator('.pending-orders'),before=await saved();
 const face=pending.locator('button.decision-item').filter({has:page.locator('[data-art-portrait="dun"]')}).first();
 await face.hover();
 const tip=page.getByRole('tooltip').filter({hasText:'夏侯惇'});
 assert.match(await tip.innerText(),/夏侯惇[\s\S]*新建工坊[\s\S]*剩余\s*\d+ 天/);
 assert.ok(await tip.isVisible());
 await face.click();
 assert.ok(!await tip.isVisible());
 const dialog=page.locator('dialog.list-detail[open]');
 assert.match(await dialog.innerText(),/工坊/);
 await dialog.locator('.close-button').click();
 assert.deepEqual(await saved(),before);
 return pending;
}
async function open(fixture=busyFixture()){
 await page?.context().close();
 acknowledgeActivityReports(fixture.s,pendingActivityReports(fixture.s).map(node=>node.id));
 const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
 page=await context.newPage();page.on('pageerror',error=>errors.push(error.stack||error.message));
 await addSaveFixture(page, (raw, seedSave)=>{
  if(sessionStorage.getItem('orders-fixture'))return;
  seedSave('sango-sovereign-v2',raw);
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  sessionStorage.setItem('orders-fixture','1');
 },serializeCampaign(validateCampaign(fixture.s)));
 await page.goto(url+'/#strategy');await page.locator('.world-turn').waitFor();return fixture;
}
async function openDeparture(ids){
 await clickCity();await page.locator('.map-selection-card [data-group="military"]').click();
 await page.locator('.city-command-grid [data-task="expedition"]').click();
 for(const id of ids)await page.locator(`[data-command-army-unit="${id}"]`).check();
 await action('campaign-command-next').click();await action('campaign-command-next').click();
 await page.locator('[data-command-city="chenliu"]').press('Enter');
 await page.locator('.map-route-editor [data-route-handle]').first().waitFor();
 await action('campaign-command-next').click();await action('campaign-pick-confirm').click();
}
async function openAppointmentConflict(id){
 await clickCity();await action('city-domestic').click();
 await page.locator('[data-action="domestic-direction-open"][data-direction="commerce"]').click();
 await page.locator('.domestic-slots .empty:not(:disabled)').first().click();
 const selected=page.locator(`[data-personnel-choice="${id}"]`);
 await selected.check();await action('campaign-pick-confirm').click();return selected;
}
try{
 await ready;await mkdir(out,{recursive:true});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const {id,c}=await open(),before=await saved();
 const selected=await openAppointmentConflict(id);
 await page.locator('.work-conflicts [data-list-detail]').click();
 assert.match(await page.locator('dialog.list-detail[open]').innerText(),/剩余[\s\S]*工坊/);
 await page.locator('dialog.list-detail[open] .modal-footer button').click();
 assert.deepEqual(await saved(),before);
 await action('campaign-command-return').click();assert.ok(await selected.isChecked());
 await action('campaign-pick-confirm').click();assert.deepEqual(await saved(),before);
 await page.screenshot({path:out+'/interruption-desktop.png',animations:'disabled'});
 await page.locator('[data-action="campaign-order-choice"][data-choice="after"]').click();
 const queued=await saved();assert.equal(queued.campaign.domestic.orders.length,1);
 assert.equal(queued.campaign.domestic.assignments.find(a=>a.officerId===id).direction,'technology');
 await page.reload();await page.locator('.world-turn').waitFor();assert.deepEqual(await saved(),queued);
 await action('journal').click();await page.locator('[data-action="journal-tab"][data-tab="orders"]').click();
 await checkPending();await page.screenshot({path:out+'/queued-after-reload.png',animations:'disabled'});
 await page.locator('.modal-header [data-action="close"]').click();await action('campaign-begin').click();
 // Supervision can finish the funded workshop before the planning boundary.
 const deadline=Date.now()+120000;
 while((await saved()).campaign.day<21){
  if(Date.now()>=deadline)throw Error('The running campaign did not reach day 21');
  if(await page.getByRole('heading',{name:'战略奏报',exact:true}).isVisible())await page.getByRole('button',{name:'确认',exact:true}).click();
  else if(await page.locator('.world-turn[aria-busy="false"] [data-running="false"]').isVisible()){
   try{await page.locator('.turn-seal').click({timeout:750});}
   catch(error){if(!await page.locator('.modal-backdrop').first().isVisible())throw error;}
  }
  await page.waitForTimeout(250);
 }
 let state=await saved();assert.equal(state.campaign.day,21);assert.equal(state.campaign.domestic.orders.length,0);
 assert.equal(state.campaign.domestic.assignments.find(a=>a.officerId===id).direction,'commerce');
 const receipt=state.campaign.activity.nodes.find(n=>n.officerId===id&&n.cityId===c.id&&n.key==='build_workshop'&&n.phase==='complete');
 assert.ok(receipt);assert.equal(receipt.result.reward.afterLevel,c.workshop+1);
 assert.equal(state.cities.find(city=>city.id===c.id).workshop,c.workshop+1);
 // Continuous playback may have already started the next turn. Reproduce
 // its planning boundary from the same queued save. The turn receipt survives
 // compaction of the short-lived personal history.
 const planning=structuredClone(queued);
 beginExecution(planning);
 while(planning.campaign.day<21){
  assert.ok(advanceCampaignDay(planning).dayEnded);
  if(planning.campaign.day===receipt.day+1){
   const history=planning.campaign.domestic.workHistory[id];
   assert.ok(history.some(h=>h.actionId===queued.campaign.domestic.orders[0].waits[0].actionId&&h.status==='completed'));
  }
 }
 assert.equal(planning.campaign.phase,'planning');
 await open({s:planning});
 await page.locator('.harvest-strip>summary').click();
 await page.locator('.appointment-receipts [data-list-detail]').click();
 const completed=page.locator('dialog.list-detail[open] tbody tr').filter({hasText:receipt.text});
 assert.equal(await completed.count(),1);
 await page.screenshot({path:out+'/completed-workshop.png',animations:'disabled'});
 // A saved faction order can reserve a departure until construction finishes.
 // A player's new expedition instead offers return or immediate execution.
 const next=busyFixture(),group=[next.id,next.army.units.find(u=>u.id!==next.id).id];
 const reserved=requestFactionOrder(next.s,next.s.campaign.playerFaction,{
  kind:'expedition',cityId:next.c.id,officerIds:group,leader:group[0],advisor:group[0],target:'chenliu',policy:'auto'
 },'after');
 assert.equal(reserved.queued,true);await open(next);
 state=await saved();assert.ok(!state.armies.some(a=>a.units.some(u=>group.includes(u.id))));
 assert.ok(group.every(id=>state.cities.find(city=>city.id===next.c.id).units.some(u=>u.id===id)));
 const order=state.campaign.domestic.orders[0];assert.equal(order.kind,'expedition');assert.deepEqual(new Set(order.officerIds),new Set(group));
 await action('journal').click();await page.locator('[data-action="journal-tab"][data-tab="orders"]').click();
 const pending=await checkPending();
 await pending.locator(`[data-action="campaign-cancel-order"][data-order="${order.id}"]`).click();
 assert.equal((await saved()).campaign.domestic.orders.length,0);await page.reload();await page.locator('.world-turn').waitFor();
 assert.equal((await saved()).campaign.domestic.orders.length,0,'canceled order reappeared after reload');
 assert.ok(!await page.locator('.pending-orders').isVisible());
 await openAppointmentConflict(next.id);await page.locator('[data-action="campaign-order-choice"][data-choice="after"]').click();
 await page.reload();await page.locator('.world-turn').waitFor();state=await saved();
 assert.equal(state.campaign.domestic.orders[0].kind,'assign');
 await openDeparture(group);
 await page.locator('.work-conflicts [data-list-detail]').click();
 assert.match(await page.locator('dialog.list-detail[open]').innerText(),/剩余[\s\S]*工坊/);
 await page.locator('dialog.list-detail[open] .modal-footer button').click();
 assert.equal(await page.getByRole('button',{name:'办完执行'}).count(),0);
 assert.match(await page.locator('.modal-body').innerText(),/替换已有后续命令/);
 await action('campaign-command-return').click();assert.deepEqual(await saved(),state);
 await action('campaign-pick-confirm').click();assert.deepEqual(await saved(),state);
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await page.screenshot({path:out+'/interruption-mobile.png',animations:'disabled'});
 await page.locator('[data-action="campaign-order-choice"][data-choice="now"]').click();
 state=await saved();assert.equal(state.campaign.domestic.orders.length,0);
 const departed=state.armies.find(a=>a.target==='chenliu'&&a.units.some(u=>u.id===next.id));
 assert.ok(departed?.route.length);assert.deepEqual(new Set(departed.units.map(u=>u.id)),new Set(group));
 assert.equal(state.campaign.domestic.workHistory[next.id][0].status,'interrupted');
 await page.reload();await page.locator('.world-turn').waitFor();assert.deepEqual(await saved(),state);assert.deepEqual(errors,[]);
 await writeFile(out+'/result.json',JSON.stringify({passed:true,errors},null,2));
 console.log('Domestic order UI passed: side-effect-free prompt, delayed assignment, queued reload, completed workshop, personal history, waiting expedition, immediate replacement, mobile and reload.');
}catch(error){await page?.screenshot({path:out+'/failure.png'});throw error;}
finally{await browser?.close();server?.kill();}
