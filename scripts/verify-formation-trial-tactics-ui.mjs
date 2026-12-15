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
  if(!path.startsWith(root)||path.slice(root.length).split(sep).some(part=>part.startsWith('.'))) return route.abort();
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
  const verifyFirstLoss=async b=>{
    advanceTrial(b,120000);
    const losses=b.events.filter(e=>e.kind==='rout');
    const first=losses.filter(e=>e.timeMs===losses[0].timeMs);
    const report=node('rout');
    assert.equal(await report.locator('button').count(),first.length);
    for(const loss of first){
      await report.locator('[data-rout="'+loss.actor+'"]').click();
      assert.equal(await node('time').inputValue(),String(loss.timeMs));
      const hits=b.events.filter(e=>e.target===loss.actor && e.amount>0 && e.timeMs<=loss.timeMs);
      const expected={};
      for(const e of hits) expected[e.actor]=(expected[e.actor]||0)+e.amount;
      const shown=await report.locator('[data-source]').evaluateAll(els=>Object.fromEntries(els.map(el=>[el.dataset.source,Number(el.querySelector('b').textContent)])));
      assert.deepEqual(shown,expected);
      const last=new Set(hits.filter(e=>e.timeMs===loss.timeMs).map(e=>e.actor));
      assert.equal(await page.locator('.trial-cell.contact').count(),last.size+1);
      assert.ok(await page.locator('.trial-cell.departed').count());
    }
    await shot('first-loss-'+first.length);
    await node('moment').selectOption('start');
    assert.equal(await report.count(),0);
    assert.equal(await page.locator('.trial-cell.departed,.trial-piece.in-contact').count(),0);
    await click('return');
    await totals(b);
    return first.length;
  };
  await verifyFirstLoss(createTrialBattle());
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
  await page.setViewportSize({width:1440,height:900});
  await node('army').selectOption('riders');
  await node('opponent').selectOption('pikes');
  await click('default');
  await finish();
  assert.ok(await verifyFirstLoss(createTrialBattle(trialDeployment('pikes','riders'))) > 1);
  await click('retry');
  await node('opponent').selectOption('tutorial');
  await node('army').selectOption('line');
  await click('default');
  await unit('0-0').click();
  await troops.fill('75');
  const draft=await node('march').innerText();
  await click('numbers');
  assert.equal(await troops.inputValue(),'75');
  assert.equal(await node('march').innerText(),draft);
  await click('numbers');
  await unit('0-4').click();
  await page.locator('.trial-cell[data-x="0"][data-y="2"]').click();
  await finish();
  await click('retry');
  await node('layout').selectOption('cover');
  await node('strength').selectOption('focused');
  assert.equal(await unit('0-4').getAttribute('data-x'),'0');
  assert.equal(await unit('1-4').getAttribute('data-y'),'5');
  assert.equal(await node('foe').innerText(),'500 人');
  await click('numbers');
  const counts=async()=>page.locator('.trial-piece.foe').evaluateAll(els=>els.map(e=>Number(e.textContent)).sort((a,b)=>a-b));
  assert.deepEqual(await counts(),[70,70,70,145,145]);
  for(const viewport of [{width:844,height:390},{width:390,height:844}]){
    await page.setViewportSize(viewport);
    await shot('strength-'+viewport.width);
    assert.ok(await page.locator('.trial-board').evaluate(board=>{
      const rect=board.getBoundingClientRect();
      return [...board.querySelectorAll('.trial-piece')].every(piece=>{
        const p=piece.getBoundingClientRect();
        return p.x>=rect.x-1 && p.y>=rect.y-1 && p.right<=rect.right+1 && p.bottom<=rect.bottom+1;
      });
    }));
  }
  await page.setViewportSize({width:1440,height:900});
  await pause();
  assert.ok(await node('layout').isDisabled() && await node('strength').isDisabled());
  await node('moment').selectOption('start');
  await click('compare');
  assert.equal(await node('layout').inputValue(),'standard');
  assert.equal(await node('strength').inputValue(),'even');
  assert.equal(await unit('1-4').getAttribute('data-y'),'1');
  assert.deepEqual(await counts(),[100,100,100,100,100]);
  await click('compare');
  assert.equal(await node('layout').inputValue(),'cover');
  assert.equal(await node('strength').inputValue(),'focused');
  assert.deepEqual(await counts(),[70,70,70,145,145]);
  await click('return');
  await click('retry');
  await click('default');
  assert.equal(await unit('1-4').getAttribute('data-y'),'5');
  assert.equal(await unit('0-4').getAttribute('data-x'),'3');
  await node('strength').selectOption('reinforced');
  await node('opponent').selectOption('column');
  assert.equal(await node('layout').inputValue(),'standard');
  assert.equal(await node('foe').innerText(),'720 人');
  assert.deepEqual(await counts(),Array(6).fill(120));
  assert.equal(await node('observations').locator('thead th').count(),2);
  await click('numbers');
  await node('opponent').selectOption('riders');
  await click('advance');
  assert.match(await node('question').innerText(),/前列/);
  for(const id of ['standard','split','centre']){
    await node('layout').selectOption(id);
    assert.match(await unit('1-4').getAttribute('aria-label'),/赤骑兵乙/);
  }
  assert.deepEqual(errors,[]);
  console.log('Formation trial controls, replay and comparison passed.',out);
} catch(e) {
  console.error(errors,out);
  await page.screenshot({path:join(out,'error.png'),fullPage:true});
  throw e;
} finally {await browser.close();}
