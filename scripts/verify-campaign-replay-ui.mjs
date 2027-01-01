import {manualCaptureOutput} from './manual-capture-output.mjs';
import {councilCommand} from './council-ui-helpers.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import sharp from 'sharp';
import {completedRecording} from '../tests/helpers/recorded-campaign.mjs';
import {serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {pendingActivityReports,acknowledgeActivityReports} from '../activity-nodes.mjs';
import {pendingCourt} from '../succession.mjs';
const {s,r}=completedRecording();acknowledgeActivityReports(s,pendingActivityReports(s).map(n=>n.id));
const raw=serializeCampaign(s);validateCampaign(JSON.parse(raw));
const out='work/shared-time-replay',port=Number(process.env.CAMPAIGN_REPLAY_PORT||4498),origin=`http://127.0.0.1:${port}`;await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},windowsHide:true,stdio:'pipe'});
let browser,page;const errors=[];
const saved=(slot='sango-sovereign-v2')=>page.evaluate(async key=>await(await import('/save-storage.mjs')).readSavedGame(key),slot);
const layouts=[];
async function checkReplayLayout(mode){
 await page.locator('.replay-art[data-model-status="ready"] canvas.art-models').waitFor({timeout:15000});
 await page.locator('.replay-art .battle-unit.has-unit-art .unit-map-caption').first().waitFor({state:'attached'});
 const layout=await page.locator('.campaign-replay').evaluate(root=>{
  const dialog=root.closest('[role="dialog"]'),body=root.closest('.modal-body');
  const bounds=body.getBoundingClientRect(),svg=root.querySelector('.replay-art>.hex-grid');
  // The SVG can fill a tall, narrow slot but only paint a tiny letterboxed map.
  const area=svg.getBoundingClientRect(),view=svg.viewBox.baseVal;
  const scale=Math.min(area.width/view.width,area.height/view.height);
  const controls=[...root.querySelectorAll('.replay-controls :is(button,select,input)')];
  const within=el=>{
   const r=el.getBoundingClientRect();
   return r.left>=bounds.left-1&&r.right<=bounds.right+1&&r.top>=bounds.top-1&&r.bottom<=bounds.bottom+1;
  };
  return {viewport:[innerWidth,innerHeight],width:Math.round(scale*view.width),height:Math.round(scale*view.height),
   visible:within(svg)&&controls.every(within)&&within(root.querySelector('[data-replay-summary]'))&&within(root.querySelector('[data-replay-lineup]')),
   modal:dialog.ariaModal==='true'&&document.querySelector('#app').inert,
   overflow:body.scrollWidth>body.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1};
 });
 const [width,height]=layout.viewport;
 assert.ok(layout.modal&&layout.visible&&!layout.overflow,JSON.stringify(layout));
 assert.ok(layout.width>=Math.min(width*.52,height,900),JSON.stringify(layout));
 layouts.push({mode,...layout});
}
async function playLesson(lesson,viewport){
 page=await browser.newPage({viewport,serviceWorkers:'block'});
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
 await page.goto(origin);
 await page.locator('[data-action="campaign-lobby"]').click();
 await page.locator(`[data-action="begin-lesson"][data-lesson="${lesson}"]`).click();
 await page.locator('[data-action="pause"]').click();
 for(let i=0;i<2;i++)await page.locator('[data-action="speed"]').click();
 const launch=page.locator('.modal-footer [data-action="scenario-replay"]');
 const arrival=page.locator('[data-action="battle-reinforcement-continue"]');
 while(!await launch.isVisible()){
  await launch.or(arrival).first().waitFor({timeout:180000});
  if(await arrival.isVisible())await arrival.click();
 }
 return launch;
}
async function verifyReportReturn(title){
 const dialog=page.locator('#modal-panel-root .modal');
 const snapshot=()=>dialog.evaluate(el=>({
  title:el.querySelector('#modal-title').innerText,
  expanded:[...el.querySelectorAll('details[open] summary')].map(s=>s.innerText),
  top:el.querySelector('.modal-body').scrollTop,
  left:el.querySelector('.battle-report-units').scrollLeft,
  appointments:[...el.querySelectorAll('[data-postbattle-appointment-role]')].map(s=>s.value)
 }));
 const details=dialog.locator('details').first();
 if(!await details.evaluate(el=>el.open))await details.locator(':scope > summary').click();
 await dialog.evaluate(el=>{
  el.querySelector('.modal-body').scrollTop=260;
  el.querySelector('.battle-report-units').scrollLeft=45;
 });
 const expected=await snapshot();
 assert.equal(expected.title,title);
 assert.ok(expected.expanded.length&&expected.top>0);
 for(const action of ['scenario-journal','scenario-replay']){
  const opener=dialog.locator(`.modal-footer [data-action="${action}"]`);
  for(const keyboard of [true,false]){
   if(keyboard)await opener.press('Enter');else await opener.click();
   const hidden=page.locator('#detail-source-root');
   assert.ok(await hidden.evaluate(el=>el.hidden&&el.inert));
   if(action==='scenario-journal'){
    assert.equal(await dialog.locator('#modal-title').innerText(),'战斗日志');
    const filter=dialog.locator('[data-action="scenario-journal-filter"][data-kind="tactic"]');
    await filter.click();assert.equal(await filter.getAttribute('aria-pressed'),'true');
   }else await dialog.locator('#campaign-replay-frame').press('End');
   if(keyboard)await page.keyboard.press('Escape');
   else await dialog.getByRole('button',{name:'关闭弹窗'}).click();
   await opener.waitFor();
   assert.deepEqual(await snapshot(),expected);
   assert.ok(await opener.evaluate(el=>el===document.activeElement));
   assert.equal(await hidden.locator('[role="dialog"]').count(),0);
  }
 }
 return expected;
}
async function appointmentReturn(){
 const launch=await playLesson('guandu',{width:640,height:320});
 const original=await saved('sango-historical-battle-v1');
 // The actual casualty can leave either role vacant.
 const vacancies=page.locator('[data-postbattle-appointment-role]:enabled');
 assert.ok(await vacancies.count()>0);
 for(const role of await vacancies.all())await role.selectOption({index:1});
 const context=await verifyReportReturn('战果与任命');
 assert.equal(await saved('sango-historical-battle-v1'),original);
 await page.locator('[data-action="postbattle-appointments-confirm"]').click();
 await launch.waitFor();
 assert.equal(await page.locator('#modal-title').innerText(),'战报');
 assert.equal(await vacancies.count(),0);
 return context;
}
async function standaloneReplay(){
 const launch=await playLesson('hefei',{width:1366,height:768});
 const report=page.locator('.modal-body');
 const disclosure=report.locator('details').first();
 if(await disclosure.count()&&!await disclosure.evaluate(el=>el.open))await disclosure.locator(':scope > summary').click();
 const top=await report.evaluate(el=>{el.scrollTop=140;return el.scrollTop;});
 const original=await saved('sango-historical-battle-v1');
 assert.ok(JSON.parse(original).report);
 await launch.click();
 const timeline=page.locator('#campaign-replay-frame');await timeline.waitFor();
 await checkReplayLayout('standalone');
 await page.screenshot({animations:'disabled',path:out+'/standalone-desktop.png'});
 await page.locator('[data-replay-lineup] [data-list-detail]').click();
 await page.locator('dialog.list-detail[open]').waitFor();
 await page.keyboard.press('Escape');
 await page.locator('dialog.list-detail[open]').waitFor({state:'hidden'});
 assert.equal(await timeline.inputValue(),'0');
 // Compare real progression, not just the selected text on the speed control.
 const playFor=async speed=>{
  await page.locator('[data-action="replay-reset"]').click();
  await page.locator('#campaign-replay-speed').selectOption(speed);
  await page.locator('[data-action="replay-toggle"]').click();
  await page.waitForTimeout(2200);
  await page.locator('[data-action="replay-toggle"]').click();
  return Number(await timeline.inputValue());
 };
 const slow=await playFor('0.5'),fast=await playFor('4');
 assert.ok(slow>0&&fast>slow*2,JSON.stringify({slow,fast}));
 await page.keyboard.press('Escape');
 await launch.waitFor();
 assert.equal(await report.evaluate(el=>el.scrollTop),top);
 if(await disclosure.count())assert.ok(await disclosure.evaluate(el=>el.open));
 assert.ok(await launch.evaluate(el=>el===document.activeElement));
 await launch.click();
 for(const [width,height] of [[1024,768],[844,390],[740,360],[390,844],[560,320],[568,320],[600,320],[640,320]]){
  await page.setViewportSize({width,height});
  await page.screenshot({animations:'disabled',path:out+'/standalone-'+width+'.png'});
  await checkReplayLayout('standalone');
  if(height===320){
   // The victory condition makes the final summary longer than the first frame.
   await timeline.press('End');
   await checkReplayLayout('standalone-final');
   await timeline.press('Home');
  }
 }
 await timeline.focus();await page.keyboard.press('End');
 assert.equal(await timeline.inputValue(),await timeline.getAttribute('max'));
 await page.getByRole('button',{name:'关闭弹窗'}).click();
 await launch.waitFor();
 const context=await verifyReportReturn('战报');
 assert.ok(context.left>0);
 assert.equal(await saved('sango-historical-battle-v1'),original);
 await page.locator('.modal-footer [data-action="retry-scenario"]').click();
 await page.locator('#app .battle-board').waitFor();
 return {speed:{slow,fast},context};
}
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',code=>no(Error('server '+code)));});
 browser=await chromium.launch({channel:'msedge',headless:true});page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
 await addSaveFixture(page, (raw, seedSave)=>{localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));seedSave('sango-sovereign-v2',raw);},raw);
 await page.goto(origin+'/#strategy');await page.locator('dialog.scene-loading[open]').waitFor({state:'detached'});
 // A captured ruler must be dealt with before the council can open.
 const court=pendingCourt(s);
 if(court?.kind==='ransom'&&court.funded)await page.locator('[data-action="court-decide"][data-choice="ransom"]').click();
 await councilCommand(page,'campaign-battles');
 await page.locator(`[data-action="campaign-replay"][data-battle="${r.id}"]`).click();
 const timeline=page.locator('#campaign-replay-frame');await timeline.waitFor();const max=Number(await timeline.getAttribute('max'));
 assert.equal(max,r.battle.tick);assert.ok(max>2);const original=await saved();
 await timeline.evaluate(el=>window.originalReplayTimeline=el);
 await timeline.focus();await page.keyboard.press('End');assert.equal(await timeline.inputValue(),String(max));
 assert.match(await page.locator('[data-replay-position]').innerText(),/最终战果/);
 await page.keyboard.press('Home');assert.equal(await timeline.inputValue(),'0');
 assert.ok(await timeline.evaluate(el=>el===window.originalReplayTimeline&&document.activeElement===el));
 const bounds=await timeline.boundingBox();await page.mouse.move(bounds.x+bounds.width*.2,bounds.y+bounds.height/2);await page.mouse.down();await page.mouse.move(bounds.x+bounds.width*.75,bounds.y+bounds.height/2,{steps:12});await page.mouse.up();
 const sought=Number(await timeline.inputValue());assert.ok(sought>max*.5&&sought<max*.9);assert.ok(await timeline.evaluate(el=>el===window.originalReplayTimeline));
 await page.locator('#campaign-replay-speed').selectOption('4');
 await page.getByRole('button',{name:'播放回放',exact:true}).click();
 await page.waitForFunction(previous=>Number(document.querySelector('#campaign-replay-frame').value)>previous,sought);
 await page.getByRole('button',{name:'暂停回放',exact:true}).click();const paused=await timeline.inputValue();await page.waitForTimeout(500);assert.equal(await timeline.inputValue(),paused);
 assert.equal(await saved(),original);await checkReplayLayout('campaign');await page.screenshot({animations:'disabled',path:out+'/replay-desktop.png'});
 await page.setViewportSize({width:844,height:390});await timeline.scrollIntoViewIfNeeded();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await checkReplayLayout('campaign');await page.screenshot({animations:'disabled',path:out+'/replay-mobile.png'});
 await page.locator('[data-action="replay-reset"]').click();assert.equal(await timeline.inputValue(),'0');assert.equal(await saved(),original);
 await page.getByRole('button',{name:'关闭弹窗'}).last().click();assert.equal(await saved(),original);
 await page.close();
 const {speed,context}=await standaloneReplay();
 await page.close();
 const appointments=await appointmentReturn();
 assert.deepEqual(errors,[]);
 if(process.argv.includes('--capture')){
  const {path,captures:manifest,imagePath}=await manualCaptureOutput('http://127.0.0.1:'+port),id='battle-replay';
  const files=['app.js','detail-panels.mjs','campaign-recording.mjs','campaign-replay.mjs','strategic-campaign.mjs','strategic-view.mjs','battle-presentation.css','ui-theme.css'];const hash=createHash('sha256');for(const file of files)hash.update(file).update(await readFile(file));
  const file=`images/player-actions/${id}.webp`;await sharp(out+'/replay-desktop.png').webp({quality:86}).toFile(imagePath(id));
  manifest[id]={playtestArt:false,title:'战后只读回放与可拖动时间条',file,group:'replay',sample:'真实战斗完成后的记录；接敌位置使用机制夹具，不作为自然局成绩',viewport:{width:1440,height:900},capturedAt:new Date().toISOString(),sourceHash:hash.digest('hex')};await writeFile(path,JSON.stringify(manifest,null,2)+'\n');
 }
 await writeFile(out+'/result.json',JSON.stringify({passed:true,recordedSteps:max,recordingBytes:Buffer.byteLength(JSON.stringify(r.replay)),scrub:true,playPause:true,unchangedWorld:true,layouts,speed,returns:[context,appointments],errors},null,2));
 console.log('PASS campaign and standalone playback, mouse and keyboard seeking, speed, pause, reset, readable desktop/mobile map, journal and replay return to report and pending appointments, retry and byte-identical saves.');
}catch(error){if(page&&!page.isClosed())await page.screenshot({path:out+'/failure.png'});throw error;}
finally{await browser?.close();server.kill();}
