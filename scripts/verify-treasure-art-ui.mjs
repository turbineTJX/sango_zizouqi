import {closeCouncil,councilCommand} from './council-ui-helpers.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {treasureOfficerRows,grantTreasure} from '../treasures.mjs';
import {TREASURE_IDS} from '../data/design/treasures.mjs';
import {treasureSlot,equippedTreasureIds} from '../treasure-equipment.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {lockDeployment} from '../engine.mjs';
const out=process.env.TREASURE_ART_UI_OUT||'outputs/treasure-expansion/ui',port=4328;await mkdir(out,{recursive:true});
const s=newCampaign(7);for(const r of treasureOfficerRows(s)){r.unit.treasureIds=[];delete r.unit.treasureId;}for(const t of s.campaign.treasures.items)Object.assign(t,{state:'treasury',holderId:null,cityId:null,factionId:'cao'});
for(const id of ['skyHalberd','redHare','brightArmor'])assert.equal(grantTreasure(s,id,'cao'),null);
const d=defaultCustomBattle();d.ownTeam=[{id:'cao',type:'cavalry',troops:3000,level:5,treasureIds:['skyHalberd','redHare','brightArmor']},{id:'liao',type:'halberd',troops:3000,level:5,treasureIds:['twinIronHalberds','dayuan','wuzi']},{id:'dun',type:'archer',troops:3000,level:5,treasureIds:['liGuangBow','whiteDragon','silverArmor']},{id:'jia',type:'spear',troops:3000,level:5,treasureIds:['whiteFeatherFan','fourWheels','phoenixRobe']}];d.enemyTeam=['shao','yan','wen'].map(id=>({id,type:'cavalry',troops:3000,level:5}));const battle=generateBattle(d);lockDeployment(battle.battle);
const cao=battle.battle.sides[0].units.find(u=>u.id==='cao');
assert.equal(unitAttributes(cao,battle.battle).move,Math.min(1,unitAttributes({...cao,treasureIds:['skyHalberd','brightArmor']},battle.battle).move+.25));
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),SANGO_ART:'off'},stdio:'pipe',windowsHide:true});let browser;const errors=[],results=[];
try{
 for(let i=0;i<100;i++){try{if((await fetch(`http://127.0.0.1:${port}`)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({channel:'msedge',headless:true});
 for(const [name,viewport]of [['desktop',{width:1440,height:1000}],['landscape',{width:844,height:390}],['portrait',{width:390,height:844}]]){
  const context=await browser.newContext({viewport,serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
  await addSaveFixture(page, (raw, seedSave)=>{seedSave('sango-sovereign-v2',raw);localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));},serializeCampaign(s));
  const action=id=>page.locator(`[data-action="${id}"]`),saved=()=>page.evaluate(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
  await page.goto(`http://127.0.0.1:${port}/#strategy`);await councilCommand(page,'treasure-open');await page.locator('.treasure-table').waitFor();
  await page.waitForFunction(()=>document.querySelectorAll('.treasure-table [data-art-treasure] img').length===160);
  await page.locator('.treasure-table [data-art-treasure] img').evaluateAll(imgs=>Promise.all(imgs.map(img=>{img.loading='eager';return img.decode();})));assert.equal(await page.locator('.treasure-table [data-art-treasure] img').count(),160);
  assert.ok(await page.locator('.treasure-table [data-art-treasure] img').evaluateAll(imgs=>imgs.every(img=>img.naturalWidth===256&&img.naturalHeight===256&&img.getBoundingClientRect().width<=64)));
  const search=page.locator('.treasure-panel [data-item-query]');
  await search.fill('方天画戟');
  assert.equal(await page.locator('.treasure-table tbody tr:visible').count(),1);
  await search.fill('曹操');
  assert.equal(await page.locator('.treasure-table tbody tr:visible').count(),3);
  await search.fill('无此藏品');
  assert.equal(await page.locator('.treasure-table tbody tr:visible').count(),0);
  await search.fill('');
  for(const category of ['weapon','mount','other']){await page.locator('[data-treasure-category]').selectOption(category);assert.equal(await page.locator('.treasure-table tbody tr').count(),TREASURE_IDS.filter(id=>treasureSlot(id)===category).length);}
  await page.locator('[data-treasure-category]').selectOption('all');await page.screenshot({path:`${out}/${name}-treasury.png`,animations:'disabled'});
  await page.locator('[data-action="treasure-select"][data-id="heavenSword"]').click();await page.locator('[data-assignment-choice="cao"]').check();assert.match(await page.locator('.treasure-grant').innerText(),/将替换 方天画戟.*国库/s);const before=await saved();await action('treasure-cancel').click();assert.deepEqual(await saved(),before);
  await page.locator('[data-action="treasure-select"][data-id="heavenSword"]').click();await page.locator('[data-assignment-choice="cao"]').check();await page.screenshot({path:`${out}/${name}-replace.png`,animations:'disabled'});await action('treasure-confirm').click();
  const changed=await saved(),u=changed.cities.flatMap(c=>c.units).find(u=>u.id==='cao');assert.deepEqual(equippedTreasureIds(u),['heavenSword','redHare','brightArmor']);assert.equal(changed.campaign.treasures.items.find(t=>t.id==='skyHalberd').state,'treasury');
  await action('close').last().click();await closeCouncil(page);await page.locator('[data-action="map-quick-open"][data-kind="city"]').first().click();await page.locator('[data-action="map-quick-select"][data-id="xuchang"]').click();await action('map-city-commands').filter({hasText:'人事'}).click();await page.locator('.city-command-grid [data-action="campaign-city-personnel"]').click();await page.locator('#modal-panel-root [data-action="campaign-person-detail"][data-officer="cao"]').click();
  await page.locator('.personal-links [data-kind="treasures"]').click();
  await page.locator('.unit-treasure').waitFor();assert.equal(await page.locator('.unit-treasure .treasure-slots article').count(),3);assert.match(await page.locator('.unit-treasure').innerText(),/倚天剑/);assert.match(await page.locator('.unit-treasure').innerText(),/赤兔/);assert.match(await page.locator('.unit-treasure').innerText(),/明光铠/);await page.locator('.unit-treasure').scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/${name}-officer.png`,animations:'disabled'});
  await page.locator('.unit-treasure [data-action="text-details"]').first().click();await page.locator('.treasure-detail-art img').waitFor();assert.match(await page.locator('#modal-panel-root').innerText(),/攻击提高8%/);await page.locator('.treasure-detail-art img').evaluate(img=>img.decode());assert.ok((await page.locator('.treasure-detail-art img').boundingBox()).width<=192);await page.screenshot({path:`${out}/${name}-treasure.png`,animations:'disabled'});
  await context.close();
  const combat=await browser.newContext({viewport,serviceWorkers:'block'}),fight=await combat.newPage();fight.on('pageerror',e=>errors.push(e.message));await addSaveFixture(fight, (raw, seedSave)=>{seedSave('sango-historical-battle-v1',raw);localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));},JSON.stringify(battle));
  await fight.goto(`http://127.0.0.1:${port}/#historical-battle`);await fight.waitForFunction(()=>document.querySelector('#battle-board')?.dataset.modelStatus==='ready'&&Number(document.querySelector('#battle-board').dataset.modelCount)>=7);await fight.screenshot({path:`${out}/${name}-models.png`,animations:'disabled'});
  if(name==='portrait'){assert.ok(await fight.getByText('请横屏游玩',{exact:true}).isVisible());results.push({name,images:160,categories:true,threeSlots:true,replacementCancel:true,replacementConfirmed:true,otherSlotsPreserved:true,smallImages:true,portraitBattleGuard:true});await combat.close();continue;}
  await fight.locator('[data-unit="cao"] .map-portrait-row').click();assert.doesNotMatch(await fight.locator('.battle-brief-effects').innerText(),/奋战/);assert.doesNotMatch(await fight.locator('.battle-brief-effects').innerText(),/疾行/);assert.match(await fight.locator('.battle-brief-effects').innerText(),/护盾/);await fight.locator('.battle-inspection-more>summary').click();assert.equal(await fight.locator('.battle-inspection-more .attribute-card dl div').filter({has: fight.getByText('方天画戟',{exact:true})}).locator('dd').textContent(),'112%');assert.match(await fight.locator('.battle-inspection-more').innerText(),/赤兔/);assert.match(await fight.locator('.battle-inspection-more').innerText(),/明光铠/);await fight.screenshot({path:`${out}/${name}-battle.png`,animations:'disabled'});
  await fight.locator('[data-unit="jia"] .map-portrait-row').click();assert.match(await fight.locator('.battle-brief-effects').innerText(),/减伤/);assert.doesNotMatch(await fight.locator('.battle-brief-effects').innerText(),/休整/);if(!await fight.locator('.battle-inspection-more').evaluate(e=>e.open))await fight.locator('.battle-inspection-more>summary').click();assert.equal(await fight.locator('.battle-inspection-more .attribute-card dl div').filter({has: fight.getByText('白羽扇',{exact:true})}).locator('dd').textContent(),'112%');for(const item of ['白羽扇','四轮车','凤凰羽衣'])assert.match(await fight.locator('.battle-inspection-more').innerText(),new RegExp(item));await fight.screenshot({path:`${out}/${name}-new-equipment.png`,animations:'disabled'});
  await fight.locator('[data-unit="liao"] .map-portrait-row').click();
  if(!await fight.locator('.battle-inspection-more').evaluate(e=>e.open))await fight.locator('.battle-inspection-more>summary').click();
  assert.match(await fight.locator('.battle-inspection-more').innerText(),/先锋3.*宝物2/);
  results.push({name,images:160,categories:true,threeSlots:true,replacementCancel:true,replacementConfirmed:true,otherSlotsPreserved:true,actualNativeModels:true,weaponBonusWithTwoStatuses:true,newEntryEffects:true,smallImages:true});await combat.close();
 }
 assert.deepEqual(errors,[]);await writeFile(`${out}/result.json`,JSON.stringify({passed:true,results,errors},null,2));console.log('PASS 160 item thumbnails, category filters, three slots, replacement/cancel and officer details in all three viewports; native models and simultaneous original/new battle effects on desktop and landscape; portrait rotation guard.');
}finally{await browser?.close();server.kill();}
