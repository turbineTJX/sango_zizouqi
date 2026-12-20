import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {lockDeployment,stepBattle,COMMAND_RESOURCE} from '../engine.mjs';
import {createScenario} from '../scenarios.mjs';
import {importSaveFixture} from './save-fixture-ui-helpers.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const port=4198,server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},stdio:'pipe',windowsHide:true});let browser;
try{
 await new Promise((resolve,reject)=>{server.stdout.on('data',resolve);server.on('error',reject);});
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const entry=id=>({id,type:'spear',troops:3000,level:5});const s=createScenario('custom-battle',4511,20,null,{seed:4511,terrain:'land',ownTeam:[entry('person-164'),entry('person-668')],enemyTeam:[entry('shao'),entry('wen'),entry('yan')],ownTeamRoles:{leader:'person-164',advisor:'person-668'}});lockDeployment(s.battle);s.battle.commandProgress=COMMAND_RESOURCE.capacity;
 const wounded=s.battle.sides[0].units.find(u=>u.status==='active');wounded.hp-=500;wounded.battleDamage+=500;
 await page.addInitScript(()=>localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0})));
 const load=async game=>{
  await importSaveFixture(page,game);
  if(await page.getByRole('dialog',{name:'设置',exact:true}).isVisible())await page.keyboard.press('Escape');
 };
 await page.goto(`http://127.0.0.1:${port}`);await load(s);
 await page.locator('[data-action="choose-stratagem"]').click();await page.locator('[data-command="zhou-redcliffs"]').click();assert.equal(await page.locator('#stratagem-area-controls').isVisible(),true);
 const b=await page.locator('#battle-board').boundingBox(),u=s.battle.sides[1].units.find(u=>u.status==='active');
 const x=b.x+(u.x+(u.y&1)*.5+.5)/14.5*b.width,y=b.y+(u.y*.75+.5)/6.25*b.height;
 const saved=()=>page.evaluate(async()=>{const {AUTOMATIC_KEYS,readSavedGame}=await import('/save-storage.mjs');return JSON.stringify(await Promise.all(AUTOMATIC_KEYS.map(key=>readSavedGame(key))));}),beforeDraft=await saved();
 await page.locator('.battle-unit.side-1[data-unit="'+u.id+'"] .map-portrait-row').click();assert.equal(await page.locator('#inspect-unit').count(),0);assert.equal(await page.locator('#stratagem-area-overlay rect').count(),1);assert.equal(await saved(),beforeDraft);const hits=await page.locator('#stratagem-area-overlay .area-hit').count();assert.ok(hits>0);assert.equal(await page.locator('.battle-unit.stratagem-affected').count(),hits);assert.equal(await page.locator('.battle-unit.stratagem-affected .unit-map-caption').count(),hits);
 await page.locator('[data-area-action="rotate"]').click();assert.equal(await page.locator('#stratagem-area-overlay rect').getAttribute('width'),'3');
 await mkdir('outputs/area-ui',{recursive:true});await page.screenshot({path:'outputs/area-ui/rectangle.png'});
 await page.setViewportSize({width:844,height:390});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await page.locator('#stratagem-area-controls').screenshot({path:'outputs/area-ui/mobile-selection.png'});await page.setViewportSize({width:1440,height:1100});
 await page.locator('[data-area-action="cancel"]').click();assert.equal(await page.locator('.stratagem-affected').count(),0);await page.locator('[data-action="choose-stratagem"]').click();assert.equal(await page.locator('[data-command="zhou-redcliffs"]').isEnabled(),true);
 await page.locator('[data-command="heal"]').click();await page.mouse.click(x,y);assert.equal(await page.locator('#stratagem-area-overlay circle').count(),1);assert.equal(await page.locator('[data-area-action="confirm"]').isDisabled(),true);await page.keyboard.press('Escape');assert.equal(await page.locator('.stratagem-affected').count(),0);
 await page.locator('[data-action="choose-stratagem"]').click();await page.locator('[data-command="zhou-redcliffs"]').click();await page.mouse.click(x,y);await page.locator('[data-area-action="confirm"]').click();assert.equal(await page.locator('#stratagem-area-controls').isHidden(),true);
 await page.locator('[data-action="choose-stratagem"]').click();assert.equal(await page.locator('[data-command="zhou-redcliffs"]').isDisabled(),true);await page.keyboard.press('Escape');
 await page.setViewportSize({width:844,height:390});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await page.screenshot({path:'outputs/area-ui/mobile.png'});
 const control=createScenario('custom-battle',4512,20,null,{seed:4512,terrain:'land',ownTeam:['person-246','person-290'].map(entry),enemyTeam:['shao','wen','yan'].map(entry),ownTeamRoles:{leader:'person-246',advisor:'person-290'}});
 lockDeployment(control.battle);
 while(!control.battle.result&&control.battle.commandProgress<COMMAND_RESOURCE.capacity)stepBattle(control.battle);
 assert.ok(!control.battle.result);await load(control);
 await page.locator('#command-cue').click();await page.locator('[data-command="disrupt"]').click();
 await page.locator('.battle-unit.side-1[data-unit="shao"] .map-portrait-row').click();
 const targets=await page.locator('.battle-unit.stratagem-affected').evaluateAll(rows=>rows.map(row=>row.dataset.unit));
 assert.ok(targets.includes('shao'));
 assert.equal(await page.locator('#stratagem-area-controls [role=status]').innerText(),'敌军 '+targets.length+' 队');
 await page.locator('[data-area-action="confirm"]').click();
 await page.waitForFunction(async ids=>{
  const {readSavedGame,HISTORY_SAVE_KEY}=await import('/save-storage.mjs');
  const battle=JSON.parse(await readSavedGame(HISTORY_SAVE_KEY)).battle;
  const stunned=battle.sides[1].units.filter(u=>u.statuses?.stun?.sourceCommand==='disrupt');
  return stunned.length===ids.length&&stunned.every(u=>ids.includes(u.id));
 },targets);
 // The cast briefly retains its targets after the selection overlay closes.
 await page.locator('.battle-unit.stratagem-affected').first().waitFor({state:'detached',timeout:6000});
 assert.deepEqual(errors,[]);console.log('Area UI: preview, rotate, cancel, circle, confirm, resources, saved stun targets, landscape and no JS errors passed');
}finally{await browser?.close();server.kill();}
