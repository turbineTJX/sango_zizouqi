import {openJournalReports} from './journal-reports-ui.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {addSaveFixture,importSaveFixture} from './save-fixture-ui-helpers.mjs';
import {newCampaign,serializeCampaign,beginExecution,advanceCampaignDay} from './automatic-domestic-campaign.mjs';
import {pendingDomesticAlerts,acknowledgeDomesticAlerts} from '../domestic-feedback.mjs';
import {peacefulCities} from '../tests/helpers/field-campaign.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const s=peacefulCities(newCampaign(81,'guandu-200')),opening=serializeCampaign(s);
const city=s.cities.find(c=>c.id==='xuchang');
// Only a planning turn allows management. Trigger a real report at that boundary.
city.domestic.opportunities.push({kind:'mold',expires:10,amount:200,saved:0});
beginExecution(s);
for(let i=1;i<10;i++)advanceCampaignDay(s);
acknowledgeDomesticAlerts(s,pendingDomesticAlerts(s).map(n=>n.id));

const port='4427';
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'off'},windowsHide:true,stdio:'pipe'});
let browser;
try{
 await new Promise((resolve,reject)=>{
  server.stdout.once('data',resolve);
  server.once('error',reject);
  server.once('exit',code=>reject(Error('Game server stopped: '+code)));
 });
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page,(save,seedSave)=>{localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));seedSave('sango-sovereign-v2',save);},opening);
 await page.goto('http://127.0.0.1:'+port+'/#strategy');
 const begin=page.locator('[data-action="campaign-begin"]');
 const manage=page.locator('.modal [data-action="map-object-manage"][data-id="xuchang"]');
 const reports=page.locator('[data-report-node]');
 const ids=()=>reports.evaluateAll(rows=>rows.map(row=>row.dataset.reportNode));
 const saved=()=>page.evaluate(async()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));

 // Ordinary management must not suppress a later report.
 await page.locator('.map-search summary').click();
 await page.locator('#national-city-search').selectOption(city.id);
 await page.locator('.map-selection-card').getByRole('button',{name:'城市情报'}).click();
 await manage.click();
 await page.locator('.modal').waitFor({state:'hidden'});
 await importSaveFixture(page,serializeCampaign(s));
 await page.locator('[data-action="campaign-run"]').click();
 await begin.waitFor();
 await openJournalReports(page);
 const pending=(await saved()).campaign.activity.nodes.filter(n=>n.result.loss===200&&n.cityId===city.id).map(n=>n.id);
 assert.equal(pending.length,1);
 const source=page.locator(`[data-report-node="${pending[0]}"]`).locator('[data-action="campaign-info-detail"][data-kind="city"]').first();
 await source.click();
 await manage.click();
 await page.locator('.modal').waitFor({state:'hidden'});
 assert.match(await begin.innerText(),/^进行/);
 const current=await saved();
 assert.ok(pending.every(id=>current.campaign.activity.nodes.some(n=>n.id===id&&!n.read)));
 await begin.click();
 await page.locator('[data-action="campaign-run"]').waitFor();
 await openJournalReports(page);
 // The new turn can also produce fresh reports.
 const resumed=await ids();
 for(const id of pending)assert.equal(resumed.filter(value=>value===id).length,1,id);
 assert.deepEqual(errors,[]);
 console.log('Report management passed: ordinary entry, paused map, unread reports and resume.');
}finally{
 await browser?.close();
 server.kill();
}
