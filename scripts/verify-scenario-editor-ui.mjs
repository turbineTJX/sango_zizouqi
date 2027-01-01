import {manualCaptureOutput} from './manual-capture-output.mjs';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {BUILTIN_SCENARIOS} from '../national-scenarios.mjs';
const out='work/scenario-editor-ui',port=process.env.SCENARIO_EDITOR_PORT||'4519';await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port},stdio:'pipe',windowsHide:true});let browser,page;
const errors=[],checks=[];
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(Error('server '+c)));});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
 page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 const a=name=>page.locator(`[data-se-action="${name}"]`),field=name=>page.locator(`[data-se-field="${name}"]`),tab=name=>page.locator(`[data-se-action="tab"][data-tab="${name}"]`);
 const shot=async name=>{await page.evaluate(()=>document.fonts.ready);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'viewport overflow '+name);if(await page.locator('.scenario-editor').count())assert.doesNotMatch(await page.locator('.scenario-editor').innerText(),/undefined|NaN/);await page.screenshot({path:`${out}/${name}.png`,fullPage:true,style:'#toast { visibility: hidden; }'});};
 const saved=()=>page.evaluate(async()=>JSON.parse(await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
 await page.goto(`http://127.0.0.1:${port}/`);await page.locator('[data-action="strategy"]').click();await page.locator('.scenario-ribbon').first().waitFor();assert.equal(await page.locator('[data-action="select-national-scenario"]').count(),BUILTIN_SCENARIOS.length);await shot('scenarios');await page.locator('[data-action="scenario-editor"]').click();
 await tab('officers').click();await field('query').fill('诸葛亮');await a('officer').filter({hasText:'诸葛亮'}).click();assert.equal(await field('officer-state').inputValue(),'free');assert.equal(await field('officer-debutDate').inputValue(),'208-01-01');assert.equal(await field('officer-freeDate').inputValue(),'208-01-01');await shot('reference-person-schedule');checks.push('reference allegiance and debut dates are populated');await tab('overview').click();
 await field('name').fill('编辑器验收剧本');await field('name').blur();await field('level').fill('5');await field('level').blur();await a('save').click();await page.locator('.scenario-editor-toolbar [role=status]').filter({hasText:'已保存'}).waitFor();await shot('overview');
 const ime=await page.context().newCDPSession(page);
 const compose=text=>ime.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
 for(const [panel,result,syllables,name] of [
  ['officers','.scenario-editor-table [data-se-action="officer"]',['guo','jia'],'郭嘉'],
  ['cities','.scenario-editor-city-list [data-se-action="city"]',['xu','chang'],'许昌']
 ]){
  await tab(panel).click();
  const query=field('query'),rows=page.locator(result);
  await query.focus();
  const focused=await query.elementHandle();
  for(const [index,syllable] of syllables.entries()){
   const prior=await rows.allTextContents();
   await compose(syllable[0]);await compose(syllable);
   assert.ok(await focused.evaluate(el=>el===document.activeElement),'composition keeps the original input focused');
   assert.deepEqual(await rows.allTextContents(),prior,'composition keeps the committed results visible');
   await ime.send('Input.insertText',{text:name[index]});
   assert.equal(await query.inputValue(),name.slice(0,index+1));
  }
  const filtered=await rows.allTextContents();
  assert.equal(filtered.length,1);assert.ok(filtered[0].includes(name));
  await compose('a');await compose('');
  assert.equal(await query.inputValue(),name);assert.deepEqual(await rows.allTextContents(),filtered);
  await query.blur();
  assert.equal(await page.locator('[data-se-status]').innerText(),'已保存','searching leaves the saved scenario clean');
  await focused.dispose();
 }
 await ime.detach();checks.push('Chinese IME commits and cancellation preserve search focus, results and saved status');
 await tab('cities').click();await page.locator('g[data-se-action="city"][data-id="xuchang"]').click();await field('city-gold').fill('12345');await field('city-gold').blur();await field('city-grain').fill('9876');await field('city-grain').blur();
 assert.equal(await page.locator('[data-se-status]').innerText(),'草稿');
 assert.equal(await page.locator('.scenario-editor-toolbar [role=status]').innerText(),'','a city edit clears the previous save notice');
 checks.push('draft status after editing city resources');await shot('cities');
 await a('undo').click();assert.equal(await field('city-grain').inputValue(),'20000');await a('redo').click();assert.equal(await field('city-grain').inputValue(),'9876');checks.push('undo redo');
 await tab('officers').click();await field('query').fill('郭嘉');await page.locator('[data-se-action="officer"][data-id="jia"]').click();await field('officer-city').selectOption('chenliu');await a('save').click();await page.locator('.scenario-editor-toolbar [role=status]').filter({hasText:'已保存'}).waitFor();await shot('officers');
 await page.reload();await page.locator('[data-action="strategy"]').click();await page.locator('.scenario-ribbon').first().waitFor();assert.equal(await page.locator('[data-action="select-national-scenario"]').count(),BUILTIN_SCENARIOS.length+1);await page.locator('[data-action="scenario-editor"]').click();await tab('officers').click();await field('query').fill('郭嘉');await a('officer').filter({hasText:'郭嘉'}).click();assert.equal(await field('officer-city').inputValue(),'chenliu');
 const downloadPromise=page.waitForEvent('download');await a('export').click();const download=await downloadPromise;await download.saveAs(`${out}/scenario.json`);checks.push('export');
 await page.locator('[data-se-import]').setInputFiles(`${out}/scenario.json`);await page.waitForFunction(()=>document.querySelector('.scenario-editor-library').textContent.includes('我的剧本（2）'));checks.push('collision import');
 const beforeImport=await page.locator('.scenario-editor-library').innerText();await page.locator('[data-se-import]').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"format":"wrong"}')});await page.locator('.scenario-editor-warning').waitFor();assert.equal(await page.locator('.scenario-editor-library').innerText(),beforeImport);checks.push('invalid import retains work');
 await tab('overview').click();await field('name').fill('');await field('name').blur();assert.ok(await a('save').isDisabled());await a('back').click();await page.locator('[data-action="scenario-editor"]').click();assert.equal(await field('name').inputValue(),'');await field('name').fill('编辑器验收剧本 副本');await field('name').blur();await a('save').click();checks.push('incomplete draft survives leaving');
 await tab('factions').click();await shot('factions');const factionCount=await page.locator('.scenario-editor-table tbody tr').count();await a('remove-faction').first().click();await a('cancel').click();assert.equal(await page.locator('.scenario-editor-table tbody tr').count(),factionCount);await a('remove-faction').first().click();await a('confirm-faction').click();assert.equal(await page.locator('.scenario-editor-table tbody tr').count(),factionCount-1);await a('undo').click();assert.equal(await page.locator('.scenario-editor-table tbody tr').count(),factionCount);await a('save').click();checks.push('faction removal confirm cancel undo');
 await page.setViewportSize({width:844,height:390});await tab('overview').click();await shot('landscape-overview');await tab('cities').click();await shot('landscape-cities');await tab('officers').click();await page.locator('[data-se-action="sort"][data-key="force"]').click();await page.locator('[data-se-action="sort"][data-key="force"]').click();const values=await page.locator('.scenario-editor-table tbody tr td:nth-child(5)').allTextContents();assert.deepEqual(values.map(Number),values.map(Number).sort((a,b)=>b-a));await shot('landscape-officers');checks.push('ability sort');await tab('factions').click();await shot('landscape-factions');
 await page.setViewportSize({width:390,height:844});await shot('portrait-factions');await page.setViewportSize({width:1440,height:1000});await tab('overview').click();await a('play').click();await page.locator('.ruler-strip [data-faction$="-cao"]').click();await shot('faction');await page.locator('[data-action="launch-national"]').click();await page.locator('.national-world').waitFor();
 const state=await saved();assert.equal(state.campaign.scenarioDocument.level,5);assert.equal(state.cities.find(c=>c.id==='xuchang').gold,12345);assert.equal(state.cities.find(c=>c.id==='xuchang').grain,9876);
 const roster=[...state.cities.flatMap(c=>c.units.map(u=>({id:u.id,city:c.id}))),...state.campaign.idle.map(o=>({id:o.unit.id,city:o.location}))];assert.equal(roster.find(o=>o.id==='jia').city,'chenliu');await shot('campaign');checks.push('real opening');
 await page.reload();await page.locator('.national-world').waitFor();assert.equal((await saved()).campaign.scenarioId,state.campaign.scenarioId);checks.push('reload');
 // Delete both source documents in an isolated editor tab, then reload the game.
 const editorPage=await context.newPage();await editorPage.goto(`http://127.0.0.1:${port}/`);await editorPage.locator('[data-action="strategy"]').click();await editorPage.locator('[data-action="scenario-editor"]').click();
 assert.equal(await editorPage.locator('[data-se-action="delete"]').count(),2);
 for(const id of await editorPage.locator('[data-se-action="delete"]').evaluateAll(buttons=>buttons.map(b=>b.dataset.id))){
  const remove=editorPage.locator('[data-se-action="delete"][data-id="'+id+'"]');await remove.click();
  await editorPage.locator('[data-se-action="confirm-delete"]').click();await remove.waitFor({state:'detached'});
 }
 await editorPage.close();await page.reload();await page.locator('.national-world').waitFor();assert.equal((await saved()).campaign.scenarioId,state.campaign.scenarioId);checks.push('library deletion keeps campaign');
 assert.deepEqual(errors,[]);await writeFile(`${out}/result.json`,JSON.stringify({passed:true,checks,errors},null,2));console.log('PASS scenario editor:',checks.join(', '));
 if(process.argv.includes('--manual')){
  const {path:capturesPath,captures,imagePath}=await manualCaptureOutput('http://127.0.0.1:'+port),hash=createHash('sha256');for(const file of ['scenario-editor.mjs','scenario-editor.css','scenario-document.mjs','scenario-library.mjs','national-lobby.mjs','national-scenarios.mjs','strategic-campaign.mjs','app.js'])hash.update(file).update(await readFile(file));const sourceHash=hash.digest('hex');
  for(const [id,file,title,viewport]of [['scenario-editor-overview','overview','剧本编辑概要',{width:1440,height:1000}],['scenario-editor-cities','cities','城池归属与开局资源',{width:1440,height:1000}],['scenario-editor-officers','officers','武将驻地安排',{width:1440,height:1000}],['scenario-editor-factions','factions','势力目录与增减',{width:1440,height:1000}],['scenario-editor-landscape','landscape-officers','手机横屏武将表与排序',{width:844,height:390}]]){
   await sharp(`${out}/${file}.png`).webp({quality:85}).toFile(imagePath(id));captures[id]={playtestArt:false,title,file:`images/player-actions/${id}.webp`,group:'scenario-editor',sample:'隔离浏览器的自建剧本演示；资源与人物驻地为手动开局配置，不作自然AI或平衡证据',viewport,capturedAt:new Date().toISOString(),sourceHash};
  }
  await writeFile(capturesPath,JSON.stringify(captures,null,2)+'\n');console.log('Updated five scenario editor manual captures.');
 }
}catch(e){if(page)await page.screenshot({path:`${out}/failure.png`,fullPage:true}).catch(()=>{});throw e;}finally{await browser?.close();server.kill();}
