import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {newCampaign,validateCampaign,advanceCampaignDay,beginExecution,serializeCampaign} from '../strategic-campaign.mjs';
import {scoutCandidates,dispatchScout} from '../scouting.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {councilReports} from '../council-view.mjs';

const out='outputs/council-ui',port=process.env.COUNCIL_PORT||'49584';
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port},windowsHide:true,stdio:['ignore','pipe','inherit']});
let browser,page;
const errors=[];
try{
 await new Promise((ok,no)=>{
  server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));
 });
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 for(const [width,height] of [[1280,720],[844,390],[640,320],[390,844]]){
  const hasTouch=width<1000;
  page=await browser.newPage({viewport:{width,height},hasTouch,serviceWorkers:'block'});
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  const click=async locator=>hasTouch?locator.tap():locator.click();
  const action=name=>page.locator('[data-action="'+name+'"]:visible').last();
  const saved=()=>page.evaluate(async()=>{
   const {readSavedGame,SAVE_KEY}=await import('/save-storage.mjs');
   return readSavedGame(SAVE_KEY);
  });
  const shot=async name=>{
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:out+'/'+width+'-'+name+'.png',animations:'disabled'});
  };
  await page.addInitScript(()=>localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]})));
  await page.goto('http://127.0.0.1:'+port+'/');
  await click(action('strategy'));
  await click(page.locator('[data-scenario="guandu-200"]'));
  await click(page.locator('.ruler-strip button').filter({hasText:'曹操'}));
  await click(action('launch-national'));
  await page.locator('.national-world').waitFor();
  await page.waitForFunction(async()=>{
   const {readSavedGame,SAVE_KEY}=await import('/save-storage.mjs');
   return !!await readSavedGame(SAVE_KEY);
  });

  const initial=await saved();
  assert.equal(await page.locator('.world-commands button').count(),1);
  await shot('map');
  await click(action('council-open'));
  await page.locator('.hall').waitFor();
  await click(action('council-orders'));
  await shot('orders');
  const section=async k=>click(page.locator('[data-action=council-section][data-value='+k+']'));
  for(const [k,key] of Object.entries({domestic:'domestic',people:'people',envoy:'partner',scout:'scout',military:'approach'})){
   await section(k);
   await page.locator('[data-council-key='+key+']').waitFor();
   assert.ok(await page.locator('.hall').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await page.locator('[data-council-key=approach]').selectOption('guard');
  await click(action('council-reports'));await shot('reports');
  await click(action('council-orders'));
  assert.equal(await page.locator('[data-council-key=approach]').inputValue(),'guard');
  await click(action('council-manual'));
  assert.equal(await saved(),initial);
  await click(action('council-open'));await click(action('council-orders'));
  await click(action('council-convene'));await shot('hearing');
  if(await action('council-approve').count())await click(action('council-approve'));
  if(await action('council-dismiss').count())await click(action('council-dismiss'));
  assert.equal(await saved(),initial);
  assert.equal(await action('council-begin').count(),0);
  await click(action('council-adopt'));
  await page.locator('.hall').waitFor({state:'detached'});
  const approved=JSON.parse(await saved());
  assert.equal(approved.campaign.council.day,approved.campaign.day);
  assert.equal(approved.campaign.phase,'planning');validateCampaign(approved);
  await click(action('council-open'));await click(action('council-orders'));
  await action('council-draft').waitFor();
  await section('domestic');await click(action('faction-domestic'));
  await page.locator('.staffing-summary').waitFor();
  await click(page.locator('.modal-header [data-action=close]').last());
  await action('council-draft').waitFor();
  if(width===1280){
   await click(action('council-draft'));
   await click(action('council-convene'));
   if(await action('council-dismiss').count())await click(action('council-dismiss'));
   await click(action('council-adopt'));
   await page.locator('.hall').waitFor({state:'detached'});
   const revised=JSON.parse(await saved());
   assert.equal(revised.campaign.day,approved.campaign.day);
   assert.equal(revised.campaign.phase,'planning');
   await click(action('campaign-begin'));
   await page.waitForFunction(async()=>{
    const {readSavedGame,SAVE_KEY}=await import('/save-storage.mjs');
    const s=JSON.parse(await readSavedGame(SAVE_KEY));
    return s.campaign.phase==='executing'||s.campaign.day>1;
   },null,{timeout:60000});
   validateCampaign(JSON.parse(await saved()));
  }
  console.log('Council OK',width,height);
  await page.close();
 }
 const s=newCampaign(203,'coalition-190','cao'),u=scoutCandidates(s,'chenliu')[0].unit;
 assert.equal(dispatchScout(s,'chenliu',u.id,'xuchang'),null);
 assert.equal(beginExecution(s),null);
 for(let i=0;i<10;i++)advanceCampaignDay(s);
 const reports=councilReports(s);
 assert.ok(reports.previous.length);
 page=await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page,(raw,seedSave)=>seedSave('sango-sovereign-v2',raw),serializeCampaign(s));
 await page.addInitScript(()=>localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]})));
  await page.goto('http://127.0.0.1:'+port+'/#strategy');
 await page.locator('[data-action=council-open]').click();
 await page.locator('[data-action=council-reports]').click();
 assert.equal(await page.locator('.hall [data-report-node]').count(),reports.current.length+reports.previous.length+reports.pending.length);
 await page.locator('.hall [data-action=activity-alert-record]').first().click();
 await page.locator('.modal-header [data-action=close]').last().click();
 await page.locator('.hall-reports').waitFor();
 assert.deepEqual(errors,[]);
 console.log('Council reports and detail return OK');
}catch(error){
 if(page&&!page.isClosed()){
  console.error((await page.locator('body').innerText()).slice(-600));
  await page.screenshot({path:out+'/failure.png'}).catch(()=>{});
 }
 console.error(errors);throw error;
}finally{await browser?.close();server.kill();}
