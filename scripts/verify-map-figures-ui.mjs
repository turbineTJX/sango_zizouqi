import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {newCampaign,launchExpedition,beginExecution,serializeCampaign} from '../tests/helpers/auto-domestic-campaign.mjs';
import {dispatchScout,scoutCandidates} from '../scouting.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {resumePlayerTime,pausePlayerTime} from './time-control-ui-helpers.mjs';

const s=newCampaign(203,'guandu-200'),city=s.cities.find(c=>c.id==='xuchang');
for(let i=0;i<2;i++){
 const leader=city.units[0].id;
 assert.equal(launchExpedition(s,{kind:'expedition',cityId:city.id,officerIds:[leader],leader,advisor:leader,target:'chenliu',policy:'auto'}),null);
}
assert.equal(dispatchScout(s,city.id,scoutCandidates(s,city.id)[0].unit.id,'luoyang'),null);
assert.equal(beginExecution(s),null);
const out='outputs/map-figures',port=4397;
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),SANGO_ART:'off'},windowsHide:true,stdio:'pipe'});
let browser,page;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 page=await browser.newPage({viewport:{width:1600,height:1000},serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page,(save,seed)=>{
  seed('sango-sovereign-v2',save);
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
 },serializeCampaign(s));
 await page.goto('http://127.0.0.1:'+port+'/#strategy');
 await page.waitForFunction(()=>document.querySelectorAll('[data-map-figure].figure-ready').length===3);
 if(await page.locator('.modal .close-button').isVisible())await page.locator('.modal .close-button').click();
 const saved=()=>page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 const before=await saved();
 const inspect=()=>page.locator('[data-map-figure]').evaluateAll(figures=>figures.map(figure=>{
  const frames=figure.querySelector('.map-figure-frames'),style=getComputedStyle(frames),cloth=getComputedStyle(frames,'::after');
  const {x,y,width,height}=figure.getBoundingClientRect(),anchor=figure.closest('[data-map-army-anchor]');
  const target=document.elementFromPoint(x+width/2,y+height/2);
  return {kind:figure.dataset.mapFigure,x,y,width,height,hit:target?.closest('[data-map-army-anchor]')===anchor,target:target?.getAttribute('class'),
   stride:style.animationName,base:style.backgroundPositionX,mask:cloth.maskPosition.split(' ')[0],dyed:cloth.maskImage!=='none'&&style.backgroundImage!=='none'};
 }));
 await page.locator('[data-map-view="selected"]').click();
 await page.waitForFunction(()=>document.querySelector('.national-world').dataset.mapCameraMoving!=='true');
 await page.screenshot({path:out+'/companies.png'});
 const rest=await inspect();
 console.log({rest});
 assert.deepEqual(rest.map(x=>x.kind).sort(),['army','army','scout']);
 assert.ok(rest.every(x=>x.hit&&x.dyed&&x.stride==='none'&&x.base==='100%'&&x.mask==='100%'));
 for(const [i,a] of rest.entries())for(const b of rest.slice(i+1))assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y);
 assert.equal(await saved(),before);
 const map=page.locator('.national-world');
 await map.focus();
 await page.mouse.move(rest[0].x+rest[0].width/2,rest[0].y+rest[0].height/2);
 await page.mouse.wheel(0,-1180);
 await page.waitForFunction(()=>document.querySelector('.national-world.map-close')?.dataset.mapCameraMoving==='false');
 await page.screenshot({path:out+'/close.png'});
 const close=await inspect();
 assert.ok(close.every((m,i)=>m.width>rest[i].width&&m.hit));
 await map.press('Home');
 await page.waitForFunction(()=>document.querySelector('.national-world.map-layer-metropolis')?.dataset.mapCameraMoving==='false');
 // Exercise the same miniature and cloth mask on every travel type, including
 // a mirrored standard, without adding fictitious parties to the campaign.
 await page.evaluate(async()=>{
  const {mapCompany,prepareMapFigures}=await import('/strategic-map-figures.mjs');
  const board=document.createElement('div');
  board.id='figure-proof';
  board.style.cssText='position:fixed;inset:0 auto auto 0;z-index:99999;width:1180px;height:596px;background:radial-gradient(ellipse at 40% 30%,#fff2cc,#d4c49e);color:#312b21';
  const types=[['army','军团','#286172',1],['scout','斥候','#286172',1],['army','军团','#ae3429',-1],['ship','战船','#ae3429',1],['boat','轻舟','#286172',1],['transport','运输','#286172',1],['envoy','使臣','#ae3429',1]];
  for(const [i,[kind,name,color,facing]]of types.entries()){
   const cell=document.createElement('div'),top=i<3,width=1180/(top?3:4);
   cell.style.cssText='position:absolute;top:'+(top?0:312)+'px;left:'+width*(top?i:i-3)+'px;width:'+width+'px;text-align:center;font:600 22px var(--serif);letter-spacing:5px';
   const height=top?256:212,scale=kind==='army'?5:top?6.4:kind==='ship'?4.6:5.6;
   cell.innerHTML='<svg class="strategy-world" style="position:static;display:block;background:none;width:100%;height:'+height+'px" viewBox="0 0 '+width+' '+height+'"><g class="army-map-marker" style="--army-color:'+color+'" transform="translate('+width/2+' '+(height-36)+') scale('+scale+')">'+mapCompany(kind,facing,kind==='scout')+'</g></svg>'+name;
   board.append(cell);
  }
  document.body.append(board);prepareMapFigures(board);
 });
 await page.waitForFunction(()=>document.querySelectorAll('#figure-proof .figure-ready').length===7);
 await page.locator('#figure-proof').screenshot({path:out+'/figures.png'});
 await page.locator('#figure-proof').evaluate(el=>el.remove());
 assert.equal(await saved(),before);
 await resumePlayerTime(page);
 await page.waitForFunction(()=>document.querySelectorAll('.is-playing-march .figure-ready').length===3);
 await page.waitForFunction(()=>[...document.querySelectorAll('.is-playing-march .map-figure-frames')].every(el=>parseFloat(getComputedStyle(el).backgroundPositionX)>0&&parseFloat(getComputedStyle(el).backgroundPositionX)<100));
 const moving=await inspect();
 console.log({moving});
 assert.ok(moving.every(x=>x.stride==='map-stride'&&x.base===x.mask));
 await page.screenshot({path:out+'/march.png'});
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.ok((await inspect()).every(x=>x.stride==='none'&&x.base==='100%'));
 await pausePlayerTime(page);
 await page.waitForFunction(()=>!document.querySelector('.is-playing-march'));
 await page.emulateMedia({reducedMotion:'no-preference'});
 assert.ok((await inspect()).every(x=>x.hit&&x.stride==='none'&&x.base==='100%'));
 await page.screenshot({path:out+'/paused.png'});
 const scout=page.locator('[data-scout-task] .army-company-hit').first();
 await scout.click();
 await page.locator('.modal').last().getByText('侦察终点',{exact:false}).first().waitFor();
 await page.locator('.modal .close-button').last().click();
 await page.route('**/assets/map/figures/*.webp',route=>route.abort());
 await page.reload();
 await page.waitForFunction(()=>document.querySelector('.national-world')?.dataset.cameraRendererReady==='true');
 await page.locator('.scout-company .figure-placeholder').first().waitFor();
 assert.equal(await page.locator('.figure-ready').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS: army/scout contact, hit areas, shared atlas, stride, stop, reduced motion, missing assets');
}catch(e){await page?.screenshot({path:out+'/failure.png'});throw e;}finally{await browser?.close();server.kill();}
