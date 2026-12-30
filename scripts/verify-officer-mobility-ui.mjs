import {pendingActivityReports,acknowledgeActivityReports} from '../activity-nodes.mjs';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from '../tests/helpers/auto-domestic-campaign.mjs';
import {fundCities} from '../tests/resource-fixtures.mjs';
import {readyTalent} from '../tests/helpers/talent.mjs';
import {assignDomestic,ACTIONS} from '../domestic.mjs';
import {resolveOfficerLoss,fateRoll,officerLossResult,updateCaptives} from '../officer-fates.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4195',SANGO_ART:'off'},stdio:'pipe',windowsHide:true});let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);});browser=await chromium.launch({channel:'msedge',headless:true});await mkdir('outputs/officer-mobility-ui',{recursive:true});
 for(const kind of ['mission','captive']){
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(9500);
  const s=newCampaign(15),c=s.cities.find(c=>c.id==='xuchang');fundCities(s,100000);
  let id;
  if(kind==='mission'){
   readyTalent(s,'chenliu');const o=s.campaign.idle.find(o=>o.location===c.id&&o.unit.id!==c.governor&&o.faction==='cao');id=o.unit.id;
   for(const [k,d]of Object.entries(ACTIONS))if(d.direction==='talent'&&k!=='hire')c.domestic.cooldowns[k]=10000;
   assert.equal(assignDomestic(s,c.id,'talent',id),null);beginExecution(s);advanceCampaignDay(s);assert.ok(o.unit.mission);
  }else{
   const unit=c.units.find(u=>u.id!==c.governor&&u.id!=='cao');id=unit.id;let eventId;
   for(let i=0;i<10000;i++){const k='ui:'+i;if(officerLossResult(fateRoll(s,k),'yuan')==='CAPTIVE'){eventId=k;break;}}
   assert.equal(resolveOfficerLoss(s,{unit,faction:'cao',location:'guandu',enemy:'yuan',eventId}),'CAPTIVE');
   for(let i=0;i<300&&s.campaign.domestic.people.find(p=>p.id===id)?.custody;i++)updateCaptives(s);
  }
  validateCampaign(JSON.parse(serializeCampaign(s)));
  acknowledgeActivityReports(s,pendingActivityReports(s).map(n=>n.id));
  await addSaveFixture(page, (raw, seedSave)=>{
   localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
   if(!sessionStorage.getItem('fixture')){seedSave('sango-sovereign-v2',raw);sessionStorage.setItem('fixture','1');}
  },serializeCampaign(s));
  await page.goto('http://127.0.0.1:4195/#strategy');
  await page.locator('.sovereign-hud').waitFor();
  const openOfficer=async()=>{await page.locator('[data-action="campaign-info"]').click();await page.locator('[data-action="info-menu-scope"][data-scope="all"]').click();await page.locator('[data-action="info-menu-list"][data-kind="officer"]').click();await page.locator(`.info-directory [data-id="${id}"]`).click();};
  await openOfficer();
  const status=page.locator('#overlay-root [data-info-section="status"]');assert.match(await status.innerText(),kind==='mission'?/赴访途中/:/被俘/);await page.screenshot({path:`outputs/officer-mobility-ui/${kind}-desktop.png`,animations:'disabled'});
  if(kind==='mission'){
   await page.locator('.affiliation-links [data-kind="journey"]').click();
   assert.match(await status.innerText(),/派出城[\s\S]*目的地/);
   await page.locator('[data-action="campaign-info-back"]').click();
  }
  if(kind==='captive'){await page.locator('.affiliation-links [data-kind="custody"]').click();await page.locator('[data-action="personnel-ransom"]').click();await page.locator('[data-action="campaign-confirm-action"]').click();await page.locator('.affiliation-links [data-kind="journey"]').click();assert.match(await status.innerText(),/赎回返城/);const saved=await page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));assert.ok(saved.gold<s.gold);assert.ok(saved.campaign.idle.find(o=>o.unit.id===id)?.destination);await page.reload();await openOfficer();await page.locator('.affiliation-links [data-kind="journey"]').click();assert.match(await status.innerText(),/赎回返城/);}
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:`outputs/officer-mobility-ui/${kind}-mobile.png`,animations:'disabled'});assert.deepEqual(errors,[]);await context.close();
 }
 console.log('PASS: mission location, prisoner detail, ransom command, saved return journey, desktop and mobile');
}finally{await browser?.close();server.kill();}
