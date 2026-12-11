import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,chooseEncounter,advanceCampaignStep} from '../strategic-campaign.mjs';
import {lockDeployment} from '../engine.mjs';
import {assignDomestic,ACTIONS} from '../domestic.mjs';
import {setCityBudget} from '../city-budget.mjs';
import {peacefulCities} from '../tests/helpers/field-campaign.mjs';
import {fundCities} from '../tests/resource-fixtures.mjs';
import {PAGE_GUIDE_STORAGE_KEY} from '../page-guides.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const port=4192,base='http://127.0.0.1:'+port,out='outputs/domestic-proposals-ui';
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(port),SANGO_ART:'off'},stdio:'pipe',windowsHide:true});
let serverError='';server.stderr.on('data',b=>serverError+=b);
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
let context,page;const errors=[];
async function loadGame(s){
 await context?.close();
 context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
 page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(context,({raw,guideKey},seedSave)=>{
  seedSave('sango-sovereign-v2',raw);localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));localStorage.setItem(guideKey,JSON.stringify({version:1,enabled:false,seen:[]}));
 },{raw:serializeCampaign(s),guideKey:PAGE_GUIDE_STORAGE_KEY});
 await page.goto(base+'/#strategy');await page.locator('.sovereign-hud').waitFor();
}
const saved=()=>page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'))),action=k=>page.locator('[data-action="'+k+'"]');
try{
 for(let i=0;i<100;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 assert.equal(serverError,'');
 const make=()=>{const s=peacefulCities(newCampaign(7));fundCities(s,40000);const c=s.cities.find(c=>c.id==='xuchang'),officers=s.campaign.idle.filter(o=>o.location===c.id);for(const [key,def]of Object.entries(ACTIONS))if(['technology','commerce'].includes(def.direction)&&!['research','build_commerce'].includes(key))c.domestic.cooldowns[key]=10000;assignDomestic(s,c.id,'technology',officers[0].unit.id);assignDomestic(s,c.id,'commerce',officers[1].unit.id);return {s,c,officers};};
 const {s,c,officers}=make();c.budget.goldReserve=c.gold;
 await loadGame(s);await action('campaign-begin').click();await page.locator('.domestic-alert-list,.domestic-proposal').first().waitFor();if(await page.locator('.domestic-alert-list').count())await action('close').last().click();await page.locator('.domestic-proposal').first().waitFor();console.log('Conflict cards loaded');
 assert.equal(await page.locator('.domestic-proposal').count(),2);assert.equal((await saved()).cities.find(c=>c.id==='xuchang').gold,40000);
 assert.ok(await action('domestic-proposal-approve').first().isDisabled());
 assert.ok(await action('domestic-proposal-approve-page').isDisabled());
 assert.ok(await action('domestic-proposal-reject-page').isEnabled());
 await page.screenshot({path:out+'/desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/mobile.png',fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.ok(await page.locator('.modal-body').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
 await page.setViewportSize({width:1440,height:1000});const first=(await saved()).campaign.domestic.assignments.find(a=>a.proposal).proposal;
 await page.reload();await page.locator('.domestic-proposal').first().waitFor();assert.deepEqual((await saved()).campaign.domestic.assignments.find(a=>a.proposal).proposal,first);
 // Resolving a conflict changes the explicit reserve; opening the budget never pays.
 await page.locator('.domestic-proposal').first().locator('[data-action="campaign-info-detail"]').click();await page.locator('[data-city-budget-key="goldReserve"]').fill('0');await action('city-budget-save').click();
 console.log('Reserve saved');assert.equal((await saved()).cities.find(c=>c.id==='xuchang').gold,40000);await action('close').last().click();await page.locator('.domestic-proposal').first().waitFor();
 assert.ok(await action('domestic-proposal-approve').first().isEnabled());await action('domestic-proposal-approve').first().click();
 const paidState=await saved(),paid=paidState.campaign.domestic.assignments.find(a=>a.action).action;
 assert.equal(paidState.cities.find(c=>c.id==='xuchang').gold,40000-paid.cost);await page.screenshot({path:out+'/approved-desktop.png',fullPage:true});
 // The city list retains per-person work and separately offers governor delegation.
 await action('close').last().click();await action('faction-domestic').first().click();await page.locator('.domestic-work-overview').waitFor();
 let work=await page.locator('.domestic-work-overview').innerText();assert.ok(work.includes(officers[0].unit.name));assert.ok(work.includes(officers[1].unit.name));assert.match(work,/已付|待支用/);assert.match(work,/天/);
 await page.screenshot({path:out+'/personnel-desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/personnel-mobile.png',fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.ok(await page.locator('.modal-body').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
 await page.setViewportSize({width:1440,height:1000});const remaining=paidState.campaign.domestic.assignments.find(a=>a.proposal).proposal;
 await page.locator('[data-action="domestic-governor-approval"][data-city="xuchang"]').click();
 let state=await saved();assert.equal(state.cities.find(c=>c.id==='xuchang').domestic.approvalGovernor,'cao');assert.equal(state.cities.find(c=>c.id==='xuchang').gold,40000-paid.cost-remaining.pick.cost);assert.equal(state.campaign.domestic.assignments.filter(a=>a.proposal).length,0);
 await page.screenshot({path:out+'/governor-desktop.png',fullPage:true});await page.reload();await page.locator('.sovereign-hud').waitFor();await action('faction-domestic').first().click();
 assert.equal(await page.locator('[data-action="domestic-governor-approval"][data-city="xuchang"]').getAttribute('aria-checked'),'true');
 const once=(await saved()).cities.find(c=>c.id==='xuchang').gold;await page.locator('[data-action="domestic-governor-approval"][data-city="xuchang"]').click();assert.equal((await saved()).cities.find(c=>c.id==='xuchang').gold,once);
 assert.ok((await page.locator('.domestic-work-overview').innerText()).includes(officers[0].unit.name));await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/decided-mobile.png',fullPage:true});
 // Decline the opening batch through both real UI controls without payment.
 const declined=make();declined.c.budget.goldReserve=declined.c.gold;
 await loadGame(declined.s);await action('campaign-begin').click();await page.locator('.domestic-alert-list,.domestic-proposal').first().waitFor();if(await page.locator('.domestic-alert-list').count())await action('close').last().click();await page.locator('.domestic-proposal').first().waitFor();
 assert.equal(await page.locator('.domestic-proposal').count(),2);await action('domestic-proposal-reject').first().click();assert.equal(await page.locator('.domestic-proposal').count(),1);
 assert.equal((await saved()).cities.find(c=>c.id==='xuchang').gold,40000);await action('domestic-proposal-reject-page').click();
 assert.equal(await page.locator('.domestic-proposals').count(),0);assert.equal(await page.locator('.turn-seal').getAttribute('data-running'),'true');
 const declinedSave=await saved();assert.equal(declinedSave.campaign.day,1);assert.equal(declinedSave.campaign.domestic.assignments.filter(a=>a.proposal||a.action).length,0);assert.equal(declinedSave.cities.find(c=>c.id==='xuchang').gold,40000);
 await page.waitForFunction(async()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign.day>1);
 // Only the funded, visible research proposal may be charged by this click.
 const mixed=make(),other=mixed.s.cities.find(c=>c.id==='chenliu');
 const author=[...other.units,...mixed.s.campaign.idle.filter(o=>o.location===other.id).map(o=>o.unit)].find(u=>u.id!==other.governor);
 for(const [key,def]of Object.entries(ACTIONS))if(def.direction==='technology'&&key!=='research')other.domestic.cooldowns[key]=10000;
 assert.equal(assignDomestic(mixed.s,other.id,'technology',author.id),null);
 mixed.c.budget.goldReserve=mixed.c.gold;other.budget.goldReserve=other.gold;beginExecution(mixed.s);
 assert.equal(setCityBudget(mixed.s,mixed.c.id,'goldReserve',0),null);
 const expected=mixed.s.campaign.domestic.assignments.find(a=>a.cityId===mixed.c.id&&a.proposal?.pick.key==='research').proposal;
 const untouched=mixed.s.campaign.domestic.assignments.filter(a=>a.proposal&&a.proposal.id!==expected.id).map(a=>a.proposal);
 assert.equal(untouched.length,2);
 await loadGame(mixed.s);await page.locator('.domestic-alert-list,.domestic-proposal').first().waitFor();
 if(await page.locator('.domestic-alert-list').count())await action('close').last().click();
 await page.locator('.domestic-proposal').first().waitFor();
 await page.locator('[data-domestic-proposal-filter]').selectOption('research');
 assert.equal(await page.locator('.domestic-proposal').count(),2);
 assert.equal(await action('domestic-proposal-approve-page').getAttribute('data-proposal-ids'),String(expected.id));
 assert.equal(await action('domestic-proposal-approve-page').innerText(),'同意可办 · 1');
 assert.ok((await page.locator('.proposal-total').innerText()).includes('其中可办 金 '+expected.expenses.gold));
 await action('domestic-proposal-approve-page').click();
 assert.equal(await page.locator('.domestic-proposal').count(),1);assert.ok(await action('domestic-proposal-approve-page').isDisabled());
 const mixedSave=await saved();
 assert.equal(mixedSave.campaign.day,1);assert.equal(mixedSave.cities.find(c=>c.id===mixed.c.id).gold,mixed.c.gold-expected.expenses.gold);
 assert.equal(mixedSave.cities.find(c=>c.id===other.id).gold,other.gold);
 assert.deepEqual(mixedSave.campaign.domestic.assignments.filter(a=>a.proposal).map(a=>a.proposal),untouched);
 await action('domestic-proposal-reject-page').click();assert.equal(await page.locator('.domestic-proposal').count(),1);
 assert.equal(await page.locator('[data-domestic-proposal-filter]').inputValue(),'');
 assert.equal((await saved()).campaign.day,1);
 await action('close').last().click();assert.equal(await page.locator('.turn-seal').getAttribute('data-running'),'false');
 await action('domestic-proposals').click();assert.equal(await page.locator('.domestic-proposal').count(),1);
 await action('domestic-proposal-reject').click();assert.equal(await page.locator('.domestic-proposals').count(),0);
 assert.equal(await page.locator('.turn-seal').getAttribute('data-running'),'false');
 // Replay a player's encounter through the next planning turn, then use the actual browser controls.
 const encounterFile=process.argv.find(arg=>arg.startsWith('--encounter='))?.slice('--encounter='.length);
 if(encounterFile){
  const campaign=validateCampaign(JSON.parse(await readFile(encounterFile,'utf8'))),encounter=campaign.campaign.battles.find(r=>r.awaiting);
  assert.equal(chooseEncounter(campaign,encounter.id,true),null);
  assert.equal(lockDeployment(encounter.battle),null);
  for(let i=0;i<300&&campaign.campaign.phase!=='planning';i++)advanceCampaignStep(campaign);
  assert.equal(campaign.campaign.phase,'planning');assert.equal(campaign.campaign.resumeId,encounter.id);
  await loadGame(campaign);
  const alerts=()=>page.getByRole('heading',{name:'战略奏报',exact:true});
  if(await alerts().isVisible())await action('close').last().click();
  await action('campaign-begin').click();await page.locator('#battle-board').waitFor();
  if(await alerts().isVisible())await action('close').last().click();
  await page.locator('.domestic-proposal').first().waitFor();
  const decisions=await page.locator('.domestic-proposal').count(),day=campaign.campaign.day;
  const playback=page.locator('#battle-playback [data-action="pause"]');
  assert.equal((await saved()).campaign.day,day);assert.equal(await page.locator('#battle-board').getAttribute('data-battle-id'),encounter.id);
  await page.screenshot({path:out+'/battle-proposals.png'});
  await action('domestic-proposal-reject-page').click();await page.locator('.domestic-proposals').waitFor({state:'hidden'});
  assert.equal(await playback.getAttribute('aria-label'),'暂停');
  const battleTime=await page.locator('.arena-title>span').innerText();
  await page.waitForFunction(prior=>document.querySelector('.arena-title>span')?.textContent!==prior,battleTime);
  await playback.click();assert.equal(await playback.getAttribute('aria-label'),'继续战斗');
  const played=await saved();assert.equal(played.campaign.focusId,encounter.id);
  const tick=played.campaign.battles.find(r=>r.id===encounter.id).battle.tick;
  assert.ok(tick>encounter.battle.tick);await page.screenshot({path:out+'/battle-return.png'});
  console.log(`PASS ${encounter.name} day ${day}, ${decisions} decisions, tick ${encounter.battle.tick} -> ${tick}`);
 }
 assert.deepEqual(errors,[]);await writeFile(out+'/result.json',JSON.stringify({passed:true,conflicts:2,paid:paid.cost+remaining.pick.cost,governor:'cao',desktop:[1440,1000],mobile:[390,844],errors},null,2));
 console.log('Domestic governance UI passed: real conflict, reserve adjustment, exact payment, personnel fees/time, local delegation, reload and mobile layout.');
}catch(e){await page.screenshot({path:out+'/failure.png',fullPage:true});console.error(errors);throw e;}finally{await browser.close();server.kill();}
