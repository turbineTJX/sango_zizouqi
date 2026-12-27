import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {siegeMobilizationFixture} from '../tests/helpers/siege-mobilization.mjs';
import {advanceCampaignStep,activeBattles,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {siegeDefensePlan} from '../siege-defense.mjs';

// Start at actual contact. The opening factions and field columns need not
// follow a fixed route for 30 days just to exercise the defender's choices.
const {s,c}=siegeMobilizationFixture({allAI:false});
advanceCampaignStep(s);
const r=activeBattles(s).find(b=>b.awaiting&&b.kind==='siege'&&b.cityId===c.id);
assert.ok(r);
const id=siegeDefensePlan(s,c.id).officerIds[0],troops=2000,original=serializeCampaign(s);
assert.ok(s.campaign.idle.some(o=>o.location===c.id&&o.faction===c.owner&&o.unit.id===id));
const out='outputs/siege-preparation-ui',errors=[];
await mkdir(out,{recursive:true});
const origin=process.env.SANGO_UI_ORIGIN||'http://127.0.0.1:4522';
const server=process.env.SANGO_UI_ORIGIN?null:spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4522'},windowsHide:true,stdio:'pipe'});
let browser,page;
try{
 if(server)await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 async function load(snapshot){
  const p=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));
  await addSaveFixture(p,(raw,seedSave)=>{
   localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
   seedSave('sango-sovereign-v2',raw);
  },snapshot);
  await p.goto(origin+'/#strategy');
  return p;
 }
 const action=key=>page.locator('.modal [data-action="'+key+'"]').first();
 const rawSave=()=>page.evaluate(async()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 const saved=async()=>validateCampaign(JSON.parse(await rawSave()));
 async function council(){
  const open=page.locator('.encounter-callout [data-action="campaign-prepare"][data-battle="'+r.id+'"]').first();
  await open.waitFor();
  if(await action('close').isVisible())await action('close').click();
  await open.click();
 }
 async function muster(){
  if(!await action('campaign-defense-prepare').isVisible())await council();
  await action('campaign-defense-prepare').click();
  await action('campaign-unit-new').click();
  await action('campaign-unit-choose').click();
  await page.locator('[data-personnel-choice="'+id+'"]').click();
  const input=page.locator('[data-command-troops="'+id+'"]');
  await input.fill(String(troops));await input.press('Enter');
  await action('campaign-command-next').click();
  await action('campaign-command-next').click();
  assert.match(await page.locator('.command-decree').innerText(),/确认后参战守军[\s\S]*1 队 · 2,000 人/);
 }
 page=await load(original);
 await muster();
 await page.screenshot({path:out+'/formation.png',fullPage:true});
 await action('campaign-command-cancel').click();
 assert.ok(await rawSave()===original,'取消临时编制不得改写存档');
 await muster();await action('campaign-pick-confirm').click();
 const prepared=await saved();
 assert.ok(prepared.armies.some(a=>a.defense&&a.units.some(u=>u.id===id&&u.troops===troops)));
 assert.equal(prepared.campaign.battles.find(b=>b.id===r.id).awaiting,true);
 await page.reload();await council();
 await page.locator('.modal details summary').first().click();await action('military-detail').click();
 assert.match(await page.locator('#modal-title').innerText(),/部队/);await action('close').click();
 await action('encounter-next').click();await page.screenshot({path:out+'/council.png',fullPage:true});
 await action('encounter-next').click();await page.locator('[name="encounter-control"][value="auto"]').check();
 await action('encounter-confirm').click();
 const after=(await saved()).campaign.battles.find(b=>b.id===r.id);
 assert.equal(after.awaiting,false);assert.equal(after.control,'auto');
 // A second decision starts from the same pending save, never by reloading
 // after the player has already confirmed automatic command.
 await page.close();page=await load(serializeCampaign(prepared));await council();
 await action('encounter-next').click();await action('encounter-next').click();
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await action('encounter-confirm').click();
 const manual=await saved();
 assert.equal(manual.battle.deploymentLocked,false);assert.equal(manual.battle.tick,0);
 await page.setViewportSize({width:844,height:390});
 await page.waitForFunction(()=>document.querySelector('#battle-board')?.dataset.modelStatus==='ready');
 // The first-battle guide can appear on the first landscape council update.
 const skip=page.getByRole('button',{name:'关闭全部新手指引',exact:true});
 if(await skip.isVisible())await skip.click();
 await page.locator('#battle-playback [data-action="show-council"]').click();
 if(await skip.isVisible())await skip.click();
 await page.locator('[data-action="loadout"]:visible').first().click();
 assert.equal(await page.locator('[data-action="tactic-up"]').count(),0);assert.deepEqual(errors,[]);
 console.log('Siege preparation UI passed: idle selection, reinforcement, cancel, commit, reload, inspection and both command choices.');
}catch(error){
 if(page&&!page.isClosed())await page.screenshot({path:out+'/failure.png',fullPage:true});
 throw error;
}finally{await browser?.close();server?.kill();}
