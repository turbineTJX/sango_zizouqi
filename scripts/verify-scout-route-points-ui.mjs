import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {chooseAssignment} from './assignment-picker-ui-helpers.mjs';

const port=4498,out='work/scout-route-points',key='sango-sovereign-v2';
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},windowsHide:true,stdio:'pipe'});
let browser,page;const errors=[];
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',n=>no(Error('server '+n)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 for(const touch of [false,true]){
  const s=newCampaign(203,'coalition-190'),home='chenliu',officer='yu',target='xuchang',w='junction:chenliu:xuchang',y='junction:atlas-qiao:xuchang';
  const name=touch?'touch':'desktop',viewport=touch?{width:844,height:390}:{width:1440,height:950};
  page=await browser.newPage({viewport,hasTouch:touch,serviceWorkers:'block'});page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  await addSaveFixture(page,({key,raw},seedSave)=>{seedSave(key,raw);localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));},{key,raw:serializeCampaign(s)});
  await page.goto(`http://127.0.0.1:${port}/#strategy`);
  const saved=()=>page.evaluate(async key=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame(key)),key);
  const button=action=>page.locator(`[data-action="${action}"]`);
  const shot=async label=>{await page.mouse.move(2,2);await page.screenshot({path:`${out}/${name}-${label}.png`,animations:'disabled'});};
  const point=async(id,label)=>{
   const {x,y}=label?await page.locator('.national-world .junction-name:visible').filter({hasText:label}).evaluate(el=>{
    const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};
   }):await page.locator(`[data-command-city="${id}"]`).evaluate(el=>{const m=el.getScreenCTM();return {x:m.e,y:m.f};});
   const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-command-city]')?.dataset.commandCity,{x,y});
   assert.equal(hit,id,`${name} must hit ${id} at ${x},${y} (hit ${hit})`);
   if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
  };
  const check=async detour=>{
   assert.equal(await page.locator('#scout-target').getAttribute('data-selected'),target);
   assert.equal(await page.locator('.scout-itinerary').innerText(),detour?'陈留 → 尉氏 → 鄢陵 → 许昌':'陈留 → 尉氏 → 许昌');
   assert.equal(await page.locator('.scout-route').innerText(),detour?'26 天':'16 天');
   assert.equal(await page.locator('.scout-cost').innerText(),detour?'70 金':'40 金');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  };
  await page.locator('.world-commands [data-action="scout-open"]').click();
  await chooseAssignment(page,'#scout-city',home);await chooseAssignment(page,'#scout-officer',officer);
  const before=await saved();
  await shot('start');await point(target);await check(false);await shot('options');
  await point(y,'鄢陵');await check(true);await shot('via');
  await button('scout-undo').click();await check(false);
  await page.locator(`[data-action="scout-via"][data-id="${y}"]`).click();await check(true);
  await button('route-reset').click();await check(false);
  const picker=page.locator('[data-action="map-target-open"][data-kind="scout-target"]');
  await picker.click();await point(y);
  assert.match(await page.locator('.map-target-screen .command-target-layout>aside').innerText(),/陈留 → 尉氏 → 鄢陵 → 许昌\s+预计用时 26 天 · 费用 70 金/);
  await page.keyboard.press('Escape');await check(false);
  await button('scout-reselect').click();await point(w);await point(y);await point(target);await check(true);
  await picker.click();await button('map-target-confirm').click();await check(true);
  await page.locator('#scout-target').click();
  const row=page.locator(`tr:has([data-assignment-choice="${target}"])`);
  assert.deepEqual((await row.locator('td').allTextContents()).slice(-2),['26','70']);
  await button('assignment-picker-confirm').click();await check(true);assert.deepEqual(await saved(),before);
  await button('scout-dispatch').click();await button('scout-recall').waitFor();
  const after=await saved();validateCampaign(after);
  assert.deepEqual(after.campaign.scouting.tasks.find(t=>t.officerId===officer).route,[w,y,target]);
  const gold=state=>state.cities.find(c=>c.id===home).gold;assert.equal(gold(before)-gold(after),70);
  console.log('PASS '+name+' 陈留 → 尉氏 → 鄢陵 → 许昌, both tap orders, undo, reset, quoted and paid fee');
  await page.close();
 }
 assert.deepEqual(errors,[]);
}catch(error){
 if(page&&!page.isClosed())await page.screenshot({path:out+'/failure.png'});console.error(errors);throw error;
}finally{await browser?.close();server.kill();}
