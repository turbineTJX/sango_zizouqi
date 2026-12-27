import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {chooseAssignment} from './assignment-picker-ui-helpers.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {PAGE_GUIDES,PAGE_GUIDE_STORAGE_KEY} from '../page-guides.mjs';
import {newCampaign,serializeCampaign,beginExecution} from '../strategic-campaign.mjs';
import {assignDomestic,ACTIONS} from '../domestic.mjs';
import {pendingActivityReports,acknowledgeActivityReports} from '../activity-nodes.mjs';
import {fundCities} from '../tests/resource-fixtures.mjs';
import {createScenario} from '../scenarios.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const port=4356,base='http://127.0.0.1:'+port,out=process.env.PAGE_GUIDES_OUT||'outputs/page-guides/ui',errors=[],checks=[];
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(port),SANGO_ART:'off'},stdio:'pipe',windowsHide:true});
let browser,currentPage;
const action=(page,id)=>page.locator('[data-action="'+id+'"]');
const guide=page=>page.locator('#page-guide-root .page-guide-coach,#page-guide-root .page-guide-catalogue');
async function expectGuide(page,title){await guide(page).waitFor();assert.equal(await page.locator('#page-guide-title').innerText(),title);}
async function closeGuide(page){await page.locator('#page-guide-root [data-guide-done]').click();await guide(page).waitFor({state:'hidden'});}
async function expectSpotlight(page,selector){
 await page.waitForFunction(selector=>{
  const targets=[...document.querySelectorAll(selector)].map(el=>el.getBoundingClientRect()).filter(r=>r.width>8&&r.height>8&&r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight);
  const rings=[...document.querySelectorAll('.page-guide-highlight')].map(el=>el.getBoundingClientRect());
  return targets.some(t=>rings.some(r=>Math.abs(r.left-Math.max(3,t.left-6))<3&&Math.abs(r.top-Math.max(3,t.top-6))<3&&r.right>=Math.min(innerWidth-3,t.right)-2&&r.bottom>=Math.min(innerHeight-3,t.bottom)-2));
 },selector);
 const overlap=await page.evaluate(()=>{
  const card=document.querySelector('.page-guide-coach').getBoundingClientRect();
  return [...document.querySelectorAll('.page-guide-highlight')].some(el=>{const r=el.getBoundingClientRect();return Math.min(card.right,r.right)>Math.max(card.left,r.left)&&Math.min(card.bottom,r.bottom)>Math.max(card.top,r.top);});
 });
 assert.equal(overlap,false,'coach stays clear of the highlighted control');
}
async function pageFor({unseen=Object.keys(PAGE_GUIDES),save=null,key='sango-sovereign-v2',viewport={width:1440,height:1000}}={}){
 await currentPage?.context().close();
 const context=await browser.newContext({viewport,serviceWorkers:'block'}),page=await context.newPage();currentPage=page;
 page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(context, ({preferences,key,save}, seedSave)=>{if(!localStorage.getItem('sango-page-guides-v1'))localStorage.setItem('sango-page-guides-v1',JSON.stringify(preferences));if(key==='sango-historical-battle-v1')localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));if(save)seedSave(key,save);},{preferences:{version:1,enabled:true,seen:Object.keys(PAGE_GUIDES).filter(id=>!unseen.includes(id))},key,save});
 return page;
}
const saved=(page,key='sango-sovereign-v2')=>page.evaluate(async key=>{const {isSaveKey,readSavedGame}=await import('/save-storage.mjs');return isSaveKey(key)?readSavedGame(key):localStorage.getItem(key);},key);
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('Server exited '+code)));});
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 for(const viewport of [{width:844,height:390},{width:1440,height:900}]){
  // A fresh profile with the actual default preferences and no injected army or income.
  const intro=await browser.newPage({viewport,serviceWorkers:'block',hasTouch:viewport.width<900});currentPage=intro;
  intro.on('pageerror',e=>errors.push(e.message));
  intro.setDefaultTimeout(15000);
  const hint=async (key,selector)=>{
   const note=intro.locator('[data-opening-hint="'+key+'"]');
   await note.waitFor({timeout:30000});
   await intro.waitForFunction(()=>document.querySelector('.opening-hint')&&getComputedStyle(document.querySelector('.opening-hint')).opacity==='1');
   await intro.waitForFunction(selector=>{
    const target=document.querySelector(selector)?.getBoundingClientRect(),ring=document.querySelector('.opening-ring')?.getBoundingClientRect();
    return target&&ring&&ring.width>0&&Math.abs(target.x-ring.x)<2&&Math.abs(target.y-ring.y)<2;
   },selector);
   assert.equal(await guide(intro).count(),0);
   assert.ok(await note.evaluate(el=>{
    const r=el.firstElementChild.getBoundingClientRect(),a=el.lastElementChild.getBoundingClientRect();
    return a.left>=0&&a.top>=0&&a.right<=innerWidth&&a.bottom<=innerHeight&&a.height<102&&
     (a.right<=r.left||a.left>=r.right||a.bottom<=r.top||a.top>=r.bottom);
   }),'one compact hint beside its live target');
  };
  const step=async(key,selector)=>{
   await hint(key,selector);
   const covered=await intro.locator('.opening-advice').evaluate(el=>{
    const a=el.getBoundingClientRect();
    const scope=el.closest('[data-opening-hint="appoint"],[data-opening-hint="return"]')?document.getElementById('modal-panel-root'):document;
    return [...scope.querySelectorAll('.main-menu button,.scenario-ribbon,.ruler-strip button,.world-commands button,.world-turn button,.staffing-summary button,.modal-header button')].filter(b=>{
     const r=b.getBoundingClientRect();
     return r.width&&Math.min(a.right,r.right)>Math.max(a.left,r.left)&&Math.min(a.bottom,r.bottom)>Math.max(a.top,r.top);
    }).map(b=>b.dataset.action);
   });
   assert.deepEqual(covered,[],key+' avoids adjacent commands');
   await intro.screenshot({path:out+'/'+key+'-'+viewport.width+'.png'});
   await intro.locator(selector).first().click();
  };
  await intro.goto(base);await intro.locator('.main-menu [aria-description]').first().waitFor();
  assert.equal(await intro.locator('.main-menu [aria-description]').count(),2);
  assert.equal(await guide(intro).count(),0);
  await intro.screenshot({animations:'disabled',path:out+'/modes-'+viewport.width+'.png'});
  await action(intro,'campaign-lobby').click();
  const hefei='[data-action="begin-lesson"][data-lesson="hefei"]';
  await intro.locator(hefei).waitFor();
  if(viewport.height<400)await intro.locator('[data-opening-hint="hefei"][data-below]').waitFor();
  await intro.screenshot({animations:'disabled',path:out+'/library-'+viewport.width+'.png'});
  await intro.locator(hefei).scrollIntoViewIfNeeded();
  await intro.locator('[data-opening-hint="hefei"]:not([data-below])').waitFor();
  await step('hefei',hefei);
  await intro.locator('.lesson-instruction').waitFor();
  await intro.locator('.scene-loading[open]').waitFor({state:'hidden'});
  await step('deploy','[data-action="pause"]');
  await intro.locator('.lesson-instruction span').waitFor();
  await intro.screenshot({path:out+'/fight-'+viewport.width+'.png'});
  assert.equal(await intro.locator('.opening-hint').count(),0);
  await intro.waitForFunction(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-historical-battle-v1'))?.battle?.tick>0);
  await intro.goto(base);await action(intro,'strategy').waitFor();
  assert.equal(await intro.locator('.main-menu [aria-description]').count(),0);
  await action(intro,'strategy').click();
  await step('scenario','[data-scenario="guandu-200"].scenario-ribbon');
  await intro.locator('#national-observer').check();
  assert.equal(await intro.locator('.opening-hint').count(),0,'no orders in observer mode');
  await intro.locator('#national-observer').uncheck();
  await step('ruler','.ruler-strip [data-faction="cao"]');
  await step('launch','[data-action="launch-national"]');
  await intro.locator('.opening-plan').waitFor({timeout:60000});
  await intro.locator('.scene-loading[open]').waitFor({state:'hidden',timeout:60000});
  await step('domestic','.world-commands [data-action="faction-domestic"]');
  const appointments=intro.locator('.staffing-summary [role="status"] b');
  assert.equal(await appointments.innerText(),'0');
  await step('appoint','[data-action="faction-appoint"]');
  await intro.waitForFunction(()=>Number(document.querySelector('.staffing-summary [role="status"] b')?.innerText)>0);
  await hint('return','#modal-panel-root .modal-header .close-button');
  assert.ok((await intro.locator('.opening-advice p').innerText()).includes(await appointments.innerText()));
  await step('return','#modal-panel-root .modal-header .close-button');
  await step('turn','[data-action="campaign-begin"]');
  await intro.locator('.harvest-strip>summary').waitFor({timeout:90000});
  await step('harvest','.harvest-strip>summary');
  await intro.locator('.harvest-strip[open]').waitFor();
  assert.equal(await intro.locator('.opening-hint').count(),0);
  assert.ok(JSON.parse(await saved(intro)).campaign.day>1);
  assert.equal(await saved(intro,PAGE_GUIDE_STORAGE_KEY),null,'no change to full guide preferences');
  await intro.goto(base);await action(intro,'strategy').click();
  await intro.locator('.scenario-ribbon').first().waitFor();
  assert.equal(await intro.locator('.opening-hint').count(),0);
  await action(intro,'lobby').click();
  await intro.getByRole('button',{name:'新手指引'}).click();
  await hint('start','[data-action="campaign-lobby"]');
  await intro.screenshot({path:out+'/restart-'+viewport.width+'.png'});
  await intro.locator('[data-guide-action="skip"]').click();
  await intro.reload();await action(intro,'campaign-lobby').click();
  await intro.locator(hefei).waitFor();assert.equal(await intro.locator('.opening-hint').count(),0);
  checks.push('automatic first visit, manual replay and skip, real battle and strategic time advancement from home at '+viewport.width);console.log('PASS '+checks.at(-1));
  await intro.context().close();currentPage=null;
 }
 const page=await pageFor();await page.goto(base);
 await page.locator('.mode-selection').waitFor();assert.equal(await guide(page).count(),0);await page.screenshot({path:out+'/first-desktop.png'});
 await page.reload();await page.locator('.mode-selection').waitFor();assert.equal(await guide(page).count(),0);
 assert.equal(await page.locator('.main-menu [aria-description]').count(),0);
 await page.getByRole('button',{name:'新手指引'}).click();await page.locator('[data-opening-hint="start"]').waitFor();
 await action(page,'strategy').click();await page.locator('[data-opening-hint="scenario"]').waitFor();
 await page.keyboard.press('Escape');await action(page,'lobby').click();await page.locator('.main-menu').waitFor();
 await page.keyboard.press('F1');await expectGuide(page,'选择游戏模式');await page.keyboard.press('Escape');assert.equal(await guide(page).count(),0);
 await action(page,'strategy').click();await page.locator('[data-action="select-national-scenario"]').first().waitFor();assert.equal(await guide(page).count(),0);
 await page.screenshot({path:out+'/scenario-desktop.png'});await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/scenario-mobile.png'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await page.setViewportSize({width:1440,height:1000});
 await page.locator('#app [data-guide-action="open"]').click();await expectGuide(page,'选择剧本');await closeGuide(page);
 await page.locator('[data-action="select-national-scenario"][data-scenario="guandu-200"]').click();await page.locator('button[data-action="select-national-faction"]').first().waitFor();assert.equal(await guide(page).count(),0);
 await page.keyboard.press('F1');await expectGuide(page,'选择势力');await closeGuide(page);
 await page.keyboard.press('F1');await expectGuide(page,'选择势力');
 assert.equal(await page.locator('#app').getAttribute('inert'),null);
 const otherFaction=page.locator('button[data-action="select-national-faction"]:not([data-faction="cao"])').first();await otherFaction.click();
 assert.equal(await otherFaction.getAttribute('aria-pressed'),'true');
 await page.locator('.page-guide-x').click();assert.equal(await guide(page).count(),0);
 await page.locator('button[data-action="select-national-faction"][data-faction="cao"]').click();assert.equal(await guide(page).count(),0);
 await action(page,'launch-national').click();await guide(page).waitFor();
 if(await page.locator('#page-guide-title').innerText()==='奏报与每日记录'){await closeGuide(page);await page.keyboard.press('Escape');}
 await expectGuide(page,'天下大地图');
 await expectSpotlight(page,'[data-action="faction-domestic"]');
 await page.locator('[data-guide-action="previous"]').click();
 const mapBefore=await saved(page),preferencesBefore=await saved(page,PAGE_GUIDE_STORAGE_KEY);
 assert.equal(await page.locator('.page-guide-tips').isVisible(),false,'long rules start collapsed');
 await expectSpotlight(page,'.strategy-city.selected [data-map-glyph],.map-metropolis.selected [data-map-glyph],.self-city-navigation');
 assert.equal(await page.locator('.page-guide-drawing').count(),0,'help uses the live interface');
 await page.screenshot({path:out+'/map-spotlight-desktop.png'});
 await page.locator('[data-guide-action="next"]').click();
 assert.equal(await guide(page).getAttribute('data-guide-step'),'1');
 await expectSpotlight(page,'[data-action="faction-domestic"]');
 await page.keyboard.press('ArrowRight');assert.equal(await guide(page).getAttribute('data-guide-step'),'2');
 await expectSpotlight(page,'.turn-seal');
 await page.screenshot({path:out+'/map-turn-desktop.png'});
 await page.locator('[data-guide-action="step"][data-guide-index="3"]').click();
 assert.equal(await page.locator('#page-guide-root [aria-current="step"]').getAttribute('aria-label'),'巡视地图');
 assert.equal(await page.locator('.strategy-radar').count(),0);await expectSpotlight(page,'.national-map-tools');
 await page.screenshot({path:out+'/map-navigation-desktop.png'});
 await page.locator('.page-guide-details summary').click();assert.equal(await page.locator('.page-guide-tips').isVisible(),true);
 await page.locator('.page-guide-details summary').click();
 assert.equal(await saved(page),mapBefore);assert.equal(await saved(page,PAGE_GUIDE_STORAGE_KEY),preferencesBefore,'steps do not mark help read');
 await page.setViewportSize({width:390,height:844});
 await page.locator('[data-guide-action="step"][data-guide-index="0"]').click();
 await expectSpotlight(page,'.strategy-city.selected [data-map-glyph],.map-metropolis.selected [data-map-glyph],.self-city-navigation');
 await page.screenshot({path:out+'/map-spotlight-mobile.png'});
 await page.locator('[data-guide-action="step"][data-guide-index="3"]').click();
 assert.equal(await page.locator('.strategy-radar').count(),0);await expectSpotlight(page,'.national-map-tools');
 await page.screenshot({path:out+'/map-navigation-mobile.png'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await page.setViewportSize({width:1440,height:1000});await closeGuide(page);
 checks.push('live city, commands, turn and map tool highlights track desktop/mobile layouts without covering targets or changing game state');console.log('PASS '+checks.at(-1));
 const before=await saved(page);await page.keyboard.press('F1');await expectGuide(page,'天下大地图');await closeGuide(page);assert.equal(await saved(page),before);
 await action(page,'scout-open').first().click();await expectGuide(page,'侦察');
 await expectSpotlight(page,'#scout-city');
 await page.screenshot({path:out+'/scouting-desktop.png'});await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/scouting-mobile.png'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 assert.equal(await page.locator('#overlay-root').getAttribute('inert'),null,'coach leaves the actual form interactive');
 await chooseAssignment(page,'#scout-city','xuchang');assert.equal(await page.locator('#scout-officer').getAttribute('data-selected'),'');
 await page.locator('#scout-officer').click();const firstScout=await page.locator('[data-assignment-choice]:not(:disabled)').first().getAttribute('data-assignment-choice');await page.locator('[data-assignment-choice="'+firstScout+'"]').check();await page.locator('[data-action="assignment-picker-confirm"]').click();assert.equal(await page.locator('#scout-officer').getAttribute('data-selected'),firstScout);
 if(await guide(page).isVisible())await page.keyboard.press('Escape');assert.equal(await page.locator('.scouting-screen').count(),1);
 assert.equal(await saved(page),before);await page.keyboard.press('Escape');
 await action(page,'settings').first().click();await expectGuide(page,'设置与存档');await closeGuide(page);
 await page.locator('[data-guide-action="toggle"]').click();assert.equal(await page.locator('[data-guide-action="toggle"]').getAttribute('aria-pressed'),'false');
 await page.locator('[data-guide-action="catalogue"]').click();await expectGuide(page,'全部指引');
 await page.locator('[data-guide-action="topic"][data-guide-id="troops"]').click();await expectGuide(page,'部队编制');
 assert.equal(await page.locator('.page-guide-highlight').count(),0,'catalogue topics never highlight unrelated controls');
 assert.equal(await page.locator('.page-guide-target-note').isVisible(),true);await closeGuide(page);
 await page.reload();await page.locator('.sovereign-hud').waitFor();assert.equal(await guide(page).count(),0);
 const prefs=await page.evaluate(()=>JSON.parse(localStorage.getItem('sango-page-guides-v1')));assert.equal(prefs.enabled,false);assert.ok(prefs.seen.includes('troops'));
 await action(page,'settings').first().click();await page.locator('[data-guide-action="reset"]').click();assert.equal(await guide(page).count(),0);
 await page.keyboard.press('F1');await expectGuide(page,'设置与存档');await closeGuide(page);
 await page.keyboard.press('Escape');assert.equal(await guide(page).count(),0);
 await page.keyboard.press('F1');await expectGuide(page,'天下大地图');await closeGuide(page);
 await page.keyboard.press('Escape');await action(page,'lobby').first().click();await page.locator('.mode-selection').waitFor();assert.equal(await guide(page).count(),0);
 await action(page,'strategy').click();await page.locator('[data-action="select-national-scenario"]').first().waitFor();assert.equal(await guide(page).count(),0);
 await page.locator('[data-action="select-national-scenario"][data-scenario="guandu-200"]').click();await page.locator('button[data-action="select-national-faction"]').first().waitFor();assert.equal(await guide(page).count(),0);
 checks.push('opening selections stay unobstructed including after reset; manual help, first gameplay visits, memory, F1, catalogue, mobile and focus');console.log('PASS '+checks.at(-1));

 const domesticState=newCampaign(42);for(const n of domesticState.campaign.activity.nodes)n.read=true;
 const domesticPage=await pageFor({unseen:['domestic','appoint'],save:serializeCampaign(domesticState)});await domesticPage.goto(base+'/#strategy');await domesticPage.locator('.sovereign-hud').waitFor();
 await domesticPage.locator('[data-action="map-quick-open"][data-kind="city"]').first().click();
 await domesticPage.locator('[data-action="map-quick-select"][data-id="xuchang"]').click();
 await domesticPage.locator('[data-action="city-idle-assign"][data-town="xuchang"]').click();await expectGuide(domesticPage,'委任');
 const appointButton=domesticPage.locator('#modal-panel-root .domestic-direction [data-action="domestic-direction-open"]').first();
 await expectSpotlight(domesticPage,'.domestic-direction [data-action="domestic-direction-open"]');
 assert.equal(await domesticPage.locator('.page-guide-shade').count(),0);
 assert.equal(await domesticPage.locator('#overlay-root').getAttribute('inert'),null);
 await domesticPage.screenshot({path:out+'/domestic-companion-desktop.png'});
 await domesticPage.setViewportSize({width:390,height:844});await expectSpotlight(domesticPage,'.domestic-direction [data-action="domestic-direction-open"]');
 await domesticPage.screenshot({path:out+'/domestic-companion-mobile.png'});
 await appointButton.click();await domesticPage.locator('.domestic-slots .empty:not([disabled])').first().click();await expectGuide(domesticPage,'内政委任');assert.equal(await guide(domesticPage).getAttribute('data-guide-step'),'1');
 const candidate=domesticPage.locator('[data-personnel-choice]:not([disabled])').first();await candidate.check();
 await domesticPage.waitForFunction(()=>document.querySelector('.page-guide-coach')?.dataset.guideStep==='2');
 await expectSpotlight(domesticPage,'[data-action="campaign-pick-confirm"]');
 await domesticPage.screenshot({path:out+'/appointment-companion-mobile.png'});
 const beforeAssignment=await saved(domesticPage);await action(domesticPage,'campaign-pick-confirm').click();
 await domesticPage.waitForFunction(async original=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')!==original,beforeAssignment);
 await closeGuide(domesticPage);assert.equal(await domesticPage.locator('#overlay-root').getAttribute('inert'),null);
 checks.push('companion frames a real appointment button; faction choice and domestic assignment work directly while coaching remains visible');console.log('PASS '+checks.at(-1));

 const draftPage=await pageFor({unseen:['custom','troops']});await draftPage.goto(base);await action(draftPage,'campaign-lobby').click();await expectGuide(draftPage,'战役模式');await closeGuide(draftPage);
 await draftPage.locator('[data-action="scenario-setup-open"][data-team="ownTeam"]').click();await expectGuide(draftPage,'部队编制');await closeGuide(draftPage);
 await action(draftPage,'scenario-unit-edit').first().click();
 const count=draftPage.locator('input[data-scenario-troops]').first();await count.fill('2345');await count.press('Tab');await draftPage.waitForFunction(()=>document.querySelector('input[data-scenario-troops]')?.value==='2345');
 const draftBefore=await saved(draftPage,'sango-custom-draft-v46');
 await draftPage.locator('#modal-panel-root .modal-body').evaluate(el=>{el.dataset.guidePreserve='same-page';el.scrollTop=100;});
 const scrollBefore=await draftPage.locator('#modal-panel-root .modal-body').evaluate(el=>el.scrollTop);
 await draftPage.locator('#modal-panel-root [data-guide-action="open"]').click();await expectGuide(draftPage,'部队编制');await draftPage.keyboard.press('Escape');
 assert.equal(await count.inputValue(),'2345');assert.equal(await saved(draftPage,'sango-custom-draft-v46'),draftBefore);
 assert.equal(await draftPage.locator('#modal-panel-root .modal-body').getAttribute('data-guide-preserve'),'same-page');
 assert.equal(await draftPage.locator('#modal-panel-root .modal-body').evaluate(el=>el.scrollTop),scrollBefore);
 checks.push('muster draft retained and not submitted by help');console.log('PASS '+checks.at(-1));

 const routeState=newCampaign(42,'guandu-200');fundCities(routeState,40000);for(const n of routeState.campaign.activity.nodes)n.read=true;
 const routePage=await pageFor({unseen:['routes'],save:serializeCampaign(routeState)});await routePage.goto(base+'/#strategy');await routePage.locator('.sovereign-hud').waitFor();
 await routePage.locator('.map-search summary').click();await routePage.locator('#national-city-search').selectOption('xuchang');
 await routePage.keyboard.press('F1');await expectGuide(routePage,'城市管理');
 await routePage.locator('[data-guide-action="step"][data-guide-index="2"]').click();
 await expectSpotlight(routePage,'[data-action="map-city-commands"][data-group="military"]');
 await routePage.locator('[data-action="map-city-commands"][data-group="military"]').click();
 await expectSpotlight(routePage,'.city-command-grid [data-task="expedition"]');
 await routePage.locator('.city-command-grid [data-task="expedition"]').click();
 await expectSpotlight(routePage,'[data-command-army-unit]:enabled');
 await routePage.locator('[data-command-army-unit]:not([disabled])').first().check();
 for(let step=0;step<2;step++){
  await expectSpotlight(routePage,'[data-action="campaign-command-next"]:enabled');
  await action(routePage,'campaign-command-next').click();
 }
 await expectGuide(routePage,'大地图选路');await closeGuide(routePage);
 await routePage.locator('[data-command-city="chenliu"]').first().press('Enter');await routePage.locator('[data-action="campaign-command-next"]').waitFor();const routeBefore=await saved(routePage);
 await routePage.locator('.map-command-screen [data-guide-action="open"]').click();await expectGuide(routePage,'大地图选路');await expectSpotlight(routePage,'.strategy-city.selected [data-map-glyph],.map-metropolis.selected [data-map-glyph]');await closeGuide(routePage);
 assert.match(await routePage.locator('.command-target-layout > aside').innerText(),/陈留/);assert.equal(await saved(routePage),routeBefore);
 await action(routePage,'campaign-command-next').click();
 await routePage.keyboard.press('F1');
 await expectSpotlight(routePage,'[data-action="campaign-pick-confirm"]');await closeGuide(routePage);
 assert.equal(await saved(routePage),routeBefore,'reading order review does not dispatch troops');
 checks.push('full-screen route guide leaves destination and unsubmitted military order intact');console.log('PASS '+checks.at(-1));

 const s=newCampaign(7);fundCities(s,40000);const c=s.cities.find(c=>c.id==='xuchang'),officer=s.campaign.idle.find(o=>o.location===c.id);
 c.budget.goldReserve=c.gold; // This construction now needs a spending decision.
 for(const [key,def]of Object.entries(ACTIONS))if(def.direction==='commerce'&&key!=='build_commerce')c.domestic.cooldowns[key]=10000;
 // Reserve the city's funds so the paid construction needs approval.
 c.budget.goldReserve=c.gold;
 assert.equal(assignDomestic(s,c.id,'commerce',officer.unit.id),null);assert.equal(beginExecution(s),null);
 assert.ok(s.campaign.domestic.assignments.some(a=>a.proposal));
 acknowledgeActivityReports(s,pendingActivityReports(s).map(report=>report.id));
 const proposalPage=await pageFor({unseen:['proposals'],save:serializeCampaign(s)});await proposalPage.goto(base+'/#strategy');await expectGuide(proposalPage,'内政提案');
 const proposalBefore=await saved(proposalPage);await proposalPage.keyboard.press('Escape');
 assert.ok(await proposalPage.locator('.domestic-proposal').count());assert.equal(await saved(proposalPage),proposalBefore);
 await proposalPage.reload();await proposalPage.locator('.domestic-proposal').first().waitFor();assert.equal(await guide(proposalPage).count(),0);assert.equal(await saved(proposalPage),proposalBefore);
 checks.push('help close and reload leave unpaid proposal pending');console.log('PASS '+checks.at(-1));

 const d=defaultCustomBattle();d.seed=4511;d.ownTeam=[{id:'cao',type:'spear',troops:3000,level:5},{id:'jia',type:'archer',troops:3000,level:5},{id:'yu',type:'halberd',troops:3000,level:5}];d.enemyTeam=[{id:'shao',type:'spear',troops:3000,level:5},{id:'wen',type:'cavalry',troops:3000,level:5},{id:'yan',type:'cavalry',troops:3000,level:5}];d.ownTeamRoles={leader:'cao',advisor:'yu'};
 const battle=createScenario('custom-battle',4511,20,null,d),battleKey='sango-historical-battle-v1';
 const battlePage=await pageFor({unseen:['deployment','combat','stratagems'],save:JSON.stringify(battle),key:battleKey});await battlePage.goto(base+'/#historical-battle');await battlePage.locator('.battle-unit.side-0').first().waitFor();await battlePage.keyboard.press('F1');await expectGuide(battlePage,'战前布阵');await expectSpotlight(battlePage,'.battle-unit.side-0,.unit-nameplate.side-0');await closeGuide(battlePage);
 await action(battlePage,'pause').first().click();await battlePage.keyboard.press('F1');await expectGuide(battlePage,'战场指挥');const start=await saved(battlePage,battleKey);await battlePage.waitForTimeout(700);assert.equal(await saved(battlePage,battleKey),start);await closeGuide(battlePage);
 await battlePage.waitForFunction(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-historical-battle-v1')).battle.tick>0);
 await battlePage.keyboard.press('F1');await expectGuide(battlePage,'战场指挥');const frozen=await saved(battlePage,battleKey);
 await guide(battlePage).focus();await battlePage.keyboard.press('Space');await battlePage.waitForTimeout(700);assert.equal(await saved(battlePage,battleKey),frozen);
 await battlePage.setViewportSize({width:844,height:390});await battlePage.screenshot({path:out+'/combat-mobile.png'});assert.ok(await battlePage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await closeGuide(battlePage);
 const tick=JSON.parse(frozen).battle.tick;await battlePage.waitForFunction(async t=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-historical-battle-v1')).battle.tick>t,tick);
 await action(battlePage,'choose-stratagem').click();await battlePage.keyboard.press('F1');await expectGuide(battlePage,'施放军略');const commandBefore=await saved(battlePage,battleKey);await battlePage.keyboard.press('Escape');assert.equal(await battlePage.locator('#modal-title').innerText(),'选择军略');assert.equal(await saved(battlePage,battleKey),commandBefore);
 checks.push('deployment/combat guide, battle clock pause/resume, shortcut isolation and stratagem selection retained');console.log('PASS '+checks.at(-1));
 assert.deepEqual(errors,[]);await writeFile(out+'/result.json',JSON.stringify({passed:true,guides:Object.keys(PAGE_GUIDES).length,checks,errors},null,2));
 console.log('Page guides UI passed.');
}catch(e){if(currentPage)await currentPage.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error(errors);throw e;}finally{await browser?.close();server.kill();}
