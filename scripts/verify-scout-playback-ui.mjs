import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {scoutCandidates,dispatchScout} from '../scouting.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {mapResourcesReady} from './map-camera-ui-helpers.mjs';

// Measure real player-clock transitions separately from opening the map.
const initial=newCampaign(203,'guandu-200');
const officer=scoutCandidates(initial,'xuchang')[0].unit.id;
assert.equal(dispatchScout(initial,'xuchang',officer,'luoyang'),null);
assert.equal(beginExecution(initial),null);
const raw=serializeCampaign(initial),port='4376';
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'off'},windowsHide:true,stdio:'pipe'});
let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page,(raw,seed)=>{
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  seed('sango-sovereign-v2',raw);
 },raw);
 await page.goto(`http://127.0.0.1:${port}/#strategy`);
 await page.waitForFunction(mapResourcesReady);
 if(await page.locator('.modal .close-button').count())await page.locator('.modal .close-button').first().click();
 await page.locator('.turn-seal').click();
 const readSave=()=>page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 // Dismissing the opening reports also records the player's acknowledgement.
 const started=await readSave();
 const result=await page.evaluate(async()=>{
  const marker=document.querySelector('[data-scout-task]'),layer=document.querySelector('[data-map-screen-labels]');
  const mask=document.querySelector('#world-fog-mask'),start=performance.now(),days=[];
  let prior=start,day=Number(marker.dataset.mapDay),rest=0;
  while(days.length<4&&performance.now()-start<20000){
   await new Promise(requestAnimationFrame);
   const now=performance.now(),next=Number(marker.dataset.mapDay);
   const motion=marker.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform));
   if(next!==day){
    days.push({day:next,frameMs:Math.round(now-prior),duration:motion?.effect.getTiming().duration,
     x:marker.dataset.x,y:marker.dataset.y,restMs:rest?Math.round(now-rest):0});
    day=next;rest=0;
   }else if(days.length&&!motion&&!rest)rest=now;
   prior=now;
  }
  return {days,retained:!!layer&&layer.isConnected&&marker.isConnected&&mask.isConnected};
 });
 console.log(JSON.stringify(result));
 assert.equal(result.retained,true,'normal scout steps keep the live map and labels');
 assert.deepEqual(result.days.map(d=>d.day),[2,3,4,5]);
 assert.ok(result.days.every(d=>d.duration>=3000),'march spans the running day');
 const saved=await readSave();
 await page.locator('.turn-seal').click();
 const actual=validateCampaign(JSON.parse(saved)),direct=validateCampaign(JSON.parse(started));
 assert.equal(actual.campaign.day,result.days.at(-1).day);
 while(direct.campaign.day<actual.campaign.day)advanceCampaignDay(direct);
 assert.ok(saved===serializeCampaign(direct),'the autosave matches direct execution');
 const projected=await page.evaluate(async()=>{
  const {readSavedGame}=await import('/save-storage.mjs'),{fogMarkup,intelligenceWorld,withIntelligenceQueries}=await import('/strategic-vision.mjs');
  const {armyMapMarkers}=await import('/strategic-army-markers.mjs');
  const s=JSON.parse(await readSavedGame('sango-sovereign-v2'));
  return withIntelligenceQueries(s,()=>{
   const world=intelligenceWorld(s),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.innerHTML=fogMarkup(world)+armyMapMarkers(world,{});
   const marker=svg.querySelector('[data-scout-task]'),live=document.querySelector('[data-scout-task]');
   const city=document.querySelector('.node-city[data-city="xuchang"] [data-city-model]');
   return [svg.querySelector('mask').innerHTML===document.querySelector('#world-fog-mask').innerHTML,
    live.dataset.x===marker.dataset.x&&live.dataset.y===marker.dataset.y,
    JSON.parse(city.textContent).grain===Math.floor(world.cities.find(c=>c.id==='xuchang').grain)];
  });
 });
 assert.deepEqual(projected,[true,true,true],'fog, scout position and city grain match the saved day');
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();}
