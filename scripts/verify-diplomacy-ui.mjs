import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {chooseAssignment} from './assignment-picker-ui-helpers.mjs';
import {chooseMapTarget} from './map-target-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {newCampaign,serializeCampaign,validateCampaign} from '../tests/helpers/auto-domestic-campaign.mjs';
import {lordCity,diplomaticOfficerCandidates} from '../diplomacy.mjs';
import {proposeDiplomatic,untilDiplomatic,prepareGrainBuyer} from '../tests/helpers/diplomacy-campaign.mjs';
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
// No assignment pins the other ruler to the city during approval or signing.
const pending=structuredClone(planning);
const {p,o}=proposeDiplomatic(pending,{goal:'buyGrain',direction:'commerce',other:'force-7'});untilDiplomatic(pending,()=>p.status==='pending'&&pending.campaign.phase==='executing');
const next=structuredClone(pending);untilDiplomatic(next,()=>next.campaign.phase==='planning');
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'on'},stdio:'pipe',windowsHide:true});let browser;
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});browser=await chromium.launch({channel:'msedge',headless:true});const errors=[];
 const seeded=async(s,viewport={width:1440,height:1000},keepReport=false)=>{const page=await browser.newPage({viewport});page.on('pageerror',e=>errors.push(e.message));await addSaveFixture(page, ({save,guideKey}, seedSave)=>{seedSave('sango-sovereign-v2',save);localStorage.setItem(guideKey,JSON.stringify({version:1,enabled:false,seen:[]}));},{save:serializeCampaign(s),guideKey:PAGE_GUIDE_STORAGE_KEY});await page.goto(`http://127.0.0.1:${port}/#strategy`);await page.locator('.national-world').waitFor();if(!keepReport&&await page.getByRole('heading',{name:'战略奏报',exact:true}).isVisible())await page.locator('.modal-header [data-action="close"]').click();if(!keepReport)assert.equal(await page.locator('#overlay-root .modal-backdrop').count(),0,await page.locator('#overlay-root').innerText());return page;};
 const page=await seeded(planning);await page.locator('[data-action="faction-diplomacy"]').click();await page.locator('.diplomacy-panel').waitFor();assert.equal(await page.locator('.diplomatic-direction').count(),3);
 if(!process.argv.includes('--relations-only')){
  const visitors=newCampaign(281,'coalition-190','cao');
  // Keep the same two-gift fixture as the approval regression test.
  visitors.campaign.diplomacy.relations['force-17:force-19']=0;
  visitors.campaign.diplomacy.wars['force-17:force-19'].active=true;
  for(const f of ['force-18','force-19'])prepareGrainBuyer(visitors,f);
  const gifts=()=>visitors.campaign.diplomacy.proposals.filter(q=>q.status==='pending'&&q.factions[1]==='cao'&&q.clauses[0].gift);
  untilDiplomatic(visitors,()=>gifts().length>=2&&visitors.campaign.phase==='executing',10);
  const mid=await seeded(visitors,{width:844,height:390});
  const read=page=>page.evaluate(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
  const beforeReview=await read(mid);
  await mid.locator('[data-action="diplomacy-preview"]').click();
  const list=mid.locator('.diplomatic-pending');
  assert.match(await list.innerText(),/190年1月11日/);
  assert.match(await list.innerText(),/向我方赠礼/);
  assert.equal(await list.locator('.diplomatic-decisions').count(),0);
  await mid.evaluate(()=>document.fonts.ready);
  await mid.screenshot({path:out+'/visitors-mid-turn.png'});
  await mid.locator('.modal-header [data-action="close"]').click();
  assert.deepEqual(await read(mid),beforeReview);
  await mid.locator('.turn-seal').click();
  const [gift,counter]=gifts();
  const reviewGift=mid.locator(`[data-action="diplomacy-review"][data-proposal="${gift.id}"]`);
  await reviewGift.waitFor({timeout:60000});
  assert.equal(await mid.locator('[data-report-node]').filter({hasNot:mid.locator('[data-action="diplomacy-review"]')}).count(),0);
  assert.equal((await read(mid)).campaign.day,11);
  await reviewGift.click();
  await mid.screenshot({path:out+'/visitors-planning.png'});
  const card=id=>mid.locator(`[data-diplomatic-proposal="${id}"]`);
  assert.equal(await card(gift.id).locator('.diplomatic-decisions button:enabled').count(),3);
  await card(gift.id).locator('[data-action="diplomacy-approve"]').click();
  await card(counter.id).locator('[data-action="diplomacy-renegotiate"]').click();
  const checked=await read(mid),d=checked.campaign.diplomacy;
  assert.equal(d.assignments.some(a=>a.faction==='cao'),false);
  assert.equal(d.proposals.find(q=>q.id===gift.id).approvals.cao.controller,'player');
  assert.equal(d.proposals.find(q=>q.id===counter.id).status,'negotiating');
  validateCampaign(checked);await mid.close();
  const first=await seeded(next,{width:1366,height:900},true);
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
  const landPage=await seeded(cession);await landPage.locator('[data-action="faction-diplomacy"]').click();const landCard=landPage.locator(`[data-diplomatic-proposal="${land.id}"]`);
  assert.match(await landCard.locator('header').innerText(),/割地停战/);
  const terms=landCard.locator('.diplomatic-offer-summary [data-list-detail]').first();
  await terms.click();
  const clauses=landPage.locator('dialog.list-detail');
  assert.equal(await clauses.locator('h2').innerText(),'我方给予');
  assert.match(await clauses.innerText(),/移交城池[\s\S]*前置交付后生效/);
  await clauses.getByRole('button',{name:'返回'}).click();
  assert.equal(await landCard.locator('[data-action="diplomacy-approve"]').isEnabled(),true);
  const stored=await landPage.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
  await landCard.locator('.diplomatic-clause-details>summary').click();assert.equal(await landCard.locator('.diplomatic-settlement-site').count(),2);await landCard.scrollIntoViewIfNeeded();await landPage.screenshot({path:out+'/cession-desktop.png'});
  await landPage.setViewportSize({width:390,height:844});assert.ok(await landPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await landCard.scrollIntoViewIfNeeded();await landPage.screenshot({path:out+'/cession-mobile.png'});
  assert.equal(await landPage.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),stored);await landPage.close();
 }
 await page.evaluate(()=>document.fonts.ready);
 assert.equal(await page.locator('.diplomatic-relations-table').isVisible(),true);
 await page.screenshot({path:out+'/planning-desktop.png'});
 const matrix=page.locator('.diplomatic-relations-table'),sunce=matrix.locator('[data-diplomatic-faction="sunce"]'),yuan=matrix.locator('[data-diplomatic-faction="yuan"]');
 assert.equal(await matrix.locator('thead th').count(),22);
 assert.equal(await sunce.locator('[data-diplomatic-action="contain"]').getAttribute('data-unlocked'),'true');
 assert.equal(await sunce.locator('[data-diplomatic-action="alliance"]').innerText(),'60');
 assert.equal(await sunce.locator('[data-diplomatic-action="aid"]').innerText(),'70');
 assert.equal(await sunce.locator('[data-diplomatic-relation]').innerText(),'55');assert.equal(await sunce.locator('[data-diplomatic-multiplier]').innerText(),'120%');
 assert.equal(await sunce.locator('[data-diplomatic-action="border"]').innerText(),'议价');assert.equal(await sunce.locator('[data-diplomatic-action="buyGrain"]').getAttribute('data-unlocked'),'true');
 assert.equal(await yuan.locator('[data-diplomatic-action="border"]').innerText(),'议价');
 await page.screenshot({path:out+'/relations-desktop.png'});await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 const scroll=page.locator('.diplomatic-relations .personnel-table-wrap');assert.ok(await scroll.evaluate(el=>el.scrollWidth>el.clientWidth));
 await page.screenshot({path:out+'/relations-mobile.png'});await scroll.evaluate(el=>el.scrollLeft=el.scrollWidth);
 const wrapBox=await scroll.boundingBox(),nameBox=await sunce.locator('th').boundingBox();assert.ok(nameBox.x>=wrapBox.x&&nameBox.x<wrapBox.x+8,'faction name stays visible while scrolling actions');
 await page.screenshot({path:out+'/relations-mobile-scrolled.png'});await page.setViewportSize({width:1440,height:1000});
 if(process.argv.includes('--relations-only')){assert.deepEqual(errors,[]);console.log('PASS diplomacy faction/action matrix: actual relations and multipliers, locked thresholds, desktop/mobile containment, sticky faction names, no browser errors');await browser.close();browser=null;server.kill();process.exit(0);}


 const clearTarget=page.locator('[data-action="diplomacy-target-clear"]'),beforeTarget=await page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 assert.equal(await clearTarget.isVisible(),false);
 await page.locator('#diplomacy-goal').selectOption('buyGrain');await chooseMapTarget(page,'[data-kind="diplomacy"][data-action="map-target-open"]',planning.cities.find(c=>c.owner==='sunce').id);
 assert.equal(await clearTarget.isVisible(),true);assert.equal(await page.locator('[data-envoy-direction="commerce"]').evaluate(el=>el.classList.contains('matches-goal')),true);
 await clearTarget.click();assert.equal(await clearTarget.isVisible(),false);assert.equal(await page.locator('#diplomacy-target').inputValue(),'');assert.equal(await page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),beforeTarget);
 await chooseMapTarget(page,'[data-kind="diplomacy"][data-action="map-target-open"]',planning.cities.find(c=>c.owner==='sunce').id);await page.locator('[data-action="diplomacy-goal"]').click();
 const officer=diplomaticOfficerCandidates(planning,'cao','commerce')[0];await page.locator('.diplomatic-staff>summary').click();assert.equal(await page.locator('#diplomacy-officer-commerce-button').isDisabled(),true);await chooseAssignment(page,'#diplomacy-city-commerce-button',officer.location);await chooseAssignment(page,'#diplomacy-officer-commerce-button',officer.unit.id);assert.match(await page.locator('#diplomacy-officer-commerce-button').innerText(),new RegExp(officer.unit.name));const beforeSelection=await page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));await chooseAssignment(page,'#diplomacy-city-commerce-button',planning.cities.find(c=>c.owner==='cao'&&c.id!==officer.location).id);assert.equal(await page.locator('#diplomacy-officer-commerce').inputValue(),'');assert.equal(await page.locator('[data-action="diplomacy-assign"][data-direction="commerce"]').isDisabled(),true);await chooseAssignment(page,'#diplomacy-city-commerce-button',officer.location);await chooseAssignment(page,'#diplomacy-officer-commerce-button',officer.unit.id);assert.equal(await page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),beforeSelection);await page.locator('[data-action="diplomacy-assign"][data-direction="commerce"]').click();let saved=await page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));assert.ok(saved.campaign.diplomacy.assignments.some(a=>a.officerId===officer.unit.id));validateCampaign(saved);await page.screenshot({path:out+'/directions-desktop.png'});await page.close();
 const queued=structuredClone(pending);untilDiplomatic(queued,()=>queued.campaign.phase==='planning');assert.ok(requestStrategicOrder(queued,{kind:'assign',cityId:o.location,officerIds:[o.unit.id],direction:'commerce'},'after').queued);const waiting=await seeded(queued);if(await waiting.getByRole('heading',{name:'战略奏报',exact:true}).isVisible())await waiting.locator('.modal-header [data-action="close"]').click();await waiting.locator('[data-action="faction-diplomacy"]').click();await waiting.locator('[data-action="diplomacy-cancel-order"]').click();saved=await waiting.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));assert.equal(saved.campaign.diplomacy.orders.length,0);assert.deepEqual(servingPeople(saved).get(o.unit.id).unit.mission,servingPeople(queued).get(o.unit.id).unit.mission);validateCampaign(saved);await waiting.close();
 const rejected=await seeded(next);
 await rejected.locator('[data-action="faction-diplomacy"]').click();
 await rejected.locator(`[data-diplomatic-proposal="${p.id}"] [data-action="diplomacy-reject"]`).click();
 const refused=await rejected.evaluate(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
 assert.equal(refused.campaign.diplomacy.proposals.find(q=>q.id===p.id).status,'rejected');
 validateCampaign(refused);await rejected.close();
 const review=await seeded(next,undefined,true),report=review.locator('[data-report-node]').filter({has:review.locator(`[data-action="diplomacy-review"][data-proposal="${p.id}"]`)}),reportSaved=await review.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 await report.locator('[data-action="activity-alert-record"]').click();await review.locator('.activity-report-detail').waitFor();assert.ok(await review.locator('.report-facts dd').count()>=3);
 await review.locator(`.activity-report-detail [data-action="diplomacy-review"]`).click();await review.locator('.diplomacy-panel').waitFor();await review.locator('.modal-header [data-action="close"]').click();await review.locator('.activity-report-detail').waitFor();assert.equal(await review.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),reportSaved);await review.getByRole('button',{name:'返回奏报',exact:true}).click();
 await review.locator(`[data-action="diplomacy-review"][data-proposal="${p.id}"]`).click();const card=review.locator(`[data-diplomatic-proposal="${p.id}"]`);await card.scrollIntoViewIfNeeded();assert.equal(await card.locator('[data-action="diplomacy-approve"]').count(),1);assert.match(await card.innerText(),/我方给予[\s\S]*对方给予/);assert.equal(await card.locator('input,select').count(),0);
 const before=await review.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));await review.locator('.diplomatic-staff>summary').click();await review.locator('.diplomatic-direction [data-action="campaign-info-detail"]').first().click();await review.locator('[data-action="campaign-info-page"][data-page="当前动态"]').click();await review.locator('[data-info-section="activity"]').waitFor();await review.locator('.modal-header [data-action="close"]').click();assert.equal(await review.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),before);
 await card.scrollIntoViewIfNeeded();await review.screenshot({path:out+'/proposal-desktop.png'});await review.setViewportSize({width:390,height:844});await card.scrollIntoViewIfNeeded();assert.ok(await review.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await review.screenshot({path:out+'/proposal-mobile.png'});
 await card.locator('[data-action="diplomacy-approve"]').click();saved=await review.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));const approved=saved.campaign.diplomacy.proposals.find(x=>x.id===p.id);assert.equal(approved.approvals.cao.controller,'player');assert.ok(['pending','approved'].includes(approved.status));assert.equal(saved.campaign.diplomacy.contracts.some(x=>x.id===p.id),false);validateCampaign(saved);
 await review.locator('.modal-header [data-action="close"]').click();
 const clock=review.locator('.turn-seal'),deadline=Date.now()+90000;
 while(Date.now()<deadline&&saved.campaign.day<=next.campaign.day+2&&!saved.campaign.diplomacy.contracts.some(x=>x.id===p.id)){
  const report=review.locator('.modal:visible').filter({has:review.locator('.domestic-alert-list')});
  if(await report.count())await report.getByRole('button',{name:'稍后处理',exact:true}).press('Enter');
  else if(!await review.locator('.modal-backdrop:visible').count()&&await clock.getAttribute('data-running')==='false')await clock.press('Enter');
  await review.waitForTimeout(250);
  saved=await review.evaluate(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
 }
 assert.ok(saved.campaign.diplomacy.contracts.some(x=>x.id===p.id),JSON.stringify({day:saved.campaign.day,status:saved.campaign.diplomacy.proposals.find(x=>x.id===p.id)?.status,events:saved.campaign.activity.nodes.filter(n=>n.result.proposalId===p.id&&n.faction==='cao').slice(-4).map(n=>n.text),dialog:await review.locator('.modal:visible h2').allTextContents()}));validateCampaign(saved);
 if(await review.getByRole('heading',{name:'战略奏报',exact:true}).isVisible())await review.locator('.modal-header [data-action="close"]').click();assert.ok(await review.locator('[data-diplomatic-officer]').count()>0);await review.screenshot({path:out+'/envoys-mobile.png'});assert.deepEqual(errors,[]);console.log('PASS diplomacy direction appointment, readonly proposal/person record, report review/return, explicit approval, actual signing and markers, desktop/mobile, save validation, no browser errors');
}catch(error){
 for(const context of browser?.contexts()||[])for(const page of context.pages()){
  console.error((await page.locator('#overlay-root').innerText()).slice(0,320));
  await page.screenshot({path:out+'/failure.png'}).catch(()=>{});
 }
 throw error;
}finally{await browser?.close();server.kill();}
