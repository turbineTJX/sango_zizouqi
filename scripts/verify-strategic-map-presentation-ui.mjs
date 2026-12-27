import {addSaveFixture,importSaveFixture} from './save-fixture-ui-helpers.mjs';
import {resumePlayerTime,pausePlayerTime} from './time-control-ui-helpers.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newCampaign,launchExpedition,beginExecution,advanceCampaignDay,activeBattles,serializeCampaign} from '../tests/helpers/auto-domestic-campaign.mjs';
import {fieldFromCity,approachDestination,approachFieldContact} from '../tests/helpers/field-campaign.mjs';
import {metropolitanCenter,metropolitanMembers} from '../metropolitan-areas.mjs';
import {metropolitanSiteName} from '../city-classification.mjs';
import {MAP_DAY_MS} from '../strategic-page.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='outputs/strategic-map-presentation-ui',march=newCampaign(203,'guandu-200'),city=march.cities.find(c=>c.id==='xuchang');
for(let i=0;i<2;i++){const id=city.units[0].id;assert.equal(launchExpedition(march,{kind:'expedition',cityId:city.id,officerIds:[id],leader:id,advisor:id,target:'chenliu',policy:'auto'}),null);}
assert.equal(beginExecution(march),null);
const armyId=march.armies.find(a=>a.faction==='cao').id;
const encounter=newCampaign(1),attack=fieldFromCity(encounter,'xuchang',{target:'guandu'}),defend=fieldFromCity(encounter,'guandu',{target:'xuchang'});approachFieldContact(encounter,attack,defend);beginExecution(encounter);let encounterBefore;
for(let i=0;i<30&&!activeBattles(encounter).length;i++){if(encounter.campaign.phase==='planning')beginExecution(encounter);encounterBefore=serializeCampaign(encounter);advanceCampaignDay(encounter);}
assert.ok(activeBattles(encounter).length);
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4327',SANGO_ART:'off'},stdio:'pipe',windowsHide:true});let browser,page;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);});
 browser=await chromium.launch({channel:'msedge',headless:true});
 page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page, (save, seedSave)=>{seedSave('sango-sovereign-v2',save);localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));},serializeCampaign(march));
 await page.goto('http://127.0.0.1:4327/#strategy');await page.locator('.national-world').waitFor();
 assert.equal(await page.locator('.sovereign-identity small').textContent(),'200年1月1日');
 assert.equal(await page.locator('#map-season,[data-map-view="in"],[data-map-view="out"],.strategy-notice').count(),0);
 assert.equal(await page.locator('.turn-seal').textContent(),'进行');
 assert.equal(await page.locator('.turn-seal small,.sovereign-identity p,.world-commands>small').count(),0);
 assert.equal(await page.locator('.national-legend>summary').textContent(),'势力');
 assert.equal(await page.locator('.map-reports,.map-workspace-actions').count(),0);
 if(await page.locator('.modal .close-button').isVisible())await page.locator('.modal .close-button').click();
 const marker=page.locator(`[data-campaign-army="${armyId}"]`);
 assert.equal(await marker.getAttribute('data-army-state'),'departing');
 assert.equal(await marker.locator('.army-map-status').count(),0);
 await resumePlayerTime(page);
 await page.waitForFunction(id=>document.querySelector(`[data-campaign-army="${id}"]`)?.classList.contains('is-playing-march'),armyId);
 const playback=await marker.evaluate(node=>({frames:node.getAnimations()[0].effect.getKeyframes().length,duration:node._marchMotion.duration,day:+node.dataset.mapDay,paused:!!node.closest('.map-paused')}));
 assert.ok(playback.frames>=2);assert.equal(playback.duration,MAP_DAY_MS);assert.equal(playback.paused,false);
 assert.equal(await marker.getAttribute('data-army-state'),'marching');
 assert.equal(await marker.locator('.army-heading').count(),1);
 // A march now spans the entire day. Pause before waiting for its last
 // frame so the following day's move cannot race the camera-only check.
 await pausePlayerTime(page);
 await page.waitForFunction(()=>!document.querySelector('.is-playing-march'));
 await page.screenshot({path:out+'/march-desktop.png'});
 const saved=await page.evaluate(async()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 await page.locator('[data-map-view="territory"]').click();assert.equal(await page.locator('.is-playing-march').count(),0);
 assert.equal(await page.evaluate(async()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),saved);
 await page.setViewportSize({width:390,height:844});await page.locator('[data-map-view="selected"]').click();
 await page.screenshot({path:out+'/march-mobile.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.setViewportSize({width:1440,height:1000});await importSaveFixture(page,encounterBefore);
 if(await page.locator('.modal .close-button').isVisible())await page.locator('.modal .close-button').click();
 const encounterDay=+(await page.locator('[data-map-army-anchor]').first().getAttribute('data-map-day'));
 await resumePlayerTime(page);
 await page.waitForFunction(()=>!!document.querySelector('.is-fighting.is-playing-march'));
 assert.equal(+(await page.locator('[data-map-army-anchor]').first().getAttribute('data-map-day')),encounterDay);
 await page.waitForFunction(()=>!document.querySelector('.is-playing-march'));
 await pausePlayerTime(page);await page.locator('.map-encounter').first().waitFor();
 assert.equal(await page.locator('.map-encounter .encounter-title').count(),0);
 assert.equal(await page.locator('.map-encounter').first().locator('.encounter-troops').count(),2);
 await page.screenshot({path:out+'/encounter-desktop.png'});
 await page.setViewportSize({width:390,height:844});await page.locator('.strategy-world').focus();await page.keyboard.press('Home');await page.screenshot({path:out+'/encounter-mobile.png'});
 const mobileCards=await page.locator('[data-map-army-card]').evaluateAll(nodes=>nodes.map(n=>({name:n.textContent,rect:JSON.parse(JSON.stringify(n.getBoundingClientRect()))})));
 for(let i=0;i<mobileCards.length;i++)for(let j=i+1;j<mobileCards.length;j++){const a=mobileCards[i].rect,b=mobileCards[j].rect;assert.equal(a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y,false,'encounter army cards must not overlap');}
 const battle=page.locator('.map-encounter').first();await battle.focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#modal-title').textContent(),'确认切换');
 await page.emulateMedia({reducedMotion:'reduce'});
 const reduced=await page.evaluate(async()=>{const {animateArmyMarch}=await import('/strategic-army-markers.mjs');const root=document.createElement('div');root.innerHTML='<svg><g data-map-army-anchor data-campaign-army="reduced" data-x="10" data-y="0" data-map-day="2" data-map-session="test" data-march-edge="a:b:main" data-march-path="[]"></g></svg>';animateArmyMarch(root,new Map([['reduced',{x:0,y:0,day:1,session:'test',edge:'a:b:main',path:[{x:0,y:0},{x:10,y:0}]}]]));return root.querySelector('g').getAnimations().length;});
 assert.equal(reduced,0);assert.deepEqual(errors,[]);
 const detailsCampaign=newCampaign(203,'red-cliffs-208');
 await page.locator('.modal .close-button').click();await importSaveFixture(page,serializeCampaign(detailsCampaign));
 assert.equal(await page.locator('.sovereign-identity small').textContent(),'208年1月1日');
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:out+'/date-desktop.png'});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/date-mobile.png'});
 assert.equal(await page.locator('.map-metropolis .metropolis-summary').count(),0);
 await page.setViewportSize({width:1440,height:1000});
 const beforeDetails=await page.evaluate(async()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 await page.locator('.map-search>summary').click();await page.locator('#national-city-search').selectOption('jinyang');await page.locator('.city-command-menu [data-action="campaign-info-detail"]').click();
 assert.equal(await page.locator('.metropolitan-table').count(),0);
 await page.locator('[data-action="campaign-info-page"][data-page="都市圈"]').click();
 const detailsCity=detailsCampaign.cities.find(c=>c.id==='jinyang'),detailsCenter=metropolitanCenter(detailsCampaign,detailsCity),detailsMembers=metropolitanMembers(detailsCampaign,detailsCity);
 assert.deepEqual(await page.locator('.metropolitan-table tbody tr').evaluateAll(rows=>rows.map(row=>({id:row.dataset.metropolitanMember,columns:[...row.cells].map(cell=>cell.textContent)}))),detailsMembers.map(node=>({id:node.id,columns:[node.name,metropolitanSiteName(node,detailsCenter)]})));
 assert.equal(await page.locator('.metropolitan-table').getByText('小城',{exact:true}).count(),0);
 await page.screenshot({path:out+'/metropolis-desktop.png'});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/metropolis-mobile.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.locator('.modal .close-button').click();
 await page.locator('.map-search>summary').click();await page.locator('#national-city-search').selectOption('jinyang');
 // The city card now opens on the selected city, with inspection available
 // by zooming the map. Close the mobile card before using the map keyboard.
 await page.locator('.city-command-menu [data-action="map-object-close"]').click();
 await page.locator('.national-world').focus();
 for(let i=0;i<4;i++)await page.keyboard.press('=');
 await page.locator('.national-world.map-close').waitFor();
 await page.locator('.national-world .is-town-focused[data-city="jinyang"]').waitFor();
 assert.equal(await page.evaluate(async()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),beforeDetails);
 // Two columns arrive on their real final roads in sequence, so the second
 // arrival starts a siege at Xuchang instead of a battle between cities.
 const siege=newCampaign(521200,'coalition-190','cao');
 for(const [origin,days] of [['runan',.1],['chenliu',2]]){
  const army=fieldFromCity(siege,origin,{target:'xuchang'});
  army.location=army.route.at(-2);army.route=[army.route.at(-1)];approachDestination(siege,army,days);
 }
 assert.equal(beginExecution(siege),null);
 for(let i=0;i<5&&!activeBattles(siege).length;i++)advanceCampaignDay(siege);
 const clash=activeBattles(siege).find(r=>r.kind==='siege'&&r.cityId==='xuchang');
 assert.ok(clash?.awaiting);
 await page.setViewportSize({width:1424,height:921});await importSaveFixture(page,serializeCampaign(siege));
 const card=page.locator('.map-encounter .encounter-card');await card.waitFor();
 const origin=await page.locator('.national-world [data-city="xuchang"]').evaluate(node=>{
  const {e:x,f:y}=node.getScreenCTM();return {x,y};
 });
 await page.mouse.move(origin.x,origin.y);await page.mouse.wheel(0,-300);
 await page.waitForFunction(()=>document.querySelector('.national-world.map-layer-settlements')?.dataset.mapCameraMoving!=='true'&&document.querySelector('.national-world.map-layer-settlements'));
 await page.mouse.move(1,1);
 await page.screenshot({path:out+'/xuchang-siege.png'});
 const check=await card.evaluate(el=>{
  const svg=el.ownerSVGElement,layer=svg.querySelector('[data-map-screen-labels]')||svg;
  const name=[...layer.querySelectorAll('.national-place-name')].find(n=>n.textContent==='许昌'&&n.checkVisibility({visibilityProperty:true}));
  const a=el.getBoundingClientRect(),b=name.parentElement.querySelector('.map-city-banner').getBoundingClientRect();
  return {clear:a.left>=b.right||a.right<=b.left||a.top>=b.bottom||a.bottom<=b.top,
   forces:[...el.querySelectorAll('.encounter-troops')].map(n=>{
    const {x,y,width,height}=n.getBoundingClientRect();
    return {text:n.textContent,hit:document.elementFromPoint(x+width/2,y+height/2)?.closest('[data-battle]')?.dataset.battle};
   })};
 });
 assert.ok(check.clear,'both troop counts must clear the city nameplate');assert.equal(check.forces.length,2);
 for(const [i,force] of check.forces.entries()){
  assert.ok(force.text.endsWith(clash.battle.sides[i].units.reduce((sum,u)=>sum+u.hp,0).toLocaleString('zh-CN')));
  assert.equal(force.hit,clash.id);
 }
 await card.click();assert.equal(await page.locator('#modal-title').textContent(),'确认切换');
 assert.deepEqual(errors,[]);
 await writeFile(out+'/result.json',JSON.stringify({passed:true,playback,mobileCards,reducedMotion:true,errors},null,2));
 console.log('PASS: real daily march including pause, persistent state labels, no replay on view changes, encounter counts and keyboard entry, reduced motion, desktop/mobile');
}catch(error){await page?.screenshot({path:out+'/failure.png'});throw error;}finally{await browser?.close();server.kill();}
