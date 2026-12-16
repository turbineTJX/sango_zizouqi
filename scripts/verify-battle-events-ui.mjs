import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {defaultCustomBattle,validateCustomBattle,swapCustomBattle} from '../custom-battle.mjs';
import {battleSupplyPenalty} from '../unit-stats.mjs';
import {setStatus} from '../tactics.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {lockDeployment,stepBattle,validateSave} from '../engine.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4223'},stdio:'pipe',windowsHide:true});
const output='outputs/historical-reinforcements/events-ui';mkdirSync(output,{recursive:true});let browser,page;
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
 browser=await chromium.launch({channel:'msedge',headless:true});page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const action=id=>page.locator(`[data-action="${id}"]`);
 await page.addInitScript(()=>localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]})));
 await page.goto('http://127.0.0.1:4223/');await action('campaign-lobby').click();await page.locator('[data-history="guandu"]').click();
 const field=(key,i=0)=>page.locator(`[data-custom-event="${key}"][data-index="${i}"]`),saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sango-custom-draft-v46')));
 assert.doesNotMatch(await page.locator('.custom-battle').innerText(),/·/);
 assert.equal(await field('kind').count(),1);assert.equal(await page.locator('[data-custom-event="kind"]').count(),2);assert.ok(!(await page.locator('.historical-library').innerText()).includes('NaN'));
 const reviewModal=page.locator('.modal'),eventRows=reviewModal.locator('.battle-schedule li');
 const checkLayout=async()=>{
  await page.evaluate(()=>document.fonts.ready);
  await page.locator('#toast.show').waitFor({state:'hidden'});
  assert.ok(await reviewModal.locator('.modal-body,.troop-budget,.battle-schedule li,.briefing-army-heading').evaluateAll(nodes=>nodes.every(el=>el.scrollWidth<=el.clientWidth+1)));
  assert.doesNotMatch(await reviewModal.innerText(),/·|undefined|NaN/);
 };
 const history=page.locator('.historical-map-card').filter({has:page.locator('[data-history="guandu"]')});
 await history.locator('summary').click();
 const details=await history.locator('details').innerText();
 assert.match(details,/断粮/);assert.match(details,/伏兵突袭/);assert.doesNotMatch(details,/失阵/);
 const source=await saved(),rosters=page.locator('.custom-battle .army-roster');
 const expected=[source.ownTeam,source.enemyTeam,...source.reinforcements.map(a=>a.team)];
 assert.deepEqual(await rosters.evaluateAll(rows=>rows.map(row=>Array.from(row.querySelectorAll('[data-art-portrait]'),el=>el.dataset.artPortrait))),expected.map(team=>team.map(u=>u.id)));
 assert.equal(await rosters.locator('.roster-name').count(),expected.flat().length);
 assert.equal(await page.locator('.custom-events .event-status').count(),1);
 await page.evaluate(()=>document.fonts.ready);
 await page.locator('#toast.show').waitFor({state:'hidden'});
 await history.screenshot({path:output+'/history.png',animations:'disabled'});
 for(const width of [844,390,320]){
  await page.setViewportSize({width,height:width>600?390:844});
  assert.ok(await history.locator('details,details p,table').evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  if(width===390)await history.screenshot({path:output+'/history-mobile.png',animations:'disabled'});
 }
 await page.setViewportSize({width:1440,height:1000});
 await action('launch-custom').click();await checkLayout();
 assert.equal(await eventRows.count(),2);
 assert.equal(await eventRows.first().locator('.army-flag').innerText(),'袁绍军');
 assert.equal(await eventRows.locator('.event-status').count(),1);
 assert.ok(await eventRows.locator('[role="img"][aria-label="混乱"] svg').isVisible());
 await reviewModal.screenshot({path:output+'/review-guandu.png',animations:'disabled'});
 await action('close').first().click();
 await page.locator('[data-history="xiapi"]').click();await action('launch-custom').click();await checkLayout();
 assert.equal(await eventRows.first().locator('.army-flag').innerText(),'吕布守军');
 assert.deepEqual(await reviewModal.locator('.troop-budget strong').allTextContents(),['38,000','38,000','0']);
 await reviewModal.screenshot({path:output+'/review-xiapi.png',animations:'disabled'});
 await page.setViewportSize({width:844,height:390});await checkLayout();
 await reviewModal.screenshot({path:output+'/review-landscape.png',animations:'disabled'});
 await action('close').first().click();await page.setViewportSize({width:1440,height:1000});
 await page.locator('[data-history="guandu"]').click();
 await field('tick').fill('3');await field('tick').press('Tab');await field('side').selectOption('0');await field('kind').selectOption('supply-cut');
 await field('duration').fill('2');await field('duration').press('Tab');let d=await saved();validateCustomBattle(d);assert.deepEqual(d.events[0],{kind:'supply-cut',side:0,tick:72,duration:48});
 const before=structuredClone(d);await action('custom-swap').click();assert.deepEqual(await saved(),swapCustomBattle(before));
 await page.locator('[data-action="custom-event-remove"][data-index="1"]').click();await action('custom-event-add').click();assert.equal((await saved()).events.length,2);await page.locator('[data-action="custom-event-remove"][data-index="1"]').click();
 await page.reload();await action('campaign-lobby').click();assert.equal(await field('kind').inputValue(),'supply-cut');assert.equal(await field('tick').inputValue(),'3');assert.equal(await field('duration').inputValue(),'2');assert.equal(await field('side').inputValue(),'1');
 await page.locator('.custom-events').screenshot({path:output+'/editor-desktop.png',animations:'disabled'});
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await page.locator('.custom-events').screenshot({path:output+'/editor-mobile.png',animations:'disabled'});
 await action('launch-custom').click();await checkLayout();
 assert.equal(await eventRows.count(),1);
 assert.deepEqual(await eventRows.locator(':scope > *').allTextContents(),['断粮','曹军','开战后 3 天','持续 2 天']);
 assert.match(await reviewModal.innerText(),/淳于琼队被消灭后/);
 await page.locator('.modal').screenshot({path:output+'/review-mobile.png',animations:'disabled'});
 const draft=defaultCustomBattle();draft.ownTeam=[{id:'yu',type:'spear',troops:5000,level:10}];draft.enemyTeam=[{id:'shao',type:'spear',troops:5000,level:10}];
 draft.events=[{kind:'supply-cut',side:1,tick:24,duration:48},{kind:'ambush',side:1,tick:24,duration:24}];draft.reinforcements=[{side:0,name:'日期检查后援',tick:26,team:[{id:'cao',type:'spear',troops:3000,level:10}]}];
 // Isolate control immunity from the army-wide supply penalty.
 const protectedBattle=generateBattle(draft).battle;lockDeployment(protectedBattle);
 for(let n=0;n<23;n++)stepBattle(protectedBattle);
 setStatus(protectedBattle,protectedBattle.sides[1].units[0],'resolve',2);
 assert.ok(protectedBattle.sides[1].units[0].statuses.resolve.until>24);
 stepBattle(protectedBattle);
 const protectedUnit=protectedBattle.sides[1].units[0];
 assert.equal(battleSupplyPenalty(protectedUnit,protectedBattle),.35);assert.equal(protectedUnit.statuses.hunger,undefined);assert.equal(protectedUnit.statuses.confuse,undefined);assert.equal(protectedUnit.statuses.disrupted,undefined);

 // On day three the same roster is vulnerable. Check impact, then play the untouched save through arrival.
 for(const event of draft.events)event.tick=72;
 draft.reinforcements[0].tick=74;
 const fixture=generateBattle(draft);lockDeployment(fixture.battle);for(let n=0;n<71;n++)stepBattle(fixture.battle);assert.equal(fixture.battle.tick,71);validateSave(fixture);
 const impact=structuredClone(fixture.battle);stepBattle(impact);
 const effects=impact.sides[1].units[0].statuses;
 assert.ok(effects.confuse&&!effects.hunger&&!effects.disrupted);assert.equal(battleSupplyPenalty(impact.sides[1].units[0],impact),.35);
 const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'}),battle=await context.newPage();battle.on('pageerror',e=>errors.push(e.message));
 await battle.addInitScript(()=>{
  localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
 });
 await addSaveFixture(battle, (raw, seedSave)=>{if(!sessionStorage.getItem('events-fixture')){seedSave('sango-historical-battle-v1',raw);sessionStorage.setItem('events-fixture','1');}},JSON.stringify(fixture));
 await battle.goto('http://127.0.0.1:4223/#historical-battle');await battle.locator('[data-action="pause"]').first().click();await battle.locator('[data-action="battle-reinforcement-council"]').waitFor();
 const getBattle=()=>battle.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-historical-battle-v1')));let s=await getBattle();validateSave(s);assert.equal(s.battle.tick,74);assert.ok(s.battle.battleEvents.every(e=>e.triggeredAt===72));assert.equal(s.battle.logs.filter(l=>l.text.includes('事件触发')).length,2);
 const enemy=s.battle.sides[1].units[0];assert.equal(battleSupplyPenalty(enemy,s.battle),.35);assert.ok(enemy.statuses.confuse);assert.ok(!enemy.statuses.disrupted&&!enemy.statuses.hunger);
 await battle.locator('[data-action="battle-reinforcement-council"]').click();await battle.reload();s=await getBattle();validateSave(s);assert.equal(s.battle.tick,74);assert.ok(s.battle.battleEvents.every(e=>e.triggeredAt===72));
 await battle.screenshot({path:output+'/date-trigger.png',fullPage:true,animations:'disabled'});assert.deepEqual(errors,[]);
 console.log('PASS historical dates, event editing/add/remove, complete swap, reload, review, desktop/mobile, actual timed debuffs and saved reinforcement council');
}catch(e){if(page)await page.screenshot({path:output+'/failure.png',fullPage:true,animations:'disabled'});throw e;}
finally{await browser?.close();server.kill();}
