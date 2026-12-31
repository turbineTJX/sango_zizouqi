import {progressText} from '../number-rules.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {completeTechnologyBuilding} from '../building-durability.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from './automatic-domestic-campaign.mjs';
import {ACTIONS,assignDomestic,assignmentFor} from '../domestic.mjs';
import {fundCities} from '../tests/resource-fixtures.mjs';
import {peacefulCities} from '../tests/helpers/field-campaign.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='outputs/technology-tree/ui';mkdirSync(out,{recursive:true});
const state=peacefulCities(newCampaign(1)),city=state.cities.find(c=>c.id==='xuchang'),officer=state.campaign.idle.find(o=>o.location===city.id);fundCities(state,100000);city.domestic.techs=['watchtower'];completeTechnologyBuilding(city,'watchtower');
for(const [key,def]of Object.entries(ACTIONS))if(def.direction==='technology'&&key!=='research')city.domestic.cooldowns[key]=1000;
assert.equal(assignDomestic(state,city.id,'technology',officer.unit.id),null);assert.equal(beginExecution(state),null);
// Management is accessible while planning. A partial first round leaves a
// genuine paid project to inspect on the next planning day.
const job=assignmentFor(state,officer.unit.id).action;job.researchRoll=job.chance+.01;
for(let i=0;i<10;i++)assert.ok(advanceCampaignDay(state).dayEnded);
assert.equal(state.campaign.phase,'planning');assert.ok(city.domestic.research.progress>0&&city.domestic.research.progress<100);
const save=serializeCampaign(state),progress=city.domestic.research.progress;validateCampaign(JSON.parse(save));
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4238'},stdio:'pipe',windowsHide:true});let browser,page;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page, (save, seedSave)=>seedSave('sango-sovereign-v2',save),save);await page.goto('http://127.0.0.1:4238/#strategy');
 if(await page.locator('.modal [data-action="close"]').count())await page.locator('.modal [data-action="close"]').first().click();
 await page.locator('.faction-navigation [data-kind="city"]').click();await page.locator('.city-directory-item[data-id="xuchang"]').click();if(await page.locator('[data-action="map-object-close"]').isVisible())await page.locator('[data-action="map-object-close"]').click();await page.locator('[data-action="map-quick-manage"][data-id="xuchang"]').click();
 await page.locator('[data-city-disclosure="xuchang:technology"]>summary').click();
 const tree=page.locator('[data-city-technology="xuchang"]');await tree.waitFor();assert.equal(await tree.locator('.technology-branches [data-technology]').count(),13);assert.equal(await tree.locator('[data-technology-state="researching"]').count(),1);assert.equal(await tree.locator('progress').getAttribute('value'),String(progressText(progress)));assert.match(await tree.locator('.technology-progress').innerText(),/已研究\s*10个工作日/);
 assert.doesNotMatch(await tree.textContent(),/·/);
 assert.equal(await tree.locator('[data-technology="watchtower"]').getAttribute('data-technology-state'),'complete');assert.match(await tree.locator('.technology-tower').innerText(),/32/);
 const advanced=tree.locator('[data-technology="militarySupply"]');assert.equal(await advanced.getAttribute('data-technology-state'),'locked');await advanced.locator('summary').click();assert.match(await advanced.innerText(),/本城技术负责人≥2人（当前1人）/);assert.match(await advanced.innerText(),/工坊3级/);assert.match(await advanced.innerText(),/降低25%/);
 await tree.locator('.technology-progress').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/desktop.png'});
 for(const [width,height] of [[1280,720],[1920,1080]]){
  await page.setViewportSize({width,height});await page.evaluate(()=>document.fonts.ready);
  await tree.locator('.technology-node').first().scrollIntoViewIfNeeded();
  assert.equal(await tree.locator('.technology-branches .technology-node-title .icon').count(),13);
  await page.screenshot({path:out+'/tech-'+width+'.png'});
 }
 await tree.locator('.technology-other>summary').focus();assert.equal(await page.evaluate(()=>document.activeElement?.tagName),'SUMMARY');await page.keyboard.press('Enter');assert.equal(await tree.locator('[data-technology="longbow"]').getAttribute('data-technology-state'),'foreign');await tree.locator('[data-technology="longbow"] summary').click();assert.match(await tree.locator('[data-technology="longbow"]').innerText(),/没有长弓兵资质/);
 await page.setViewportSize({width:390,height:844});await tree.locator('.technology-progress').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/mobile.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.equal(await tree.evaluate(el=>el.scrollWidth>el.clientWidth),false);
 const panel=await page.locator('.strategy-panel:has(.technology-tree)').boundingBox(),commands=await page.locator('.world-commands').boundingBox();
 assert.ok(panel.y+panel.height<=commands.y,'科技面板须避开地图指令');
 const stored=await page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));validateCampaign(stored);assert.equal(stored.cities.find(c=>c.id==='xuchang').domestic.research.progress,progress);assert.deepEqual(errors,[]);
 writeFileSync(out+'/summary.json',JSON.stringify({progress,workedDays:10,localNodes:13,allNodes:23,visionRadius:32,errors},null,2));console.log('PASS city technology tree: real saved progress, conditions, persistent watchtower, keyboard and desktop/mobile layout');
}catch(error){if(page){await page.screenshot({path:out+'/failure.png',fullPage:true});console.log((await page.locator('body').innerText()).slice(-5000));}throw error;}finally{await browser?.close();server.kill();}
