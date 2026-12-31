import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createScenario} from '../scenarios.mjs';
import {lockDeployment,stepBattle} from '../engine.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const unit=(id,type,troops=3000)=>({id,type,troops,level:10});
const state=createScenario('custom-battle',73000009,20,null,{seed:73000009,terrain:'land',ownTeam:[unit('person-396','cavalry',6000),unit('person-646','spear',1500),unit('person-123','halberd',1500)],enemyTeam:[unit('jin','spear'),unit('yuanxia','archer'),unit('person-610','crossbow')]});
lockDeployment(state.battle);for(let i=0;i<45&&!state.battle.result;i++)stepBattle(state.battle);
const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],out='outputs/battle-info-ui';await mkdir(out,{recursive:true});page.on('pageerror',e=>errors.push(e.message));
try{
 await addSaveFixture(page,(data,seedSave)=>{
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));
  seedSave('sango-historical-battle-v1',JSON.stringify(data));
 },state);
 await page.goto('http://127.0.0.1:4173/#historical-battle');
 await page.locator('.battle-unit.side-0 .map-portrait-row').first().click({timeout:9000});
 const current=page.locator('.battle-unit-brief');
 assert.equal(await current.getAttribute('data-side'),'0');assert.match(await current.textContent(),/兵力/);
 await page.screenshot({path:out+'/unit-desktop.png',animations:'disabled'});
 for(const [width,height] of [[1280,720],[1920,1080]]){
  await page.setViewportSize({width,height});
  assert.ok(await current.locator('.capacity-line').isVisible());
  assert.equal(await current.locator('.metric-key[aria-label="战意"]').count(),1);
  assert.ok(await current.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().bottom<=innerHeight));
  await page.screenshot({path:out+'/unit-'+width+'.png',animations:'disabled'});
 }
 await page.setViewportSize({width:1440,height:1000});
 await page.locator('#inspect-unit').selectOption('jin');assert.equal(await current.getAttribute('data-side'),'1');
 await page.locator('.modal [data-action="unit-officer"]').click();
 assert.match(await page.locator('[data-battle-info="current"]').textContent(),/敌军[\s\S]*位置/);
 assert.equal(await page.locator('.affiliation-links').count(),0);
 await page.locator('.modal [data-action="unit-stats"]').click();
 await page.locator('.modal .battle-brief-tactic').first().click();
 assert.match(await page.locator('.text-detail-view').innerText(),/施放次数[\s\S]*施放情况/);
 await page.screenshot({path:out+'/tactic-desktop.png',animations:'disabled'});
 await page.setViewportSize({width:844,height:390});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/tactic-mobile.png',animations:'disabled'});
 await page.locator('.modal-footer [data-action="close"]').click();
 assert.equal(await current.count(),1);assert.equal(await page.locator('#inspect-unit').inputValue(),'jin');
 await page.screenshot({path:out+'/unit-mobile.png',animations:'disabled'});
 assert.deepEqual(errors,[]);await writeFile(out+'/result.json',JSON.stringify({passed:true,errors},null,2));console.log('Battle info UI passed: both sides, unit/officer/tactic navigation, desktop and mobile.');
}finally{await browser.close();}
