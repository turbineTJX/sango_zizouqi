import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {rewardReportFixture} from './reward-report-fixture.mjs';
import {openJournalReports} from './journal-reports-ui.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {serializeCampaign} from '../strategic-campaign.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='outputs/page-visuals',port=process.env.PAGE_VISUALS_PORT||'4756';
const state=rewardReportFixture(),raw=serializeCampaign(state);
const talent=state.campaign.activity.nodes.find(n=>n.result?.reward?.kind==='officer'&&n.faction==='cao');
assert.ok(talent);
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port},stdio:'pipe',windowsHide:true});
let browser;
try{
 await once(server.stdout,'data');
 browser=await chromium.launch({channel:'msedge',headless:true});
 const errors=[];
 for(const [width,height] of [[1280,720],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block'});
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  const shot=async name=>{
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name);
   await page.screenshot({path:out+'/'+name+'-'+width+'.png',animations:'disabled'});
  };
  const action=name=>page.locator('[data-action="'+name+'"]');
  await addSaveFixture(page,(raw,seedSave)=>{
   localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
   seedSave('sango-sovereign-v2',raw);
  },raw);
  const url='http://127.0.0.1:'+port+'/';
  await page.goto(url);
  await action('campaign-lobby').click();
  await page.locator('.history-ledger .capacity-line').first().waitFor();
  await shot('history');
  await page.locator('[data-action="scenario-setup-open"][data-team="ownTeam"]').first().click();
  await page.locator('.modal .troop-budget .capacity-line').first().waitFor();
  const tracks=await page.locator('.modal .troop-budget .capacity-line').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().width));
  assert.ok(tracks.length===2&&tracks[0]>100&&Math.abs(tracks[0]-tracks[1])<2);
  await shot('budget');
  await action('scenario-setup-cancel').click();
  await action('launch-custom').click();
  await action('scenario-launch-confirm').waitFor();
  await shot('confirm');
  await action('scenario-launch-confirm').click();
  await page.locator('#battle-board').waitFor();
  await page.goto(url+'#strategy');
  await page.reload();
  await openJournalReports(page);
  const card=page.locator('[data-report-node="'+talent.id+'"]');
  await card.scrollIntoViewIfNeeded();
  assert.equal(await card.locator('.reward-attributes .attribute-value .capacity-line').count(),5);
  await shot('talent');
  await card.getByRole('button',{name:'查看武将',exact:true}).click();
  await page.locator('[data-info-kind="officer"]').waitFor();
  await page.locator('#modal-panel-root .close-button').click();
  await card.waitFor();
  await page.close();
  console.log('PASS',width,height);
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();}
