import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {TECHS} from '../domestic.mjs';
import {rewardReportFixture} from './reward-report-fixture.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
// Reuse only a validated save produced by this script's real daily simulation.
const s=process.argv.includes('--reuse-fixture')?validateCampaign(JSON.parse(await readFile('outputs/reward-reports/fixture.json','utf8'))):rewardReportFixture();
const outcome=kind=>s.campaign.activity.nodes.find(n=>n.result?.reward?.kind===kind&&n.cityId==='xuchang'&&n.faction==='cao');
const building=outcome('building'),technology=outcome('technology'),talent=outcome('officer');assert.ok(building&&technology&&talent);
const raw=serializeCampaign(s);validateCampaign(JSON.parse(raw));
const out='outputs/reward-reports';await mkdir(out,{recursive:true});await writeFile(out+'/fixture.json',raw);
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4291',SANGO_ART:'off'},stdio:'pipe',windowsHide:true});let browser,page;const errors=[];
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('Server exited '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page, (raw, seedSave)=>{localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));seedSave('sango-sovereign-v2',raw);},raw);
 await page.goto('http://127.0.0.1:4291/#strategy');await page.getByRole('heading',{name:'战略奏报',exact:true}).waitFor();
 const talentCard=page.locator(`[data-report-node="${talent.id}"]`),buildingCard=page.locator(`[data-report-node="${building.id}"]`);
 const technologyCard=page.locator(`[data-report-node="${technology.id}"]`);assert.equal(await buildingCard.count(),0);assert.equal(await technologyCard.count(),0);
 assert.match(await talentCard.innerText(),/新入麾下/);assert.equal(await talentCard.locator('.reward-attributes dd').count(),5);assert.match(await talentCard.innerText(),/签约时在陈留/);
 await talentCard.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/talent-desktop.png'});
 const saved=await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 await talentCard.getByRole('button',{name:'查看武将',exact:true}).click();await page.locator('[data-info-kind="officer"]').waitFor();await page.locator('#modal-panel-root .close-button').click();await talentCard.waitFor();assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),saved);
 await page.setViewportSize({width:390,height:844});await talentCard.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/talent-mobile.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
 await page.getByRole('button',{name:'确认',exact:true}).click();await page.locator('.harvest-strip').waitFor();
 const receipts=await page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'))),receipt=receipts.campaign.activity.nodes.findLast(n=>n.phase==='harvest'&&n.faction==='cao');
 const strip=page.locator('.harvest-strip');assert.equal(await strip.getAttribute('data-harvest-turn'),String(receipt.result.turn));await strip.locator(':scope > summary').click();await page.screenshot({path:out+'/harvest-mobile.png'});assert.match(await strip.innerText(),/各城金净变化/);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
 const confirmed=await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));await strip.getByRole('button',{name:'查看成果',exact:true}).click();await page.getByRole('heading',{name:'本旬成果',exact:true}).waitFor();
 assert.ok(receipt.result.nodeIds.includes(building.id)&&receipt.result.nodeIds.includes(technology.id));
 assert.equal(await buildingCard.locator('.reward-building-art').count(),1);assert.match(await buildingCard.innerText(),new RegExp(building.result.reward.afterLevel+'级'));
 assert.ok((await technologyCard.innerText()).includes(TECHS[technology.result.reward.technologyId].description));
 await technologyCard.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/technology-mobile.png'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await buildingCard.getByRole('button',{name:'查看设施',exact:true}).click();await page.locator('.city-building-card').waitFor();assert.equal(await page.locator('.city-building-card').getAttribute('data-city-id'),building.result.reward.siteId);assert.match(await page.locator('.city-building-card').innerText(),/农田/);await page.screenshot({path:out+'/building-location-mobile.png'});
 await page.locator('[data-action="reward-return-report"]').click();await buildingCard.waitFor();await page.setViewportSize({width:1440,height:1000});
 await buildingCard.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/building-desktop.png'});await technologyCard.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/technology-desktop.png'});
 await page.locator('[data-action="activity-alert-record"]').first().click();await page.locator('.activity-report-detail').waitFor();assert.ok(await page.locator('.report-facts dd').count()>0);await page.getByRole('button',{name:'返回成果',exact:true}).click();await page.getByRole('heading',{name:'本旬成果',exact:true}).waitFor();await page.locator('#modal-panel-root .close-button').click();assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),confirmed);
 await page.setViewportSize({width:1440,height:1000});await strip.locator(':scope > summary').click();await page.screenshot({path:out+'/harvest-desktop.png'});
 await page.reload();await page.locator('.harvest-strip').waitFor();assert.equal(await page.locator('.domestic-alert-list').count(),0);assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),confirmed);assert.deepEqual(errors,[]);
 await writeFile(out+'/result.json',JSON.stringify({passed:true,buildingNode:building.id,talentNode:talent.id,technologyNode:technology.id,siteId:building.result.reward.siteId,turn:receipt.result.turn,errors},null,2));
 console.log('PASS outcome cards, exact facility location, source/detail return, desktop/mobile, harvest receipt, no read mutations or repeat rewards');
}catch(error){if(page){await page.screenshot({path:out+'/failure.png'});console.error(JSON.stringify({errors,text:(await page.locator('body').innerText()).slice(0,1200)}));}throw error;}finally{await browser?.close();server.kill();}
