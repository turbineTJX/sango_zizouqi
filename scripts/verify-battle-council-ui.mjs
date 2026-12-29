import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {importSaveFixture} from './save-fixture-ui-helpers.mjs';
import {deployUnit,validateSave} from '../engine.mjs';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
export async function verifyCouncil({port,out},verify){
 const d=defaultCustomBattle();d.ownTeam=Object.keys(OFFICER_BY_ID).filter(id=>id!=='shao').slice(0,10).map(id=>({id,type:'spear',level:5,troops:3000}));
 const url=process.env.SANGO_URL||'http://127.0.0.1:'+(process.env.SANGO_PORT||port)+'/';
 const server=process.env.SANGO_URL||process.env.SANGO_PORT?null:spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},stdio:'pipe',windowsHide:true});
 let browser,page;
 try{
  if(server)await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(Error('server '+c)));});
  await mkdir(out,{recursive:true});
  browser=await chromium.launch({channel:'msedge',headless:true});
  page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const hoverPortrait=async el=>{const r=await el.boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);return el;};
  const dragToPortrait=async(from,to)=>{const a=await from.boundingBox(),b=await to.boundingBox();await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(a.x+a.width/2+8,a.y+a.height/2,{steps:2});await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:12});await page.mouse.up();};
  await page.addInitScript(d=>{localStorage.setItem('sango-custom-draft-v46',JSON.stringify(d));localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));},d);
  await page.goto(url);await page.locator('[data-action="campaign-lobby"]').click();
  assert.match(await page.locator('.custom-team').first().innerText(),/10 \/ 10/);
  const atlas=await page.locator('.historical-library .battle-atlas').first().elementHandle();
  await page.locator('[data-custom-option="battleKind"]').selectOption('defense');await page.locator('[data-custom-option="gateHp"]').fill('18000');await page.locator('[data-custom-option="gateHp"]').press('Tab');
  assert.ok(await atlas.evaluate(node=>node.isConnected),'editing a battle keeps the historical maps mounted');
  assert.equal(await page.locator('[data-custom-option="gateHp"]').inputValue(),'18000');
  await page.locator('[data-action="launch-custom"]').click();
  assert.equal(await page.locator('.combat-preview th').filter({hasText:/^出阵$/}).count(),0);
  assert.equal(await page.locator('.combat-preview td').filter({hasText:/^(首发|后备|候补)$/}).count(),0);
  assert.equal(await page.locator('[data-action="scenario-launch-confirm"]').innerText(),'进入布阵');
  assert.ok(await page.locator('[data-action="scenario-launch-confirm"]').isEnabled());
  await page.locator('[data-action="scenario-launch-confirm"]').click();
  assert.equal(await page.locator('#council-tactic').count(),0);assert.ok(await page.locator('#deployment-bench').isVisible());assert.ok(await page.locator('#deployment-guide').isHidden());assert.equal(await page.locator('.council-unit').count(),4);
  await waitForModels(page);
  const result=await verify(page,{hoverPortrait,dragToPortrait});
  assert.deepEqual(errors,[]);
  console.log(result);
 }catch(e){await page?.screenshot({path:out+'/failure.png',animations:'disabled'});throw e;}finally{await browser?.close();server?.kill();}
}

async function waitForModels(page){
 await page.waitForFunction(()=>{const b=document.querySelector('#battle-board');return b?.dataset.modelStatus==='ready'&&Number(b.dataset.modelCount)>=b.querySelectorAll('[data-unit]').length;});
 await page.locator('#battle-board').evaluate(async el=>{await Promise.all([...el.querySelectorAll('img')].map(img=>img.complete?null:new Promise(ok=>{img.addEventListener('load',ok,{once:true});img.addEventListener('error',ok,{once:true});})));await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));});
}

async function checkMobileCaptions(page,{crowded}){
 await page.waitForFunction(()=>document.querySelector('#battle-board.stacked-captions')?.dataset.modelStatus==='ready');
 await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
 const markers=await page.locator('.battle-unit').evaluateAll(els=>els.map(el=>{
  const r=el.getBoundingClientRect(),c=el.querySelector('.unit-map-caption').getBoundingClientRect();
  const bars=[...el.querySelectorAll('.map-health-bar>i,.map-intent-pips>i')];
  return {id:el.dataset.unit,x:r.left+r.width/2,y:r.top+r.height/2,left:c.left,right:c.right,top:c.top,bottom:c.bottom,
   bars:bars.filter(bar=>bar.parentElement.offsetWidth&&bar.parentElement.offsetHeight).length};
 }));
 assert.equal(markers.length,7);
 for(const m of markers){
  assert.equal(m.bars,2,m.id);
  if(!crowded)assert.ok(m.bottom<m.y,'every unit keeps its two bars above the model center: '+JSON.stringify(m));
  // Dense ranks can place a caption directly below the unit to avoid covering another face.
  assert.ok(m.bottom<m.y||m.top>m.y,m.id+' caption clears its model center');
  assert.ok(m.left<=m.x&&m.right>=m.x&&Math.min(Math.abs(m.bottom-m.y),Math.abs(m.top-m.y))<m.bottom-m.top,m.id+' caption stays close');
  for(const other of markers)if(other!==m){
   assert.ok(m.right<=other.left||m.left>=other.right||m.top>=other.bottom||m.bottom<=other.top,m.id+' overlaps '+other.id);
   assert.ok(other.x<m.left||other.x>m.right||other.y<m.top||other.y>m.bottom,m.id+' covers '+other.id);
  }
 }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await verifyCouncil({port:4203,out:'outputs/battle-council'},async(page,{hoverPortrait,dragToPortrait})=>{
 const battleSave=()=>page.evaluate(async()=>{const {readSavedGame}=await import('/save-storage.mjs');return readSavedGame('sango-historical-battle-v1');}),beforeOverlay=await battleSave();
 const overlayLayout=()=>page.evaluate(()=>{const layout=document.querySelector('.battle-layout').getBoundingClientRect(),stage=document.querySelector('.arena-stage').getBoundingClientRect(),board=document.querySelector('#battle-board').getBoundingClientRect();return {fullWidth:Math.abs(stage.width-layout.width)<2,fieldHeight:board.height,screenHeight:innerHeight};});
 assert.equal((await overlayLayout()).fullWidth,true,'floating bonds reserve no side columns');assert.ok(await page.locator('.roster-side-1').isHidden());
 await page.locator('#battle-bond-side').click();assert.ok(await page.locator('.roster-side-0').isHidden());assert.ok(await page.locator('.roster-side-1').isVisible());
 await page.locator('#battle-bonds-toggle').click();assert.ok(await page.locator('#battle-bond-panel').isHidden());assert.equal(await page.locator('#battle-bonds-toggle').getAttribute('aria-expanded'),'false');
 await page.locator('#battle-bonds-toggle').click();await page.locator('#battle-bond-side').click();assert.ok(await page.locator('.roster-side-0').isVisible());assert.equal(await battleSave(),beforeOverlay,'bond viewing never changes the save');
 await page.mouse.move(0,0);
 await page.screenshot({path:'outputs/battle-council/bond-overlay-desktop.png',animations:'disabled'});
 await page.setViewportSize({width:844,height:390});await page.waitForFunction(()=>{const b=document.querySelector('#battle-board').getBoundingClientRect();return b.height>330;});
 assert.ok((await overlayLayout()).fieldHeight/390>.85,'the mobile battlefield takes most of the screen height');
 await checkMobileCaptions(page,{crowded:true});
 await page.screenshot({path:'outputs/battle-council/bond-overlay-mobile.png',animations:'disabled'});await page.setViewportSize({width:1440,height:1000});
 assert.equal(await page.locator('.reserve-bench .unit-nameplate .portrait.small').count(),4);assert.equal(await page.locator('.reserve-bench .label-health,.reserve-bench .label-intent').count(),8);
 const reservePortrait=await page.locator('.reserve-bench .portrait').first().boundingBox(),fieldPortrait=await page.locator('.battle-unit.side-0 .map-portrait-row .portrait').first().boundingBox();assert.ok(reservePortrait.width>=18&&reservePortrait.height>=22);assert.ok(fieldPortrait.width>=40&&fieldPortrait.height>=40);
 const card=page.locator('.council-unit').first(),reserveId=await card.getAttribute('data-council-unit'),reserveName=(await card.getAttribute('title')).split('，')[0],beforeBonds=await page.locator('#battle-bonds').innerText();
 await card.click();assert.equal(await page.locator('#inspect-unit').inputValue(),reserveId);assert.equal(await page.locator('[data-action="battle-inspection-resume"]').count(),0,'inspection cannot bypass prebattle confirmation');assert.equal(await page.locator('#modal-title').innerText(),'部队属性');assert.equal(await page.locator('#inspect-unit option:checked').innerText(),reserveName.trim());assert.match(await page.locator('.battle-info-current').innerText(),/后备待命|尚未抵达/);assert.doesNotMatch(await page.locator('.modal').innerText(),/在场羁绊/);assert.equal(await page.locator('.modal .personal-bonds').count(),1);
 await page.screenshot({path:'outputs/battle-council/reserve-details.png',animations:'disabled'});await page.locator('.close-button').click();assert.equal(await page.locator('#battle-bonds').innerText(),beforeBonds);
 await page.locator(`[data-council-unit="${reserveId}"] .portrait`).click();assert.equal(await page.locator('#inspect-unit').inputValue(),reserveId);await page.locator('.close-button').click();
 await (await hoverPortrait(page.locator('.battle-unit.side-0 .map-portrait-row').first())).click();assert.doesNotMatch(await page.locator('.modal').innerText(),/在场羁绊/);await page.locator('.close-button').click();
 const moved=await page.locator('.council-unit').nth(3).getAttribute('data-council-unit');await page.locator('.council-unit').nth(3).dragTo(page.locator('.council-unit').nth(2));assert.equal(await page.locator('.council-unit').nth(2).getAttribute('data-council-unit'),moved);assert.ok(await page.locator('#deployment-bench').isVisible());assert.equal(await page.locator('#council-tactic').count(),0);
 const onField=page.locator('.battle-unit.side-0').first();const swapped=await onField.getAttribute('data-unit');
 await dragToPortrait(page.locator('.council-unit').nth(2),page.locator('[data-unit="'+swapped+'"] .map-portrait-row'));assert.equal(await page.locator('[data-action="deployment-confirm"]').count(),0);assert.equal(await page.locator('.battle-unit.side-0').count(),6);assert.ok(await page.locator('[data-council-unit="'+swapped+'"]').count());
 await (await hoverPortrait(page.locator('.battle-unit.side-0 .map-portrait-row').first())).dragTo(page.locator('[data-reserve-bench]'));assert.equal(await page.locator('[data-action="deployment-confirm"]').count(),0);assert.equal(await page.locator('.battle-unit.side-0').count(),5);
 const previewReserve=async y=>{await page.locator('.council-unit').first().click();await page.locator('[data-action="deployment-select"]').click();await page.locator('[data-deploy-x="0"][data-deploy-y="'+y+'"]').click();};
 await previewReserve(0);await page.locator('[data-action="deployment-confirm"]').click();
 const sixStarters=await battleSave();
 await previewReserve(1);assert.ok(await page.locator('[data-action="deployment-confirm"]').isDisabled());
 assert.equal(await page.locator('.battle-unit.side-0').count(),6);assert.equal(await battleSave(),sixStarters);
 await page.locator('[data-action="deployment-cancel"]').click();
 await page.screenshot({path:'outputs/battle-council/desktop.png',animations:'disabled'});await page.setViewportSize({width:844,height:390});await page.screenshot({path:'outputs/battle-council/mobile.png',fullPage:true,animations:'disabled'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 const mobileCard=page.locator('.council-unit').first(),mobileId=await mobileCard.getAttribute('data-council-unit');assert.ok((await mobileCard.boundingBox()).height>=44);await mobileCard.click();assert.equal(await page.locator('#inspect-unit').inputValue(),mobileId);assert.doesNotMatch(await page.locator('.modal').innerText(),/在场羁绊/);await page.screenshot({path:'outputs/battle-council/mobile-reserve-details.png',animations:'disabled'});await page.locator('.close-button').click();
 await page.locator('[data-action="pause"]').first().click();assert.ok(await page.locator('#deployment-guide').isHidden());assert.ok(await page.locator('#deployment-bench').isHidden());
 // In an open formation on the same mobile board all seven labels must be above their units.
 const spread=JSON.parse(beforeOverlay);
 const field=spread.battle.sides[0].units.filter(u=>u.status==='active');
 field.forEach((u,i)=>assert.equal(deployUnit(spread.battle,u.id,2*(i%3),i<3?3:6),null));
 validateSave(structuredClone(spread));
 await importSaveFixture(page,spread);
 await waitForModels(page);
 await checkMobileCaptions(page,{crowded:false});
 await page.screenshot({path:'outputs/battle-council/open-ranks-mobile.png',animations:'disabled'});
 return 'Council UI passed: ten units, defending scene, order, desktop/mobile, battle lock and open/crowded captions.';
});
