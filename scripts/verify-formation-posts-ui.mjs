// Run with the local game server on PORT (default 4173).
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {cellLabel,formations,postLabel,postNames,createPostBattle,stepPostBattle} from './trial-formation-posts.mjs';
import {TRIAL_LAYOUTS} from '../formation-trial.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const script=fileURLToPath(new URL('./audit-formation-posts.mjs',import.meta.url));
const {rows}=JSON.parse(execFileSync(process.execPath,[script,'--replay','tutorial','forest-belt','even','even','8']));
const browser=await chromium.launch({channel:'msedge'});
try {
  const page=await browser.newPage({hasTouch:true,viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(6000);
  await page.goto('http://127.0.0.1:'+(process.env.PORT||4173)+'/scripts/formation-posts.html');
  const board=page.locator('#board .cell');
  const cell=(x,y)=>page.locator('#board [data-x="'+x+'"][data-y="'+y+'"]');
  const positions=()=>board.evaluateAll(cells=>cells.map(c=>c.dataset.unit||null));
  const select=formation=>page.locator('[data-formation="'+formation+'"]').click();
  const start=page.locator('#start');
  const decisions=new Set();
  async function checkChoices({roster,formation,field,reserveIds}) {
    const b=createPostBattle({roster,formation,field,reserveIds});
    while(b.result===null)stepPostBattle(b);
    const shown=await page.locator('#choices [data-decision]').evaluateAll(nodes=>nodes.map(n=>({
      kind:n.dataset.decision,when:n.querySelector('time').textContent,
      post:+n.querySelector('b').dataset.post,text:n.textContent,
    })));
    const posts=new Set();
    for(const {kind,when,post,text} of shown) {
      assert.ok(text.includes(postNames[post]));
      assert.ok(b.events.some(e=>e.decision?.kind===kind&&((e.timeMs/1000).toFixed(2)+' 秒')===when &&
        b.units.some(u=>u.id===e.actor && u.side===0 && u.post===post)),text);
      posts.add(post);
      decisions.add(kind);
    }
    assert.equal(shown.length,posts.size);
    assert.deepEqual(posts,new Set(b.events.filter(e=>e.decision).flatMap(e=>
      b.units.filter(u=>u.id===e.actor && !u.side).map(u=>u.post))));
    return b;
  }
  await board.first().waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const init=await positions();
  assert.equal(init.filter(Boolean).length,6);
  for(const [width,height] of [[1440,900],[844,390],[667,375],[568,320],[390,844]]) {
    await page.setViewportSize({width,height});
    for(const formation of Object.keys(formations)) {
      await select(formation);
      assert.deepEqual(await positions(),init);
      const cells=await board.evaluateAll(nodes=>nodes.map(c=>({
        x:+c.dataset.x,y:+c.dataset.y,label:c.querySelector('.cell-label').textContent.trim(),
        overflow:c.scrollWidth>c.clientWidth+1 || c.scrollHeight>c.clientHeight+1,
      })));
      assert.equal(cells.length,32);
      for(const c of cells) {
        assert.equal(c.label,cellLabel(formation,c));
        assert.equal(c.overflow,false,JSON.stringify({width,formation,c}));
      }
    }
  }
  await page.setViewportSize({width:844,height:390});
  await cell(2,3).tap();
  await cell(0,0).tap();
  await select('point');
  assert.equal(await cell(0,0).getAttribute('data-unit'),'0-4');
  await cell(0,0).tap();
  await cell(3,4).tap();
  assert.equal(await cell(3,4).getAttribute('data-unit'),'0-4');
  await page.locator('#reset').click();
  assert.deepEqual(await positions(),init);
  for(const layout of Object.keys(TRIAL_LAYOUTS.tutorial)) {
    await page.locator('#layout').selectOption(layout);
    for(const formation of Object.keys(formations)) {
      await select(formation);
      const row=rows.find(r=>r.layout===layout&&r.formation===formation);
      const {full}=row;
      await start.click();
      assert.ok(await page.locator('#board').isHidden());
      await start.click();
      assert.equal(await page.locator('#outcome').textContent(),full.margin>0?'青军胜':full.margin<0?'赤军胜':'平局');
      await checkChoices(row);
      const entries=await page.locator('#entries p').allTextContents();
      for(const [i,e] of full.entries.entries()) {
        assert.ok(entries[i].includes(postLabel(e)) && entries[i].includes((e.timeMs/1000).toFixed(2)) &&
          entries[i].includes((e.y+1)+'路'+(e.x+1)+'列'),entries[i]);
      }
      await start.click();
      assert.deepEqual(await positions(),init);
    }
  }
  // Reproduce the no-bow fallback after the archers leave play.
  await page.locator('#layout').selectOption('standard');
  await select('line');
  await cell(3,4).tap();
  await cell(0,0).tap();
  const shifted=structuredClone(rows.find(r=>r.layout==='standard'&&r.formation==='line'));
  Object.assign(shifted.roster.find(u=>u.id==='0-1'),{x:0,y:0});
  await start.click();
  await start.click();
  await checkChoices(shifted);
  assert.deepEqual(decisions,new Set(['near','lane','join','relieve','guardBow','guardRear']));
  // Play the centre relief example from the guide through the same touch controls.
  await start.click();
  await page.locator('#layout').selectOption('cover');
  await select('point');
  await page.locator('#reset').click();
  const example=structuredClone(rows.find(r=>r.layout==='cover'&&r.formation==='point'));
  assert.ok(example.full.margin<0);
  for(const [x,y,toX,toY] of [[3,4,3,3],[3,6,1,4]]) {
    const id=await cell(x,y).getAttribute('data-unit');
    await cell(x,y).tap();
    await cell(toX,toY).tap();
    assert.equal(await cell(toX,toY).getAttribute('data-unit'),id);
    Object.assign(example.roster.find(u=>u.id===id),{x:toX,y:toY});
  }
  await start.click();
  await start.click();
  const b=await checkChoices(example);
  assert.equal(b.result,0);
  assert.equal(await page.locator('#outcome').textContent(),'青军胜');
  const remaining=b.units.filter(u=>!u.side).reduce((n,u)=>n+u.hp,0);
  assert.ok((await page.locator('#forces .side-0').innerText()).includes(remaining+'人'));
  const relief=b.events.find(e=>e.decision?.kind==='relieve' && e.actor==='0-5' &&
    e.decision.ally==='0-1' && e.target==='1-3' && e.amount>0);
  assert.ok(relief);
  const summary=await page.locator('#choices [data-decision=relieve]').innerText();
  assert.ok(summary.includes((relief.timeMs/1000).toFixed(2)+' 秒') && summary.includes('赤枪'),summary);
  console.log({remaining,summary});
  // Ordinary hits start before the first special event in this opening.
  await start.click();
  await page.locator('#layout').selectOption('standard');
  await select('line');
  await page.locator('#reset').click();
  const now=Date.now();
  await page.clock.install({time:now});
  await page.clock.pauseAt(now+10000);
  await start.evaluate(button=>button.click());
  const forces=await page.locator('#forces').textContent();
  const opening=await page.locator('#events').textContent();
  await page.clock.runFor(1400);
  assert.notEqual(await page.locator('#forces').textContent(),forces);
  assert.notEqual(await page.locator('#events').textContent(),opening);
  assert.deepEqual(errors,[]);
  console.log('Formation cells, touch moves, nine reserve replays and six decision reasons passed.');
}finally{
  await browser.close();
}
