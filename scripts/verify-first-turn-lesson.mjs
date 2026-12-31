import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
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
  await click('[data-action=peach-training]');
  await step('scenario','.scenario-ribbon[data-scenario=guandu-200]');
  await click('#national-observer');
  await step('observer','#national-observer');
  await step('ruler','.ruler-strip [data-faction=cao]');
  await step('begin','[data-action=launch-national]');
  await page.locator('[data-action=council-open]').waitFor({timeout:60000});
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
  await step('staff-close','#modal-panel-root .modal-header .close-button');
  await step('hall-close','.hall>header [data-action=close]');
  await step('turn','[data-action=campaign-begin]');
  await step('harvest','.harvest-strip>summary');
  await step('result');
  const report=await page.locator('.turn-lesson b').innerText();
  const loss=await page.locator('.harvest-net dd').evaluateAll(list=>Math.max(0,list.findIndex(el=>el.classList.contains('is-negative'))));
  for(const selector of ['.harvest-net dd','.harvest-totals b'])assert.ok(report.includes(await page.locator(selector).nth(loss).innerText()));
  if(width===1280)await click('.turn-lesson [data-guide-action=skip]');
  else {
   await click('.harvest-strip>summary');
   await page.locator('.turn-lesson').waitFor({state:'hidden'});
  }
  assert.equal(await page.locator('.turn-lesson').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,report);
  await page.close();
 }
}catch(e){await page?.screenshot({path:out+'/failure.png'});throw e;}
finally{await browser?.close();server.kill();}
