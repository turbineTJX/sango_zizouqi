import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {advanceTrial,createTrialBattle,deployTrialUnit,trialDeployment} from '../formation-trial.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const out=await mkdtemp(join(tmpdir(),'sango-trial-ui-'));
const browser=await chromium.launch({channel:'msedge',headless:true});
const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1440,height:900},hasTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(12000);
// Load the source app without rewriting a developer's offline manifest.
await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://localhost') return route.abort();
  const path=resolve(root,'.'+decodeURIComponent(url.pathname));
  if(!path.startsWith(root)||path.includes(sep+'.')) return route.abort();
  try {await route.fulfill({path,...(path.endsWith('.mjs')?{contentType:'text/javascript'}:{})});}
  catch {await route.fulfill({status:404,body:''});}
});
const control=id=>page.locator('[data-trial="'+id+'"]');
const node=id=>page.locator('[data-trial-'+id+']');
const unit=id=>page.locator('.trial-cell[data-unit="'+id+'"]');
const status=()=>node('status').innerText();
const click=id=>control(id).click();
const shot=async name=>{
  await page.evaluate(()=>document.fonts.ready);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name);
  await page.screenshot({path:join(out,name+'.png'),fullPage:true});
};
async function pause(){
  await click('play');
  await page.waitForFunction(()=>parseFloat(document.querySelector('[data-trial-status]').textContent)>=0.2);
  await click('play');
  assert.match(await status(),/暂停/);
}
async function finish(){
  if(!await control('step').isEnabled()) await pause();
  await page.evaluate(()=>{
    const b=document.querySelector('[data-trial=step]');
    for(let i=0;!b.disabled && i<200;i++) b.click();
  });
  assert.match(await status(),/军胜|平局/);
}
function checkBattle(x,y){
  const roster=trialDeployment('riders');
  assert.ok(deployTrialUnit(roster,'0-4',x,y));
  const b=createTrialBattle(roster);
  advanceTrial(b,120000);
  return b;
}
async function totals(b){
  for(const [side,id] of ['own','foe'].entries()){
    const soldiers=b.units.filter(u=>u.side===side).reduce((n,u)=>n+u.hp,0);
    assert.equal(await node(id).innerText(),soldiers+' 人');
  }
}
try {
  await page.goto('http://localhost/index.html#formation-trial');
  await node('question').waitFor();
  await shot('opening');
  assert.ok(await page.locator('.trial-cell.post').count());
  await pause();
  const paused=await status();
  await node('moment').selectOption('start');
  assert.match(await status(),/本次回看 0 秒/);
  await click('return');
  assert.equal(await status(),paused);
  await finish();
  await click('next');
  assert.equal(await node('opponent').inputValue(),'bows');
  await finish();
  await click('next');
  assert.equal(await node('opponent').inputValue(),'riders');
  await shot('riders');
  for(const [i,[x,y]] of [[3,6],[2,2],[3,5]].entries()){
    if(i) await click('retry');
    await control('rider').nth(i).tap();
    assert.equal(await unit('0-4').getAttribute('data-x'),String(x));
    assert.equal(await unit('0-4').getAttribute('data-y'),String(y));
    await finish();
    const b=checkBattle(x,y);
    await totals(b);
    const options=await node('moment').locator('option').allTextContents();
    const intercepts=b.events.filter(e=>e.kind==='intercept'&&e.actor==='0-3');
    assert.equal(options.filter(v=>v.includes('青枪截住')).length,intercepts.length);
    if(i===1){
      await shot('rider-result');
      const e=intercepts.at(-1);
      assert.ok(e);
      await node('moment').selectOption({label:options.filter(v=>v.includes('青枪截住')).at(-1)});
      assert.equal(await node('time').inputValue(),String(e.timeMs));
      assert.equal(await page.locator('.trial-cell.contact').count(),2);
      const here=await status();
      await click('compare');
      assert.match(await status(),/上次回看/);
      assert.equal(await node('time').inputValue(),String(e.timeMs));
      await click('compare');
      assert.equal(await status(),here);
      assert.equal(await page.locator('.trial-cell.contact').count(),2);
      await shot('compare');
      await click('return');
      await totals(b);
    }
  }
  await click('retry');
  await unit('0-4').tap();
  await page.locator('.trial-cell[data-x="3"][data-y="6"]').tap();
  await unit('0-1').tap();
  await page.locator('.trial-cell[data-x="3"][data-y="5"]').tap();
  assert.ok(await control('rider').nth(2).isDisabled());
  await click('default');
  await node('army').selectOption('riders');
  await node('opponent').selectOption('column');
  await unit('0-4').tap();
  await page.locator('.trial-cell[data-x="3"][data-y="2"]').tap();
  await finish();
  const flank=await node('moment').locator('option').filter({hasText:'夹击'}).first().textContent();
  assert.match(flank,/牵制.+夹击/);
  await node('moment').selectOption({label:flank});
  assert.equal(await page.locator('.trial-cell.contact').count(),3);
  await shot('flank');
  await click('retry');
  await node('army').selectOption('line');
  await node('opponent').selectOption('riders');
  const troops=page.getByLabel('本队出战人数');
  const submit=page.getByRole('button',{name:'确认配兵'});
  await unit('0-1').click();
  await troops.fill('50');
  await submit.click();
  await unit('0-4').click();
  await troops.fill('150');
  assert.match(await node('march').innerText(),/调兵后移速.*37.5%/);
  await submit.click();
  assert.match(await node('march').innerText(),/每格用时增加 37.5%/);
  await shot('march');
  await troops.fill('100');
  await submit.click();
  await unit('0-1').click();
  await troops.fill('100');
  await submit.click();
  await click('default');
  for (const viewport of [{width:844,height:390},{width:390,height:844}]) {
    await page.setViewportSize(viewport);
    await page.evaluate(()=>scrollTo(0,0));
    await shot('setup-'+viewport.width);
    assert.ok(await control('play').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
    assert.ok(await control('rider').last().evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
    await control('rider').nth(1).tap();
    await finish();
    await node('moment').selectOption('0');
    await shot('review-'+viewport.width);
    await click('retry');
  }
  assert.deepEqual(errors,[]);
  console.log('Formation trial controls, replay and comparison passed.',out);
} catch(e) {
  console.error(errors,out);
  await page.screenshot({path:join(out,'error.png'),fullPage:true});
  throw e;
} finally {await browser.close();}
