import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {councilCommand,closeCouncil} from './council-ui-helpers.mjs';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {assignDomestic,beginDomesticTurn,setDomesticAutoApprove} from '../domestic.mjs';
import {PAGE_GUIDE_STORAGE_KEY} from '../page-guides.mjs';

const out='outputs/direct-interactions',port=4674,base='http://127.0.0.1:'+port;
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),SANGO_ART:'off'},windowsHide:true,stdio:'pipe'});
let browser,page;
const errors=[];
const action=id=>page.locator('[data-action="'+id+'"]:visible').last();
const close=()=>page.locator('.modal-header [data-action=close]:visible').last().click();
const saved=()=>page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
const read=async()=>JSON.parse(await saved());
const selected=()=>page.locator('[data-range-selection] input:checked').evaluateAll(nodes=>nodes.map(n=>n.dataset.commandArmyUnit||n.dataset.personnelChoice));
const choice=id=>page.locator('[data-personnel-choice="'+id+'"]');
const vacancy=d=>page.locator('[data-vacancy="'+d+'"]');
const card=d=>page.locator('.domestic-direction[data-direction="'+d+'"]');
async function city(id){
 if(!await page.locator('#national-city-search').isVisible())await page.locator('.map-search>summary').click();
 await page.locator('#national-city-search').selectOption(id);
 await page.locator('.city-command-menu').waitFor();
}
async function shot(name,controls){
 await page.evaluate(()=>document.fonts.ready);
 const {width,height}=page.viewportSize();
 await page.screenshot({path:out+'/'+width+'-'+name+'.png',animations:'disabled'});
 const issues=await page.evaluate(selector=>{
  const problems=[];
  if(document.documentElement.scrollWidth>innerWidth)problems.push('horizontal overflow');
  const modal=document.querySelector('#modal-panel-root .modal')?.getBoundingClientRect();
  if(!modal||modal.top< -1||modal.bottom>innerHeight+1||modal.right>innerWidth+1||modal.left< -1)problems.push('modal bounds');
  if(selector){
   const targets=document.querySelectorAll(selector);
   if(!targets.length)problems.push('no controls');
   for(const el of targets){
    const rect=el.getBoundingClientRect(),font=parseFloat(getComputedStyle(el).fontSize);
    if(rect.height<38||rect.width<38||font<16||el.scrollWidth>el.clientWidth+2)problems.push([el.outerHTML.slice(0,100),rect.width,rect.height,font]);
   }
  }
  return problems;
 },controls);
 assert.deepEqual(issues,[],name);
 const area=await page.locator('#modal-panel-root .modal-body').last().boundingBox();
 console.log(width+'x'+height,name,Math.round(area.width)+'x'+Math.round(area.height));
}
async function point(locator){
 const box=await locator.boundingBox();
 assert.ok(box);
 return [box.x+box.width/2,box.y+box.height/2];
}
async function drag(from,to,check,escape=false){
 const start=await point(from),end=Array.isArray(to)?to:await point(to);
 await page.mouse.move(...start);await page.mouse.down();
 await page.mouse.move(...end,{steps:7});
 await page.locator('.strategic-drag-tip').waitFor();
 if(check)await check();
 if(escape)await page.keyboard.press('Escape');
 await page.mouse.up();
 await page.locator('.strategic-drag-tip').waitFor({state:'detached'});
}
async function touchDrag(from,to,cancel){
 const cdp=await page.context().newCDPSession(page);
 const send=(type,xy)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:xy?[{x:xy[0],y:xy[1]}]:[]});
 const a=await point(from),b=await point(to);
 await send('touchStart',a);await send('touchMove',b);
 await page.locator('.strategic-drag-tip').waitFor();
 await send(cancel?'touchCancel':'touchEnd');
 await page.locator('.strategic-drag-tip').waitFor({state:'detached'});await cdp.detach();
}
async function run(viewport){
 const s=newCampaign(203,'guandu-200');
 assert.equal(assignDomestic(s,'xuchang','commerce','cao'),null);
 setDomesticAutoApprove(s,true);beginDomesticTurn(s);setDomesticAutoApprove(s,false);
 validateCampaign(JSON.parse(serializeCampaign(s)));
 const context=await browser.newContext({viewport,serviceWorkers:'block',hasTouch:true});
 page=await context.newPage();page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(context,({raw,key},seedSave)=>{
  if(!sessionStorage.getItem('started')){seedSave('sango-sovereign-v2',raw);sessionStorage.setItem('started','1');}
  localStorage.setItem(key,JSON.stringify({version:1,enabled:false,seen:[]}));
 },{raw:serializeCampaign(s),key:PAGE_GUIDE_STORAGE_KEY});
 await page.goto(base+'/#strategy');await page.locator('.national-world').waitFor();await page.evaluate(()=>document.fonts.ready);
 if(await page.getByRole('heading',{name:'战略奏报',exact:true}).isVisible())await close();
 const before=await saved();
 await city('xuchang');await action('city-domestic').click();
 const officer=page.locator('[data-drag-officer=cao]');
 await officer.locator('.officer-crop.has-art-portrait').waitFor();
 assert.equal(await officer.getAttribute('aria-label'),'曹操');
 assert.equal(await officer.locator('.officer-caption').isVisible(),false);
 await shot('city','.domestic-direction button');
 await touchDrag(officer,card('agriculture'),true);assert.equal(await saved(),before);
 await officer.click();await action('campaign-person-back').click();
 await drag(officer,card('commerce'),async()=>assert.ok(await page.locator('.strategic-drag-tip.invalid').isVisible()));
 await drag(officer,[10,10]);
 await drag(officer,card('agriculture'),async()=>assert.ok(await card('agriculture').evaluate(el=>el.classList.contains('drop-here'))),true);
 assert.ok(await vacancy('agriculture').isVisible());assert.equal(await saved(),before);
 await drag(officer,card('agriculture'),()=>shot('move'));
 assert.deepEqual(await selected(),['cao']);assert.equal(await saved(),before);
 await action('campaign-pick-confirm').click();await page.locator('.work-conflicts').waitFor();
 await action('campaign-command-return').click();assert.deepEqual(await selected(),['cao']);
 await action('campaign-command-cancel').click();assert.ok(await officer.isVisible());assert.equal(await saved(),before);
 assert.ok(await officer.evaluate(el=>el===document.activeElement));
 await vacancy('agriculture').click();
 assert.equal(await page.locator('.task-candidate-list').evaluate(el=>el.scrollTop),0);
 const list=page.locator('[data-personnel-choice]:enabled');
 const ids=await list.evaluateAll(nodes=>nodes.map(n=>n.dataset.personnelChoice));
 assert.ok(ids.length>3);
 await drag(choice(ids[0]),choice(ids[3]),async()=>assert.ok(await page.locator('.strategic-drag-tip.invalid').isVisible()));
 assert.deepEqual(await selected(),[]);
 await drag(choice(ids[0]),choice(ids[1]),()=>shot('range'));
 assert.deepEqual(await selected(),ids.slice(0,2));
 await drag(choice(ids[1]),choice(ids[0]));
 assert.deepEqual(await selected(),[]);
 await choice(ids[0]).focus();await page.keyboard.press('Space');
 await choice(ids[1]).focus();await page.keyboard.press('Shift+Space');
 assert.deepEqual(await selected(),ids.slice(0,2));
 await drag(choice(ids[1]),choice(ids[0]));assert.deepEqual(await selected(),[]);
 await choice(ids[0]).click();await choice(ids[1]).click({modifiers:['Shift']});
 assert.deepEqual(await selected(),ids.slice(0,2));assert.equal(await saved(),before);
 await page.locator('.task-candidate-list [data-action=campaign-person-detail][data-officer="'+ids[0]+'"]').click();
 await action('campaign-person-back').click();assert.deepEqual(await selected(),ids.slice(0,2));
 await shot('candidates','[data-range-selection] tbody tr,[data-range-selection] label.range-hit');
 await action('campaign-pick-confirm').click();await vacancy('agriculture').waitFor();
 assert.ok(await vacancy('agriculture').evaluate(el=>el===document.activeElement));
 const staffed=await read();validateCampaign(staffed);
 assert.deepEqual(staffed.campaign.domestic.assignments.filter(a=>a.cityId==='xuchang'&&a.direction==='agriculture').map(a=>a.officerId).sort(),ids.slice(0,2).sort());
 assert.equal(staffed.campaign.day,s.campaign.day);
 await drag(officer,card('agriculture'));await action('campaign-pick-confirm').click();
 await page.locator('[data-action=campaign-order-choice][data-choice=now]').click();
 await card('agriculture').locator('[data-drag-officer=cao]').waitFor();
 assert.equal(await vacancy('agriculture').count(),0);
 const moved=await read();validateCampaign(moved);
 assert.equal(moved.campaign.domestic.assignments.find(a=>a.officerId==='cao').direction,'agriculture');
 await shot('staffed','.domestic-direction button');
 await close();
 await city('chenliu');
 const menu=page.locator('.city-command-menu');
 await menu.getByRole('button',{name:'军事'}).click();await menu.getByRole('button',{name:'出征'}).click();
 const units=page.locator('[data-command-army-unit]:enabled'),armyBefore=await saved();
 const rows=await units.evaluateAll(nodes=>nodes.slice(0,3).map(n=>n.dataset.commandArmyUnit));
 await drag(units.nth(0),units.nth(2),()=>shot('army-range'));
 assert.deepEqual(await selected(),rows);
 assert.equal(await page.locator('.selected-unit-chip').count(),3);
 const total=s.cities.find(c=>c.id==='chenliu').units.filter(u=>rows.includes(u.id)).reduce((sum,u)=>sum+u.troops,0);
 assert.equal(await page.locator('.selection-lineup strong').innerText(),total.toLocaleString('zh-CN')+' 人');
 await drag(units.nth(0),units.nth(1));assert.deepEqual(await selected(),rows.slice(2));
 await drag(units.nth(0),units.nth(1));assert.deepEqual(await selected(),rows);
 await action('campaign-command-next').click();await action('campaign-command-back').click();
 assert.deepEqual(await selected(),rows);await action('campaign-command-cancel').click();assert.equal(await saved(),armyBefore);
 await councilCommand(page,'faction-domestic');
 const order=()=>page.locator('.priority-row').evaluateAll(nodes=>nodes.map(n=>n.dataset.priorityDirection));
 const rank=i=>page.locator('.priority-row b').nth(i),initial=await order(),rankBefore=await saved();
 await page.locator('.priority-ledger').scrollIntoViewIfNeeded();
 await drag(rank(5),rank(1),null,true);assert.equal(await saved(),rankBefore);
 await drag(rank(5),rank(1),()=>shot('order','.priority-controls button'));
 const expected=[...initial];expected.splice(1,0,expected.pop());
 assert.deepEqual(await order(),expected);
 const reordered=await read();validateCampaign(reordered);
 const prior=JSON.parse(rankBefore);prior.campaign.domestic.priorities.cao=expected;
 assert.deepEqual(reordered,prior);
 await close();await closeCouncil(page);await councilCommand(page,'faction-domestic');assert.deepEqual(await order(),expected);
 const down=page.locator('.priority-row').nth(1).locator('[data-action=faction-priority-down]');
 await down.focus();await page.keyboard.press('Enter');assert.equal((await order())[2],initial[5]);
 await page.locator('.priority-ledger').scrollIntoViewIfNeeded();
 await touchDrag(rank(2),rank(5),false);assert.deepEqual(await order(),initial);
 await close();await closeCouncil(page);await councilCommand(page,'treasure-open');
 await shot('treasury','.treasure-actions button');
 const treasureBefore=await saved(),sword=page.locator('[data-action=treasure-select][data-id=blueSteel]');
 await page.locator('[data-treasure-category]').selectOption('weapon');
 await sword.click();
 const search=page.locator('.treasure-grant [data-assignment-query]'),recipient=page.locator('[data-assignment-choice=dun]');
 await search.fill('无此武将');await page.waitForFunction(()=>!document.querySelector('[data-assignment-choice]'));
 assert.ok(await action('treasure-confirm').isDisabled());assert.equal(await saved(),treasureBefore);
 await search.fill('曹操');await page.waitForFunction(()=>document.querySelectorAll('[data-assignment-choice]').length===1);
 await drag(sword,page.locator('[data-assignment-choice=cao]'),async()=>assert.ok(await page.locator('.strategic-drag-tip.invalid').isVisible()));
 assert.ok(await action('treasure-confirm').isDisabled());
 await search.fill('夏侯惇');await page.waitForFunction(()=>document.querySelectorAll('[data-assignment-choice]').length===1);
 await drag(sword,recipient,()=>shot('grant-drag'));assert.ok(await recipient.isChecked());
 assert.equal(await action('assignment-picker-confirm').count(),0);
 await page.locator('.treasure-grant [data-action=campaign-person-detail][data-officer=dun]').click();
 await action('campaign-person-back').click();assert.equal(await search.inputValue(),'夏侯惇');assert.ok(await recipient.isChecked());
 await shot('treasure','.treasure-grant footer button');
 await page.keyboard.press('Escape');assert.equal(await saved(),treasureBefore);
 assert.equal(await page.locator('[data-treasure-category]').inputValue(),'weapon');
 await sword.click();assert.ok(await page.locator('[data-assignment-choice=cao]').isDisabled());
 await recipient.check();await shot('treasure-list','.treasure-grant tbody tr,.treasure-grant label.range-hit');
 await action('treasure-confirm').click();await page.locator('.treasure-table').waitFor();
 const granted=await read();validateCampaign(granted);
 assert.equal(granted.campaign.treasures.items.find(t=>t.id==='blueSteel').holderId,'dun');
 assert.equal(granted.campaign.day,s.campaign.day);
 await page.reload();await page.locator('.national-world').waitFor();
 assert.deepEqual(await read(),granted);assert.deepEqual(errors,[]);
 await context.close();
}
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 for(const viewport of [{width:1280,height:720},{width:1920,height:1080}])await run(viewport);
 console.log('PASS city reassignment, scoped multi-selection, expedition, priority, grant and reload');
}catch(error){
 if(page&&!page.isClosed())await page.screenshot({path:out+'/failure.png'});
 console.error(errors);throw error;
}finally{await browser?.close();server.kill();}
