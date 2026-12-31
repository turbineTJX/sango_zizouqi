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
const loadoutOnly=process.argv.includes('--loadout');
const state=loadoutOnly?null:rewardReportFixture(),raw=state&&serializeCampaign(state);
const talent=state?.campaign.activity.nodes.find(n=>n.result?.reward?.kind==='officer'&&n.faction==='cao');
if(!loadoutOnly)assert.ok(talent);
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
   if(raw)seedSave('sango-sovereign-v2',raw);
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
  const troop=page.locator('.modal select[data-scenario-type]').first();
  const gear=page.locator('.modal .kit-loadout').first();
  let total=0;
  for(const [slot,id] of [['weapon','skyHalberd'],['mount','redHare'],['other','brightArmor']]){
   await gear.locator('[data-treasure-slot="'+slot+'"]').click();
   const list=page.locator('.kit-browser'),images=list.locator('[data-art-treasure] img');
   total+=await images.count();
   await images.evaluateAll(items=>Promise.all(items.map(img=>{img.loading='eager';return img.decode();})));
   if(slot==='weapon'){
    await shot('treasure-options');
    const query=list.locator('input');
    await query.fill('不存在的宝物');
    assert.equal(await list.locator('[data-item-text]:visible').count(),0);
    await query.fill('方天');
    assert.equal(await list.locator('[data-item-text]:visible').count(),1);
   }
   await list.locator('[data-id="'+id+'"]').click();
   await gear.locator('[data-art-treasure="'+id+'"] img').waitFor();
  }
  assert.equal(total,160);
  await gear.scrollIntoViewIfNeeded();
  await gear.locator('img').evaluateAll(items=>Promise.all(items.map(img=>img.decode())));
  await shot('equipped');
  assert.equal(await gear.locator('.treasure-art img').count(),3);
  assert.ok(await troop.locator('selectedcontent .muster-symbol').isVisible());
  assert.ok(await troop.locator('selectedcontent .muster-grade').isVisible());
  await troop.click();
  assert.ok(await troop.evaluate(el=>el.matches(':open')));
  await shot('troop-options');
  await page.keyboard.press('Escape');
  await gear.locator('[data-treasure-slot="weapon"]').click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.kit-browser').count(),0);
  await troop.selectOption('archer');
  assert.equal(await troop.locator('selectedcontent .muster-face').getAttribute('title'),'弓兵');
  await gear.locator('[data-treasure-slot="mount"]').click();
  await page.locator('[data-action="kit-equip"][data-id=""]').click();
  assert.equal(await gear.locator('.treasure-art img').count(),2);
  await action('scenario-setup-cancel').click();
  await action('launch-custom').click();
  await action('scenario-launch-confirm').waitFor();
  await shot('confirm');
  await action('scenario-launch-confirm').click();
  await page.locator('#battle-board').waitFor();
  if(loadoutOnly){await page.close();console.log('PASS loadout',width,height);continue;}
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
