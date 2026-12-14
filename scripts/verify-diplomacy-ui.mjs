import {pendingActivityReports,acknowledgeActivityReports} from '../activity-nodes.mjs';
import {chooseAssignment} from './assignment-picker-ui-helpers.mjs';
import {resumePlayerTime,pausePlayerTime} from './time-control-ui-helpers.mjs';
import {chooseMapTarget} from './map-target-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {newCampaign,serializeCampaign,validateCampaign} from '../tests/helpers/auto-domestic-campaign.mjs';
import {lordCity,diplomaticOfficerCandidates} from '../diplomacy.mjs';
import {proposeDiplomatic,untilDiplomatic} from '../tests/helpers/diplomacy-campaign.mjs';
import {requestStrategicOrder} from '../strategic-orders.mjs';
import {servingPeople} from '../talent-core.mjs';
import {fundCities} from '../tests/resource-fixtures.mjs';
import {PAGE_GUIDE_STORAGE_KEY} from '../page-guides.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const port='4224',out='outputs/diplomacy-ui';mkdirSync(out,{recursive:true});
// A funded, genuinely food-short fixture exercises the purchase UI. The
// untouched opening treasury cannot pay this controlled proposal and journey.
const planning=newCampaign(281,'guandu-200');fundCities(planning,9000);lordCity(planning,'cao').grain=2000;planning.grain=Math.floor(planning.cities.filter(c=>c.owner==='cao').reduce((n,c)=>n+c.grain,0));
planning.campaign.diplomacy.relations['cao:sunce']=55;planning.campaign.diplomacy.relations['cao:yuan']=85;
const pending=structuredClone(planning),{p,o}=proposeDiplomatic(pending,{goal:'buyGrain',direction:'commerce'});untilDiplomatic(pending,()=>p.status==='pending'&&pending.campaign.phase==='planning');
assert.equal(p.approvals.sunce,undefined);
// Match the controlled border used by untilDiplomatic on the signing day too.
// Keep diplomacy, both rulers' approvals and settlement live.
pending.campaign.ai.lastPlanDay=pending.campaign.day;
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'on'},stdio:'pipe',windowsHide:true});let browser;
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});browser=await chromium.launch({channel:'msedge',headless:true});const errors=[];
 const seeded=async(s,viewport={width:1440,height:1000},keepReport=null)=>{
  s=structuredClone(s);
  acknowledgeActivityReports(s,pendingActivityReports(s).filter(n=>!keepReport||n.result?.proposalId!==keepReport||n.phase!=='pending').map(n=>n.id));
  const page=await browser.newPage({viewport,serviceWorkers:'block'});page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(({save,guideKey})=>{localStorage.setItem('sango-sovereign-v2',save);localStorage.setItem(guideKey,JSON.stringify({version:1,enabled:false,seen:[]}));},{save:serializeCampaign(s),guideKey:PAGE_GUIDE_STORAGE_KEY});await page.goto(`http://127.0.0.1:${port}/#strategy`);await page.locator('.national-world').waitFor();await page.evaluate(()=>document.fonts.ready);if(!keepReport&&await page.getByRole('heading',{name:'战略奏报',exact:true}).isVisible())await page.locator('.modal-header [data-action="close"]').click();if(!keepReport)assert.equal(await page.locator('#overlay-root .modal-backdrop').count(),0,await page.locator('#overlay-root').innerText());return page;};
 const page=await seeded(planning);await page.locator('[data-action="faction-diplomacy"]').click();await page.locator('.diplomacy-panel').waitFor();assert.equal(await page.locator('.diplomatic-direction').count(),3);
 if(!process.argv.includes('--relations-only')){
  const first=await seeded(pending,{width:1366,height:900},p.id);
  await first.locator(`[data-action="diplomacy-review"][data-proposal="${p.id}"]`).first().click();
  const offer=first.locator(`[data-diplomatic-proposal="${p.id}"]`);
  await first.screenshot({path:out+'/decision-desktop.png'});
  await offer.locator('[data-action="diplomacy-approve"]').click();
  assert.equal(await offer.locator('[data-action="diplomacy-approve"]').count(),0);
  assert.ok(await first.locator('.diplomatic-waiting').isVisible());
  assert.equal(await offer.locator('.decision-risk').count(),0);
  assert.equal(await offer.locator('[data-action="diplomacy-renegotiate"]').isVisible(),false);
  await first.screenshot({path:out+'/waiting-desktop.png'});
  await offer.locator('summary').click();
  await offer.locator('[data-action="diplomacy-renegotiate"]').click();
  assert.ok(await first.locator(`.diplomatic-running [data-diplomatic-proposal="${p.id}"]`).isVisible());
  await first.close();
  const cession=newCampaign(281,'guandu-200');fundCities(cession,9000);
  const {p:land}=proposeDiplomatic(cession,{goal:'peace',relation:0,clauses:[{kind:'city',from:'cao',to:'sunce',cityId:'atlas-zhongli'},{kind:'peace',from:'cao',to:'sunce',duration:30,after:[1]},{kind:'nonaggression',from:'cao',to:'sunce',duration:30,after:[1]},{kind:'nonaggression',from:'sunce',to:'cao',duration:30,after:[1]}]});untilDiplomatic(cession,()=>land.status==='pending'&&cession.campaign.phase==='planning');
  const landPage=await seeded(cession,undefined,land.id);await landPage.locator(`[data-action="diplomacy-review"][data-proposal="${land.id}"]`).first().click();const landCard=landPage.locator(`[data-diplomatic-proposal="${land.id}"]`);
  assert.match(await landCard.locator('header').innerText(),/割地停战/);assert.match(await landCard.locator('.diplomatic-offer-summary').innerText(),/移交城池[\s\S]*前置交付后生效/);assert.equal(await landCard.locator('[data-action="diplomacy-approve"]').isEnabled(),true);
  const stored=await landPage.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
  await landCard.locator('.diplomatic-clause-details>summary').click();assert.equal(await landCard.locator('.diplomatic-settlement-site').count(),2);await landCard.scrollIntoViewIfNeeded();await landPage.screenshot({path:out+'/cession-desktop.png'});
  await landPage.setViewportSize({width:390,height:844});assert.ok(await landPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await landCard.scrollIntoViewIfNeeded();await landPage.screenshot({path:out+'/cession-mobile.png'});
  assert.equal(await landPage.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),stored);await landPage.close();
 }
 await page.evaluate(()=>document.fonts.ready);
 assert.equal(await page.locator('.diplomatic-relations-table').isVisible(),false);
 await page.screenshot({path:out+'/planning-desktop.png'});
 await page.locator('.diplomatic-relations>summary').click();
 const matrix=page.locator('.diplomatic-relations-table'),sunce=matrix.locator('[data-diplomatic-faction="sunce"]'),yuan=matrix.locator('[data-diplomatic-faction="yuan"]');
 assert.equal(await matrix.locator('thead th').count(),20);
 assert.equal(await sunce.locator('[data-diplomatic-relation]').innerText(),'55');assert.equal(await sunce.locator('[data-diplomatic-multiplier]').innerText(),'1.2×');
 assert.equal(await sunce.locator('[data-diplomatic-action="border"]').innerText(),'议价');assert.equal(await sunce.locator('[data-diplomatic-action="buyGrain"]').getAttribute('data-unlocked'),'true');
 assert.equal(await yuan.locator('[data-diplomatic-action="border"]').innerText(),'议价');
 await page.screenshot({path:out+'/relations-desktop.png'});await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 const scroll=page.locator('.diplomatic-relations .personnel-table-wrap');assert.ok(await scroll.evaluate(el=>el.scrollWidth>el.clientWidth));
 await page.screenshot({path:out+'/relations-mobile.png'});await scroll.evaluate(el=>el.scrollLeft=el.scrollWidth);
 const wrapBox=await scroll.boundingBox(),nameBox=await sunce.locator('th').boundingBox();assert.ok(nameBox.x>=wrapBox.x&&nameBox.x<wrapBox.x+8,'faction name stays visible while scrolling actions');
 await page.screenshot({path:out+'/relations-mobile-scrolled.png'});await page.setViewportSize({width:1440,height:1000});
 if(process.argv.includes('--relations-only')){assert.deepEqual(errors,[]);console.log('PASS diplomacy faction/action matrix: actual relations and multipliers, locked thresholds, desktop/mobile containment, sticky faction names, no browser errors');await browser.close();browser=null;server.kill();process.exit(0);}


 await page.locator('.diplomatic-relations>summary').click();
 const clearTarget=page.locator('[data-action="diplomacy-target-clear"]'),beforeTarget=await page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 assert.equal(await clearTarget.isVisible(),false);
 await page.locator('#diplomacy-goal').selectOption('buyGrain');await chooseMapTarget(page,'[data-kind="diplomacy"][data-action="map-target-open"]',planning.cities.find(c=>c.owner==='sunce').id);
 assert.equal(await clearTarget.isVisible(),true);assert.equal(await page.locator('[data-envoy-direction="commerce"]').evaluate(el=>el.classList.contains('matches-goal')),true);
 await clearTarget.click();assert.equal(await clearTarget.isVisible(),false);assert.equal(await page.locator('#diplomacy-target').inputValue(),'');assert.equal(await page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),beforeTarget);
 await chooseMapTarget(page,'[data-kind="diplomacy"][data-action="map-target-open"]',planning.cities.find(c=>c.owner==='sunce').id);await page.locator('[data-action="diplomacy-goal"]').click();
 const officer=diplomaticOfficerCandidates(planning,'cao','commerce')[0];await page.locator('.diplomatic-staff>summary').click();assert.equal(await page.locator('#diplomacy-officer-commerce-button').isDisabled(),true);await chooseAssignment(page,'#diplomacy-city-commerce-button',officer.location);await chooseAssignment(page,'#diplomacy-officer-commerce-button',officer.unit.id);assert.match(await page.locator('#diplomacy-officer-commerce-button').innerText(),new RegExp(officer.unit.name));const beforeSelection=await page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));await chooseAssignment(page,'#diplomacy-city-commerce-button',planning.cities.find(c=>c.owner==='cao'&&c.id!==officer.location).id);assert.equal(await page.locator('#diplomacy-officer-commerce').inputValue(),'');assert.equal(await page.locator('[data-action="diplomacy-assign"][data-direction="commerce"]').isDisabled(),true);await chooseAssignment(page,'#diplomacy-city-commerce-button',officer.location);await chooseAssignment(page,'#diplomacy-officer-commerce-button',officer.unit.id);assert.equal(await page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),beforeSelection);await page.locator('[data-action="diplomacy-assign"][data-direction="commerce"]').click();let saved=await page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));assert.ok(saved.campaign.diplomacy.assignments.some(a=>a.officerId===officer.unit.id));validateCampaign(saved);await page.screenshot({path:out+'/directions-desktop.png'});await page.close();
 const queued=structuredClone(pending);untilDiplomatic(queued,()=>queued.campaign.phase==='planning');assert.ok(requestStrategicOrder(queued,{kind:'assign',cityId:o.location,officerIds:[o.unit.id],direction:'commerce'},'after').queued);const waiting=await seeded(queued);if(await waiting.getByRole('heading',{name:'战略奏报',exact:true}).isVisible())await waiting.locator('.modal-header [data-action="close"]').click();await waiting.locator('[data-action="faction-diplomacy"]').click();await waiting.locator('[data-action="diplomacy-cancel-order"]').click();saved=await waiting.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));assert.equal(saved.campaign.diplomacy.orders.length,0);assert.deepEqual(servingPeople(saved).get(o.unit.id).unit.mission,servingPeople(queued).get(o.unit.id).unit.mission);validateCampaign(saved);await waiting.close();
 const review=await seeded(pending,{width:844,height:390},p.id);await review.locator(`[data-action="diplomacy-review"][data-proposal="${p.id}"]`).first().click();const card=review.locator(`[data-diplomatic-proposal="${p.id}"]`);assert.equal(await card.locator('[data-action="diplomacy-approve"]').count(),1);assert.equal(await card.locator('.diplomatic-offer-summary p').count(),2);assert.equal(await card.locator('input,select').count(),0);
 await review.evaluate(()=>document.fonts.ready);
 await review.setViewportSize({width:844,height:390});
 const approve=card.locator('[data-action="diplomacy-approve"]');
 await review.screenshot({path:out+'/offer-landscape.png'});
 assert.ok(await approve.evaluate(el=>{const box=el.getBoundingClientRect();return box.top>=0&&box.bottom<=innerHeight&&el.contains(document.elementFromPoint(box.x+10,box.y+10));}));
 await review.setViewportSize({width:1440,height:1000});
 const before=await review.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));await review.locator('.diplomatic-staff>summary').click();await review.locator('.diplomatic-direction [data-action="campaign-info-detail"]').first().click();await review.locator('[data-action="campaign-info-page"][data-page="当前动态"]').click();await review.locator('[data-info-section="activity"]').waitFor();await review.locator('.modal-header [data-action="close"]').click();assert.equal(await review.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),before);
 await card.scrollIntoViewIfNeeded();await review.screenshot({path:out+'/proposal-desktop.png'});await review.setViewportSize({width:390,height:844});await card.scrollIntoViewIfNeeded();assert.ok(await review.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await review.screenshot({path:out+'/proposal-mobile.png'});
 await card.locator('[data-action="diplomacy-approve"]').click();saved=await review.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));const approved=saved.campaign.diplomacy.proposals.find(x=>x.id===p.id);assert.equal(approved.approvals.cao.controller,'player');assert.ok(['pending','approved'].includes(approved.status));assert.equal(saved.campaign.diplomacy.contracts.some(x=>x.id===p.id),false);validateCampaign(saved);
 await review.locator('.modal-header [data-action="close"]').click();
 // Beginning a planning turn may pause on fresh reports before advancing a day.
 const reports=review.getByRole('heading',{name:'战略奏报',exact:true});
 const started=Date.now(),day=saved.campaign.day;
 while(!saved.campaign.diplomacy.contracts.some(x=>x.id===p.id)){
  assert.ok(Date.now()-started<90000&&saved.campaign.day<=day+3,JSON.stringify({day:saved.campaign.day,offer:saved.campaign.diplomacy.proposals.find(x=>x.id===p.id)?.status,events:saved.campaign.activity.nodes.filter(n=>n.result?.proposalId===p.id).map(n=>n.text)}));
  if(await reports.isVisible())await review.locator('.modal-header [data-action="close"]').click();
  if(await review.locator('.world-turn').getAttribute('aria-busy')!=='true')await resumePlayerTime(review);
  await review.waitForTimeout(200);
  saved=await review.evaluate(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
 }
 if(!await reports.isVisible())await pausePlayerTime(review);
 validateCampaign(saved);
 if(await review.getByRole('heading',{name:'战略奏报',exact:true}).isVisible())await review.locator('.modal-header [data-action="close"]').click();assert.ok(await review.locator('[data-diplomatic-officer]').count()>0);await review.screenshot({path:out+'/envoys-mobile.png'});assert.deepEqual(errors,[]);console.log('PASS diplomacy direction appointment, readonly proposal/person record, report review/return, explicit approval, actual signing and markers, desktop/mobile, save validation, no browser errors');
}catch(error){
 for(const context of browser?.contexts()||[])for(const page of context.pages()){
  console.error((await page.locator('#overlay-root').innerText()).slice(0,320));
  await page.screenshot({path:out+'/failure.png'}).catch(()=>{});
 }
 throw error;
}finally{await browser?.close();server.kill();}
