// Run with the local game server on PORT (default 4173).
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {cellLabel,formations,postLabel} from './trial-formation-posts.mjs';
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
      const {full}=rows.find(r=>r.layout===layout&&r.formation===formation);
      await start.click();
      assert.ok(await page.locator('#board').isHidden());
      await start.click();
      assert.equal(await page.locator('#outcome').textContent(),full.margin>0?'青军胜':full.margin<0?'赤军胜':'平局');
      const entries=await page.locator('#entries p').allTextContents();
      for(const [i,e] of full.entries.entries()) {
        assert.ok(entries[i].includes(postLabel(e)) && entries[i].includes((e.timeMs/1000).toFixed(2)) &&
          entries[i].includes((e.y+1)+'路'+(e.x+1)+'列'),entries[i]);
      }
      await start.click();
      assert.deepEqual(await positions(),init);
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Formation cell labels, original posts, touch moves and nine reserve replays passed.');
}finally{
  await browser.close();
}
