import {addSaveFixture,importSaveFixture} from './save-fixture-ui-helpers.mjs';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,beginExecution,advanceCampaignDay} from './automatic-domestic-campaign.mjs';
import {assignDomestic,ACTIONS} from '../domestic.mjs';
import {cityStaffStatus,pendingDomesticAlerts,acknowledgeDomesticAlerts} from '../domestic-feedback.mjs';
import {nationalArtMap} from '../national-map-view.mjs';
import {peacefulCities} from '../tests/helpers/field-campaign.mjs';
import {addCityGold} from '../city-resources.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const s=peacefulCities(newCampaign(1,'guandu-200')),c=s.cities.find(c=>c.id==='xuchang');addCityGold(s,c,40000-c.gold);
const officer=cityStaffStatus(s,c).idle[0].unit;
const key=Object.keys(ACTIONS).find(k=>ACTIONS[k].kind==='build'&&ACTIONS[k].direction==='commerce');
for(const [k,d]of Object.entries(ACTIONS))if(d.direction==='commerce'&&k!==key)c.domestic.cooldowns[k]=1000;
// Building completion goes to the rewards view. A grain loss produces a
// strategic report while the selected officer is still working.
c.domestic.opportunities.push({kind:'mold',expires:10,amount:200,saved:0});
assert.equal(assignDomestic(s,c.id,'commerce',officer.id),null);beginExecution(s);
const a=s.campaign.domestic.assignments.find(a=>a.officerId===officer.id);assert.ok(a.action);
for(let day=1;day<10;day++)advanceCampaignDay(s);
acknowledgeDomesticAlerts(s,pendingDomesticAlerts(s).map(e=>e.id));
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4204',SANGO_ART:'off'},stdio:'pipe',windowsHide:true});let browser;
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page, (save, seedSave)=>seedSave('sango-sovereign-v2',save),serializeCampaign(s));
 await page.goto('http://127.0.0.1:4204/#strategy');await page.locator('.national-world').waitFor();
 // Off-screen labels are culled. Check coverage before projection and the
 // actual selected city in the live view.
 const markup=nationalArtMap(s,{city:c.id},null,{preserveTerrain:true});
 assert.equal(markup.match(/class="map-staff-status/g).length,s.cities.filter(c=>c.owner==='cao').length);
 await page.locator('.map-search summary').click();await page.locator('#national-city-search').selectOption(c.id);
 await page.locator('[data-action="map-object-close"]').click();
 await page.locator('[data-map-screen-labels] g').filter({hasText:'许昌'}).filter({has:page.locator('.map-staff-status')}).first().waitFor({state:'attached'});
 assert.ok(await page.locator('[data-map-screen-labels] .map-staff-status').evaluateAll(nodes=>nodes.some(n=>n.parentNode.parentNode.textContent.includes('许昌')&&n.textContent.includes('1/6'))));
 mkdirSync('outputs/domestic-feedback',{recursive:true});
 await page.locator('[data-map-view="national"]').click();await page.screenshot({path:'outputs/domestic-feedback/city-status.png',fullPage:true});
 await page.locator('[data-action="campaign-run"]').click();
 await page.getByRole('heading',{name:'战略奏报',exact:true}).waitFor({timeout:15000});
 assert.match(await page.locator('.domestic-alert-list').innerText(),/许昌/);
 const date=await page.locator('.sovereign-identity').innerText();await page.waitForTimeout(3400);assert.equal(await page.locator('.sovereign-identity').innerText(),date);
 await page.screenshot({path:'outputs/domestic-feedback/report-desktop.png',fullPage:true});
 const report=page.locator('[data-report-node]').first(),nodeId=await report.getAttribute('data-report-node'),saveBefore=await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),data=JSON.parse(saveBefore),node=data.campaign.activity.nodes.find(n=>n.id===nodeId);
 assert.ok(node&&!node.read);assert.equal(await report.locator('.report-message p').textContent(),node.text);
 const pendingCount=await page.locator('[data-report-node]').count();await report.locator('[data-action="activity-alert-record"]').click();await page.locator('.activity-report-detail').waitFor();
 assert.equal(await page.locator('.activity-report-detail').getAttribute('data-activity-node'),nodeId);assert.equal(await page.locator('.report-narrative').textContent(),node.text);assert.ok(await page.locator('.report-facts dd').count()>0);
 await page.locator('.activity-report-detail [data-action="campaign-info-detail"]').click();await page.getByRole('heading',{name:'许昌',exact:true}).waitFor();await page.locator('.modal-header [data-action="close"]').last().click();await page.locator('.activity-report-detail').waitFor();
 assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),saveBefore);await page.screenshot({path:'outputs/domestic-feedback/source-record.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);await page.screenshot({path:'outputs/domestic-feedback/source-record-mobile.png',fullPage:true});
 await page.getByRole('button',{name:'返回奏报',exact:true}).click();await page.locator('[data-report-node]').first().waitFor();assert.equal(await page.locator('[data-report-node]').count(),pendingCount);
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'outputs/domestic-feedback/report-mobile.png',fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
 const reportDay=await page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign.day);
 await page.getByRole('button',{name:'确认'}).click();assert.equal(await page.locator('.domestic-alert-list').count(),0);
 const planning=await page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign.phase==='planning');
 assert.match(await page.locator(`[data-action="${planning?'campaign-begin':'campaign-run'}"]`).innerText(),planning?/^进行/:/^暂停/);
 await page.waitForTimeout(3300);const afterDay=await page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign.day);assert.ok(planning?afterDay===reportDay:afterDay>reportDay,'confirmation respects the campaign planning boundary and resumes an executing day');
 await page.reload();await page.locator('.national-world').waitFor();assert.equal(await page.locator('.domestic-alert-list').count(),0);
 const acknowledged=await page.evaluate(async id=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign.activity.nodes.find(n=>n.id===id),nodeId);
 assert.ok(acknowledged.read);assert.equal(acknowledged.text,node.text);
 // A real city-wide loss on day 2 covers source lookup without an officer and
 // confirmation during execution, separately from the construction boundary.
 const disaster=peacefulCities(newCampaign(81,'guandu-200')),town=disaster.cities.find(c=>c.id==='xuchang');town.domestic.opportunities.push({kind:'mold',expires:2,amount:200,saved:0});beginExecution(disaster);advanceCampaignDay(disaster);acknowledgeDomesticAlerts(disaster,pendingDomesticAlerts(disaster).map(n=>n.id));
 await importSaveFixture(page,serializeCampaign(disaster));await page.locator('.national-world').waitFor();await page.locator('[data-action="campaign-run"]').click();await page.getByRole('heading',{name:'战略奏报',exact:true}).waitFor({timeout:15000});
 const citySaved=await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),cityData=JSON.parse(citySaved),cityNode=cityData.campaign.activity.nodes.find(n=>n.category==='domestic'&&n.phase==='event'&&n.result.loss===200&&n.faction==='cao');assert.ok(cityNode);assert.equal(cityNode.officerId,null);assert.equal(cityData.campaign.phase,'executing');
 // A city link inspects stocks without acknowledging the report or sending the player to appointments.
 await page.locator(`[data-report-node="${cityNode.id}"] [data-action="campaign-info-detail"][data-kind="city"]`).click();
 await page.getByRole('heading',{name:'许昌',exact:true}).waitFor();
 assert.match(await page.locator('.modal').innerText(),/本城金|存粮/);
 assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),citySaved);
 await page.screenshot({path:'outputs/domestic-feedback/report-city-detail-mobile.png',fullPage:true});
 await page.locator('.modal-header [data-action="close"]').click();
 await page.getByRole('heading',{name:'战略奏报',exact:true}).waitFor();
 assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),citySaved);
 await page.locator(`[data-report-node="${cityNode.id}"] [data-action="activity-alert-record"]`).click();await page.locator('.activity-report-detail').waitFor();assert.equal(await page.locator('.report-narrative').textContent(),cityNode.text);assert.ok((await page.locator('.report-facts').innerText()).includes('200'));assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),citySaved);
 await page.screenshot({path:'outputs/domestic-feedback/city-source-record-mobile.png',fullPage:true,animations:'disabled'});await page.getByRole('button',{name:'返回奏报',exact:true}).click();await page.getByRole('button',{name:'确认',exact:true}).click();assert.match(await page.locator('[data-action="campaign-run"]').innerText(),/^暂停/);
 await page.waitForFunction(async day=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign.day>day,cityData.campaign.day,{timeout:15000});await page.reload();await page.locator('.national-world').waitFor();assert.equal(await page.locator(`[data-report-node="${cityNode.id}"]`).count(),0);
 assert.deepEqual(errors,[]);console.log('PASS real daily source nodes, exact report text, read-only source lookup and return, desktop/mobile, confirmation resumes time, reload does not replay');
}finally{await browser?.close();server.kill();}
