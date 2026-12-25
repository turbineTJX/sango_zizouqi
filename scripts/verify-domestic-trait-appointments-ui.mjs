import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {ACTIONS} from '../domestic.mjs';
import {domesticDirectionTraitCatalog} from '../officer-traits.mjs';
const port=4485,out='outputs/domestic-trait-appointments-ui',errors=[];
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),SANGO_ART:'on'},windowsHide:true,stdio:'pipe'});
let browser,page;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
 await addSaveFixture(context, (raw, seedSave)=>{
  localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
  seedSave('sango-sovereign-v2',raw);
 },serializeCampaign(newCampaign(203,'guandu-200')));
 page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 const action=id=>page.locator(`[data-action="${id}"]`).filter({visible:true}).last();
 const saved=()=>page.evaluate(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
 async function open(city,direction){
  if(page.url().startsWith(`http://127.0.0.1:${port}/`))await page.reload();else await page.goto(`http://127.0.0.1:${port}/#strategy`);
  await page.locator('.national-world').waitFor();
  if(!await page.locator('#national-city-search').isVisible())await page.locator('.map-search summary').click();
  await page.locator('#national-city-search').selectOption(city);await action('city-domestic').click();
  await page.locator(`[data-action="domestic-direction-open"][data-direction="${direction}"]`).click();
  await action('campaign-pick').click();await page.locator('.task-personnel').waitFor();
 }
 for(const [city,direction,id,trait]of [['xuchang','agriculture','person-255','provision'],['xuchang','commerce','dun','merchantReach']]){
  await open(city,direction);const before=await saved(),cell=page.locator(`.task-personnel [data-personnel-choice="${id}"]`);await cell.check();
  assert.ok(await page.locator('tr.selected .appointment-outlook').count()>=4);
  const headers=await page.locator('.task-personnel thead').innerText();
  assert.match(headers,/协作/);assert.match(headers,/太守加成/);assert.doesNotMatch(headers,/太守督办/);
  const bonuses=await page.locator('[data-outlook="supervision"]').allInnerTexts();
  assert.ok(bonuses.some(t=>t.startsWith('+')));
  for(const t of bonuses)assert.match(t,/^(?:—|\+\d+(?:\.\d+)?%)$/);
  assert.match(await page.locator('.task-selected').innerText(),/把握/);
  assert.deepEqual(await page.locator('.task-personnel th [data-kind="trait"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id)),domesticDirectionTraitCatalog(Object.values(ACTIONS).filter(d=>d.direction===direction)).map(t=>t.id));
  await page.locator(`.task-personnel th [data-id="${trait}"]`).click();
  await page.getByRole('heading',{name:'特性说明',exact:true}).waitFor();await action('close').click();
  assert.ok(await cell.isChecked());assert.deepEqual(await saved(),before);
  for(const [width,height]of [[1440,900],[844,390],[390,844]]){
   await page.setViewportSize({width,height});assert.ok(await page.locator(`.task-personnel th [data-id="${trait}"]`).count());
   const work=page.locator('tr.selected .appointment-outlook').first().getByRole('button');
   await work.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest'}));
   const label=await work.innerText();
   assert.doesNotMatch(label,/[·，（）]|办成|把握|省下|待裁/);
   assert.ok(label.length>0);
   const list=page.locator('.task-candidate-list');
   const position=()=>list.evaluate(el=>[el.scrollLeft,el.scrollTop]);
   const bonusHelp=page.locator('.task-personnel [data-column-title="太守加成"]');
   await bonusHelp.scrollIntoViewIfNeeded();
   const beforeHelp=await position();
   await bonusHelp.click();
   const explanation=page.locator('dialog.column-explanation');
   assert.match(await explanation.innerText(),/百分点/);
   await page.screenshot({path:`${out}/column-${width}.png`,animations:'disabled'});
   await explanation.getByRole('button',{name:'关闭'}).click();
   assert.deepEqual(await position(),beforeHelp);
   assert.ok(await cell.isChecked());
   await work.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest'}));
   const start=await position();
   assert.ok(await work.evaluate(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    return range.getClientRects().length===1&&el.scrollWidth<=el.clientWidth+1&&el.offsetWidth<=el.closest('td').clientWidth+1;
   }));
   await work.click();
   const detail=page.locator('dialog.list-detail');
   assert.equal(await detail.locator('tbody tr').first().locator('td').last().innerText(),label);
   const details=await detail.innerText();
   assert.match(details,/办成把握/);
   const bonus=await page.locator('tr.selected [data-outlook="supervision"]').innerText();
   if(bonus!=='—')assert.match(details,/太守加成\s*(进度|成果|把握)/);
   await detail.getByRole('button',{name:'返回',exact:true}).click();
   assert.ok(await cell.isChecked());assert.deepEqual(await position(),start);
   assert.deepEqual(await saved(),before);
   await page.locator(`.task-personnel th [data-id="${trait}"]`).scrollIntoViewIfNeeded();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.ok(await action('campaign-pick-confirm').isVisible());
   await page.screenshot({path:`${out}/${direction}-${width}.png`});
  }
  await page.setViewportSize({width:1440,height:900});
  const search=page.locator('.task-personnel [data-personnel-filter="query"]');
  const name=await page.locator('tr.selected [data-action="campaign-person-detail"]').innerText();
  await search.fill(name);
  await page.locator('tr.selected .appointment-outlook').first().getByRole('button').click();
  await page.locator('dialog.list-detail').getByRole('button',{name:'返回',exact:true}).click();
  assert.equal(await search.inputValue(),name);
  assert.ok(await cell.isChecked());assert.deepEqual(await saved(),before);
  await action('campaign-pick-confirm').click();
  assert.ok((await saved()).campaign.domestic.assignments.some(a=>a.officerId===id&&a.direction===direction));
 }
 await open('town-12','commerce');
 assert.deepEqual(await page.locator('.task-personnel th [data-kind="trait"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id)),domesticDirectionTraitCatalog(Object.values(ACTIONS).filter(d=>d.direction==='commerce')).map(t=>t.id));
 const specialist=page.locator('tr').filter({has:page.locator('[data-personnel-choice="person-642"]')});
 assert.equal(await specialist.locator('.task-trait-cell [data-id="architect"]').count(),1);
 const ordinary=page.locator('tr').filter({has:page.locator('[data-personnel-choice="person-342"]')});
 assert.ok(await ordinary.locator('.task-trait-cell').count());
 assert.ok((await ordinary.locator('.task-trait-cell').allTextContents()).every(t=>t===''));
 assert.doesNotMatch(await page.locator('.task-personnel').innerText(),/无适用特性/);await page.screenshot({path:`${out}/fixed-trait-columns.png`});
 assert.deepEqual(errors,[]);await writeFile(`${out}/result.json`,JSON.stringify({passed:true,desktop:true,landscape:true,mobile:true,traitDetailsPreserveSelection:true,singleLineWork:true,outlookPreservesSelection:true,outlookPreservesFilter:true,realAppointments:true,fixedDirectionColumns:true,emptyCells:true,errors},null,2));
 console.log('Domestic trait appointments: all direction columns, marked holders, empty nonholders, details, real appointments and three viewports passed.');
}catch(e){await page?.screenshot({path:`${out}/failure.png`});throw e;}finally{await browser?.close();server.kill();}
