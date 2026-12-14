// Capture the live renderers. Verify the painted labels, not the invisible
// hit geometry retained for input on the world camera.
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {createScenario} from '../scenarios.mjs';
import {lockDeployment,planBattleCouncilsAI,stepBattle} from '../engine.mjs';
import {importSaveFixture} from './save-fixture-ui-helpers.mjs';

const out='outputs/scene-art',port=4491,url='http://127.0.0.1:'+port;
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},stdio:'pipe',windowsHide:true});
const errors=[],report={};
let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',no);});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const desktop={width:1440,height:900};
 const page=await browser.newPage({viewport:desktop,serviceWorkers:'block',reducedMotion:'no-preference'});
 page.on('pageerror',e=>errors.push(e.message));
 const save=serializeCampaign(newCampaign(81,'guandu-200'));
 await page.addInitScript(data=>{
  localStorage.setItem('sango-sovereign-v2',data);
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
 },save);
 const shot=async name=>{
  await page.mouse.move(2,2);
  await page.screenshot({path:out+'/'+name+'.png',style:'#toast{visibility:hidden}'});
 };
 const settle=async()=>{
  await page.waitForFunction(()=>{
   const map=document.querySelector('.national-world');
   if(map?.dataset.mapGPUDisabled==='true')throw Error(map.dataset.mapGPUError||'Unexpected GPU fallback');
   return map?.dataset.mapGPUReady==='true'&&map.dataset.mapSpritePending==='0'&&map.dataset.mapCameraMoving!=='true';
  });
  await page.evaluate(()=>document.fonts.ready);
 };
 await page.goto(url+'/#strategy');
 const svg=page.locator('.national-world');
 await settle();await shot('region');
 const fly=()=>svg.evaluate(s=>s.dataset.mapFlight==='true');
 // Inspect the initial frame synchronously, even on a slow compositor.
 assert.equal(await page.locator('[data-map-view="national"]').evaluate(b=>{
  b.click();return document.querySelector('.national-world').dataset.mapFlight;
 }),'true');
 await settle();assert.equal(await fly(),false);
 report.names=await svg.locator('[data-map-screen-labels] .overview-place-name:visible').allTextContents();
 assert.ok(report.names.includes('许昌')&&report.names.length>=15,report.names.join(' '));
 await shot('national');
 const inspect=async(id='xuchang')=>{
  await svg.evaluate((s,id)=>s.dispatchEvent(new CustomEvent('map-inspect-city',{detail:{id}})),id);
  await settle();
 };
 // A manual wheel gesture cancels the flight at the visible position.
 await svg.evaluate(s=>{
  s.dispatchEvent(new CustomEvent('map-inspect-city',{detail:{id:'xuchang'}}));
  s.dispatchEvent(new WheelEvent('wheel',{deltaY:-80,clientX:690,clientY:410,cancelable:true}));
 });
 assert.equal(await fly(),false);await settle();
 await inspect();
 const scene=svg.locator('.is-town-focused .city-scene'),life=scene.locator('.town-life');
 await life.waitFor();
 const walking=life.locator('.street-walk').first(),pose=()=>walking.evaluate(n=>getComputedStyle(n).transform);
 const first=await pose();await page.waitForTimeout(290);assert.notEqual(first,await pose());
 await shot('city');
 report.citizens=await life.locator('.street-walk').count();
 report.fit=await scene.evaluate(el=>el.getScreenCTM().a*520/innerWidth);
 assert.ok(report.fit>.5&&report.fit<.8);
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await svg.evaluate(s=>{
  document.querySelector('[data-map-view="national"]').click();
  s.dispatchEvent(new CustomEvent('map-inspect-city',{detail:{id:'xuchang'}}));
  return s.dataset.mapFlight;
 }),undefined);
 await settle();
 assert.equal(await life.evaluate(n=>n.getAnimations({subtree:true}).length),0);
 const clickMarket=async()=>{
  await scene.locator('[data-city-building="commerce"] .city-district-hit').click();
  await page.locator('.city-building-card').waitFor();
  await page.locator('[data-city-card-close]').click();
 };
 await clickMarket();
 await page.setViewportSize({width:844,height:390});await page.waitForTimeout(150);await inspect();
 await shot('city-landscape');await clickMarket();
 const banner=await svg.locator('.town-caption .map-city-banner:visible').first().boundingBox();
 assert.ok(banner&&banner.y+banner.height<390&&banner.x+banner.width<844);
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(150);await inspect();
 await shot('city-portrait');await clickMarket();
 report.probes=[];
 for(const city of ['chenliu','luoyang','xuchang','chenliu','xuchang']){
  await inspect(city);
  const stats=await svg.evaluate(s=>JSON.parse(s.dataset.mapGPUStats));
  assert.equal(stats.errors,0);assert.equal(stats.backend,'webgl');
  assert.ok(stats.artBytes<=64*1024**2&&stats.terrainBytes<=64*1024**2);
  report.probes.push({city,art:stats.artBytes,terrain:stats.terrainBytes});
 }
 assert.equal(await page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),save);
 await page.setViewportSize(desktop);await page.emulateMedia({reducedMotion:'no-preference'});

 const team=a=>a.map(([id,type])=>({id,type,level:10,troops:4000,retreatAt:null}));
 const state=createScenario('custom-battle',20261108,null,null,{seed:20261108,terrain:'land',
  ownTeam:team([['cao','spear'],['dun','spear'],['liao','cavalry'],['chu','halberd'],['yu','crossbow'],['jia','archer']]),
  enemyTeam:team([['shao','spear'],['yan','cavalry'],['wen','halberd'],['he','longbow'],['ju','archer'],['tian','spear']])});
 planBattleCouncilsAI(state.battle,[0,1]);lockDeployment(state.battle);
 while(state.battle.tick<55&&!state.battle.result)stepBattle(state.battle,{aiSides:[]});
 await page.evaluate(async()=>{
  const {BattleArt}=await import('./art-battle.mjs'),update=BattleArt.prototype.update;
  BattleArt.prototype.update=function(...args){window.visualArt=this;return update.apply(this,args);};
 });
 await importSaveFixture(page,state);
 await page.locator('[data-skip-onboarding]').click({timeout:1500}).catch(()=>{});
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>window.visualArt?.models?.objects.size>0);
 await page.evaluate(async()=>{await visualArt.whenReady();await document.fonts.ready;});
 await page.waitForFunction(()=>[...visualArt.models.objects.values()].some(o=>o.flagSeams?.length===5));
 // Wait for the paused model transforms and viewport to be painted together.
 await page.waitForFunction(()=>visualArt.paused&&!visualArt.frame);
 const shadow=page.locator('#battle-board .field-shadows');
 const sample=()=>shadow.evaluate(el=>{
  const ctx=el.getContext('2d'),data=ctx.getImageData(0,0,el.width,el.height).data;
  let pixels=0,hash=0;
  for(let i=3;i<data.length;i+=4)if(data[i]){pixels++;hash=Math.imul(hash^i^data[i],16777619);}
  const joints=[...visualArt.models.objects.values()].flatMap(o=>(o.troopRig||[]).flatMap(r=>[
   ...r.member.matrixWorld.elements,...r.body.matrixWorld.elements,...r.head.matrixWorld.elements,
   ...r.arms[0].matrixWorld.elements,...r.ankles[0].matrixWorld.elements,
  ]));
  const previous=window.shadowBaseline;
  let maxDelta=0,changed=0;
  if(previous)for(let i=3;i<data.length;i+=4){
   const delta=Math.abs(previous[i]-data[i]);maxDelta=Math.max(maxDelta,delta);if(delta)changed++;
  }
  window.shadowBaseline=data;
  return {pixels,hash,joints,clock:visualArt.fx.clock,maxDelta,changed};
 });
 await shot('battle');
 const firstShadow=await sample();assert.ok(firstShadow.pixels>500&&firstShadow.joints.length>0);
 await page.evaluate(()=>visualArt.invalidate());await page.waitForFunction(()=>!visualArt.frame);
 const secondShadow=await sample();
 report.shadow={pixels:firstShadow.pixels,hash:firstShadow.hash,delta:secondShadow.maxDelta,changed:secondShadow.changed};
 console.log('Paused shadow readback',report.shadow);
 assert.equal(firstShadow.clock,secondShadow.clock);
 assert.deepEqual(firstShadow.joints,secondShadow.joints);
 assert.equal(firstShadow.hash,secondShadow.hash);
 await page.locator('[data-action="pause"]').click();
 await page.waitForTimeout(700);
 const running=await sample();assert.notEqual(running.hash,secondShadow.hash);assert.notDeepEqual(running.joints,secondShadow.joints);
 await shot('combat');
 await page.locator('[data-action="pause"]').click();
 assert.deepEqual(errors,[]);
 await writeFile(out+'/checks.json',JSON.stringify(report,null,2)+'\n');
 console.log('Verified map legends, city framing and input, motion preferences, save integrity and articulated shadows',report);
}finally{await browser?.close();server.kill();}

