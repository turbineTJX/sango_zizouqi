import {enterCouncil,closeCouncil,councilCommandNames} from './council-ui-helpers.mjs';
import {chromium} from 'playwright';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {spawn} from 'node:child_process';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {fieldFromCity} from '../tests/helpers/field-campaign.mjs';
import {recordOfficerActivities} from '../officer-activity.mjs';
import {scoutCandidates} from '../scouting.mjs';
import {mapResourcesReady} from './map-camera-ui-helpers.mjs';
import assert from 'node:assert/strict';

const s=newCampaign(203,'guandu-200'),city=s.cities.find(c=>c.id==='xuchang');
const a=fieldFromCity(s,city.id,{ids:city.units.filter(u=>u.id!==city.governor).slice(0,2).map(u=>u.id)});recordOfficerActivities(s);
const port=process.env.STRATEGIC_TEST_PORT||4784,server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},stdio:'pipe',windowsHide:true});
let browser,page;const errors=[],metrics=[];
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('Server exited: '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page,(raw,seedSave)=>{
  seedSave('sango-sovereign-v2',raw);localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));localStorage.setItem('sango-audio-v1',JSON.stringify({muted:true}));
  // Report paint latency, but check renderer identity independently of host speed.
  window.addEventListener('click',()=>{
   const start=performance.now();
   window.measured=new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve({ms:Math.round(performance.now()-start),rebuilt:window.initialMap!==document.querySelector('[data-map-camera-scene]')}))));
  },true);
 },serializeCampaign(s));
 await page.goto('http://127.0.0.1:'+port+'/#strategy');
 await page.waitForFunction(mapResourcesReady);
 const saved=()=>page.evaluate(async()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 const before=await saved();
 assert.ok(before);
 await page.evaluate(()=>{window.initialMap=document.querySelector('[data-map-camera-scene]');});
 const step=async (name,sel)=>{
  const locator=page.locator(sel.startsWith('!')?'[data-action="'+sel.slice(1)+'"]:visible':sel).first();
  await locator.click();
  const value=await page.evaluate(()=>window.measured);
  assert.equal(value.rebuilt,false,name+' replaced the map');
  metrics.push({name,ms:value.ms});
 };
 const close=()=>step('close','.modal-header .close-button:visible');
 {
  for(const x of ['journal','faction-domestic','faction-diplomacy','treasure-open','campaign-battles','campaign-info','settings']){
   if(councilCommandNames.includes(x))await enterCouncil(page,{ 'faction-domestic':'domestic','faction-diplomacy':'envoy','treasure-open':'people'}[x]);
   await step(x,'!'+x);await close();await closeCouncil(page);
  }
 }
 {
  for(const k of ['officer','unit']){await step(k,'[data-action="faction-directory"][data-kind="'+k+'"]');await close()}
 }
 const dir=k=>step(k+'-list','.faction-navigation [data-kind="'+k+'"]'),pick=id=>step('pick-'+id,'[data-action="map-quick-select"][data-id="'+id+'"]');
 {
  await dir('city');await step('idle','[data-filter="idle"]');await step('all','[data-filter="all"]');await pick(city.id);
  await page.keyboard.press('Escape');await step('manage','[data-action="map-quick-manage"]:visible');
  await step('officers-tab','.strategy-tabs [data-tab="officers"]');await step('city-tab','.strategy-tabs [data-tab="city"]');await step('collapse','!map-panel-toggle');
  await dir('city');await step('hide-list','.map-quick-directory [data-action="map-directory-toggle"]');
 }
 {
  await dir('army');await pick(a.id);await step('close-army','!map-object-close');await pick(a.id);
  await step('manage-army','.map-object-menu [data-action="map-object-manage"]');await step('collapse','!map-panel-toggle');
 }
 {
  const camera=()=>page.locator('.national-world').getAttribute('data-camera-view-box');
  const originalView=await camera();
  assert.ok(originalView);
  await enterCouncil(page,'scout');await step('scout','!scout-open');
  const source='town-8',choices={city:source,officer:scoutCandidates(s,source)[0].unit.id,target:'town-5'};
  for(const k of ['city','officer','target']){
   await step('choose-'+k,'#scout-'+k);
   if(k==='officer'){
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(()=>!!document.activeElement.closest('.modal')));
   }
   await step('radio-'+k,`[data-assignment-choice="${choices[k]}"]:enabled`);
   await step('confirm-'+k,'!assignment-picker-confirm');
  }
  const point=selector=>page.locator(selector).evaluate(el=>{const m=el.getScreenCTM();return {x:m.e,y:m.f};});
  const handle=await point('[data-route-handle="0.5"]'),via=await point('[data-command-city="town-57"]');
  await page.mouse.move(handle.x,handle.y);await page.mouse.down();await page.mouse.move(via.x,via.y,{steps:10});await page.mouse.up();
  assert.equal(await page.locator('.route-handle.pinned').count(),1);
  await step('route-reset','!route-reset');
  assert.equal(await page.locator('.route-handle.pinned').count(),0);
  await step('map-target','[data-action="map-target-open"][data-kind="scout-target"]');
  await step('map-cancel','!map-target-cancel');await step('return-world','.scouting-screen [data-action="close"]');
  assert.equal(await camera(),originalView,'the scouting draft must not move the campaign camera');
 }
 {
  await dir('city');await pick(city.id);await step('personnel','.map-object-menu [data-group="personnel"]');await step('transfer','[data-task="transfer"]:visible');
  await step('person','[data-personnel-choice]:enabled');await step('transfer-map','!campaign-command-next');
  await step('target','[data-command-city="chenliu"] .city-size-mark');
  assert.equal(await page.locator('[data-command-city="chenliu"]').getAttribute('data-map-target'),'selected');
  await step('review','!campaign-command-next');await step('back','!campaign-command-back');await step('cancel','!campaign-command-cancel');
 }
 {
  await dir('city');await pick(city.id);await step('military','.map-object-menu [data-group="military"]');await step('draft','[data-task="draft"]:visible');await step('cancel','!campaign-command-cancel');
  await dir('city');await pick(city.id);await step('military','.map-object-menu [data-group="military"]');await step('expedition','[data-task="expedition"]:visible');await step('select-unit','[data-command-army-unit]:enabled');await step('cancel','!campaign-command-cancel');
 }
 assert.equal(await page.locator('[data-command-city],[data-command-army],.map-command-screen').count(),0);
 assert.ok(await page.locator('.national-world [data-city="xuchang"]').count());
 assert.equal(await saved(),before,'browsing and cancelling must leave the save unchanged');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,interactions:metrics.length,metrics}));
}finally{await browser?.close();server.kill()}

