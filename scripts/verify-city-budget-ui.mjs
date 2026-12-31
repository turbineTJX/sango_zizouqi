import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {grainCapacity,syncResourceTotals} from '../city-resources.mjs';
import {cityBudget,updateCityBudgetAlerts} from '../city-budget.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const s=newCampaign(41),c=s.cities.find(c=>c.id==='xuchang');
const excess=c.units.splice(1);s.campaign.idle.push(...excess.map(unit=>({unit:{...unit,troops:0,wounded:0},faction:c.owner,location:c.id,destination:null,remainingDays:0})));c.units[0].troops=3000;c.units[0].wounded=500;c.manpower=6000;c.gold=200;c.grain=80;
syncResourceTotals(s);updateCityBudgetAlerts(s);const raw=serializeCampaign(s);validateCampaign(JSON.parse(raw));
const out='outputs/city-budget-ui';await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4297',SANGO_ART:'off'},stdio:'pipe',windowsHide:true});let browser,page;
async function openBudget(tab){
 await tab.locator('[data-action="campaign-info"]').click();
 await tab.locator('[data-action="info-menu-list"][data-kind="city"]').click();
 await tab.locator('.info-directory [data-action="campaign-info-detail"][data-kind="city"][data-id="xuchang"]').click();
 await tab.locator('[data-action="campaign-info-page"][data-page="收支预算"]').click();
 const section=tab.locator('.info-dossier [data-city-budget="xuchang"]');await section.waitFor();return section;
}
try{
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('UI server exited: '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const opening=await browser.newPage({viewport:{width:1440,height:1000}});opening.on('pageerror',e=>errors.push(e.message));
 await opening.addInitScript(()=>localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]})));
 await opening.goto('http://127.0.0.1:4297/');await opening.locator('[data-action="strategy"]').click();
 await opening.locator('[data-action="select-national-scenario"][data-scenario="guandu-200"]').click();
 await opening.locator('button[data-action="select-national-faction"][data-faction="cao"]').click();await opening.locator('[data-action="launch-national"]').click();
 await opening.locator('.sovereign-hud').waitFor();assert.equal(await opening.locator('.modal-backdrop').count(),0);assert.equal(await opening.locator('.city-budget-alerts').count(),0);
 const openingSave=await opening.evaluate(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
 assert.ok(openingSave.cities.filter(c=>c.owner==='cao').every(c=>c.gold>=5000&&c.gold>c.budget.goldReserve));assert.ok(!openingSave.campaign.activity.nodes.some(n=>n.phase==='budget-warning'));
 await opening.screenshot({path:out+'/opening-desktop.png'});await opening.setViewportSize({width:390,height:844});await opening.screenshot({path:out+'/opening-mobile.png'});
 await opening.reload();await opening.locator('.sovereign-hud').waitFor();assert.equal(await opening.locator('.modal-backdrop').count(),0);
 await opening.setViewportSize({width:1440,height:1000});
 const town=openingSave.cities.find(c=>c.id==='xuchang'),forecast=cityBudget(openingSave,town);
 const full=await openBudget(opening),grainRow=full.locator('tbody tr').filter({has:opening.getByRole('rowheader',{name:'粮',exact:true})});
 const displayed=async label=>Number((await grainRow.locator('[data-label="'+label+'"]').innerText()).replaceAll(',',''));
 assert.equal(await displayed('现存'),town.grain);assert.equal(grainCapacity(town)-town.grain,5000);
 assert.equal(await displayed('收入'),forecast.income.grain);
 assert.equal(await displayed('结余'),forecast.projected.grain);assert.ok(forecast.grainProduction>forecast.income.grain);
 assert.match(await full.locator('.budget-status').innerText(),/预留仓位/);
 assert.ok((await full.locator('.budget-status').innerText()).includes((forecast.grainProduction-forecast.income.grain).toLocaleString('zh-CN')));
 await full.screenshot({path:out+'/full-granary.png'});await opening.close();
 await page.addInitScript(()=>localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]})));
 await addSaveFixture(page, (raw, seedSave)=>{seedSave('sango-sovereign-v2',raw);},raw);
 await page.goto('http://127.0.0.1:4297/#strategy');await page.locator('.strategy-world').waitFor();
 assert.equal(await page.locator('.sovereign-resources [title="各城金钱合计"] b').innerText(),Math.round(JSON.parse(raw).gold).toLocaleString('zh-CN'));
 assert.match(await page.locator('.city-budget-alerts').innerText(),/许昌/);assert.equal(await page.locator('.city-budget-alerts').isVisible(),true);
 assert.equal(await page.locator('.strategy-world [data-city="xuchang"] .map-city-soldiers text').textContent(),'3,000 / 9,000');
 if(await page.locator('.modal-backdrop').isVisible()){assert.match(await page.locator('.modal-backdrop').innerText(),/许昌钱粮不足/);await page.screenshot({path:out+'/report.png'});await page.getByRole('button',{name:'确认',exact:true}).click();}
 const budget=await openBudget(page);
 assert.equal(await budget.locator('tbody tr').count(),2);assert.match(await budget.innerText(),/预留金尚差/);assert.match(await budget.innerText(),/粮不足/);
 const {payroll}=cityBudget(s,c),fmt=n=>n.toLocaleString('zh-CN');
 assert.equal(await budget.locator('.budget-payroll').innerText(),`在仕 ${payroll.count} 人 · 月俸 ${fmt(payroll.gold)} 金 · 本旬累计预留 ${fmt(payroll.reserved)} 金`);
 const finance=page.locator('[data-finance-city="xuchang"]');
 assert.equal(await finance.locator('[data-payroll-officer]').count(),payroll.count);
 assert.equal(await finance.locator('[data-payroll-grade="cao"]').count(),0);
 assert.ok(await finance.locator('[data-payroll-grade]').count()>0);
 const production=finance.locator('.finance-production');
 await production.locator('summary').click();
 for(const [width,height] of [[1280,720],[1920,1080]]){
  await page.setViewportSize({width,height});await page.evaluate(()=>document.fonts.ready);
  const table=production.locator('table');
  await table.scrollIntoViewIfNeeded();
  assert.equal(await table.locator('tbody tr').count(),4);
  assert.equal(await table.locator('thead .icon').count(),3);
  assert.ok(await table.evaluate(el=>el.scrollWidth<=el.parentElement.clientWidth+1));
  await table.screenshot({path:out+'/production-'+width+'.png'});
 }
 await page.setViewportSize({width:1440,height:1000});await production.locator('summary').click();
 const categories=await finance.locator('.finance-spending dt').allTextContents();
 for(const label of ['建设与科研','日常内政','军务与武备','人才事务','驻军维持费','出征补兵','本旬应发月俸','补发欠薪'])assert.ok(categories.includes(label),label);
 const stored=await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));await page.screenshot({path:out+'/desktop.png'});await budget.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/desktop-budget.png'});
 await page.setViewportSize({width:390,height:844});await budget.scrollIntoViewIfNeeded();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);await page.screenshot({path:out+'/mobile.png'});
 assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),stored,'viewing and resizing never writes simulation');
 await page.setViewportSize({width:1440,height:1000});const setting=budget.locator('[data-city-budget-key="goldReserve"]'),grainSetting=budget.locator('[data-city-budget-key="grainReserve"]');await setting.fill('900');await setting.press('Tab');assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),stored,'budget typing does not save');
 await grainSetting.fill('1.5');await budget.locator('[data-action="city-budget-save"]').click();assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),stored,'invalid grain never partially commits valid gold');assert.equal(await grainSetting.getAttribute('aria-invalid'),'true');
 await budget.locator('[data-action="city-budget-reset"]').click();assert.equal(await setting.inputValue(),'500');assert.equal(await grainSetting.inputValue(),'0');assert.equal(await budget.locator('[data-budget-draft-status]').innerText(),'');
 // A failed commit must never briefly show success, even before the error toast.
 await page.evaluate(()=>{
  const original=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,key){
   if(key==='sango-sovereign-v2'){
    IDBObjectStore.prototype.put=original;
    this.transaction.abort();
    throw new DOMException('injected budget abort','AbortError');
   }
   return original.call(this,value,key);
  };
  window.budgetNotices=[];
  const observer=new MutationObserver(records=>{
   for(const record of records)for(const node of record.addedNodes)window.budgetNotices.push(node.textContent);
  });
  observer.observe(document.querySelector('#toast .toast-message'),{childList:true});
 });
 await setting.fill('800');await budget.locator('[data-action="city-budget-save"]').click();
 await page.locator('#toast[data-cue="error"]').filter({hasText:'原存档已保留'}).waitFor();
 assert.equal(await page.evaluate(()=>window.budgetNotices.includes('预算已保存')),false);
 assert.ok(await page.evaluate(async original=>(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'))===original,stored));
 await setting.fill('900');await budget.locator('[data-action="city-budget-save"]').click();
 await page.getByText('预算已保存',{exact:true}).waitFor();
 await page.waitForFunction(async ()=>JSON.parse(await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')).cities.find(c=>c.id==='xuchang').budget.goldReserve===900);
 const changed=JSON.parse(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));assert.equal(changed.cities.find(c=>c.id==='xuchang').gold,200);assert.equal(changed.cities.find(c=>c.id==='chenliu').budget.goldReserve,500);
 await page.reload();await page.locator('.strategy-world').waitFor();assert.equal(await page.locator('.strategy-world [data-city="xuchang"] .map-city-soldiers text').textContent(),'3,000 / 9,000');
 assert.deepEqual(errors,[]);await writeFile(out+'/result.json',JSON.stringify({passed:true,errors,checks:['opening and reload without reserve reports','local stores and totals','real shortage warnings and inline reserve gaps','live / total soldier label','desktop','mobile overflow','read-only browsing','local budget changes and save']},null,2));
 console.log('PASS opening without reserve reports, real shortages, city budgets, soldier labels, desktop/mobile and save');
}catch(e){if(page){await page.screenshot({path:out+'/failure.png'});console.log((await page.locator('body').innerText()).slice(0,1800));}throw e;}finally{await browser?.close();server.kill();}
