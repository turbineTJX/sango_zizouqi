import {councilCommand,closeCouncil} from './council-ui-helpers.mjs';
import {addSaveFixture,importSaveFixture} from './save-fixture-ui-helpers.mjs';
import {chooseAssignment} from './assignment-picker-ui-helpers.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {treasureRecord,treasureOfficerRows} from '../treasures.mjs';
import {fieldFromCity} from '../tests/helpers/field-campaign.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const port=4198,base='http://127.0.0.1:'+port,out=process.env.TREASURES_UI_OUT||'outputs/treasures-ui';await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(port),SANGO_ART:'off'},stdio:'pipe',windowsHide:true});
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true}),context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'}),page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));const action=id=>page.locator('[data-action="'+id+'"]'),saved=()=>page.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
await context.addInitScript(()=>localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]})));
function fixture(){const s=newCampaign(7),c=s.cities.find(c=>c.id==='xuchang'),id=s.cities.find(c=>c.id==='chenliu').units[0].id;for(const treasureId of ['brightArmor','artOfWar']){const t=treasureRecord(s,treasureId);for(const o of treasureOfficerRows(s))if(o.unit.treasureId===treasureId)delete o.unit.treasureId;Object.assign(t,{state:'treasury',cityId:null,factionId:c.owner,holderId:null});}return {s,id};}
async function verifySelfGrant(){
 const start=newCampaign(290221,'guandu-200','cao');
 await importSaveFixture(page,serializeCampaign(start));
 await page.setViewportSize({width:1440,height:900});
 await page.reload();
 await page.locator('.national-world').waitFor();
 if(await page.getByRole('heading',{name:'战略奏报',exact:true}).isVisible())await page.locator('.modal-header [data-action="close"]').click();
 await councilCommand(page,'treasure-open');
 const sword=page.locator('[data-action="treasure-select"][data-id="blueSteel"]');
 const steps=[];
 async function record(){
  const raw=await saved();
  validateCampaign(raw);
  assert.equal(raw.campaign.scenarioId,start.campaign.scenarioId);
  assert.equal(raw.seed,start.seed);
  assert.equal(raw.campaign.day,1);
  const cao=raw.cities.flatMap(c=>c.units).find(u=>u.id==='cao');
  const item=treasureRecord(raw,'blueSteel');
  const events=raw.campaign.treasures.events.filter(e=>e.kind==='grant'&&e.treasureId===item.id);
  const nodes=raw.campaign.activity.nodes.filter(n=>n.phase==='granted'&&n.result.treasureId===item.id);
  const step={holder:item.holderId,equipment:cao.treasureIds,events:events.map(e=>e.officerId),history:nodes.map(n=>n.text)};
  steps.push(step);
  return step;
 }
 const initial=await record();
 assert.equal(initial.holder,'cao');
 assert.ok(initial.equipment.includes('blueSteel'));
 assert.deepEqual(initial.events,[]);
 assert.deepEqual(initial.history,[]);
 for(let attempt=0;attempt<2;attempt++){
  await sword.click();
  await page.locator('#treasure-recipient').click();
  await page.locator('[data-assignment-query]').fill('曹操');
  await page.locator('[data-assignment-choice="dun"]').waitFor({state:'detached'});
  await page.getByText('该武将已持有此宝物',{exact:true}).waitFor();
  const owner=page.locator('[data-assignment-choice="cao"]');
  assert.ok(await owner.isDisabled());
  await owner.click({force:true});
  assert.equal(await owner.isChecked(),false);
  assert.ok(await action('assignment-picker-confirm').isDisabled());
  if(attempt===0)await page.screenshot({path:out+'/self-grant.png',animations:'disabled'});
  await action('assignment-picker-cancel').click();
  assert.ok(await action('treasure-confirm').isDisabled());
  await action('treasure-cancel').click();
  assert.deepEqual(await record(),initial);
 }
 await sword.click();
 await chooseAssignment(page,'#treasure-recipient','dun');
 await action('treasure-confirm').click();
 const transferred=await record();
 assert.equal(transferred.holder,'dun');
 assert.ok(!transferred.equipment.includes('blueSteel'));
 assert.deepEqual(transferred.events,['dun']);
 assert.deepEqual(transferred.history,['青釭剑已授予夏侯惇。']);
 await writeFile(out+'/self-grant.json',JSON.stringify({scenario:'guandu-200',seed:start.seed,day:start.campaign.day,steps},null,2));
}
try{
 for(let i=0;i<100;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 const {s,id}=fixture();await addSaveFixture(context, (raw, seedSave)=>{if(!localStorage.getItem('treasure-ui-fixture')){seedSave('sango-sovereign-v2',raw);localStorage.setItem('treasure-ui-fixture','1');}},serializeCampaign(s));await page.goto(base+'/#strategy');await page.locator('.sovereign-hud').waitFor();await councilCommand(page,'treasure-open');await page.locator('.treasure-panel').waitFor();
 await page.locator('[data-action="treasure-select"][data-id="sunZiNotes"]').click();
 await page.locator('#treasure-recipient').click();
 const cao=page.locator('tr').filter({has:page.locator('[data-assignment-choice="cao"]')});
 assert.match(await cao.innerText(),/谋主 2 → 3/);
 await cao.locator('[data-assignment-choice]').check();await action('assignment-picker-confirm').click();
 assert.match(await page.locator('.treasure-grant').innerText(),/个人羁绊合计 7 → 8 点/);
 await action('treasure-cancel').click();
 assert.doesNotMatch(await page.locator('.treasure-panel').innerText(),/青龙偃月刀/);await page.locator('[data-action="treasure-select"][data-id="brightArmor"]').click();await chooseAssignment(page,'#treasure-recipient',id);assert.equal(await page.locator('[data-treasure-courier]').count(),0);assert.match(await page.locator('#treasure-recipient').innerText(),new RegExp(treasureOfficerRows(s).find(o=>o.unit.id===id).unit.name));await page.screenshot({path:out+'/grant-desktop.png',fullPage:true,animations:'disabled'});await action('treasure-confirm').click();
 let raw=await saved();assert.equal(raw.campaign.treasures.items.find(t=>t.id==='brightArmor').holderId,id);assert.equal(raw.cities.flatMap(c=>c.units).find(u=>u.id===id).treasureIds.includes('brightArmor'),true);
 await page.locator('[data-action="treasure-select"][data-id="artOfWar"]').click();await chooseAssignment(page,'#treasure-recipient',id);assert.match(await page.locator('.treasure-grant').innerText(),/将替换 明光铠/);await action('treasure-cancel').click();assert.equal((await saved()).cities.flatMap(c=>c.units).find(u=>u.id===id).treasureIds.includes('brightArmor'),true);
 await action('close').last().click();await closeCouncil(page);await page.locator('[data-action="map-quick-open"][data-kind="city"]').first().click();await page.locator('[data-action="map-quick-select"][data-id="chenliu"]').click();await page.locator('[data-action="map-city-commands"][data-group="personnel"]').click();await page.locator('.city-command-grid [data-action="campaign-city-personnel"]').click();await page.locator('#modal-panel-root [data-action="campaign-person-detail"][data-officer="'+id+'"]').click();await page.locator('.personal-links [data-kind="treasures"]').click();await page.locator('[data-action="treasure-open"][data-officer="'+id+'"]').click();await page.locator('[data-action="treasure-select"][data-id="artOfWar"]').click();assert.match(await page.locator('#treasure-recipient').innerText(),new RegExp(treasureOfficerRows(s).find(o=>o.unit.id===id).unit.name));await action('treasure-cancel').click();
 await page.locator('[data-action="treasure-select"][data-id="brightArmor"]').click();
 assert.equal(await page.locator('#treasure-recipient').getAttribute('data-selected'),'');
 assert.ok(await action('treasure-confirm').isDisabled());
 await action('treasure-cancel').click();
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/list-mobile.png',fullPage:true,animations:'disabled'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await page.reload();await councilCommand(page,'treasure-open');assert.match(await page.locator('.treasure-table').innerText(),/明光铠/);
 raw=await saved();fieldFromCity(raw,raw.cities.find(c=>c.units.some(u=>u.id===id)).id,{ids:[id]});await importSaveFixture(page,serializeCampaign(raw));await page.reload();await councilCommand(page,'treasure-open');assert.ok(await page.locator('[data-action="treasure-select"][data-id="brightArmor"]').isDisabled());assert.ok(await page.locator('[data-action="treasure-store"][data-id="brightArmor"]').isDisabled());assert.equal(await page.locator('.treasure-table tr').filter({has:page.locator('[data-id="brightArmor"]')}).locator('td').nth(3).innerText(),'随军锁定');await page.screenshot({path:out+'/deployed-mobile.png',fullPage:true,animations:'disabled'});
 await action('close').last().click();const customContext=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await customContext.addInitScript(()=>localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]})));const editor=await customContext.newPage();editor.on('pageerror',e=>errors.push(e.message));await editor.goto(base+'/');const editAction=id=>editor.locator('[data-action="'+id+'"]');await editAction('campaign-lobby').click();await editor.locator('[data-action="scenario-setup-open"][data-team="ownTeam"]:not([data-reinforcement])').click();await editor.locator('[data-scenario-treasure]').first().selectOption('skyHalberd');assert.equal(await editor.locator('[data-scenario-treasure]').first().inputValue(),'skyHalberd');await editor.locator('[data-scenario-treasure][data-treasure-slot="mount"]').first().selectOption('redHare');await editor.locator('[data-scenario-treasure][data-treasure-slot="other"]').first().selectOption('brightArmor');for(let i=0;i<3;i++)await editAction('scenario-setup-next').click();await editAction('scenario-setup-confirm').click();assert.equal(await editor.evaluate(()=>JSON.parse(localStorage.getItem('sango-custom-draft-v46')).ownTeam[0].treasureIds.includes('skyHalberd')),true);
 assert.deepEqual(await editor.evaluate(()=>JSON.parse(localStorage.getItem('sango-custom-draft-v46')).ownTeam[0].treasureIds),['skyHalberd','redHare','brightArmor']);
 await verifySelfGrant();
 assert.deepEqual(errors,[]);await writeFile(out+'/result.json',JSON.stringify({passed:true,grant:true,selfGrantBlocked:true,crossCityInstantGrant:true,replacementPreview:true,cancel:true,reload:true,fieldLock:true,customEditor:true,desktop:[1440,1000],mobile:[390,844],errors},null,2));console.log('Treasure UI passed: grant, self-grant protection, equip replacement review, cancel, reload, deployed lock, custom editor and mobile layout.');
}catch(e){await page.screenshot({path:out+'/failure.png',fullPage:true,animations:'disabled'});console.error(errors);throw e;}finally{await browser.close();server.kill();}
