import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay,isPlanning,CAMPAIGN,launchExpedition} from '../strategic-campaign.mjs';
import {dispatchScout,scoutCandidates} from '../scouting.mjs';
import {banditIntelligence} from '../bandit-state.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright'),s=newCampaign(521200,'guandu-200'),city=s.cities.find(c=>c.id==='xuchang'),camp=s.campaign.bandits.camps.find(c=>c.nodeId==='junction:chenliu:xuchang'),officer=scoutCandidates(s,city.id)[0];
assert.equal(dispatchScout(s,city.id,officer.unit.id,camp.nodeId),null);
assert.equal(banditIntelligence(s,camp.id),null,'issuing an order must not reveal the camp');
const plannedTurns=Math.ceil(s.campaign.scouting.tasks[0].plannedDays/CAMPAIGN.daysPerTurn);
for(let turn=0;turn<plannedTurns;turn++){
 assert.equal(beginExecution(s),null);
 for(let day=0;day<CAMPAIGN.daysPerTurn&&!isPlanning(s);day++)assert.ok(advanceCampaignDay(s).dayEnded);
}
assert.ok(isPlanning(s)&&banditIntelligence(s,camp.id),'the scout reached the camp before the next expedition');
validateCampaign(JSON.parse(serializeCampaign(s)));
const out='outputs/bandits-ui',port='4248';mkdirSync(out,{recursive:true});const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'off'},windowsHide:true,stdio:'pipe'});let browser,page;const errors=[];
const desktop={width:1424,height:921};
async function loadMap(state,viewport){
 await page?.close();
 page=await browser.newPage({viewport,serviceWorkers:'block'});page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page,(save,seedSave)=>{
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  seedSave('sango-sovereign-v2',save);
 },serializeCampaign(state));
 await page.goto(`http://127.0.0.1:${port}/#strategy`);
 await page.locator('.national-world').waitFor();
 if(await page.locator('.modal-backdrop').count())await page.locator('.modal-header [data-action="close"]').click();
 await settled();
}
async function settled(){
 await page.waitForFunction(()=>{
  const map=document.querySelector('.national-world');
  return map&&!map.matches('[data-map-camera-moving="true"],.map-camera-moving,[data-map-flight]')&&
   (map.dataset.mapGPUReady==='true'||map.querySelector('.ancient-atlas-terrain')?.dataset.isolated==='true');
 });
 await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
}
// Check what is painted, including the separate GPU label layer, against
// both the other visible labels and the actual pointer targets beneath it.
async function inspectLabels(command){
 const boxes=await page.locator('.national-world').evaluate((svg,command)=>{
  const layer=svg.querySelector('[data-map-screen-labels]')||svg;
  const find=(selector,name)=>[...layer.querySelectorAll(selector)].find(el=>el.textContent===name&&getComputedStyle(el).visibility==='visible');
  const city=find('.national-place-name','陈留'),camp=name=>find('text',name)?.parentElement;
  const fields=command?{origin:city,target:find('.national-place-name','尉氏'),handle:svg.querySelector('[data-route-handle="0.5"]')}:
   {city,gold:city?.parentElement.querySelector('.map-city-gold'),grain:city?.parentElement.querySelector('.map-city-grain'),...(svg.querySelector('[data-bandit-node="junction:atlas-qiao:xuchang"]')?{neighbour:camp('鄢陵贼寨')}:{})};
  return Object.fromEntries(Object.entries({...fields,camp:camp('尉氏贼寨')}).map(([id,el])=>{
   if(!el||!el.checkVisibility({visibilityProperty:true}))throw Error('Missing '+id);
   const {left,top,right,bottom,width,height}=el.getBoundingClientRect(),x=left+width/2,y=top+height/2;
   const hit=document.elementFromPoint(x,y)?.closest('[data-command-city],[data-route-handle]');
   return [id,{left,top,right,bottom,x,y,hit:hit?.dataset.commandCity||hit?.dataset.routeHandle}];
  }));
 },command);
 for(const [name,a] of Object.entries(boxes))for(const [other,b] of Object.entries(boxes)){
  if(name===other||!command&&!['camp','neighbour'].includes(name))continue;
  assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,`${name} overlaps ${other}: ${JSON.stringify(boxes)}`);
 }
 if(command){
  assert.equal(boxes.origin.hit,'chenliu');assert.equal(boxes.target.hit,camp.nodeId);
  assert.equal(await page.locator('[data-map-target="eligible"]').count(),0);assert.equal(boxes.handle.hit,'0.5');
 }
 return boxes;
}
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});browser=await chromium.launch({channel:'msedge',headless:true});
 await loadMap(s,{width:1440,height:1000});
 const marker=page.locator(`[data-action="bandit-open"][data-camp="${camp.id}"]`);
 await marker.waitFor();
 const saved=()=>page.evaluate(async()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 const original=await saved();
 assert.ok(original,'the scout discovery is persisted');

 // Measure the visible caption, the world hit geometry and the line tip on
 // the moving frame, before the settled camera can run collision layout.
 const motion=await marker.evaluate(async (node,name)=>{
  const svg=node.ownerSVGElement,hit=node.querySelector('[data-map-glyph]'),line=node.querySelector('[data-bandit-location]');
  const sample=()=>{
   const layer=svg.querySelector('[data-map-screen-labels]');
   const badge=layer?[...layer.querySelectorAll('text')].find(t=>t.textContent===name)?.parentElement:hit;
   if(!badge)throw Error('Discovered camp missing from the visible label layer');
   const point=(el,x=0,y=0)=>new DOMPoint(x,y).matrixTransform(el.getScreenCTM());
   const base=point(node),p=point(badge),h=point(hit),tip=point(line,line.x2.baseVal.value,line.y2.baseVal.value);
   return {x:p.x,y:p.y,dx:p.x-base.x,dy:p.y-base.y,hitError:Math.hypot(p.x-h.x,p.y-h.y),lineError:Math.hypot(p.x-tip.x,p.y-tip.y),
    moving:svg.dataset.mapCameraMoving==='true'||svg.classList.contains('map-camera-moving'),clickable:node.contains(document.elementFromPoint(p.x,p.y))};
  };
  const before=sample(),bounds=svg.getBoundingClientRect();
  svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,clientX:bounds.x+bounds.width*.4,clientY:bounds.y+bounds.height*.6,bubbles:true,cancelable:true}));
  await new Promise(resolve=>requestAnimationFrame(resolve));
  return {before,during:sample()};
 },camp.name);
 const {before,during}=motion;
 assert.ok(!before.moving&&during.moving,'sample the first movement frame after a settled map');
 assert.ok(Math.hypot(before.dx,before.dy)>1,'the badge starts offset from its road node');
 assert.ok(Math.hypot(during.x-before.x,during.y-before.y)>1,'zoom actually moved the camp on screen');
 assert.ok(Math.hypot(during.dx-before.dx,during.dy-before.dy)<.5,'zoom preserves the badge offset in screen pixels');
 for(const frame of [before,during]){
  assert.ok(frame.hitError<.5&&frame.lineError<.5,'line and click target follow the visible camp');
  assert.ok(frame.clickable,'the badge is hit-testable at its displayed position');
 }
 await page.mouse.click(during.x,during.y);
 await page.getByRole('heading',{name:camp.name,exact:true}).waitFor();
 await page.locator('.modal-body details').first().locator('summary').click();
 assert.ok((await page.locator('.modal-body').innerText()).includes(camp.units[0].name));
 const stock=page.locator('.modal-body p').filter({hasText:'寨库'}).first();
 assert.deepEqual(await stock.locator('.metric-key').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label'))),['金','粮']);
 assert.deepEqual((await stock.innerText()).match(/\d+/g),[String(camp.gold),String(camp.grain)]);
 await page.screenshot({path:out+'/camp.png',fullPage:true,animations:'disabled'});
 await page.locator(`[data-bandit-target="${camp.nodeId}"][data-town="${city.id}"]`).click();
 await page.locator('.command-flow').waitFor();
 assert.equal(await page.locator('[data-action="campaign-command-next"]').count(),1);
 assert.ok(await saved()===original,'opening the expedition leaves the saved campaign intact');
 await page.locator('[data-action="campaign-command-cancel"]').click();
 assert.ok(await saved()===original,'cancelling the expedition leaves the saved campaign intact');
 await page.setViewportSize({width:390,height:844});
 await marker.locator('path').first().click();
 await page.getByRole('heading',{name:camp.name,exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2));
 await page.screenshot({path:out+'/mobile.png',fullPage:true,animations:'disabled'});
 const world=newCampaign(521200,'coalition-190','cao');
 const advance=()=>{
  assert.equal(beginExecution(world),null);
  for(let i=0;i<CAMPAIGN.daysPerTurn;i++)assert.ok(advanceCampaignDay(world).dayEnded);
  assert.ok(isPlanning(world));
 };
 assert.equal(dispatchScout(world,'chenliu','person-610',camp.nodeId),null);
 advance();await loadMap(world,desktop);
 const beforeOrder=await saved(),action=id=>page.locator(`[data-action="${id}"]`);
 await page.locator(`[data-bandit-node="${camp.nodeId}"] path`).first().click();
 await page.locator('[data-bandit-target][data-town="chenliu"]').click();
 await page.locator('[data-command-army-unit="yuanxia"]').check();
 await action('campaign-command-next').click();await action('campaign-command-next').click();
 const points=()=>page.locator('.route-draft-line').evaluate(el=>Array.from(el.points,p=>[p.x,p.y]));
 const path=await points();
 for(const viewport of [desktop,{width:844,height:390}]){
  await page.setViewportSize(viewport);await settled();
  await page.screenshot({path:out+'/expedition-'+viewport.width+'.png',animations:'disabled'});
  const {target}=await inspectLabels(true);
  await page.mouse.click(target.x,target.y);
  assert.equal(await page.locator('[data-map-target="selected"]').getAttribute('data-command-city'),camp.nodeId);
  assert.deepEqual(await points(),path);
  assert.equal(await action('bandit-open').count(),0);
 }
 await action('campaign-command-cancel').click();await settled();
 await page.locator(`[data-bandit-node="${camp.nodeId}"]`).waitFor();
 assert.ok(await saved()===beforeOrder);
 assert.equal(launchExpedition(world,{cityId:'chenliu',officerIds:['yuanxia'],leader:'yuanxia',advisor:'yuanxia',target:camp.nodeId,banditTarget:world.campaign.bandits.camps.find(c=>c.nodeId===camp.nodeId).id,policy:'auto'}),null);
 advance();await loadMap(world,desktop);
 const active=await saved();
 const point=await page.locator('.national-world [data-city="chenliu"]').evaluate(el=>{const p=el.getScreenCTM();return [p.e,p.f];});
 await page.mouse.move(...point);
 for(const step of [1,2]){
  const map=page.locator('.national-world'),view=await map.getAttribute('data-camera-view-box');
  await page.mouse.wheel(0,-100);
  await page.waitForFunction(old=>document.querySelector('.national-world').dataset.cameraViewBox!==old,view);
  await settled();
  await page.screenshot({path:out+'/chenliu-zoom-'+step+'.png',animations:'disabled'});
  await inspectLabels(false);
 }
 assert.ok(await saved()===active);
 assert.deepEqual(errors,[]);
 writeFileSync(out+'/result.json',JSON.stringify({passed:true,errors,motion,source:'real saved scout discovery, normal camp detail and expedition draft'},null,2));
 console.log('Bandit map zoom, detail, standard expedition, cancellation and mobile verified');
}catch(error){if(page){console.error({errors,body:(await page.locator('body').innerText()).slice(0,3500)});await page.screenshot({path:out+'/failure.png',fullPage:true,animations:'disabled'});}throw error;}finally{if(browser)await browser.close();server.kill();}
