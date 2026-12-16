import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import sharp from 'sharp';
import {createScenario} from '../scenarios.mjs';
import {lockDeployment,stepBattle,COMMAND_RESOURCE,validateSave,battleStratagemSource} from '../engine.mjs';
import {STRATAGEMS} from '../stratagems.mjs';
import {chooseStratagemPoint} from '../stratagem-area.mjs';
import {isMajorCast} from '../battle-effects.mjs';
import {importSaveFixture} from './save-fixture-ui-helpers.mjs';

const entry=id=>({id,type:id==='liao'?'cavalry':'spear',level:10,troops:4000,retreatAt:null});
function initial(leader){
 const game=createScenario('custom-battle',4511,20,null,{seed:4511,terrain:'land',
  ownTeam:[leader,'cao','dun','liao','chu','yu','yan','wen'].map(entry),
  enemyTeam:['he','ju','person-137','person-54','person-603','person-263'].map(entry),
  ownTeamRoles:{leader,advisor:'cao'}});
 lockDeployment(game.battle);
 return game;
}
const leaders={'zhou-redcliffs':'person-246',fortify:'shao',heal:'person-668',disrupt:'tian',swift:'person-366',reinforce:'jia'};
const port=4346,out=process.env.SANGO_BATTLE_UI_OUT||'work/battle-cinematic';await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},stdio:'pipe',windowsHide:true});let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const desktop={width:1280,height:800},mobile={width:844,height:390};
 const page=await browser.newPage({viewport:desktop,serviceWorkers:'block'}),errors=[],commands=[];
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
 await page.addInitScript(()=>{
  localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
 });
 await page.goto('http://127.0.0.1:'+port);
 await page.evaluate(async()=>{
  const {BattleArt}=await import('./art-battle.mjs'),paint=BattleArt.prototype.draw;
  BattleArt.prototype.draw=function(t){window.stageArt=this;return paint.call(this,t);};
  const {BattleEffects}=await import('./battle-effects.mjs'),original=BattleEffects.prototype.update;
  BattleEffects.prototype.update=function(b,options){
   window.fx=this;window.actualBattle=b;original.call(this,b,options);
   // Freeze the real presentation after the manual command resumes play.
   if(!this.paused&&this.signals.orders.some(o=>o.side===0)&&!this.captured){
    this.captured=true;
    queueMicrotask(()=>document.querySelector('[data-action="pause"]').click());
   }
  };
 });
 async function load(state){
  validateSave(state);
  await importSaveFixture(page,state);
  if(await page.getByRole('dialog',{name:'设置',exact:true}).isVisible())await page.keyboard.press('Escape');
  await page.locator('#battle-board').waitFor();
  await page.waitForFunction(tick=>window.fx?.paused&&actualBattle.tick===tick,state.battle.tick);
  assert.equal(await page.evaluate(()=>fx.mode),'full');
 }
 const shot=name=>page.locator('.arena-stage').screenshot({path:out+'/'+name+'.png'});
 for(const [key,leader] of Object.entries(leaders)){
  const state=initial(leader),b=state.battle;
  while(b.commandProgress<COMMAND_RESOURCE.capacity&&!b.result)stepBattle(b,{aiSides:[]});
  assert.ok(!b.result);
  await load(state);
  const point=chooseStratagemPoint(b,STRATAGEMS[key],0);
  await page.locator('[data-action="choose-stratagem"]').click();
  await page.locator('[data-command="'+key+'"]').click();
  if(point){
   const board=await page.locator('#battle-board').boundingBox();
   await page.mouse.click(board.x+board.width*(point.x+(point.y&1)*.5+.5)/14.5,board.y+board.height*(point.y*.75+.5)/6.25);
   if(point.rotation)await page.locator('[data-area-action="rotate"]').click();
   await page.locator('[data-area-action="confirm"]').click();
  }
  await page.waitForFunction(()=>fx.paused&&fx.signals.orders.length===1);
  const command=await page.evaluate(()=>{
   const {name,source,point,targets}=fx.signals.orders[0];
   window.before=JSON.stringify(actualBattle);
   return {name,source,point,tick:actualBattle.tick,targets:targets.map(t=>t.id)};
  });
  assert.equal(command.source.id,battleStratagemSource(b,key).id);assert.equal(command.tick,b.tick);assert.ok(command.targets.length);
  assert.deepEqual(command.point,point);
  commands.push(command);console.log(command.name,command.targets);
  async function frame(p){
   await page.evaluate(p=>{
    const order=fx.signals.orders[0];
    fx.clock=order.start+p*order.duration;
    stageArt.draw(performance.now());fx.draw(performance.now());
   },p);
   await page.waitForTimeout(90);
  }
  await frame(.27);await shot(key+'-title');
  if(key==='zhou-redcliffs'){
   const frames=[];let info;
   for(let i=0;i<30;i++){
    await frame(i/30);
    const buffer=await page.locator('.arena-stage').screenshot();
    const raw=await sharp(buffer).resize({width:960}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    frames.push(raw.data);info=raw.info;
   }
   await sharp(Buffer.concat(frames),{raw:{width:info.width,height:info.height*frames.length,channels:4,pageHeight:info.height}})
    .gif({loop:0,delay:frames.map((_,i)=>i===frames.length-1?600:60),colours:192,effort:3}).toFile(out+'/military-order.gif');
  }
  await frame(.69);await shot(key+'-impact');
  const frozen=await page.evaluate(()=>fx.canvas.toDataURL());
  await frame(.69);assert.ok(await page.evaluate(pixels=>fx.canvas.toDataURL()===pixels,frozen),'paused pixels changed');
  await frame(.82);assert.ok(await page.evaluate(pixels=>fx.canvas.toDataURL()!==pixels,frozen));
  await page.setViewportSize(mobile);await page.waitForFunction(()=>fx.width<850);
  await frame(.69);await shot(key+'-mobile');
  assert.ok(await page.evaluate(()=>fx.signals.orders[0].targets.every(t=>{
   const p=fx.unitPosition(t.id);
   return fx.bodyAnchors(t.id)?.every(b=>Math.hypot(b.x-p.x*fx.width,b.y-p.y*fx.height)<fx.width/14.5);
  })),'status anchors stay with their units after rotation');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  if(key==='zhou-redcliffs'){
   await frame(.27);await shot(key+'-mobile-title');
   await page.evaluate(()=>{fx.mode='clear';fx.draw(performance.now());});await shot('clear');
   await page.evaluate(()=>{fx.mode='full';fx.reduced=true;fx.draw(performance.now());});await shot('reduced');
   await page.evaluate(()=>{fx.reduced=false;});
  }
  const status={fortify:'shield',disrupt:'stun',swift:'rapidAdvance','zhou-redcliffs':'burn'}[key];
  if(status){
   // Move beyond the cut-in, the field impact and the one-shot feedback.
   // Sample the actual troop layer alone so an unrelated hit can't pass this check.
   await frame(1.3);
   assert.ok(await page.evaluate(({status,ids})=>{
    if(fx.signals.orders.length)return false;
    const canvas=document.createElement('canvas');
    canvas.width=fx.width;canvas.height=fx.height;
    const layer=Object.create(fx);layer.ctx=canvas.getContext('2d');
    const units=fx.signals.units.filter(u=>ids.includes(u.id));
    if(units.length!==ids.length||!units.every(u=>u.statuses.some(s=>s.key===status)))return false;
    function sample(t){
     layer.ctx.clearRect(0,0,canvas.width,canvas.height);
     for(const u of units)fx.signals.drawUnit(layer,{...u,statuses:u.statuses.filter(s=>s.key===status)},fx.point(u.x,u.y),fx.width/14.5,t);
     return canvas.toDataURL();
    }
    const a=sample(3);
    if(a!==sample(3)||a===sample(3.35))return false;
    layer.reduced=true;
    return sample(3)===sample(3.35);
   },{status,ids:command.targets}),key+' persistent status');
   await shot(key+'-sustained-mobile');
   assert.equal(await page.locator('#battle-units .stratagem-affected').count(),0);
   await page.setViewportSize(desktop);await page.waitForFunction(()=>fx.width>850);
   await page.waitForTimeout(180);await shot(key+'-sustained');
   // Record just the troops after all one-shot art has left the screen.
   const frames=[];let info;
   const start=await page.evaluate(()=>fx.clock);
   for(let i=0;i<18;i++){
    await page.evaluate(clock=>{
     fx.clock=clock;stageArt.draw(performance.now());fx.draw(performance.now());
    },start+i*90);
    const buffer=await page.screenshot({clip:{x:375,y:64,width:520,height:580}});
    const raw=await sharp(buffer).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    frames.push(raw.data);info=raw.info;
   }
   await sharp(Buffer.concat(frames),{raw:{width:info.width,height:info.height*frames.length,channels:4,pageHeight:info.height}})
    .gif({loop:0,delay:90,colours:192,effort:3}).toFile(out+'/'+key+'-sustained.gif');
  }
  assert.ok(await page.evaluate(()=>JSON.stringify(actualBattle)===before));
  await page.setViewportSize(desktop);
 }
 // Step to the last save before the real major tactic, then let the game play it.
 const battle=initial('person-246');let prior;
 while(!battle.battle.result){
  prior=structuredClone(battle);stepBattle(battle.battle);
  if(isMajorCast(battle.battle.effects))break;
 }
 assert.ok(isMajorCast(battle.battle.effects));await load(prior);
 await page.locator('[data-action="pause"]').click();
 await page.waitForFunction(()=>{const cast=fx.currentCinematic();return cast&&(fx.clock-cast.start)/cast.duration>.15;});
 await page.locator('[data-action="pause"]').click();
 const frozen=await page.evaluate(()=>({clock:fx.clock,pixels:fx.canvas.toDataURL(),battle:JSON.stringify(actualBattle)}));
 await shot('tactic');await page.waitForTimeout(350);
 assert.ok(await page.evaluate(s=>fx.clock===s.clock&&fx.canvas.toDataURL()===s.pixels&&JSON.stringify(actualBattle)===s.battle,frozen));
 assert.deepEqual(errors,[]);
 await writeFile(out+'/result.json',JSON.stringify({passed:true,commands,naturalCharging:true,pause:true,mobile:true,clear:true,reducedMotion:true,errors},null,2));
 console.log(JSON.stringify({passed:true,out,errors}));
}finally{await browser?.close();server.kill();}
