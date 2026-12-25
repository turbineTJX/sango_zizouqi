import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from './automatic-domestic-campaign.mjs';
import {assignDomestic,DIRECTIONS} from '../domestic.mjs';
import {cityStaffStatus} from '../domestic-feedback.mjs';
import {factionDirectoryRows} from '../faction-directory.mjs';
import {recordOfficerActivities} from '../officer-activity.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const s=newCampaign(203,'guandu-200'),own=s.cities.filter(c=>c.owner==='cao'),gray=own.find(c=>c.id!=='xuchang'&&cityStaffStatus(s,c).idle.length),target=own.find(c=>!['xuchang',gray.id].includes(c.id)&&cityStaffStatus(s,c).idle.length);
assert.ok(target);for(const [i,o] of cityStaffStatus(s,gray).idle.entries())assert.equal(assignDomestic(s,gray.id,Object.keys(DIRECTIONS)[i%6],o.unit.id),null);
const candidates=cityStaffStatus(s,target).idle;for(const [i,o] of candidates.slice(1).entries())assert.equal(assignDomestic(s,target.id,Object.keys(DIRECTIONS)[i%6],o.unit.id),null);
const candidate=candidates[0].unit;recordOfficerActivities(s);validateCampaign(JSON.parse(serializeCampaign(s)));
const out='outputs/city-idle-directory',port='4221';mkdirSync(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'off'},stdio:'pipe',windowsHide:true});let browser;
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page, (save, seedSave)=>{if(!localStorage.getItem('idle-directory-seeded')){seedSave('sango-sovereign-v2',save);localStorage.setItem('idle-directory-seeded','1');}},serializeCampaign(s));
 await page.goto(`http://127.0.0.1:${port}/#strategy`);await page.locator('.national-world').waitFor();const before=await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 await page.locator('.faction-navigation [data-kind="city"]').click();const list=page.locator('.map-quick-directory');await list.waitFor({state:'visible'});assert.equal(await list.locator('[data-action="map-quick-select"]').count(),own.length);
 const idleCities=own.filter(c=>cityStaffStatus(s,c).idle.length).length;
 const checkCounts=async expected=>{
  const nav=page.locator('.self-city-navigation'),ratio=nav.locator('b');
  assert.equal(await ratio.innerText(),expected+'/'+own.length);
  assert.ok(await ratio.evaluate(e=>e.scrollWidth<=e.clientWidth&&e.getBoundingClientRect().left>=0));
  const cityButton=await nav.boundingBox(),turn=await page.locator('.turn-seal').boundingBox();
  assert.ok(cityButton.x>=turn.x+turn.width||cityButton.y+cityButton.height<=turn.y);
  assert.equal(await nav.getAttribute('aria-expanded'),'true');
 };
 await checkCounts(idleCities);
 const grayRow=list.locator(`[data-action="map-quick-select"][data-id="${gray.id}"]`),targetRow=list.locator(`[data-action="map-quick-select"][data-id="${target.id}"]`);assert.ok((await grayRow.getAttribute('class')).includes('city-fully-assigned'));assert.equal(await targetRow.getAttribute('data-idle-count'),'1');
 assert.notEqual(await grayRow.locator('.city-work-status').evaluate(e=>getComputedStyle(e).color),await targetRow.locator('.city-work-status').evaluate(e=>getComputedStyle(e).color));await grayRow.click();assert.ok(await list.isVisible());assert.equal(await grayRow.getAttribute('aria-pressed'),'true');assert.equal(await page.locator('.national-world').getAttribute('data-focus-x'),String(gray.x));
 await targetRow.click();assert.ok(await list.isVisible());assert.equal(await page.locator('.national-world').getAttribute('data-focus-y'),String(target.y));const staff=list.locator('.map-quick-staff [data-list-detail]');
 assert.equal(Number(await staff.innerText()),1);assert.equal(await targetRow.locator('.city-work-status .icon').count(),1);await staff.click();
 const detail=page.locator('dialog.list-detail[open]');assert.equal(await detail.locator('tbody tr').count(),1);assert.equal(await detail.locator('td').last().innerText(),candidate.name);await detail.getByRole('button',{name:'返回'}).click();
 await targetRow.scrollIntoViewIfNeeded();const listScroll=await list.locator('.city-directory-list').evaluate(e=>e.scrollTop);assert.ok(listScroll>0);await targetRow.click();assert.equal(await list.locator('.city-directory-list').evaluate(e=>e.scrollTop),listScroll);
 await list.locator('[data-filter="idle"]').click();assert.equal(await list.locator('.city-fully-assigned').count(),0);await list.locator('[data-filter="all"]').click();
 await list.locator('#map-quick-query').fill(candidate.name);await targetRow.waitFor();await grayRow.waitFor({state:'detached'});assert.equal(await list.locator('[data-action="map-quick-select"]').count(),1);await list.locator('#map-quick-query').fill('');await grayRow.waitFor();assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),before);await list.locator('.city-fully-assigned').first().scrollIntoViewIfNeeded();await page.screenshot({path:out+'/desktop.png',animations:'disabled'});
 for(const width of [390,320]){await page.setViewportSize({width,height:844});assert.ok(await list.isVisible());assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);await grayRow.focus();await page.keyboard.press('Enter');assert.ok(await list.isVisible());const closeCard=page.locator('[data-action="map-object-close"]');await closeCard.click();await targetRow.click();await closeCard.click();assert.ok(await list.isVisible());assert.ok(await list.locator('[data-action="city-idle-assign"]').isVisible());}
 await page.screenshot({path:out+'/mobile.png',animations:'disabled'});
 await checkCounts(idleCities);
 await list.locator('[data-action="city-idle-assign"]').click();await page.locator('.domestic-workbench').waitFor();
 await page.locator('.domestic-workbench [data-direction="agriculture"][data-action="domestic-direction-open"]').click();await page.locator('.domestic-slots .empty:not([disabled])').first().click();await page.locator(`[data-personnel-choice="${candidate.id}"]`).check();
 // The current picker confirms a selected civil officer directly.
 const next=page.locator('[data-action="campaign-command-next"]');if(await next.count())await next.click();await page.locator('[data-action="campaign-pick-confirm"]').click();
 await page.locator('.domestic-direction-detail').waitFor();await page.locator('.modal-header [data-action="close"]').click();
 await page.locator('.domestic-workbench').waitFor();await page.locator('.modal-header [data-action="close"]').click();await list.waitFor({state:'visible'});assert.equal(await targetRow.getAttribute('data-idle-count'),'0');assert.ok((await targetRow.getAttribute('class')).includes('city-fully-assigned'));
 await list.locator('[data-filter="idle"]').click();assert.equal(await list.locator(`[data-action="map-quick-select"][data-id="${target.id}"]`).count(),0);await list.locator('[data-filter="all"]').click();
 await checkCounts(idleCities-1);
 const saved=await page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));validateCampaign(saved);assert.equal(saved.campaign.day,1);assert.equal(factionDirectoryRows(saved,'city').find(c=>c.id===target.id).idle,0);
 await page.reload();await page.locator('.national-world').waitFor();await page.locator('.faction-navigation [data-kind="city"]').click();assert.equal(await list.locator(`[data-action="map-quick-select"][data-id="${target.id}"]`).getAttribute('data-idle-count'),'0');
 assert.deepEqual(errors,[]);writeFileSync(out+'/result.json',JSON.stringify({ownCities:own.length,grayCity:gray.id,assignedCity:target.id,officer:candidate.id,day:saved.campaign.day,errors,checks:['scope','two states','idle-first','idle filter','officer search','map location','keyboard','320/390 mobile','real appointment','immediate refresh','reload','read-only browse']},null,2));console.log('PASS own city scope, highlight/gray, idle-first, search/filter, map focus, keyboard, desktop/mobile, real appointment refresh, reload and read-only browsing');
}finally{await browser?.close();server.kill();}
