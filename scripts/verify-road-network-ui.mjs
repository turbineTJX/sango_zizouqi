import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {newCampaign,launchExpedition,serializeCampaign} from '../strategic-campaign.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4203',SANGO_ART:'off'},stdio:'pipe',windowsHide:true});
let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);});
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await mkdir('outputs/road-network-ui',{recursive:true});
 const state=newCampaign(203,'guandu-200'),home=state.cities.find(c=>c.id==='xuchang'),ids=home.units.slice(0,2).map(u=>u.id);
 assert.equal(launchExpedition(state,{cityId:home.id,officerIds:ids,leader:ids[0],advisor:ids[0],target:'chenliu',policy:'auto'}),null);
 const army=state.armies[0],target=state.junctions.find(n=>n.id==='junction:chenliu:xuchang');
 await addSaveFixture(page,(raw,seed)=>{localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));seed('sango-sovereign-v2',raw);},serializeCampaign(state));
 await page.goto('http://127.0.0.1:4203/#strategy');
 const openOrder=async()=>{
  await page.locator('dialog.scene-loading[open]').waitFor({state:'hidden'});
  await page.locator('[data-campaign-army="'+army.id+'"]').press('Enter');
  await page.locator('.map-selection-card [data-action="campaign-order"]').click();
 };
 await page.locator('.national-world').waitFor();
 assert.equal(await page.locator('.national-world .strategy-junction').count(),state.junctions.length);
 await openOrder();
 const marker=page.locator('[data-command-city="'+target.id+'"]');
 await marker.press('Enter');assert.ok((await page.locator('.command-target-layout > aside').innerText()).includes(target.name));
 assert.equal(await marker.getAttribute('aria-pressed'),'true');await marker.press('Enter');assert.equal(await page.locator('[data-map-target="selected"]').getAttribute('data-command-city'),target.id);
 await page.screenshot({path:'outputs/road-network-ui/target-desktop.png',fullPage:true});
 await page.locator('[data-action="campaign-command-next"]').click();assert.ok((await page.locator('.command-decree').innerText()).includes(target.name));
 await page.locator('[data-action="campaign-pick-confirm"]').click();
 const saved=await page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));assert.equal(saved.armies.find(a=>a.id===army.id).target,target.id);
 await page.reload();await page.locator('.national-world').waitFor();await page.setViewportSize({width:390,height:844});await openOrder();await marker.press('Enter');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
 await page.screenshot({path:'outputs/road-network-ui/target-mobile.png',fullPage:true});assert.deepEqual(errors,[]);
 await writeFile('outputs/road-network-ui/result.json',JSON.stringify({passed:true,junctions:state.junctions.length,errors},null,2));console.log('PASS road junction targets, review, save, desktop and mobile');
}catch(e){if(browser){const p=browser.contexts()[0]?.pages()[0];if(p){await p.screenshot({path:'outputs/road-network-ui/failure.png',fullPage:true});console.log(await p.locator('body').innerText());}}throw e;}finally{await browser?.close();server.kill();}
