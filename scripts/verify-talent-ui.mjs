import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from './automatic-domestic-campaign.mjs';
import {assignDomestic,ACTIONS} from '../domestic.mjs';
import {readyTalent} from '../tests/helpers/talent.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {pendingActivityReports,acknowledgeActivityReports} from '../activity-nodes.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const s=newCampaign(15);s.armies.forEach(a=>a.stationary=true);const p=readyTalent(s),officer=s.campaign.idle.find(o=>o.location==='xuchang');
for(const [key,def]of Object.entries(ACTIONS))if(def.direction==='talent'&&key!=='hire')s.cities.find(c=>c.id==='xuchang').domestic.cooldowns[key]=1000;
assignDomestic(s,'xuchang','talent',officer.unit.id);beginExecution(s);while(s.campaign.day<11)advanceCampaignDay(s);acknowledgeActivityReports(s,pendingActivityReports(s).map(n=>n.id));validateCampaign(JSON.parse(serializeCampaign(s)));
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],out='outputs/talent-ui';await mkdir(out,{recursive:true});
page.on('pageerror',e=>errors.push(e.message));
try{
 await addSaveFixture(page, (value, seedSave)=>{localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));seedSave('sango-sovereign-v2',value);},serializeCampaign(s));await page.goto((process.env.GAME_URL||'http://127.0.0.1:4285')+'/#strategy');
 const saved=()=>page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 const open=async()=>{await page.locator('[data-action="faction-directory"][data-kind="officer"]').click();await page.locator('.talent-panel > summary').click();};
 await page.locator('.sovereign-hud').waitFor();const before=await saved();await open();const panel=page.locator('.talent-panel');await panel.scrollIntoViewIfNeeded();
 assert.match(await panel.innerText(),/人才接洽/);assert.match(await panel.innerText(),/意愿/);assert.match(await panel.innerText(),/接洽/);assert.ok((await panel.innerText()).includes(OFFICER_BY_ID[p.id].name));assert.equal(await saved(),before,'browsing personnel must not change campaign state');
 await page.screenshot({path:out+'/desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/mobile.png',fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await page.reload();await page.locator('.sovereign-hud').waitFor();assert.equal(await saved(),before,'reload must preserve the actual stored campaign');await open();await page.locator('.talent-panel').waitFor();assert.deepEqual(errors,[]);await writeFile(out+'/result.json',JSON.stringify({passed:true,errors,day:s.campaign.day,readOnly:true,reload:true},null,2));console.log('Talent UI: current budget/personnel navigation, willingness, progress, read-only browsing, reload, desktop/mobile and no JS errors passed.');
}finally{await browser.close();}
