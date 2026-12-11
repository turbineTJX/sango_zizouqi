import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {newCampaign,launchExpedition,serializeCampaign} from '../strategic-campaign.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4198',SANGO_ART:'off'},stdio:'pipe',windowsHide:true});
let browser;
const out='outputs/movement-ui';
try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(new Error('server '+c)));});
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:1060}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await mkdir(out,{recursive:true});
  const state=newCampaign(203,'guandu-200'),city=state.cities.find(c=>c.id==='xuchang'),ids=city.units.slice(0,2).map(u=>u.id);
  assert.equal(launchExpedition(state,{cityId:city.id,officerIds:ids,leader:ids[0],advisor:ids[0],target:'chenliu',policy:'auto'}),null);
  const army=state.armies[0],destination=state.cities.find(c=>c.id==='runan');
  await addSaveFixture(page,(raw,seed)=>{localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));seed('sango-sovereign-v2',raw);},serializeCampaign(state));
  await page.goto('http://127.0.0.1:4198/#strategy');await page.locator('.national-world').waitFor();
  assert.equal(await page.locator('.national-world .strategy-road').count(),state.roads.length);
  const marker=page.locator('[data-campaign-army="'+army.id+'"]');
  const selectArmy=async()=>{
   await marker.waitFor();
   await page.locator('dialog.scene-loading[open]').waitFor({state:'hidden'});
   await marker.press('Enter');
  };
  await selectArmy();await page.locator('.map-selection-card [data-action="campaign-order"]').click();
  await page.locator('[data-command-city="'+destination.id+'"]').press('Enter');
  assert.match(await page.locator('.route-itinerary').innerText(),/预计\s*\d+\s*天抵达/);
  await page.locator('[data-action="campaign-command-next"]').click();await page.locator('[data-action="campaign-pick-confirm"]').click();
  const savedArmy=()=>page.evaluate(async id=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).armies.find(a=>a.id===id),army.id);
  const ordered=await savedArmy();
  assert.equal(ordered.target,destination.id);assert.equal(ordered.route.at(-1),destination.id);
  const inspect=async()=>{
   await selectArmy();await page.locator('.map-selection-card [data-action="map-object-manage"]').click();
   assert.ok((await page.locator('.march-road-summary').innerText()).includes(destination.name));
   assert.match(await page.locator('.strategy-panel .strategy-stats').innerText(),/行动力/);
  };
  await inspect();await page.screenshot({path:out+'/desktop.png',fullPage:true});
  await page.reload();await inspect();assert.deepEqual(await savedArmy(),ordered);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await page.screenshot({path:out+'/mobile.png',fullPage:true});
  assert.deepEqual(errors,[]);await writeFile(out+'/result.json',JSON.stringify({passed:true,roads:state.roads.length,errors},null,2));
  console.log('Movement UI passed');
}finally{await browser?.close();server.kill();}
