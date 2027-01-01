import {councilCommand} from './council-ui-helpers.mjs';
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
 for(const [width,height] of [[1280,720],[1920,1080]]){
  const s=newCampaign(203,'coalition-190'),home='chenliu',officer='person-447',target='xuchang',w='junction:chenliu:xuchang',y='junction:atlas-qiao:xuchang';
  const name='desktop-'+width,viewport={width,height};
  page=await browser.newPage({viewport,serviceWorkers:'block'});page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  await addSaveFixture(page,({key,raw},seedSave)=>{seedSave(key,raw);localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));},{key,raw:serializeCampaign(s)});
  await page.goto(`http://127.0.0.1:${port}/#strategy`);
  const saved=()=>page.evaluate(async key=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame(key)),key);
  const button=action=>page.locator(`[data-action="${action}"]`);
  const shot=async label=>{await page.mouse.move(2,2);await page.screenshot({path:`${out}/${name}-${label}.png`,animations:'disabled'});};
  const point=async id=>{
   const {x,y}=await page.locator(`[data-command-city="${id}"]`).evaluate(el=>{const m=el.getScreenCTM();return {x:m.e,y:m.f};});
   const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-command-city]')?.dataset.commandCity,{x,y});
   assert.equal(hit,id,`${name} must hit ${id} at ${x},${y} (hit ${hit})`);
   await page.mouse.click(x,y);
  };
  const check=async detour=>{
   assert.equal(await page.locator('#scout-target').getAttribute('data-selected'),target);
   const link=page.locator('.scout-itinerary [data-list-detail]');
   assert.equal(await link.innerText(),detour?'3 段':'2 段');
   await link.click();
   const dialog=page.locator('dialog.list-detail[open]');
   assert.deepEqual(await dialog.locator('tbody tr').evaluateAll(rows=>rows.map(row=>[...row.cells].slice(1).map(c=>c.innerText))),detour?[['陈留','尉氏'],['尉氏','鄢陵'],['鄢陵','许昌']]:[['陈留','尉氏'],['尉氏','许昌']]);
   if(detour)await shot('legs');
   await dialog.getByRole('button',{name:'返回'}).click();
   assert.equal(await dialog.count(),0);
   assert.equal(await page.locator('.scout-route').innerText(),detour?'23 天':'15 天');
   assert.equal(await page.locator('.scout-cost').innerText(),detour?'60 金':'40 金');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  };
  await councilCommand(page,'scout-open');
  await chooseAssignment(page,'#scout-city',home);await chooseAssignment(page,'#scout-officer',officer);
  const before=await saved();
  await shot('start');await point(target);await check(false);await shot('options');
  await point(y);await check(true);await shot('via');
  await button('scout-undo').click();await check(false);
  await page.locator(`[data-action="scout-via"][data-id="${y}"]`).click();await check(true);
  await button('route-reset').click();await check(false);
  const picker=page.locator('[data-action="map-target-open"][data-kind="scout-target"]');
  await picker.click();await point(y);
  const aside=page.locator('.map-target-screen .command-target-layout>aside');
  assert.match(await aside.innerText(),/预计用时 23 天 · 费用 60 金/);
  await aside.locator('[data-list-detail]').click();
  await page.keyboard.press('Escape');
  await page.locator('dialog.list-detail').waitFor({state:'detached'});
  assert.equal(await aside.locator('[data-list-detail]').innerText(),'3 段');
  await page.keyboard.press('Escape');await check(false);
  await button('scout-reselect').click();await point(w);await point(y);await point(target);await check(true);
  await picker.click();await button('map-target-confirm').click();await check(true);
  await page.locator('#scout-target').click();
  const row=page.locator(`tr:has([data-assignment-choice="${target}"])`);
  assert.deepEqual((await row.locator('td').allTextContents()).slice(-2),['23','60']);
  await button('assignment-picker-confirm').click();await check(true);assert.deepEqual(await saved(),before);
  await button('scout-dispatch').click();await button('scout-recall').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const mission=page.locator('.scout-missions article').first();
  const metrics=await mission.locator('dl').evaluate(dl=>{
   const panel=dl.closest('aside').getBoundingClientRect();
   const inside=(a,b)=>a.left>=b.left-.5&&a.right<=b.right+.5&&a.top>=b.top-.5&&a.bottom<=b.bottom+.5;
   const boxes=[];
   return [...dl.querySelectorAll('dt,dd')].map(el=>{
    const rect=el.getBoundingClientRect(),cell=el.parentElement.getBoundingClientRect();
    const overlap=boxes.some(b=>b.left<rect.right&&rect.left<b.right&&b.top<rect.bottom&&rect.top<b.bottom);
    boxes.push(rect);
    const clipped=el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1||
     [...el.querySelectorAll('svg')].some(icon=>!inside(icon.getBoundingClientRect(),rect));
    if(overlap||clipped||!inside(rect,cell)||!inside(rect,panel)||!rect.width||!rect.height)
     throw Error('侦察任务指标重叠或裁切 '+el.textContent+' '+JSON.stringify(rect));
    return el.textContent.trim();
   });
  });
  assert.deepEqual(metrics,['派出','陈留','终点','许昌','剩余','23天','已付','60金']);
  await shot('mission');
  const after=await saved();validateCampaign(after);
  assert.deepEqual(after.campaign.scouting.tasks.find(t=>t.officerId===officer).route,[w,y,target]);
  const gold=state=>state.cities.find(c=>c.id===home).gold;assert.equal(gold(before)-gold(after),60);
  console.log('PASS '+name+' 陈留 → 尉氏 → 鄢陵 → 许昌, both click orders, undo, reset, quoted and paid fee');
  await page.close();
 }
 assert.deepEqual(errors,[]);
}catch(error){
 if(page&&!page.isClosed())await page.screenshot({path:out+'/failure.png'});console.error(errors);throw error;
}finally{await browser?.close();server.kill();}
