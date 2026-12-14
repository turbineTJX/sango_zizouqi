import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';

const port=process.env.TEST_PORT||4498,out='outputs/map-approaches/'+(process.argv[2]||'current');
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),SANGO_ART:'off'},stdio:'pipe',windowsHide:true});
let browser;
server.stderr.pipe(process.stderr);
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('Server exited: '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block',reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(/GPU map fallback|INVALID_/.test(m.text()))console.log(m.text());});
 await page.addInitScript(raw=>{
  localStorage.setItem('sango-sovereign-v2',raw);
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
 },serializeCampaign(newCampaign(81,'guandu-200')));
 await page.goto('http://127.0.0.1:'+port+'/#strategy');
 const svg=page.locator('.national-world');
 const settle=()=>page.waitForFunction(()=>{const s=document.querySelector('.national-world')?.dataset;return s?.mapGPUReady==='true'&&!s.mapFlight&&s.mapCameraMoving!=='true'&&s.mapSpritePending==='0';});
 await settle();
 const save=()=>page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 const before=await save();
 for(const id of ['town-62','town-44','town-49','baima','town-46','town-65','town-60','xuchang']){
  await svg.evaluate((s,id)=>s.dispatchEvent(new CustomEvent('map-inspect-city',{detail:{id}})),id);
  await page.waitForTimeout(300);
  await settle();
  const life=svg.locator('.is-town-focused .town-life');
  await life.waitFor({state:'attached'});
  const count=await life.locator('[data-town-worker]').count();
  console.log(id,await svg.getAttribute('data-camera-view-box'),count);
  if(id!=='xuchang')assert.ok(count>0);
  const clip={x:160,y:130,width:1120,height:745};
  await page.screenshot({path:out+'/'+id+'.png',clip});
  if(id==='town-62'){
   const pose=()=>life.locator('.town-walker,.town-leg,.town-loader .town-torso').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).transform));
   assert.equal(await life.locator('[data-town-worker] circle').count(),0);
   const resting=await pose();
   await page.waitForTimeout(180);
   assert.deepEqual(await pose(),resting);
   await page.emulateMedia({reducedMotion:'no-preference'});
   const moving=await pose();
   await page.waitForTimeout(320);
   const next=await pose();
   assert.ok(next.filter((transform,i)=>transform!==moving[i]).length>count);
   await page.screenshot({path:out+'/workers.png',clip});
   await page.emulateMedia({reducedMotion:'reduce'});
  }
  if(['town-62','town-44','town-49','town-46','town-65'].includes(id)){
   await svg.evaluate(s=>{const b=s.getBoundingClientRect();s.dispatchEvent(new WheelEvent('wheel',{deltaY:600,clientX:b.x+b.width/2,clientY:b.y+b.height/2,bubbles:true,cancelable:true}));});
   await page.waitForTimeout(500);
   await settle();
   await page.screenshot({path:out+'/'+id+'-wide.png',clip});
  }
 }
 // Check that losing the GPU keeps the same port, live people and art bounds.
 await svg.evaluate(s=>s.dispatchEvent(new CustomEvent('map-inspect-city',{detail:{id:'town-62'}})));
 await settle();
 await page.locator('.map-gpu-canvas').evaluate(canvas=>(canvas.getContext('webgl2')||canvas.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext());
 await page.waitForFunction(()=>document.querySelector('.national-world')?.dataset.mapGPUDisabled==='true');
 const fallback=svg.locator('.is-town-focused .city-scene');
 await fallback.locator('[data-town-worker="pole"]').waitFor({state:'attached'});
 await fallback.locator('[data-map-sprite]').waitFor({state:'attached'});
 await page.screenshot({path:out+'/fallback.png',clip:{x:160,y:130,width:1120,height:745}});
 assert.deepEqual(errors,[]);
 assert.equal(await save(),before);
}finally{await browser?.close();server.kill();}
