import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {BUILTIN_SCENARIOS,NATIONAL_SCENARIOS,NATIONAL_FACTIONS,nationalWorld,nationalRoster} from '../national-scenarios.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const port='4231',out='outputs/reference-scenarios';await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'off'},stdio:'pipe',windowsHide:true});let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(Error('server '+c)));});
 browser=await chromium.launch({channel:'msedge',headless:true});const errors=[],checks=[];
 const samples={'yellow-184':'force-29','coalition-190':'cao','warlords-194':'sunce','guandu-200':'force-2','red-cliffs-208':'sunquan','hanzhong-219':'force-2','nanzhong-225':'force-27','jiange-263':'liushan','all-heroes-251':'force-18'};
 for(const spec of NATIONAL_SCENARIOS){
  const page=await browser.newPage({viewport:{width:1440,height:1050}});page.on('pageerror',e=>errors.push(e.message));await page.goto(`http://127.0.0.1:${port}/`);await page.locator('[data-action="strategy"]').click();await page.locator('.scenario-ribbon').first().waitFor();
  assert.equal(await page.locator('[data-action="select-national-scenario"]').count(),BUILTIN_SCENARIOS.length);
  const ribbon=page.locator(`[data-scenario="${spec.id}"]`),preview=page.locator('.scenario-landscape');
  console.log(spec.name);
  await ribbon.focus();
  assert.equal(await preview.getAttribute('data-scenario-preview'),spec.id);
  assert.equal(await ribbon.getAttribute('aria-current'),'true');
  assert.equal(await ribbon.evaluate(el=>!!el.closest('.scenario-timeline')),spec.kind==='historical');
  assert.equal(await preview.locator('.scenario-story p').first().innerText(),spec.description);
  if(spec.kind==='historical')assert.ok((await preview.locator('.scenario-change').innerText()).includes(spec.change));
  else assert.equal(await preview.locator('.scenario-change').count(),0);
  const people=(await preview.locator('.scenario-people dd').allTextContents()).map(Number);
  await ribbon.click();
  assert.equal(await page.locator('.force-showcase .scenario-story p').first().innerText(),spec.description);
  assert.equal(await page.locator('.ruler-strip [data-faction]').count(),spec.factions.length);assert.equal(await page.locator('[data-action="launch-national"]').isDisabled(),true);
  assert.equal(await page.locator('[data-selection-city="chenliu"]').getAttribute('data-city-size'),'large');
  assert.equal(await page.locator('[data-selection-city="chenliu"] > rect').count(),1);
  const faction=samples[spec.id]||spec.factions[0],button=page.locator(`.ruler-strip [data-faction="${faction}"]`);await button.scrollIntoViewIfNeeded();await button.click();assert.equal(await page.locator('.force-summary h2').innerText(),NATIONAL_FACTIONS[faction].name);
  const world=nationalWorld(spec.id),roster=nationalRoster(spec.id,world.cities);assert.equal(await page.locator('.force-numbers b').first().innerText(),String(world.cities.filter(c=>c.owner===faction).length));assert.equal(await page.locator('.force-numbers b').last().innerText(),String(roster.filter(o=>o.faction===faction).length));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await page.screenshot({path:`${out}/${spec.id}-faction.png`,fullPage:true});
  await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  if(spec.layout==='reference'){
   const last=page.locator('.ruler-strip [data-faction]').last();await last.scrollIntoViewIfNeeded();await last.click();assert.equal(await last.getAttribute('aria-pressed'),'true');await button.scrollIntoViewIfNeeded();await button.click();await page.screenshot({path:`${out}/all-rulers-mobile.png`,fullPage:true});
  }
  await page.locator('[data-action="launch-national"]').click();await page.locator('.national-world').waitFor();
  const saved=await page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));assert.equal(saved.campaign.scenarioId,spec.id);assert.equal(saved.campaign.playerFaction,faction);
  // The map only renders visible nodes at local zoom. Check the entire saved world.
  assert.deepEqual(saved.cities.map(c=>[c.id,c.owner]),world.cities.map(c=>[c.id,c.owner]));
  assert.deepEqual(saved.junctions.map(c=>c.id),world.junctions.map(c=>c.id));
  const posted=[...saved.cities.flatMap(c=>c.units.map(u=>[u.id,c.id,u.troops])),...saved.campaign.idle.map(o=>[o.unit.id,o.location,o.unit.troops])];
  assert.deepEqual(posted.sort(),roster.map(o=>[o.id,o.cityId,o.troops]).sort());
  if(spec.kind==='historical')assert.deepEqual(people,[posted.length,...['FREE','NOT_DEBUTED'].map(status=>saved.campaign.domestic.people.filter(p=>p.status===status).length)]);
  await page.setViewportSize({width:1440,height:1050});await page.locator('[data-map-view="national"]').click();assert.equal(await page.locator('.national-world [data-city="chenliu"]').getAttribute('data-city-size'),'large');await page.screenshot({path:`${out}/${spec.id}-map.png`});
  await page.reload();await page.locator('.national-world').waitFor();assert.equal(await page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign.playerFaction),faction);
  checks.push({scenario:spec.id,rulers:spec.factions.length,officers:roster.length,player:faction});await page.close();
 }
 const page=await browser.newPage({viewport:{width:1440,height:1050},hasTouch:true});
 await page.goto(`http://127.0.0.1:${port}/`);await page.locator('[data-action="strategy"]').click();
 await page.locator('.scenario-ribbon').first().waitFor();
 const latest=page.locator('.scenario-timeline .scenario-ribbon').last(),id=await latest.getAttribute('data-scenario');
 const spec=NATIONAL_SCENARIOS.find(s=>s.id===id);
 await page.screenshot({path:`${out}/scenario-list.png`,animations:'disabled'});
 for(const [width,height] of [[390,844],[844,390]]){
  await page.setViewportSize({width,height});
  await latest.tap();
  assert.ok((await page.locator('.force-showcase .scenario-change').innerText()).includes(spec.change));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await page.locator('[data-action="national-back"]').tap();
  assert.equal(await latest.getAttribute('aria-current'),'true');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await page.screenshot({path:`${out}/scenario-list-${width}.png`,animations:'disabled'});
 }
 await latest.tap();
 await page.locator('#national-observer').check();
 await page.locator('.ruler-strip button').last().tap();
 await page.locator('[data-action="launch-national"]').tap();
 await page.locator('.national-world').waitFor();
 const observed=await page.evaluate(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).campaign);
 assert.equal(observed.scenarioId,spec.id);
 assert.equal(observed.playerFaction,spec.factions.at(-1));
 assert.equal(observed.allAI,true);
 await page.close();
 assert.deepEqual(errors,[]);await writeFile(`${out}/result.json`,JSON.stringify({passed:true,checks,errors},null,2));console.log(`PASS all ${checks.length} scenarios: timeline, source numbers, faction selection, mobile scrolling, real launch and reload`);
}finally{await browser?.close();server.kill();}
