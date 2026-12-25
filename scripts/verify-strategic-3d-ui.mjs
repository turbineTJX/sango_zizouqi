import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {mkdir,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {ASSET_ROOT,PROJECT_ROOT} from '../asset-workspace.mjs';
import {ATLAS_SEASONS} from '../asset-catalog.mjs';
import {MAP_GPU_PROFILE} from '../map-gpu-assets.mjs';

// Read back the production height pass in an isolated WebGL context. CPU
// distances alone cannot catch erosion closing a tributary or a ridge
// projecting over a mooring. Nothing is read back in the shipped renderer.
async function verifyChannels(page,save){
 const result=await page.evaluate(async save=>{
  const {CountryScene}=await import('/map-3d-country-renderer.mjs');
  const {RIVERS}=await import('/national-geography.mjs');
  const {townBearing}=await import('/map-gpu-city.mjs');
  const {TOWN_ASPECT}=await import('/town-geometry.mjs');
  const {townLayout}=await import('/town-layout.mjs');
  const gl=document.createElement('canvas').getContext('webgl2');
  const roads=Array.from(document.querySelectorAll('[data-road-from]'),el=>{
   const d=el.getAttribute('d');
   return {d,points:d.slice(1).split('L').map(p=>p.trim().split(/[, ]+/).map(Number)),
    from:el.dataset.roadFrom,to:el.dataset.roadTo,name:el.getAttribute('aria-label'),
    mountain:el.classList.contains('road-mountain'),water:el.classList.contains('road-water')};
  });
  // The live label layer has already detached distant sites at this point.
  const state=JSON.parse(save),places=[...state.cities,...state.junctions];
  const byId=new Map(places.map(p=>[p.id,p]));
  const paths=roads.filter(r=>!r.water),gates=places.filter(p=>p.kind==='gate');
  for(const p of gates){
   const adjacent=paths.filter(r=>r.from===p.id||r.to===p.id);
   p.angle=townBearing(p,townLayout(p),adjacent.map(r=>byId.get(r.from===p.id?r.to:r.from)));
  }
  const scene=new CountryScene(gl,null,{places,paths});
  const frame=gl.createFramebuffer(),side=2049,data=new Uint8Array(side*side*4);
  try{
   gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,scene.textures[1],0);
   gl.readPixels(0,0,side,side,gl.RGBA,gl.UNSIGNED_BYTE,data);
   if(gl.getError()!==gl.NO_ERROR)throw Error('Cannot sample strategic elevations');
  }finally{gl.deleteFramebuffer(frame);scene.destroy();}
  const height=(x,y)=>{
   const i=4*(Math.round(y*2)*side+Math.round(x*2));
   return ((data[i]+data[i+1]/255)*64/255)-8;
  };
  let samples=0,moorings=0;
  const check=(x,y,name)=>{
   if(height(x,y)>=0)throw Error('Dry channel at '+[name,x,y]);
   for(let dy=.5;dy<=37&&y+dy<=1024;dy+=.5){
    if(height(x,y+dy)*.76>dy)throw Error('Hidden channel at '+[name,x,y]);
   }
  };
  for(const {name,points} of RIVERS)for(let i=1;i<points.length;i++){
   const [x,y]=points[i-1],[a,b]=points[i],n=Math.ceil(Math.hypot(a-x,b-y)*2);
   for(let j=0;j<=n;j++){check(x+(a-x)*j/n,y+(b-y)*j/n,name);samples++;}
  }
  for(const p of places.filter(p=>p.kind==='port')){
   const {mapScale:t,flip}=townLayout(p);
   for(const [u,v] of [[-218,-38],[-159,79]]){
    check(p.x+t*(flip?-1:1)*u,p.y+t*v,p.name);moorings++;
   }
  }
  let landSamples=0,waterSamples=0,landings=0;
  for(const r of roads){
   const end=r.points.at(-1),start=r.points[0];
   for(let i=1;i<r.points.length;i++){
    const [a,b]=r.points[i-1],[u,v]=r.points[i],n=Math.ceil(Math.hypot(a-u,b-v)*2);
    for(let k=0;k<n;k++){
     const x=a+(u-a)*k/n,y=b+(v-b)*k/n,z=height(x,y);
     // Navigable paths terminate at the landward port anchor. Only the
     // short boarding approaches are permitted to leave the water.
     if(r.water){
      if(z>=0){
       if([start,end].every(([s,t])=>Math.hypot(s-x,t-y)>5))throw Error('Dry waterway at '+[r.name,x,y]);
       landings++;
      }
      waterSamples++;
     }else{
      if(z>1.25)throw Error('Cliff across road at '+[r.name,x,y]);
      landSamples++;
     }
     for(let dy=.5;dy<=37&&y+dy<=1024;dy+=.5){
      if((height(x,y+dy)-Math.max(0,z))*.76>dy)throw Error('Hidden route at '+[r.name,x,y]);
     }
    }
   }
  }
  // Flood the rendered low ground around each gate. The control run must
  // connect every approach, including real bridge decks. Once the wall's
  // footprint is occupied, there must be no other low saddle next to it.
  function checkPasses(){
   const radius=30,n=radius*4+1,c=radius*2;
   for(const gate of gates){
    const {x,y,name}=gate;
    const points=[],open=new Uint8Array(n*n),deck=new Set();
    for(const road of roads){
     if(road.water||road.from!==gate.id&&road.to!==gate.id)continue;
     const line=road.from===gate.id?road.points:[...road.points].reverse();
     let end;
     for(let k=1;k<line.length;k++){
      const [a,b]=line[k-1],[u,v]=line[k],count=Math.ceil(5*Math.hypot(a-u,b-v));
      for(let i=0;i<=count;i++){
       const dx=(a+(u-a)*i/count-x)*2,dy=(b+(v-b)*i/count-y)*2;
       const index=(c+Math.round(dy))*n+c+Math.round(dx);
       if(Math.abs(dx)<=c&&Math.abs(dy)<=c){
        // Half a world unit of bridge deck either side of the route.
        for(const j of [index,index-1,index+1,index-n,index+n])deck.add(j);
       }
       if(end==null&&Math.hypot(dx,dy)>=20)end=index;
      }
     }
     points.push(end);
    }
    if(points.length<2||points.includes(undefined))throw Error('Missing pass approach at '+name);
    // The permanent wing walls span about 230 model units per side.
    // A two-unit contour is already higher than the raised road surface.
    const span=townLayout(gate).mapScale*230;
    for(let v=-c;v<=c;v++)for(let u=-c;u<=c;u++){
     const index=(c+v)*n+c+u,z=height(x+u*.5,y+v*.5);
     const distance=Math.hypot(u,v/TOWN_ASPECT)*.5;
     if(distance>=radius||z>=2||z<0&&!deck.has(index))continue;
     open[index]=distance<=span?2:1;
    }
    function walk(start,block){
     const queue=[start],seen=new Set(queue);
     if(!open[start])throw Error('Blocked approach at '+name);
     for(let i=0;i<queue.length;i++){
      const k=queue[i];
      for(const next of [k-n,k-1,k+1,k+n]){
       if(seen.has(next)||!open[next]||block&&open[next]===2)continue;
       seen.add(next);queue.push(next);
      }
     }
     return points.filter(p=>seen.has(p)).length;
    }
    if(walk(points[0],false)!==points.length)throw Error('Disconnected gate road at '+name);
    for(const p of points)if(walk(p,true)>1)throw Error('Lowland bypass at '+name);
   }
  }
  checkPasses();
  return {samples,moorings,landSamples,waterSamples,landings,gates:gates.length,
   land:paths.length,mountains:paths.filter(p=>p.mountain).length,water:roads.length-paths.length};
 },save);
 assert.ok(result.samples>0&&result.moorings>0);
 assert.deepEqual([result.gates,result.land,result.mountains,result.water],[12,186,24,37]);
 console.log('Rendered channels, routes and passes',result);
}

// A private browser context sees the proposed catalog before publication.
// A test run without an installed kit substitutes tiny synthetic primitives.
export async function checkStrategic3D({catalog,root=ASSET_ROOT,faces}={}){
 const port=faces?(process.env.FACE_SET_TEST_PORT||4638):(process.env.MAP_3D_TEST_PORT||4637);
 const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,SANGO_ASSET_ROOT:root,PORT:String(port),SANGO_ART:'off'},cwd:PROJECT_ROOT,stdio:'pipe',windowsHide:true});
 let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('Map server exited '+code)));});
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(!faces&&/GPU map fallback|INVALID_|Framebuffer is incomplete|3D map unavailable|3D countryside unavailable|Strategic models unavailable|GL_INVALID/.test(m.text()))errors.push(m.text());});
  const save=serializeCampaign(newCampaign(81,'guandu-200'));
  await page.addInitScript(()=>{
   localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  });
  if(!faces){
   await page.route('**/__map_save_seed__',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
   await page.goto('http://127.0.0.1:'+port+'/__map_save_seed__');
   await page.evaluate(async raw=>await(await import('/save-storage.mjs')).writeSavedGame('sango-sovereign-v2',raw),save);
  }
  if(!catalog){
   catalog=JSON.parse(await readFile(resolve(root,'manifest.json'),'utf8'));
   if(!catalog.mapModels){
    const {mockMapModels}=await import('../tests/map-3d-fixture.mjs');
    catalog.mapModels='./assets/mock-3d.json';
    await page.route('**/assets/mock-3d.json',r=>r.fulfill({json:mockMapModels()}));
   }
  }
  const plates=new Set(Object.values(catalog.atlasPaint||{}).map(p=>p.url.slice(1))),requested=[];
  page.on('request',r=>{if(plates.has(new URL(r.url()).pathname))requested.push(new URL(r.url()).pathname);});
  await page.route('**/assets/manifest.json',r=>r.fulfill({json:catalog}));
  // Test the real portrait loader in isolation from map initialization.
  if(faces)await page.route('**/check-portraits.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
  await page.goto('http://127.0.0.1:'+port+(faces?'/check-portraits.html':'/#strategy'));
  const svg=page.locator('.national-world');
  const settle=()=>page.waitForFunction(()=>{
   const s=document.querySelector('.national-world')?.dataset;
   return s?.mapGPUReady==='true'&&s.mapSpritePending==='0'&&!s.mapFlight&&s.mapCameraMoving!=='true';
  });
  if(!faces){await settle();assert.equal(await svg.getAttribute('data-map-dimension'),'3d',errors.join(' '));}
  if(!faces){
   const season=await svg.getAttribute('data-map-season');
   assert.equal(season,'spring');
   assert.equal(await svg.getAttribute('data-map-landscape'),catalog.atlasPaint?'ink':'mesh');
   if(catalog.atlasPaint)assert.deepEqual([...new Set(requested)],[catalog.atlasPaint.spring.url.slice(1)]);
   const stats=await svg.evaluate(s=>JSON.parse(s.dataset.mapGPUStats));
   assert.ok(stats.terrainBytes>0&&stats.terrainBytes<=MAP_GPU_PROFILE.terrainBudget&&stats.errors===0,JSON.stringify(stats));
   assert.ok(stats.roadTriangles>0&&stats.waterTriangles>0&&stats.models>0&&stats.tiles===0,JSON.stringify(stats));
  }
  if(faces){
   const loaded=await page.evaluate(async ids=>{
    const {art}=await import('/art-assets.mjs');
    await art.init();
    const urls=[];
    for(let i=0;i<ids.length;i+=12){
     urls.push(...await Promise.all(ids.slice(i,i+12).map(async id=>{
      const image=new Image(),url=art.portraitURL(id);
      if(!url)throw Error('Missing portrait for '+id);
      image.src=url;
      try{await image.decode();}catch(error){throw Error('Cannot decode '+id+' at '+url+': '+error.message);}
      return url;
     })));
    }
    return urls;
   },faces.files.map(e=>e.id));
   assert.deepEqual(loaded,faces.files.map(e=>e.url));
   assert.deepEqual(errors,[]);console.log('Portrait UI checks passed');return;
  }
  await verifyChannels(page,save);
  for(const id of ['town-44','town-49','baima','town-8','junction:chenliu:xuchang','xuchang','luoyang']){
   if(id==='luoyang')await page.setViewportSize({width:966,height:388});
   await svg.evaluate((s,id)=>s.dispatchEvent(new CustomEvent('map-inspect-city',{detail:{id}})),id);
   await page.waitForTimeout(420);await settle();
   const r=await svg.evaluate(s=>JSON.parse(s.dataset.mapGPUStats));
   assert.equal(await svg.getAttribute('data-map-season'),'spring',id);
   assert.ok(r.terrainBytes<=MAP_GPU_PROFILE.terrainBudget&&r.errors===0,JSON.stringify(r));
   assert.ok(r.reliefTriangles>0&&r.modelLibrary&&r.models>0&&r.modelTriangles>0&&r.meshBytes<=24*1024*1024,JSON.stringify(r));
   console.log(id,r.models,r.modelTriangles,r.meshBytes,r.shadows);
   if(id==='town-44'||id==='town-49'){
    const offset=await svg.evaluate(s=>{
     const worker=s.querySelector('.is-town-focused [data-town-worker]');
     const {e,f}=worker.transform.baseVal.consolidate().matrix;
     return Math.abs(e/f);
    });
    assert.ok(id==='town-44'?offset>3:offset<1,'Gate approaches must follow the local road');
   }
   if(id==='xuchang'){
    const hit=await svg.evaluate(s=>{
     for(const t of s.querySelectorAll('.is-town-focused [data-city-building]:not([data-level="0"]) .city-district-hit')){
      const b=t.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;
      if(document.elementFromPoint(x,y)?.closest('[data-city-building]')===t.closest('[data-city-building]'))return {x,y};
     }
    });
    assert.ok(hit);await page.mouse.click(hit.x,hit.y);await page.locator('.city-building-card').waitFor();await page.locator('[data-city-card-close]').click();
   }
  }
  {
   // Remount on the same root, as after a day advances. Only the in-memory
   // preview date changes. A stale preserved terrain hides this kind of bug.
   await page.setViewportSize({width:1440,height:900});
   const output=process.env.MAP_SEASON_SHOTS;
   if(output)await mkdir(output,{recursive:true});
   for(const [index,season] of [...ATLAS_SEASONS,'spring'].entries()){
    await page.evaluate(async({save,day})=>{
     const {mountCampaignPage,resetCampaignPage}=await import('/strategic-page.mjs');
     const {detachStrategicMap}=await import('/art-strategic-map.mjs');
     const root=document.querySelector('#app'),s=JSON.parse(save),ui={city:'xuchang',paused:true};
     detachStrategicMap(root);resetCampaignPage(ui);s.campaign.day=day;
     mountCampaignPage(root,s,ui,false);
     (await import('/art-assets.mjs')).art.decorate(root);
    },{save,day:1+90*index});
    await settle();
    assert.equal(await svg.getAttribute('data-map-season'),season);
    assert.equal(await svg.getAttribute('data-map-painting'),catalog.atlasPaint?season:'');
    const stats=await svg.evaluate(s=>JSON.parse(s.dataset.mapGPUStats));
    assert.ok(stats.terrainBytes<=MAP_GPU_PROFILE.terrainBudget&&stats.errors===0&&stats.deferred===0,JSON.stringify(stats));
    if(output&&index<4)await page.screenshot({path:resolve(output,season+'.png'),animations:'disabled'});
   }
   assert.deepEqual(new Set(requested),plates,'the painted landscape follows the campaign calendar');
  }
  if(catalog.atlasPaint){
   // A rejected image cannot erase the geography, models or roads.
   const url='**/'+catalog.atlasPaint.spring.url.slice(2);
   await page.route(url,r=>r.fulfill({contentType:'image/webp',body:'bad checksum'}));
   await page.reload();await settle();
   const bare=await svg.evaluate(s=>JSON.parse(s.dataset.mapGPUStats));
   assert.equal(await svg.getAttribute('data-map-landscape'),'mesh');
   assert.ok(bare.errors===1&&bare.models>0&&bare.roadTriangles>0&&bare.tiles===0,JSON.stringify(bare));
   await page.unroute(url);
   // A missing model library still exercises the original painted fallback.
   const fallback={...catalog};delete fallback.mapModels;
   await page.route('**/assets/manifest.json',r=>r.fulfill({json:fallback}));
   await page.reload();await settle();
   assert.equal(await svg.getAttribute('data-map-dimension'),'relief');
   assert.equal(await svg.getAttribute('data-map-painting'),'spring');
   // A corrupt optional image must leave the normal GPU tiles usable.
   await page.route('**/'+catalog.atlasPaint.spring.url.slice(2),r=>r.fulfill({contentType:'image/webp',body:'bad checksum'}));
   await page.reload();await settle();
   const stats=await svg.evaluate(s=>JSON.parse(s.dataset.mapGPUStats));
   assert.equal(await svg.getAttribute('data-map-painting'),'');
   assert.ok(stats.errors===1&&stats.reliefTriangles>0&&!stats.modelLibrary,JSON.stringify(stats));
  }
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),save);
  console.log('3D map UI checks passed');
 }finally{await browser?.close();server.kill();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await checkStrategic3D();
