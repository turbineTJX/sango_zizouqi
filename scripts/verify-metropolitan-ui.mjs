import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {mapResourcesReady} from './map-camera-ui-helpers.mjs';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,beginExecution,advanceCampaignDay,validateCampaign} from './automatic-domestic-campaign.mjs';
import {assignDomestic,assignmentFor,cancelDomestic,ACTIONS} from '../domestic.mjs';
import {cityStaffStatus,acknowledgeDomesticAlerts,pendingDomesticAlerts} from '../domestic-feedback.mjs';
import {mapNode} from '../road-network.mjs';
import {metropolitanMembers} from '../metropolitan-areas.mjs';
import {citySceneState,sceneDistricts} from '../city-scene.mjs';
import {cityVisible,intelligenceWorld} from '../strategic-vision.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='outputs/metropolitan-ui',port=process.env.METROPOLIS_UI_PORT||'4214',logOnly=process.argv.includes('--log-only');
if(!logOnly)mkdirSync(out,{recursive:true});
let s,c,a;
for(let seed=1;seed<30;seed++){
 s=newCampaign(seed,'guandu-200','yuan');s.cities.forEach(c=>c.gold=50000);s.gold=s.cities.filter(c=>c.owner===s.campaign.playerFaction).reduce((n,c)=>n+c.gold,0);c=mapNode(s,'jinyang');
 for(const town of s.cities)if(town.owner!=='yuan')for(const unit of town.units)unit.troops=0;
 for(const [key,def] of Object.entries(ACTIONS))if(def.direction==='technology'&&key!=='build_workshop')c.domestic.cooldowns[key]=1000;
 const u=cityStaffStatus(s,c).idle[0].unit;assert.equal(assignDomestic(s,c.id,'technology',u.id),null);beginExecution(s);a=assignmentFor(s,u.id);
 if(a.action?.key==='build_workshop'&&a.action.siteId!==c.id)break;
}
assert.equal(a.action?.key,'build_workshop');
assert.notEqual(a.action.siteId,c.id);const siteId=a.action.siteId,kind=mapNode(s,siteId).kind;
advanceCampaignDay(s);advanceCampaignDay(s);acknowledgeDomesticAlerts(s,pendingDomesticAlerts(s).map(e=>e.id));const construction=serializeCampaign(s);
const interrupted=structuredClone(s);cancelDomestic(interrupted,a.officerId);const paused=serializeCampaign(interrupted);
for(let i=0;i<60&&c.workshop===0;i++){if(s.campaign.phase==='planning')beginExecution(s);advanceCampaignDay(s);}
assert.equal(c.workshop,1);acknowledgeDomesticAlerts(s,pendingDomesticAlerts(s).map(e=>e.id));const completed=serializeCampaign(s);validateCampaign(JSON.parse(completed));
assert.deepEqual(c.domestic.buildingSites.workshop,[siteId]);
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'off'},stdio:'pipe',windowsHide:true});let browser,page;
const shot=async name=>{if(!logOnly)await page.screenshot({path:out+'/'+name+'.png'});};
try{
 await new Promise((resolve,reject)=>{
  server.stdout.once('data',resolve);server.once('error',reject);
  server.once('exit',code=>reject(Error('Map server exited: '+code)));
  server.stderr.on('data',data=>process.stderr.write(data));
 });
 browser=await chromium.launch({channel:'msedge',headless:true});
 const errors=[];
 const load=async(raw,viewport={width:1440,height:1000})=>{
  validateCampaign(JSON.parse(raw));
  await page?.context().close();
  page=await browser.newPage({viewport,serviceWorkers:'block',reducedMotion:'no-preference'});
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
  await addSaveFixture(page,(save,seed)=>{
   localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
   seed('sango-sovereign-v2',save);
  },raw);
  await page.goto('http://127.0.0.1:'+port+'/#strategy');
  await page.waitForFunction(mapResourcesReady,null,{timeout:30000});
 };
 const saved=()=>page.evaluate(async()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 const pin=id=>page.locator(`.national-world [data-city="${id}"],.national-world [data-junction="${id}"]`);
 const card=()=>page.locator('.city-building-card');
 const select=async id=>{
  await page.locator('.map-search>summary').click();
  await page.locator('#national-city-search').selectOption(id);
  await page.locator(`.map-selection-card[data-map-object-id="${id}"]`).waitFor();
 };
 const inside=async id=>{
  await page.waitForFunction(()=>!document.querySelector('.national-world')?.dataset.mapFlight);
  await page.waitForFunction(mapResourcesReady);
  await pin(id).locator('.map-city-scene [data-city-building]').first().waitFor();
  assert.match(await pin(id).getAttribute('class'),/is-town-focused/);
 };
 const focus=async id=>{
  await select(id);
  if(mapNode(s,id).kind==='city'){
   await page.locator('[data-action="map-object-close"]').click();
   await pin(id).locator('.map-city-banner').dblclick();
  }else await page.locator('.map-selection-card [data-action="map-city-inspect"]').click();
  await inside(id);
 };
 const workshop=id=>pin(id).locator('[data-city-building="workshop"]');
 const inspect=async target=>{
  await target.locator('.city-district-hit').click();await card().waitFor();
  return card().innerText();
 };
 for(const [stage,raw] of [['construction',construction],['paused',paused],['completed',completed]]){
  await load(raw);await focus(siteId);
  const before=await saved(),building=workshop(siteId),finished=stage==='completed',stopped=stage==='paused';
  const compact=pin(siteId).locator('[data-map-building="workshop"]');
  assert.equal(await compact.getAttribute('data-building-state'),finished?'built':stage);
  assert.equal(await building.getAttribute('data-level'),finished?'1':'0');
  assert.equal(await building.locator('.city-scaffold').count(),finished?0:1);
  assert.equal(await building.locator('.city-scaffold.is-paused').count(),stopped?1:0);
  if(!finished){
   const label=await building.locator('.city-construction-label').textContent();
   assert.equal(label.includes('停工'),stopped);
   // On WebGL the scaffold itself is a mesh. The work ring is the live SVG animation.
   const ring=building.locator('.town-activity .activity-ring');
   assert.equal(await ring.count(),stopped?0:1);
   if(!stopped)assert.notEqual(await ring.evaluate(el=>getComputedStyle(el).animationName),'none');
   const image=building.locator('.city-scaffold image');
   if(await image.count())assert.equal(await image.evaluate(el=>getComputedStyle(el).animationName==='none'),stopped);
   else assert.equal(await page.locator('.national-world').evaluate(el=>el.dataset.mapGPUReady),'true');
  }
  const text=await inspect(building);
  assert.ok(text.includes(c.name)&&text.includes(mapNode(s,siteId).name),text);
  if(finished)assert.doesNotMatch(text,/施工中|停工/);else assert.match(text,stopped?/停工/:/施工中/);
  await shot(stage);await page.locator('[data-city-card-close]').click();
  await building.press('Enter');assert.equal(await card().innerText(),text);await page.keyboard.press('Escape');
  assert.equal(await card().count(),0);assert.equal(await saved(),before);
  console.log('PASS',stage,siteId);
 }
 await focus(c.id);assert.equal(await workshop(c.id).getAttribute('data-level'),'0');
 await select(c.id);
 await page.locator('.city-command-menu [data-action="campaign-info-detail"]').click();
 await page.locator('[data-action="map-object-manage"][data-kind="city"]').click();
 const metro=page.locator('.strategy-panel .metropolitan-summary');
 await metro.locator('summary').click();
 const members=metropolitanMembers(s,c);
 assert.deepEqual(await metro.locator('[data-action="map-city-inspect"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.town)),members.map(n=>n.id));
 await metro.locator(`[data-town="${siteId}"]`).click();await inside(siteId);
 assert.equal(await page.locator('.modal').count(),0);
 // Road changes can move a gate or a prefecture into another metropolitan area.
 const world=intelligenceWorld(s),sites=[...members];
 for(const kind of ['city','junction','gate','port']){
  if(sites.some(n=>n.kind===kind))continue;
  const other=s.junctions.find(n=>n.kind===kind&&cityVisible(s,n.id));
  assert.ok(other,'missing visible '+kind);sites.push(other);
 }
 for(const n of sites){
  await focus(n.id);
  const districts=sceneDistricts(citySceneState(world,mapNode(world,n.id)));
  const expected=districts.map(d=>d.key).sort();
  const facilities=pin(n.id).locator('[data-city-scene] [data-city-building]');
  assert.deepEqual(await facilities.evaluateAll(nodes=>nodes.map(el=>el.dataset.cityBuilding).sort()),expected,n.name);
  // A gate does not have farmland. Inspect an actual district for this site.
  const district=districts.find(d=>d.key==='farm')||districts[0];
  assert.ok(district,n.name+' must expose a facility');
  const text=await inspect(pin(n.id).locator(`[data-city-building="${district.key}"]`));
  assert.ok(text.includes(n.name)&&text.includes(district.name),text);await page.keyboard.press('Escape');
  console.log('PASS',n.name,n.kind,expected.length,'facilities');
 }
 await load(completed,{width:390,height:844});await focus(siteId);
 assert.match(await inspect(workshop(siteId)),/工坊/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
 const box=await card().boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=390&&box.y+box.height<=844);
 await shot('mobile');assert.deepEqual(errors,[]);
 if(!logOnly)writeFileSync(out+'/result.json',JSON.stringify({passed:true,siteId,kind,checks:['real remote construction and completion','site-specific animation','paused work','no duplicated main-city facility','all four member kinds','saved progress','keyboard and read-only details','metropolis navigation','mobile layout']},null,2));
 console.log('PASS metropolitan construction, animation, completion, site navigation, all four kinds and mobile');
}catch(error){if(page&&!page.isClosed())await shot('failure');throw error;}finally{await browser?.close();server.kill();}
