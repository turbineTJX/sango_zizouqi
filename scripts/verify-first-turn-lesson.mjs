import {chooseAssignment} from './assignment-picker-ui-helpers.mjs';
import {chooseCommandTarget} from './map-target-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
const military=process.argv.includes('--military');
const out='outputs/first-turn',port=4487;
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),SANGO_ART:'off'},windowsHide:true,stdio:'pipe'});
let browser,page;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);});
 browser=await chromium.launch({channel:'msedge'});
 for(const [width,height] of [[1280,720],[1920,1080]]){
  page=await browser.newPage({viewport:{width,height},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(18000);
  const click=s=>page.locator(s).first().click();
  const step=async(key,selector)=>{
   await page.locator('[data-opening-hint="'+key+'"] .turn-lesson').waitFor({timeout:key==='harvest'?90000:18000});
   await page.evaluate(()=>document.fonts.ready);
   await page.waitForTimeout(250);
   await page.screenshot({path:out+'/'+width+'-'+key+'.png'});
   const bounds=await page.locator('.turn-lesson').evaluate(el=>{
    const a=el.getBoundingClientRect(),r=el.previousElementSibling.getBoundingClientRect();
    return [a.left>=0&&a.top>=0&&a.right<=innerWidth&&a.bottom<=innerHeight,
     a.right<=r.left||a.left>=r.right||a.bottom<=r.top||a.top>=r.bottom,
     [...el.querySelectorAll('button')].every(b=>b.hidden||b.offsetHeight>=38&&parseFloat(getComputedStyle(b).fontSize)>=16)];
   });
   assert.deepEqual(bounds,[true,true,true],key);
   if(selector)await click(selector);
  };
  await page.goto('http://127.0.0.1:'+port);
  await page.getByRole('button',{name:'新手指引'}).click();
  await click(military?'[data-action=peach-field]':'[data-action=peach-training]');
  await step('scenario','.scenario-ribbon[data-scenario=guandu-200]');
  await click('#national-observer');
  await step('observer','#national-observer');
  await step('ruler','.ruler-strip [data-faction=cao]');
  await step('begin','[data-action=launch-national]');
  await page.locator('[data-action=council-open]').waitFor({timeout:60000});
  if(military){
   const saved=()=>page.evaluate(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
   await step('field-start','[data-action=council-open]');
   if(await page.locator('.hall-reports').count())await click('.hall>header [data-action=council-orders]');
   await step('field-policy','[data-action=council-section][data-value=scout]');
   await step('field-open','.hall [data-action=scout-open]');
   await step('field-city');
   await chooseAssignment(page,'#scout-city','xuchang');
   await step('field-officer','.scout-option[data-field=officer]');
   await step('field-target');
   await chooseAssignment(page,'#scout-target','chenliu');
   const originGold=s=>s.cities.find(c=>c.id==='xuchang').gold;
   const gold=originGold(await saved());
   const fee=parseInt(await page.locator('.scout-cost').innerText());
   await step('field-send','[data-action=scout-dispatch]');
   await step('field-sent','.scouting-screen [data-action=close]');
   assert.equal(originGold(await saved()),gold-fee);
   if(await page.locator('.hall').count())await click('.hall>header [data-action=close]');
   await step('field-advance','[data-action=campaign-begin]');
   await page.locator('.harvest-strip').waitFor({timeout:90000});
   if(await page.locator('[data-opening-hint=field-advance]').count()){
    await click('[data-action=campaign-begin]');
   }
   await page.locator('[data-opening-hint=field-report]').waitFor({timeout:35000});
   await step('field-report');
   await click('.scout-turn-summary [data-list-detail]');
   await page.locator('dialog[open]').waitFor();
   await page.keyboard.press('Escape');
   await click('[data-guide-action=army]');
   await step('field-cities','.faction-navigation [data-action=map-quick-open][data-kind=city]');
   await step('field-base','[data-action=map-quick-select][data-kind=city][data-id=chenliu]');
   await step('field-military','[data-action=map-city-commands][data-group=military]');
   await step('field-dispatch','.city-command-grid [data-task=expedition]');
   const before=await saved();
   await step('field-units');
   await click('[data-guide-action=reason]');
   await page.waitForTimeout(200);
   assert.ok((await page.locator('.turn-lesson').boundingBox()).y+(await page.locator('.turn-lesson').boundingBox()).height<=(await page.locator('.modal:has(.command-flow)').boundingBox()).y);
   await click('[data-guide-action=reason]');
   await page.locator('[data-command-army-unit]:enabled').first().check();
   await click('[data-action=campaign-command-next]');
   await step('field-roles','[data-action=campaign-command-next]');
   await step('field-route');
   const card=page.locator('.turn-lesson');
   const left=(await card.boundingBox()).x;
   await click('[data-guide-action=move]');await page.waitForTimeout(150);
   assert.notEqual((await card.boundingBox()).x,left);
   await click('[data-guide-action=move]');
   await chooseCommandTarget(page,'runan');
   await click('[data-action=campaign-command-next]');
   await step('field-review','[data-action=campaign-command-cancel]');
   await step('field-done');
   assert.deepEqual(await saved(),before);
   assert.deepEqual(errors,[]);
   await page.close();console.log('PASS military',width);continue;
  }
  await step('domestic');
  await click('[data-guide-action=reason]');
  await page.locator('.turn-lesson section:visible').waitFor();
  await click('[data-guide-action=guidance]');
  assert.ok(await page.locator('.opening-ring').isHidden());
  await click('[data-action=council-open]');
  if(await page.locator('.hall-reports').count())await click('.hall>header [data-action=council-orders]');
  await click('[data-guide-action=guidance]');
  await step('policy','[data-action=council-section][data-value=domestic]');
  await step('staff','.hall [data-action=faction-domestic]');
  await step('priority','.staffing-summary [data-direction=agriculture]');
  await step('appoint');
  assert.match(await page.locator('.turn-lesson b').innerText(),/农业/);
  await click('[data-action=faction-appoint]');
  if(await page.locator('[data-action=campaign-confirm-action]').isVisible()){
   await page.getByText('统一委任 · 核对拟案',{exact:true}).waitFor();
   await click('[data-action=campaign-confirm-action]');
  }
  await step('staff-close','#modal-panel-root .modal-header .close-button');
  await step('hall-close','.hall>header [data-action=close]');
  await step('turn','[data-action=campaign-begin]');
  await step('harvest','.harvest-strip>summary');
  await step('result');
  const report=await page.locator('.turn-lesson b').innerText();
  const loss=await page.locator('.harvest-change b').evaluateAll(list=>Math.max(0,list.findIndex(el=>el.classList.contains('is-negative'))));
  for(const selector of ['.harvest-change b','.harvest-totals b'])assert.ok(report.includes(await page.locator(selector).nth(loss).innerText()));
  if(width===1280){
   await click('[data-guide-action=field]');
   await step('field-start','[data-guide-action=army]');
   await step('field-cities');
   await click('.turn-lesson [data-guide-action=skip]');
  }
  else {
   await click('.harvest-strip>summary');
   await page.locator('.turn-lesson').waitFor({state:'hidden'});
  }
  assert.equal(await page.locator('.turn-lesson').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,report);
  await page.close();
 }
}catch(e){console.error(await page?.locator('.turn-lesson').allTextContents(),await page?.locator('.turn-lesson').evaluateAll(els=>els.map(el=>el.parentElement.dataset.openingHint)));await page?.screenshot({path:out+'/failure.png'});throw e;}
finally{await browser?.close();server.kill();}
