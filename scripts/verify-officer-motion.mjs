// Verify the existing offline reader, including its framing and keyboard controls.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {people,skills} from './officer-signatures.mjs';

const browser=await chromium.launch({channel:'msedge',headless:true});
try{
  const page=await browser.newPage({viewport:{width:1330,height:910},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('../docs/兵种六战法与名将特性.html',import.meta.url).href);
  const panel=page.locator('#motion-panel');
  // Compare officers while keeping the same troop type, including an
  // unlearned move that exists in both the bow and mounted-archer pools.
  const rows=page.locator('#list .row');
  assert.equal(await rows.count(),847);
  const learned=()=>page.locator('.learned span').evaluateAll(nodes=>nodes.map(n=>n.lastChild.textContent));
  await page.selectOption('#match-form','骑兵');
  assert.deepEqual(await learned(),['破阵','扰后','截道','追斩']);
  await page.fill('#q','马超');
  assert.deepEqual(await learned(),['破阵','追斩','突围']);
  await page.fill('#q','王平');
  await page.selectOption('#match-form','白马骑');
  assert.deepEqual(await learned(),['乱射','截道']);
  assert.match(await page.locator('.tip').innerText(),/休眠.*未掌握/);
  assert.equal(await page.locator('.tile[data-advanced=true]').count(),0);
  await page.click('#showAll');
  assert.equal(await page.locator('[data-branch]').count(),10);
  await page.click('[data-branch="弓兵"]');
  assert.deepEqual(await learned(),['射马','乱射','振旅']);
  await page.selectOption('#form','长弓兵');
  assert.deepEqual(await learned(),['射马','乱射','振旅']);
  await page.selectOption('#form','井栏');
  assert.deepEqual(await learned(),['攒射']);
  assert.equal(await page.locator('.tile').count(),1);
  await page.selectOption('#match-form','骑兵');
  await page.fill('#q','马忠');
  assert.equal(await rows.count(),2);
  await rows.first().click();
  const wu=await learned();
  await rows.last().click();
  assert.notDeepEqual(wu,await learned());
  assert.equal(await page.locator('.tile[data-advanced=true]').count(),0);
  await page.click('#reset');
  await page.selectOption('#trait','—');
  assert.equal(await rows.count(),679);
  await page.click('#reset');
  await panel.scrollIntoViewIfNeeded();
  await panel.locator('output').getByText('命中').waitFor({timeout:8000});
  assert.equal(await panel.locator('[data-pause]').innerText(),'播放');
  const sample=async pos=>page.evaluate(async pos=>{
    const slider=document.querySelector('#motion-panel input');
    slider.value=pos;
    slider.dispatchEvent(new Event('input'));
    for(let i=0;i<2;i++)await new Promise(requestAnimationFrame);
    return Array.from(document.querySelectorAll('#motion-panel canvas'),canvas=>{
      const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      let hash=0;for(let i=0;i<pixels.length;i+=4)hash=(Math.imul(hash,31)+pixels[i]+pixels[i+1]*3+pixels[i+2]*7)|0;
      return hash;
    });
  },pos);
  for(const {skill,advanced,trait} of skills){
    const holder=people.find(p=>p.trait===trait);
    await page.fill('#q',holder.name);
    await page.locator('.row').filter({hasText:holder.name}).first().click();
    await panel.scrollIntoViewIfNeeded();
    const names=await panel.locator('strong').allTextContents();
    assert.deepEqual(names,[skill,advanced]);
    const flight=await sample(39),hit=await sample(63);
    assert.notDeepEqual(flight,hit,skill);
    assert.notEqual(hit[0],hit[1],advanced);
    assert.deepEqual(await sample(63),hit,'paused '+skill);
  }
  await panel.locator('[data-expand]').click();
  assert(await page.locator('#motion-focus').isVisible());
  const picker=page.locator('#motion-focus select');
  assert.equal(await picker.locator('option').count(),skills.length);
  const previous=await picker.inputValue();
  await page.locator('[data-next]').click();
  assert.equal(await picker.inputValue(),skills[0].skill);
  await page.locator('[data-prev]').click();
  assert.equal(await picker.inputValue(),previous);
  await picker.selectOption('乱射');
  assert.deepEqual(await panel.locator('strong').allTextContents(),['乱射','箭雨']);
  await page.keyboard.press('Escape');
  await page.locator('#motion-slot .comparison').waitFor();
  assert.equal(await panel.locator('strong').first().textContent(),previous);
  await page.locator('#motion-gallery').click();
  await page.setViewportSize({width:390,height:820});
  const figures=await panel.locator('canvas').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top));
  assert(figures[1]>figures[0]);
  await panel.locator('[data-expand]').click();
  await page.locator('#motion-slot .comparison').waitFor();
  await panel.locator('[data-slow]').click();
  await panel.locator('[data-replay]').click();
  await panel.locator('[data-pause]').getByText('暂停').waitFor();
  await panel.locator('[data-pause]').click();
  for(const width of [320,390,844,1360]){
    await page.setViewportSize({width,height:820});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),'overflow '+width);
  }
  assert.deepEqual(errors,[]);
  console.log('Verified',skills.length,'synchronized pairs. Renderer:',await panel.locator('[data-warning]').isVisible()?'2D fallback':'WebGL');
}finally{await browser.close();}
