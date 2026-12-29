import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createScenario} from '../scenarios.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {troopAptitude} from '../tactic-learning.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4204',SANGO_ART:'off'},stdio:'pipe',windowsHide:true});
const ready=new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(Error('server '+c)));});
const out='outputs/detail-switching';let browser;const errors=[];
async function clickFieldUnit(unit){
 const position=await unit.evaluate(el=>{
  const r=el.getBoundingClientRect();
  for(const y of [.25,.5,.75])for(const x of [.25,.5,.75]){const point={x:r.width*x,y:r.height*y},hit=document.elementFromPoint(r.left+point.x,r.top+point.y);if(hit?.closest('[data-unit]')===el&&!hit.closest('.unit-map-caption'))return point;}
  throw Error('unit body has no exposed hit area: '+el.dataset.unit);
 });await unit.click({position});
}
const fieldPosition=unit=>unit.evaluate(el=>({left:el.style.left,top:el.style.top}));
try{
 await ready;await mkdir(out,{recursive:true});browser=await chromium.launch({channel:'msedge',headless:true});
 const ids=Object.keys(OFFICER_BY_ID).filter(id=>id!=='shao').slice(0,10),team=ids.map(id=>({id,type:'spear',level:5,troops:3000}));
 const state=createScenario('custom-battle',3,20,null,{seed:3,terrain:'land',ownTeam:team,enemyTeam:[{id:'shao',type:'spear',level:5,troops:3000}]});
 const page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));});
 await addSaveFixture(page, (s, seedSave)=>seedSave('sango-historical-battle-v1',JSON.stringify(s)),state);await page.goto('http://127.0.0.1:4204/#historical-battle');
 const first=page.locator('.battle-unit.side-0').first(),second=page.locator('.battle-unit.side-0').nth(1),secondId=await second.getAttribute('data-unit');
 await page.waitForFunction(()=>['ready','fallback'].includes(document.querySelector('#battle-board')?.dataset.modelStatus));
 const freshToken=page.locator('.battle-unit.side-0').first(),freshId=await freshToken.getAttribute('data-unit'),freshPosition=await fieldPosition(freshToken);await clickFieldUnit(freshToken);assert.equal(await page.locator('#inspect-unit').inputValue(),freshId);assert.deepEqual(await fieldPosition(freshToken),freshPosition);assert.equal(await page.locator('.battle-unit.deploy-selected').count(),0);await page.locator('.close-button').click();
 const enemy=page.locator('.battle-unit.side-1').first(),enemyId=await enemy.getAttribute('data-unit');await clickFieldUnit(enemy);assert.equal(await page.locator('#inspect-unit').inputValue(),enemyId);assert.equal(await page.locator('.modal [data-action="deployment-select"]').count(),0);await page.locator('.close-button').click();
 await clickFieldUnit(first);assert.equal(await page.locator('#app').getAttribute('inert'),null);assert.equal(await page.locator('.modal').getAttribute('aria-modal'),'false');
 await clickFieldUnit(second);assert.equal(await page.locator('#inspect-unit').inputValue(),secondId);assert.equal(await page.locator('.modal').count(),1);
 await page.locator('.battle-inspection-more>summary').click();
 const inspected=state.battle.sides.flatMap(s=>s.units).find(u=>u.id===secondId);
 assert.equal(await page.locator('.unit-state-grid>div').filter({has:page.locator('span',{hasText:'兵种适性'})}).locator('b').innerText(),['C','B','A','S'][troopAptitude(inspected)]);
 await page.locator('.modal [data-action="unit-officer"]').click();
 assert.deepEqual(await page.locator('[data-aptitude-family]').evaluateAll(es=>es.map(e=>[e.dataset.aptitudeFamily,e.querySelector('b').textContent])),['spear','halberd','cavalry','archer','ship'].map(f=>[f,['C','B','A','S'][troopAptitude(inspected,f)]]));
 await page.screenshot({path:out+'/battle-officer-aptitudes.png',animations:'disabled'});
 await page.locator('.modal [data-action="unit-stats"]').click();
 await page.locator('.close-button').click();await page.locator('#battle-playback [data-action="show-council"],.battle-playback [data-action="show-council"]').first().click();
 const reserve=page.locator('.council-unit').first(),reserveId=await reserve.getAttribute('data-inspect');await reserve.click();assert.equal(await page.locator('#inspect-unit').inputValue(),reserveId);
 await page.locator('.battle-inspection-more>summary').click();
 await page.locator('.modal .personal-bonds [data-action="ability-reference"]').first().click();assert.ok(await page.locator('.text-detail-view').isVisible());
 await clickFieldUnit(second);assert.equal(await page.locator('#inspect-unit').inputValue(),secondId);assert.equal(await page.locator('.text-detail-view').count(),0);
 const token=page.locator('.battle-unit.side-0').first(),tokenId=await token.getAttribute('data-unit'),position=await fieldPosition(token);await clickFieldUnit(token);assert.equal(await page.locator('#inspect-unit').inputValue(),tokenId);assert.deepEqual(await fieldPosition(token),position);assert.equal(await page.locator('.battle-unit.deploy-selected').count(),0);
 await page.locator('.battle-unit.side-0').nth(2).focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#inspect-unit').inputValue(),await page.locator('.battle-unit.side-0').nth(2).getAttribute('data-unit'));
 await page.screenshot({path:out+'/battle-desktop.png',animations:'disabled'});
 await page.setViewportSize({width:844,height:390});await clickFieldUnit(first);await clickFieldUnit(second);assert.equal(await page.locator('#inspect-unit').inputValue(),secondId);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await page.screenshot({path:out+'/battle-mobile.png',animations:'disabled'});

 const campaign=newCampaign(1,'guandu-200'),strategy=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});strategy.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(strategy, (save, seedSave)=>seedSave('sango-sovereign-v2',save),serializeCampaign(campaign));await strategy.goto('http://127.0.0.1:4204/#strategy');
 await strategy.locator('[data-action="campaign-info"]').first().click();await strategy.locator('[data-action="info-menu-list"][data-kind="officer"]').click();
 const people=strategy.locator('.info-directory [data-action="campaign-info-detail"][data-kind="officer"]');assert.ok(await people.count()>2);
 const a=await people.nth(0).getAttribute('data-id'),b=await people.nth(1).getAttribute('data-id');await people.nth(0).click();
 assert.ok(await strategy.locator('#detail-source-root .info-directory').isVisible());
 await strategy.locator(`#detail-source-root [data-kind="officer"][data-id="${b}"]`).click();assert.ok((await strategy.locator('#modal-title').innerText()).includes(OFFICER_BY_ID[b].name));assert.equal(await strategy.locator('.modal').count(),1);
 await strategy.locator(`#detail-source-root [data-kind="officer"][data-id="${a}"]`).click();assert.ok((await strategy.locator('#modal-title').innerText()).includes(OFFICER_BY_ID[a].name));await strategy.screenshot({path:out+'/officers-desktop.png',animations:'disabled'});
 await strategy.setViewportSize({width:390,height:844});await strategy.locator(`#detail-source-root [data-kind="officer"][data-id="${b}"]`).click();assert.ok((await strategy.locator('#modal-title').innerText()).includes(OFFICER_BY_ID[b].name));assert.ok(await strategy.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await strategy.screenshot({path:out+'/officers-mobile.png',animations:'disabled'});await strategy.setViewportSize({width:1440,height:1000});
 const returnTop=await strategy.locator('.detail-source-body').evaluate(el=>el.scrollTop),listTop=await strategy.locator('#detail-source-root .personnel-table-wrap').evaluate(el=>{el.scrollTop=150;return el.scrollTop;});assert.ok(listTop>0);
 await strategy.locator('.close-button').click();assert.equal(await strategy.locator('#detail-source-root').innerText(),'');assert.equal(await strategy.locator('.modal-body').evaluate(el=>el.scrollTop),returnTop);assert.equal(await strategy.locator('.modal .personnel-table-wrap').evaluate(el=>el.scrollTop),listTop);assert.equal(await strategy.locator('#app').getAttribute('inert'),'');
 await strategy.locator('.close-button').click();await strategy.locator('.close-button').click();assert.equal(await strategy.locator('.modal').count(),0);
 await strategy.locator('.map-search>summary').click();await strategy.selectOption('#national-city-search','xuchang');await strategy.locator('.city-command-menu [data-action="campaign-info-detail"]').click();assert.ok((await strategy.locator('#modal-title').innerText()).includes(campaign.cities.find(c=>c.id==='xuchang').name));
 await strategy.locator('.map-search>summary').click();await strategy.selectOption('#national-city-search','chenliu');assert.equal(await strategy.locator('.modal').count(),0);await strategy.locator('.city-command-menu [data-action="campaign-info-detail"]').click();assert.ok((await strategy.locator('#modal-title').innerText()).includes(campaign.cities.find(c=>c.id==='chenliu').name));assert.equal(await strategy.locator('.modal').count(),1);await strategy.screenshot({path:out+'/cities-desktop.png',animations:'disabled'});
 const beforeDraft=await strategy.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 await strategy.locator('.close-button').click();await strategy.locator('.map-search>summary').click();await strategy.selectOption('#national-city-search','chenliu');await strategy.locator('.city-command-menu [data-group="military"]').click();await strategy.locator('.city-command-menu [data-task="draft"]').click();
 const compiled=strategy.locator('.unit-muster-name').first(),compiledId=await compiled.getAttribute('data-id');await compiled.click();assert.equal(await strategy.locator('#inspect-unit').inputValue(),compiledId);assert.ok(await strategy.locator('#detail-source-root .unit-muster,.map-command-screen .unit-muster').isVisible());await strategy.locator('.close-button').click();await strategy.locator('[data-action="campaign-command-cancel"]').click();assert.equal(await strategy.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),beforeDraft);
 const editor=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});editor.on('pageerror',e=>errors.push(e.message));const draft={battleKind:'field',gateHp:12000,terrain:'land',seed:521306,ownTeam:team,enemyTeam:[{id:'shao',type:'spear',level:5,troops:3000}]};
 await editor.addInitScript(d=>localStorage.setItem('sango-custom-draft-v46',JSON.stringify(d)),draft);await editor.goto('http://127.0.0.1:4204/');await editor.locator('[data-action="campaign-lobby"]').click();const original=await editor.evaluate(()=>localStorage.getItem('sango-custom-draft-v46'));
 await editor.locator('[data-action="scenario-setup-open"][data-team="ownTeam"]').click();await editor.locator('.unit-muster-name').first().click();assert.ok(await editor.locator('#inspect-unit').isVisible());await editor.locator('.close-button').click();await editor.locator('.modal [data-action="scenario-unit-edit"]').first().click();await editor.locator('[data-scenario-type]').selectOption('halberd');await editor.locator('.modal [data-action="scenario-setup-detail"]').first().click();assert.ok(await editor.locator('#detail-source-root [data-scenario-type]').isVisible());
 await editor.locator('.modal [data-action="unit-stats"]').click();await editor.locator('.close-button').click();assert.equal(await editor.locator('.modal [data-scenario-type]').inputValue(),'halberd');await editor.locator('.modal [data-action="scenario-setup-cancel"]').click();assert.equal(await editor.evaluate(()=>localStorage.getItem('sango-custom-draft-v46')),original);
 assert.deepEqual(errors,[]);console.log('PASS direct field/reserve/map switching, nested detail replacement, keyboard/mobile selection, preserved source lists, scroll and editor drafts, no deployment changes');
}catch(error){const pages=browser?.contexts().flatMap(c=>c.pages())||[];for(let i=0;i<pages.length;i++)await pages[i].screenshot({path:out+`/failure-${i}.png`,animations:'disabled'});console.error({errors});throw error;}finally{await browser?.close();server.kill();}
