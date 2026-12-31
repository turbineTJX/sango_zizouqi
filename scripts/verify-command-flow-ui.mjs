import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {pathToFileURL} from 'node:url';
import {trainingCost} from '../troop-training.mjs';
import {chooseCommandTarget} from './map-target-ui-helpers.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');

// Both checks begin at the lobby and use the same real Guandu city controls.
export async function withGuanduGame(name,check){
 const out=(process.env.UI_VERIFY_OUTPUT||'outputs')+'/'+name;
 await mkdir(out,{recursive:true});
 let server,browser,page;
 const errors=[];
 try{
  let origin=process.env.GAME_URL;
  if(!origin){
   const socket=createServer();
   await new Promise((ok,no)=>socket.once('error',no).listen(0,'127.0.0.1',ok));
   const {port}=socket.address();
   await new Promise(ok=>socket.close(ok));
   server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),SANGO_ART:'off'},windowsHide:true,stdio:['ignore','pipe','inherit']});
   await new Promise((ok,no)=>{
    server.stdout.once('data',ok);
    server.once('error',no);
    server.once('exit',code=>no(Error('Game server exited: '+code)));
   });
   origin='http://127.0.0.1:'+port;
  }
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
  page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  page.setDefaultTimeout(15000);
  page.on('pageerror',error=>errors.push(error.message));
  const controls=guanduControls(page,out);
  await page.goto(origin);
  await controls.action('strategy').click();
  await page.locator('[data-scenario="guandu-200"]').click();
  await page.locator('.ruler-strip button').filter({hasText:'曹操'}).click();
  await controls.action('launch-national').click();
  await page.locator('.national-world').waitFor();
  const initial=await controls.changed(null);
  assert.equal(initial.campaign.playerFaction,'cao');
  assert.equal(initial.campaign.scenarioId,'guandu-200');
  assert.equal(initial.armies.length,0);
  const result=await check(controls,initial);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/result.json',JSON.stringify({passed:true,...result,errors},null,2));
 }catch(error){
  await page?.screenshot({path:out+'/failure.png',animations:'disabled'}).catch(()=>{});
  console.error(errors);
  throw error;
 }finally{
  await browser?.close();
  server?.kill();
 }
}

function guanduControls(page,out){
 const action=name=>page.locator('[data-action="'+name+'"]:visible');
 const next=()=>action('campaign-command-next').click();
 const back=()=>action('campaign-command-back').click();
 const confirm=()=>action('campaign-pick-confirm').click();
 const person=id=>page.locator('[data-personnel-choice="'+id+'"]');
 const unit=id=>page.locator('[data-command-army-unit="'+id+'"]');
 const city=s=>s.cities.find(c=>c.id==='xuchang');
 const shot=name=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled'});
 const read=async()=>{
  const {readSavedGame,SAVE_KEY}=await import('/save-storage.mjs');
  return readSavedGame(SAVE_KEY);
 };
 const saved=()=>page.evaluate(read);
 async function changed(previous){
  await page.waitForFunction(async previous=>{
   const {readSavedGame,SAVE_KEY}=await import('/save-storage.mjs');
   const raw=await readSavedGame(SAVE_KEY);
   return raw&&raw!==previous;
  },previous);
  return JSON.parse(await saved());
 }
 async function reload(){
  const before=await saved();
  await page.reload();
  await page.locator('.national-world').waitFor();
  assert.ok(await saved()===before,'Reload changed the saved campaign');
  return JSON.parse(before);
 }
 async function openCity(){
  await page.locator('.faction-navigation [data-kind="city"]').click();
  await page.locator('.city-directory-item[data-id="xuchang"]').click();
  await page.locator('.map-selection-card [data-action="city-domestic"][data-town="xuchang"]').waitFor();
 }
 async function order(task){
  await openCity();
  const group=['draft','expedition'].includes(task)?'military':'personnel';
  await page.locator('.map-selection-card [data-group="'+group+'"]').click();
  const selector=task==='roster'?'[data-action="campaign-city-personnel"]':'[data-task="'+task+'"]';
  await page.locator('.city-command-grid '+selector).click();
 }
 async function appointment(direction){
  await page.locator('[data-action="domestic-direction-open"][data-direction="'+direction+'"]').click();
  await page.locator('.domestic-slots .empty:enabled').first().click();
 }
 async function closeAppointment(){
  await page.locator('.domestic-direction-detail').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('[data-action="domestic-direction-open"]').first().waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.modal').waitFor({state:'hidden'});
 }
 async function draft(id,men){
  await order('draft');
  await action('campaign-unit-new').click();
  await action('campaign-unit-choose').click();
  // Choosing the commander immediately returns to the single-unit editor.
  await person(id).click();
  assert.equal(await person(id).count(),0);
  await page.locator('[data-command-type="'+id+'"]').selectOption('spear');
  const count=page.locator('[data-command-troops="'+id+'"]');
  await count.fill(String(men));
  await count.press('Enter');
  assert.equal(await page.locator('.unit-commander-field [data-art-portrait="'+id+'"]').count(),1);
  assert.match(await page.locator('.command-highlights').innerText(),/剩余预备兵[\s\S]*编制金/);
  const viewport=page.viewportSize();
  assert.equal(await page.locator('.command-highlights [data-list-detail]').count(),0);
  await shot('draft-form');
  await page.setViewportSize({width:390,height:844});
  await shot('draft-mobile');
  assert.ok(await page.locator('.unit-workbench-detail').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  await page.setViewportSize(viewport);
  await next();
  assert.equal(await page.locator('[data-muster-unit="'+id+'"] [data-command-troops]').inputValue(),String(men));
  await next();
  await page.locator('.command-decree').waitFor();
 }
 async function target(){
  await chooseCommandTarget(page,'chenliu');
  const selected=page.locator('[data-command-city="chenliu"]');
  assert.equal(await selected.getAttribute('aria-pressed'),'true');
  await next();
  await page.locator('.command-decree').waitFor();
  return selected;
 }
 return {page,out,action,next,back,confirm,person,unit,city,shot,saved,changed,reload,openCity,order,appointment,closeAppointment,draft,target};
}

async function verifyFlow(game,initial){
 const {page,out,action,next,back,confirm,person,unit,city,shot,saved,changed,reload,openCity,order,appointment,closeAppointment,draft,target}=game;
 const officer=name=>initial.campaign.idle.find(o=>o.location==='xuchang'&&o.unit.name===name).unit.id;
 const merchant=officer('荀彧'),transfer=officer('袁涣'),recruit=officer('郭嘉');
 const officerButton=id=>page.locator('.task-candidate-list [data-action="campaign-person-detail"][data-officer="'+id+'"]');
 const unchanged=async(before,message)=>assert.ok(await saved()===before,message);
 const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 const start=await saved();
 await openCity();
 await shot('city-commands');
 await action('city-domestic').click();
 await appointment('commerce');
 await person(merchant).check();
 await officerButton(merchant).click();
 assert.equal(await page.locator('[data-info-section="status"]').count(),1);
 assert.equal(await page.locator('.officer-ratings dt').count(),5);
 assert.match(await page.locator('[data-info-section="overview"]').innerText(),/忠诚\s*(离心|动摇|安分|忠心|死忠)/);
 await shot('officer-detail');
 await page.locator('.info-tabs [data-page="交情"]').click();
 await page.locator('.relationship-list .personnel-name').first().waitFor();
 await page.locator('.info-tabs [data-page="技能"]').click();
 await page.locator('.info-tabs [data-page="战法"]').click();
 await page.locator('.officer-tactics tbody .ability-link').first().waitFor();
 await shot('officer-tactics');
 await action('campaign-person-back').click();
 assert.ok(await person(merchant).isChecked());
 await unchanged(start,'Inspecting the candidate submitted a job');
 // Simple appointments now confirm on the roster. Back must leave the slot empty.
 await action('campaign-command-cancel').click();
 await unchanged(start,'Back from a roster submitted a job');
 await page.locator('.domestic-slots .empty:enabled').first().click();
 await person(merchant).check();
 await confirm();
 const appointed=await changed(start);
 assert.ok(appointed.campaign.domestic.assignments.some(a=>a.cityId==='xuchang'&&a.officerId===merchant&&a.direction==='commerce'));
 await closeAppointment();

 const beforeTransfer=await saved();
 await order('transfer');
 await person(transfer).check();
 await next();
 assert.ok(await action('campaign-command-next').isDisabled());
 const destination=await target();
 await shot('review-order');
 await back();
 assert.equal(await destination.getAttribute('aria-pressed'),'true');
 await back();
 assert.ok(await person(transfer).isChecked());
 await next();
 await next();
 await unchanged(beforeTransfer,'Review submitted a transfer');
 await confirm();
 const moved=await changed(beforeTransfer);
 assert.equal(moved.campaign.idle.find(o=>o.unit.id===transfer).destination,'chenliu');

 const beforeDraft=await saved(),men=1500;
 await order('draft');
 const rosterUnit=page.locator('.unit-muster-name').first();
 const commander=await rosterUnit.getAttribute('data-id');
 await rosterUnit.click();
 await page.locator('.modal [data-action="unit-officer"]').click();
 assert.equal(await page.locator('.affiliation-links [data-kind="unit"]').getAttribute('data-id'),commander);
 await action('campaign-person-back').click();
 assert.equal(await page.locator('#inspect-unit').inputValue(),commander);
 await page.locator('.modal .close-button').click();
 await action('campaign-command-cancel').click();
 await unchanged(beforeDraft,'Viewing a commander changed the unit');
 await draft(recruit,men);
 await unchanged(beforeDraft,'Draft review spent resources');
 await action('campaign-command-cancel').click();
 await unchanged(beforeDraft,'Cancelled draft changed the town');
 await draft(recruit,men);
 await confirm();
 const prepared=await changed(beforeDraft);
 const newUnit=city(prepared).units.find(u=>u.id===recruit);
 assert.equal(newUnit.type,'spear');
 assert.equal(newUnit.troops,men);
 assert.equal(city(moved).manpower-city(prepared).manpower,men);
 assert.equal(city(moved).gold-city(prepared).gold,trainingCost(newUnit,men,city(moved)));
 assert.equal(prepared.armies.length,0);
 assert.ok(!prepared.campaign.idle.some(o=>o.unit.id===recruit));

 // Cao Cao brings a battle trait, and his governorship requires an explicit handover.
 const beforeMarch=await saved(),leader='cao',advisor=recruit;
 await order('expedition');
 await unit(leader).check();
 await unit(advisor).check();
 assert.equal(await page.locator('.selected-unit-chip [data-art-portrait]').count(),2);
 await shot('expedition-selection');
 await next();
 await shot('expedition-commanders');
 async function compare(group,tab,keyboard=false){
  const button=page.locator('[data-group="'+group+'"][data-page="'+tab+'"]');
  if(keyboard){
   await button.focus();
   await button.press('Enter');
  }else await button.click();
  assert.equal(await button.getAttribute('aria-pressed'),'true');
  assert.ok(await button.isVisible(),tab+' click collapsed the comparison panel');
  assert.ok(await button.evaluate(el=>document.activeElement===el),tab+' lost focus');
  const panel=page.locator('[data-combat-panel="'+tab+'"]:visible');
  assert.equal(await panel.count(),1,tab+' page must be visible');
  assert.equal(await page.locator('[data-group="'+group+'"][aria-pressed="true"]').count(),1);
  const widths=await panel.locator('.personnel-table:visible').evaluateAll(tables=>tables.map(t=>t.querySelectorAll('thead th').length));
  assert.ok(widths.length&&widths.every(n=>n>0&&n<=6),tab+' comparison columns: '+widths);
  return panel.innerText();
 }
 // Appointments are two separate tabs. The other comparisons live under the final review.
 for(const [role,id] of Object.entries({leader,advisor})){
  await compare('data-expedition-role',role,role==='advisor');
  await page.locator('[data-expedition-role="'+role+'"][value="'+id+'"]').check();
  assert.equal(await page.locator('[data-expedition-role="'+role+'"]:checked').inputValue(),id);
 }
 assert.equal(await page.locator('[data-expedition-role="deputy"]').count(),0);
 await next();
 await chooseCommandTarget(page,'chenliu');
 await shot('march-map');
 await next();
 assert.match(await page.locator('.command-decree .command-highlights').innerText(),/出征兵力[\s\S]*无补给续航/);
 const review=page.locator('.dispatch-review');
 assert.equal(await review.locator('.map-route-editor, [data-route-handle], [data-list-detail][aria-label^="路线详情"]').count(),0);
 const paths=review.locator('.strategy-order-path');
 assert.ok(await paths.count()>0);
 assert.ok(await paths.evaluateAll(lines=>lines.every(line=>{
  const box=line.getBoundingClientRect(),map=line.closest('.command-map').getBoundingClientRect();
  return box.width+box.height>0&&box.left>=map.left&&box.top>=map.top&&box.right<=map.right&&box.bottom<=map.bottom;
 })));
 await review.locator('[data-command-city="xuchang"]').first().dispatchEvent('click');
 assert.match(await review.locator('.command-decree h3').innerText(),/许昌.*陈留/);
 await shot('dispatch');
 const original=page.viewportSize();
 for(const [width,height] of [[1280,720],[1920,1080]]){
  await page.setViewportSize({width,height});await page.evaluate(()=>document.fonts.ready);
  await shot('dispatch-'+width);
 }
 await page.setViewportSize(original);
 const desktop=page.viewportSize();
 await page.setViewportSize({width:390,height:844});
 await shot('dispatch-mobile');
 await page.setViewportSize(desktop);
 await page.locator('.command-decree summary').filter({hasText:'部队与属性'}).click();
 assert.equal(await page.locator('.command-decree .bond-panel[aria-label="首发羁绊"]:visible').count(),1,'Review must display a single starting bond summary');
 const group='combat-本军';
 const tactics=await compare(group,'tactics');
 assert.match(tactics,/固定战法/);
 assert.match(tactics,/郭嘉/);
 await compare(group,'traits',true);
 assert.match(await compare('traits-本军','traits-0',true),/奸雄/);
 assert.equal(await page.locator('[data-group="combat-本军"][data-page="traits"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('[data-combat-panel="tactics"]:visible').count(),0);
 await shot('expedition-traits');
 await compare(group,'strategy');
 await compare(group,'relations',true);
 await compare(group,'units');
 assert.equal(await compare(group,'tactics',true),tactics);
 assert.equal(await page.locator('[data-combat-panel="traits-0"]:visible').count(),0);
 await back();
 assert.equal(await page.locator('[data-command-city="chenliu"]').getAttribute('aria-pressed'),'true');
 await next();
 await unchanged(beforeMarch,'March preview spent resources or sent troops');
 await confirm();
 await page.locator('[data-action="campaign-order-choice"][data-choice="now"]').click();
 const final=await changed(beforeMarch);
 assert.equal(await page.locator('.modal').count(),0);
 assert.equal(final.armies.length,1);
 const [army]=final.armies;
 assert.equal(army.faction,'cao');
 assert.equal(army.leader,leader);
 assert.equal(army.advisor,advisor);
 assert.equal(Object.hasOwn(army,'deputy'),false);
 assert.deepEqual(army.units.map(u=>u.id).sort(),[leader,advisor].sort());
 assert.equal(army.target,'chenliu');
 assert.equal(army.route.at(-1),'chenliu');
 assert.deepEqual(city(final).units.map(u=>u.id),['dun']);
 assert.equal(city(final).governor,null);
 await writeFile(out+'/before-reload.json',JSON.stringify(final));
 await reload();

 const mobile=await saved();
 await page.setViewportSize({width:390,height:844});
 await openCity();
 await action('city-domestic').click();
 await shot('mobile-direction');
 await appointment('agriculture');
 await noOverflow();
 await shot('mobile-picker');
 await action('campaign-command-cancel').click();
 await closeAppointment();
 await order('expedition');
 await unit('dun').check();
 await next();
 await next();
 await chooseCommandTarget(page,'chenliu');
 assert.equal(await page.locator('[data-command-city="chenliu"]').getAttribute('aria-pressed'),'true');
 await noOverflow();
 await shot('mobile-map');
 await action('campaign-command-cancel').click();
 await unchanged(mobile,'Cancelled mobile commands changed the save');
 return {merchant,transfer,recruit,leader,advisor};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 await withGuanduGame('command-flow-ui',verifyFlow);
 console.log('PASS command flow: appointment, details, transfer, draft, comparisons, expedition, reload and mobile.');
}
