import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {importSaveFixture} from './save-fixture-ui-helpers.mjs';
import {participants,withMotionBattle} from '../tests/helpers/tactic-motion-battles.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4298'},stdio:'pipe',windowsHide:true});
let browser;
const out='outputs/local-art/animation';await mkdir(out,{recursive:true});
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(new Error('server '+c)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1440,height:1000}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0,step:0}));
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
 });
 // Omit bonds only for these units in the game and its archive validation worker.
 // Only the isolated Playwright context gets this fixture.
 await page.context().route('**/data/design/bond-assignments.mjs',async route=>{
  const response=await route.fetch();
  await route.fulfill({response,body:`${await response.text()}\nfor(const id of ${JSON.stringify(participants)})BOND_ASSIGNMENTS[id]={};\n`});
 });
 await page.goto('http://127.0.0.1:4298');
 await page.evaluate(async()=>{
  const {BattleEffects,isMajorCast}=await import('./battle-effects.mjs'),{BattleArt}=await import('./art-battle.mjs');
  window.motionFor=(await import('./battle-tactic-motion.mjs')).tacticMotion;
  window.invalidCutins=[];const update=BattleEffects.prototype.update;BattleEffects.prototype.update=function(...args){window.fx=this;const result=update.apply(this,args);for(const cast of this.cinematics)if(!isMajorCast(cast.events))invalidCutins.push(cast.events[0].label);return result;};
  const updateArt=BattleArt.prototype.update;BattleArt.prototype.update=function(...args){window.sprites=this;window.actualBattle=args[0];return updateArt.apply(this,args);};
 });
 // This battle contains both a local critical 破阵 and a major linked cast.
 const fixture=withMotionBattle('land',state=>state,1);
 await importSaveFixture(page,fixture);
 if(await page.getByRole('dialog',{name:'设置',exact:true}).isVisible())await page.keyboard.press('Escape');
 await page.locator('#battle-board').waitFor();
 await page.waitForFunction(()=>document.querySelectorAll('.has-unit-art').length>8);
 await page.screenshot({path:out+'/formation.png'});
 await page.clock.install();
 await page.locator('[data-action="pause"]').click();
 const captured=new Set(),observed=new Set(),expected=['列阵','横扫','冲阵','振旅','乱射','火计'];
 for(let i=0;i<750;i++){
  await page.clock.runFor(100);
  const state=await page.evaluate(()=>{
   const cast=fx.cinematics[0],p=cast?(fx.clock-cast.start)/cast.duration:0;
   return {skills:fx.currentActions().flatMap(a=>a.events.filter(e=>motionFor(e)&&!e.missed).map(e=>motionFor(e).base)),small:!cast&&fx.items.some(e=>e.skill&&!e.ongoing&&!e.cinematic),smallCritical:!cast&&fx.items.some(e=>e.skill&&e.critical&&!e.cinematic),tick:actualBattle.tick,cast:cast?.events[0].label,critical:cast?.events.some(e=>e.critical),p,normal:!cast&&fx.items.some(e=>e.damage&&!e.skill),art:document.querySelectorAll('.has-unit-art').length};
  });
  for(const label of state.skills)observed.add(label);
  const key=state.cast?'major':state.smallCritical?'critical-local':state.small?'minor':state.normal?'melee':null;
  if(key&&!captured.has(key)&&(state.cast?state.p>.18&&state.p<.4:true)){
   if(key==='melee')await page.clock.runFor(320);
   await page.screenshot({path:out+'/'+key+'.png'});captured.add(key);
   console.log('Captured',key,state);
  }
  if(captured.size===4 && expected.every(label=>observed.has(label)))break;
  if(state.tick>65)break;
 }
 for(const label of expected)assert(observed.has(label),'missing actual cast '+label);
 for(const key of ['minor','major','melee','critical-local'])assert.ok(captured.has(key),key+' must appear in real combat');assert.deepEqual(await page.evaluate(()=>invalidCutins),[]);
 await page.locator('[data-action="pause"]').click();
 await page.clock.runFor(50);
 const clock=await page.evaluate(()=>({fx:fx.clock,art:sprites.clock}));const frozen=await page.evaluate(()=>sprites.canvas.toDataURL());
 await page.clock.runFor(600);assert.deepEqual(await page.evaluate(()=>({fx:fx.clock,art:sprites.clock})),clock);assert.ok(await page.evaluate(()=>sprites.canvas.toDataURL())===frozen,'paused formation pixels must remain frozen');
 await page.setViewportSize({width:844,height:390});await page.clock.runFor(50);await page.screenshot({path:out+'/mobile.png'});
 await page.emulateMedia({reducedMotion:'reduce'});await page.locator('[data-action="pause"]').click();await page.clock.runFor(2400);
 assert.equal(await page.evaluate(()=>fx.reduced),true);
 assert.deepEqual(errors,[]);await writeFile(out+'/result.json',JSON.stringify({captured:[...captured],observed:[...observed],bonds:false,errors,paused:true,reducedMotion:true},null,2));
 console.log('Battle animation UI checks passed');
}finally{await browser?.close();server.kill();}

