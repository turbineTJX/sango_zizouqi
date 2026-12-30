import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {turnPlan} from '../turn-planning.mjs';
import {domesticStaffing} from '../domestic-staffing.mjs';
import {DIRECTIONS,DIRECTION_STATS} from '../domestic-designs.mjs';
import {DOMESTIC_STAT_LABELS} from '../domestic-cooperation.mjs';
import {officerRecommendation} from '../officer-recommendation.mjs';
import {validateCampaign} from '../strategic-campaign.mjs';
import {enterCouncil} from './council-ui-helpers.mjs';

const out='outputs/turn-plan-direction-ui',port=process.env.TURN_PLAN_PORT||'49573';
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port},windowsHide:true,stdio:['ignore','pipe','inherit']});
let browser,page;
const errors=[];
try{
 await new Promise((ok,no)=>{
  server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));
 });
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 for(const [width,height] of [[1280,720],[844,390],[640,320]]){
  const hasTouch=width<1000;
  page=await browser.newPage({viewport:{width,height},hasTouch,serviceWorkers:'block'});
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  const click=async locator=>hasTouch?locator.tap():locator.click();
  const action=name=>page.locator('[data-action="'+name+'"]:visible').last();
  const saved=()=>page.evaluate(async()=>{
   const {readSavedGame,SAVE_KEY}=await import('/save-storage.mjs');
   return readSavedGame(SAVE_KEY);
  });
  const shot=async name=>{
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:out+'/'+width+'-'+name+'.png',animations:'disabled'});
  };
  await page.goto('http://127.0.0.1:'+port+'/');
  await click(action('strategy'));
  await click(page.locator('[data-scenario="guandu-200"]'));
  await click(page.locator('.ruler-strip button').filter({hasText:'曹操'}));
  await click(action('launch-national'));
  await page.locator('.national-world').waitFor();
  await page.waitForFunction(async()=>{
   const {readSavedGame,SAVE_KEY}=await import('/save-storage.mjs');
   return !!await readSavedGame(SAVE_KEY);
  });
  const original=await saved(),s=JSON.parse(original),idle=turnPlan(s).idle;
  const {unit,city}=idle.find(o=>o.unit.name==='陈群');
  const colleagues=idle.filter(o=>o.city.id===city.id&&o.unit.id!==unit.id);
  const query=page.locator('[data-plan-search]');
  const start=id=>page.locator('[data-action="turn-plan-pick"][data-task="domestic"][data-officer="'+id+'"]');
  const panel=page.locator('[data-plan-officer="'+unit.id+'"]');
  const direction=key=>panel.locator('[data-action="campaign-command-direction"][data-direction="'+key+'"]');
  const choice=id=>page.locator('[data-personnel-choice="'+id+'"]');
  const pickerSearch=page.locator('[data-personnel-filter="query"]');
  const escape=()=>page.keyboard.press('Escape');
  const back=()=>click(action('campaign-command-cancel'));
  const close=()=>click(page.locator('.modal-header [data-action="close"]:visible').last());
  const checked=async()=>page.locator('[data-personnel-choice]:checked').evaluateAll(nodes=>nodes.map(n=>n.dataset.personnelChoice));
  await enterCouncil(page);
  await click(page.locator('.turn-plan-badge [data-tab="officers"]'));
  await query.fill(unit.name);
  await click(start(unit.id));
  await panel.waitFor();
  await shot('directions');
  const person=panel.locator('[data-action="campaign-person-detail"]');
  assert.equal(await person.getAttribute('data-officer'),unit.id);
  assert.ok((await person.innerText()).includes(unit.name));
  for(const key of Object.keys(DIRECTIONS)){
   const btn=direction(key),slots=domesticStaffing(s,city.id,key),stat=DIRECTION_STATS[key];
   const visible=(await btn.innerText()).replace(/\s/g,'');
   assert.equal(await btn.isEnabled(),slots.remaining>0);
   assert.ok(visible.includes(slots.used+'/'+slots.limit));
   assert.ok(visible.includes(DOMESTIC_STAT_LABELS[stat]+unit[stat]));
   const {traits}=officerRecommendation(s,unit,{task:'domestic',city:city.id,direction:key});
   for(const trait of traits)assert.ok(visible.includes(trait.name));
   assert.ok(await btn.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return el.scrollWidth<=el.clientWidth+1&&r.right<=innerWidth&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   }),'Direction must be readable and directly reachable: '+key);
  }
  await click(person);
  await action('campaign-person-back').waitFor();
  await escape();
  await panel.waitFor();
  for(const leave of [back,close,escape]){
   await click(direction('talent'));
   assert.deepEqual(await checked(),[unit.id]);
   await click(choice(colleagues[0].unit.id));
   await pickerSearch.fill(unit.name);
   await page.waitForFunction(()=>document.querySelectorAll('[data-personnel-choice]').length===1);
   await click(page.locator('.task-candidate-list [data-action="campaign-person-detail"]'));
   await click(action('campaign-person-back'));
   assert.equal(await pickerSearch.inputValue(),unit.name);
   assert.ok(await choice(unit.id).isChecked());
   await leave();
   await panel.waitFor();
   assert.ok(await saved()===original,'Browsing or backing out wrote an appointment');
   await click(direction('technology'));
   assert.equal(await pickerSearch.inputValue(),'');
   assert.deepEqual(await checked(),[unit.id]);
   await back();
   await leave();
   assert.equal(await query.inputValue(),unit.name);
   await click(start(unit.id));
  }
  // Fill a real post through the picker, then compare another officer in the same city.
  const slots=domesticStaffing(s,city.id,'commerce');
  const extra=colleagues.slice(0,slots.remaining-1);
  await click(direction('commerce'));
  for(const {unit:u} of extra)await click(choice(u.id));
  const next=colleagues.at(-1).unit;
  assert.ok(await choice(next.id).isDisabled());
  assert.ok(await saved()===original);
  await click(action('campaign-pick-confirm'));
  await query.fill(next.name);
  await click(start(next.id));
  const filled=page.locator('[data-plan-officer="'+next.id+'"] [data-direction="commerce"]');
  assert.ok(await filled.isDisabled());
  await shot('full');
  const after=validateCampaign(JSON.parse(await saved()));
  const jobs=after.campaign.domestic.assignments.filter(a=>a.cityId===city.id&&a.direction==='commerce');
  assert.deepEqual(jobs.map(a=>a.officerId).sort(),[unit.id,...extra.map(o=>o.unit.id)].sort());
  assert.equal(after.campaign.day,s.campaign.day);
  await page.context().close();
  console.log('PASS '+width+'×'+height+' officer, traits, slots, detail, back, close, Escape, selection and appointment');
 }
 assert.deepEqual(errors,[]);
}catch(error){
 if(page&&!page.isClosed())await page.screenshot({path:out+'/failure.png'}).catch(()=>{});
 console.error(errors);throw error;
}finally{await browser?.close();server.kill();}
