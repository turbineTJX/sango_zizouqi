import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {advanceTrial,deployTrialUnit,trialAttackRange,TRIAL_FIELDS,TRIAL_LAYOUTS} from '../formation-trial.mjs';
import {createMusterBattle,trialMuster} from '../trial-muster.mjs';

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
const cell=(x,y)=>page.locator(`.trial-cell[data-x="${x}"][data-y="${y}"]`);
const own=page.locator('.trial-piece.own');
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
function checkBattle(x,y,timeMs=120000){
  const roster=trialMuster('riders');
  assert.ok(deployTrialUnit(roster,'0-4',x,y));
  const b=createMusterBattle(roster);
  advanceTrial(b,timeMs);
  return b;
}
// Select a simultaneous rout from this version's engine, not an old casualty total.
function simultaneousRout(){
  for(const field of Object.keys(TRIAL_FIELDS)) for(const layout of Object.keys(TRIAL_LAYOUTS.pikes)){
    const b=createMusterBattle(trialMuster('pikes','riders',layout),field);
    advanceTrial(b,120000);
    const losses=b.events.filter(e=>e.kind==='rout');
    if(losses.length>=2 && losses[0].timeMs===losses[1].timeMs) return {field,layout,b};
  }
  assert.fail('No simultaneous first rout found for the mixed cavalry vs spear/halberd replay.');
}
async function totals(b){
  for(const [side,id] of ['own','foe'].entries()){
    const soldiers=b.units.filter(u=>u.side===side).reduce((n,u)=>n+u.hp,0);
    assert.equal(await node(id).innerText(),soldiers+' 人');
  }
}
const unavailable=async el=>assert.ok(await el.isHidden() || await el.isDisabled(),String(el));
async function checkMuster(count,onField){
  assert.equal(await own.count(),count);
  assert.equal(await node('own').innerText(),onField+' 人');
  assert.equal(await node('foe').innerText(),'10000 人');
  assert.match(await node('reserve').innerText(),new RegExp('待分\\s*'+(10000-onField)+'\\s*人'));
}
async function checkSidebar(el){
  await el.scrollIntoViewIfNeeded();
  assert.ok(await el.evaluate(control=>{
    const panel=control.closest('aside'), rect=control.getBoundingClientRect();
    if(!panel || panel.scrollWidth>panel.clientWidth+1) return false;
    const point=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
    return rect.left>=0 && rect.right<=innerWidth+1 && rect.top>=0 && rect.bottom<=innerHeight+1 && control.contains(point);
  }),String(el)+' should remain reachable by touch in the side panel');
}
async function checkNumbers(){
  await page.evaluate(()=>document.fonts.ready);
  const clipped=await page.locator('.trial-board').evaluate(board=>{
    const frame=board.getBoundingClientRect();
    const badges=[...board.querySelectorAll('.trial-piece')];
    return badges.flatMap((piece,i)=>{
      const box=piece.getBoundingClientRect(), range=document.createRange();
      range.selectNodeContents(piece.firstChild);
      const text=range.getBoundingClientRect();
      const fits=box.x>=frame.x-1 && box.y>=frame.y-1 && box.right<=frame.right+1 && box.bottom<=frame.bottom+1;
      const overlaps=badges.slice(i+1).some(other=>{
        const rect=other.getBoundingClientRect();
        return rect.x<box.right && rect.right>box.x && rect.y<box.bottom && rect.bottom>box.y;
      });
      if(fits && !overlaps && text.left>=box.left && text.right<=box.right) return [];
      return [{value:piece.textContent,viewport:innerWidth,frame:fits,overlaps,width:box.width,textWidth:text.width}];
    });
  });
  assert.deepEqual(clipped,[],'Troop counts should fit in the board and in their badges');
}
async function checkFreeMuster(troops,submit){
  await page.reload();
  await node('question').waitFor();
  const kind=node('kind'), split=control('split'), remove=control('remove'), add=control('add');
  const setCount=async count=>{await troops.fill(String(count));await submit.click();};
  await checkMuster(5,10000);
  await unit('0-2').click();
  await cell(0,7).click();
  assert.equal(await node('activity').innerText(),'无掩护');
  assert.equal(await node('range').innerText(),'2 格');
  assert.equal(await page.locator('.trial-cell.partner').count(),0);
  assert.match(await cell(2,3).getAttribute('aria-label'),/前排掩护/);
  await cell(2,3).click();
  assert.match(await node('activity').innerText(),/青戟.+掩护/);
  assert.equal(await node('range').innerText(),'3 格');
  assert.equal(await page.locator('.trial-cell.partner').count(),1);
  await shot('archer-screen');
  await click('default');
  await unit('1-4').click();
  assert.equal(await node('troops').innerText(),'2000/2000');
  for(const el of [kind,split,remove,submit]) await unavailable(el);
  await unit('0-3').click();
  await click('advance');
  assert.match(await node('unit').innerText(),/前列/);
  await click('guard');
  assert.match(await node('unit').innerText(),/护卫/);
  await pause();
  for(const el of [kind,split,remove,add,submit]) await unavailable(el);
  await click('retry');
  await unit('0-1').click();
  assert.equal(await troops.getAttribute('min'),'1000');
  assert.equal(await troops.getAttribute('step'),'1');
  for(const [value,reason] of [['999','rangeUnderflow'],['2001','rangeOverflow']]){
    await troops.fill(value);
    assert.ok(await troops.evaluate((el,reason)=>el.validity[reason],reason));
    await troops.press('Enter');
    await checkMuster(5,10000);
    assert.equal(await node('troops').innerText(),'2000/2000');
  }
  await setCount(1999);
  await checkMuster(5,9999);
  await unavailable(split);
  await unavailable(add);
  await unit('0-0').click();
  await setCount(2001);
  await split.click();
  await checkMuster(5,10000);
  await cell(0,0).click();
  await checkMuster(6,10000);
  await unit('0-0').click();
  assert.equal(await troops.inputValue(),'1001');
  await cell(0,0).click();
  assert.equal(await troops.inputValue(),'1000');
  assert.match(await node('march').innerText(),/出阵威力 50%/);
  assert.equal(await kind.inputValue(),'halberd');
  assert.equal(await node('army').locator('option:checked').innerText(),'自定');
  await unavailable(split);
  await page.setViewportSize({width:844,height:390});
  await checkSidebar(kind);
  await kind.selectOption('archer');
  await cell(0,0).tap();
  assert.equal(await kind.inputValue(),'archer');
  await checkMuster(6,10000);
  for(const [id,y] of [['0-2',3],['0-3',5]]){
    await unit(id).tap();
    await checkSidebar(split);
    await split.tap();
    await cell(0,y).tap();
  }
  await unit('0-4').tap();
  await checkMuster(8,10000);
  assert.equal(await troops.inputValue(),'2000');
  await unavailable(split);
  await setCount(1000);
  await checkMuster(8,9000);
  await unavailable(add);
  await shot('eight-landscape');
  await cell(0,5).tap();
  await checkSidebar(remove);
  await remove.tap();
  assert.equal(await cell(0,5).getAttribute('data-unit'),null);
  await unit('0-4').tap();
  await checkMuster(7,8000);
  await checkSidebar(add);
  await add.tap();
  await checkMuster(7,8000);
  await cell(0,7).tap();
  await cell(0,7).tap();
  await checkMuster(8,9000);
  assert.equal(await troops.inputValue(),'1000');
  await unavailable(add);
  await page.setViewportSize({width:1440,height:900});
  const placed=page.locator('.trial-cell[data-unit^="0-"]');
  for(const post of await placed.all()){
    await post.click();
    await kind.selectOption('cavalry');
  }
  const tags=await own.allTextContents();
  assert.equal(new Set(tags).size,8);
  assert.ok(tags.every(text=>text.includes('骑') && !text.includes('undefined')));
  await checkMuster(8,9000);
  await click('numbers');
  assert.deepEqual((await own.allTextContents()).map(Number).sort((a,b)=>a-b),[1000,1000,1000,1000,1000,1000,1001,1999]);
  await click('numbers');
  await shot('eight-cavalry');

  // Keep a selected unit that is absent from the other recorded army.
  await finish();
  await node('moment').selectOption('start');
  await cell(0,7).click();
  await click('compare');
  assert.match(await status(),/上次回看 0 秒/);
  assert.equal(await own.count(),5);
  assert.equal(await node('own').innerText(),'10000 人');
  await click('compare');
  assert.equal(await own.count(),8);
  assert.equal(await node('own').innerText(),'9000 人');
  await click('retry');
  await checkMuster(8,9000);
  assert.deepEqual(await own.allTextContents().then(items=>items.sort()),tags.sort());
  for(let n=8;n>1;n--){
    await placed.last().click();
    await remove.click();
    assert.equal(await own.count(),n-1);
  }
  await placed.first().click();
  await unavailable(remove);
  await checkMuster(1,Number(await troops.inputValue()));
  await setCount(10000);
  await checkMuster(1,10000);
  await click('numbers');
  assert.equal(await own.first().innerText(),'10000');
  for(const viewport of [{width:844,height:390},{width:390,height:844}]){
    await page.setViewportSize(viewport);
    await shot('single-'+viewport.width);
    await checkNumbers();
  }
  await page.setViewportSize({width:1440,height:900});
  await click('numbers');
  await finish();
  await node('moment').selectOption('start');
  await click('compare');
  assert.equal(await own.count(),8);
  await placed.last().click();
  await click('compare');
  assert.equal(await own.count(),1);
  assert.equal(await node('own').innerText(),'10000 人');
  await click('return');
  assert.match(await status(),/军胜|平局/);
}
try {
  await page.goto('http://localhost/index.html#formation-trial');
  await node('question').waitFor();
  assert.equal(await own.count(),5);
  assert.equal(await node('own').innerText(),'10000 人');
  assert.equal(await node('foe').innerText(),'10000 人');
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
  await verifyFirstLoss(createMusterBattle());
  await click('next');
  assert.equal(await node('opponent').inputValue(),'bows');
  await finish();
  await click('next');
  assert.equal(await node('opponent').inputValue(),'riders');
  await shot('riders');
  const interruptions=new Set();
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
    const interrupted=b.events.filter(e=>e.kind==='interrupt');
    const menu=options.filter(text=>text.includes('齐射中断'));
    assert.equal(menu.length,interrupted.length);
    for(const [index,e] of interrupted.entries()){
      assert.ok(menu[index].includes(e.reason==='contact'?'被贴身':'失去掩护'));
      if(interruptions.has(e.reason)) continue;
      interruptions.add(e.reason);
      const at=checkBattle(x,y,e.timeMs);
      const actor=at.units.find(u=>u.id===e.actor);
      await node('moment').selectOption({label:menu[index]});
      assert.equal(await node('time').inputValue(),String(e.timeMs));
      assert.equal(await node('range').innerText(),trialAttackRange(at,actor)+' 格');
      assert.ok(await page.locator('.trial-cell.contact').count());
      await shot('interruption-'+e.reason);
      await click('return');
      await totals(b);
    }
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
  assert.deepEqual(interruptions,new Set(['contact','screen']));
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
  await troops.fill('1000');
  assert.match(await node('march').innerText(),/出阵威力 50%/);
  await submit.click();
  await unit('0-4').click();
  await troops.fill('3000');
  assert.match(await node('march').innerText(),/调兵后移速.*37\.5%/);
  assert.doesNotMatch(await node('march').innerText(),/出阵威力 150%/);
  await submit.click();
  assert.match(await node('march').innerText(),/每格用时增加 37\.5%/);
  await shot('march');
  await troops.fill('2000');
  await submit.click();
  await unit('0-1').click();
  await troops.fill('2000');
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
  const simultaneous=simultaneousRout();
  await node('field').selectOption(simultaneous.field);
  await node('layout').selectOption(simultaneous.layout);
  await click('default');
  await finish();
  assert.ok(await verifyFirstLoss(simultaneous.b) > 1);
  await click('retry');
  await node('field').selectOption('open');
  await node('opponent').selectOption('tutorial');
  await node('army').selectOption('line');
  await click('default');
  await unit('0-0').click();
  await troops.fill('1500');
  const draft=await node('march').innerText();
  await click('numbers');
  assert.equal(await troops.inputValue(),'1500');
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
  assert.equal(await node('foe').innerText(),'10000 人');
  await click('numbers');
  const counts=async()=>page.locator('.trial-piece.foe').evaluateAll(els=>els.map(e=>Number(e.textContent)).sort((a,b)=>a-b));
  assert.deepEqual(await counts(),[1400,1400,1400,2900,2900]);
  for(const viewport of [{width:844,height:390},{width:390,height:844}]){
    await page.setViewportSize(viewport);
    await shot('strength-'+viewport.width);
    await checkNumbers();
  }
  await page.setViewportSize({width:1440,height:900});
  await pause();
  assert.ok(await node('layout').isDisabled() && await node('strength').isDisabled());
  await node('moment').selectOption('start');
  await click('compare');
  assert.equal(await node('layout').inputValue(),'standard');
  assert.equal(await node('strength').inputValue(),'even');
  assert.equal(await unit('1-4').getAttribute('data-y'),'1');
  assert.deepEqual(await counts(),Array(5).fill(2000));
  await click('compare');
  assert.equal(await node('layout').inputValue(),'cover');
  assert.equal(await node('strength').inputValue(),'focused');
  assert.deepEqual(await counts(),[1400,1400,1400,2900,2900]);
  await click('return');
  await click('retry');
  await click('default');
  assert.equal(await unit('1-4').getAttribute('data-y'),'5');
  assert.equal(await unit('0-4').getAttribute('data-x'),'3');
  await node('strength').selectOption('reinforced');
  await node('opponent').selectOption('column');
  assert.equal(await node('layout').inputValue(),'standard');
  assert.equal(await node('foe').innerText(),'14400 人');
  assert.deepEqual(await counts(),Array(6).fill(2400));
  assert.equal(await node('observations').locator('thead th').count(),2);
  await click('numbers');
  await node('opponent').selectOption('riders');
  await click('advance');
  assert.match(await node('question').innerText(),/前列/);
  for(const id of ['standard','split','centre']){
    await node('layout').selectOption(id);
    assert.match(await unit('1-4').getAttribute('aria-label'),/赤骑兵乙/);
  }
  await checkFreeMuster(troops,submit);
  assert.deepEqual(errors,[]);
  console.log('Formation trial controls, replay and comparison passed.',out);
} catch(e) {
  console.error(errors,out);
  await page.screenshot({path:join(out,'error.png'),fullPage:true});
  throw e;
} finally {await browser.close();}
