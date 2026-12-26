import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {createRequire} from 'node:module';
import {mkdir,writeFile,readdir,readFile} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import assert from 'node:assert/strict';
import {ROOT} from './release-lib.mjs';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';

const {_electron}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
if(!process.argv[2])throw Error('Pass the built win-unpacked/SangoSovereign.exe');
const executablePath=resolve(process.argv[2]),out=join(process.env.SANGO_BUILD_ROOT?resolve(process.env.SANGO_BUILD_ROOT):ROOT,'.local','verify-desktop-'+Date.now()),userData=join(out,'profile');await mkdir(out,{recursive:true});
const environment={...process.env,SANGO_VERIFY:'1',SANGO_USER_DATA:userData};
const errors=[],initial=serializeCampaign(newCampaign(7));let expected;
async function launch(){const application=await _electron.launch({executablePath,env:environment,timeout:60000}),page=await application.firstWindow();page.on('pageerror',error=>errors.push(error.message));await page.locator('#app [data-action]').first().waitFor({timeout:60000});return {application,page};}
let current;
async function verifyOriginalBackup({application,page}){
 const key='sango-manual-save-v1:broken',raw='{"name":"残存进度","data":\r\n';
 const slot=()=>page.evaluate(async key=>{
  const {openSaveStorage}=await import('/save-storage.mjs'),store=await openSaveStorage();
  try{return await store.getItemWithVersion(key);}finally{store.close();}
 },key);
 await page.evaluate(async({key,raw})=>{const {writeSavedGame}=await import('/save-storage.mjs');await writeSavedGame(key,raw);},{key,raw});
 const original=await slot(),directory=join(userData,'exports'),before=await readdir(directory);
 assert.equal(original.raw,raw);assert.ok(original.version);
 // A normal export cannot opt out of JSON validation by naming a slot “原件”.
 await assert.rejects(page.evaluate(data=>window.sangoDesktop.exportSave('君临-残存进度-原件.json',data),raw));
 await page.locator('[data-action="settings"]').first().click();
 await page.locator('.modal [data-action="load"]').click();
 const row=page.locator(`[data-archive-key="${key}"]`),backup=row.locator('[data-action="archive-backup"]');
 await backup.waitFor();assert.equal(await row.locator('[data-action="archive-load"]').isDisabled(),true);
 // Exercise the real cancellation branch with a one-shot dialog stub in this test process.
 await application.evaluate(({dialog})=>{
  const show=dialog.showSaveDialog;
  dialog.showSaveDialog=async()=>{dialog.showSaveDialog=show;process.env.SANGO_VERIFY='1';return {canceled:true};};
  delete process.env.SANGO_VERIFY;
 });
 await backup.click();await row.locator('[data-action="archive-backup"]:enabled').waitFor();
 assert.equal(await application.evaluate(()=>process.env.SANGO_VERIFY),'1');
 assert.equal(await page.locator('#toast[data-cue="confirm"].show').count(),0);
 assert.deepEqual(await readdir(directory),before);assert.deepEqual(await slot(),original);
 await backup.click();await page.getByText('存档原件已导出',{exact:true}).waitFor();
 const added=(await readdir(directory)).filter(file=>!before.includes(file));
 assert.equal(added.length,1);assert.match(added[0],/-原件\.json$/);
 assert.deepEqual(await readFile(join(directory,added[0])),Buffer.from(raw));
 assert.deepEqual(await slot(),original);
}
try{
 current=await launch();await addSaveFixture(current.application.context(), (raw, seedSave)=>{
  if(!localStorage.getItem('native-verification-fixture')){localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));seedSave('sango-sovereign-v2',raw);localStorage.setItem('native-verification-fixture','1');}
 },initial);
 await current.page.goto('sango://game/#strategy');await current.page.reload();await current.page.locator('.sovereign-hud').waitFor({timeout:60000});
 assert.equal(await current.page.evaluate(()=>location.origin),'sango://game');
 assert.equal(await current.page.evaluate(()=>typeof window.require),'undefined');
 assert.deepEqual(await current.application.evaluate(({BrowserWindow})=>{const prefs=BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();return {nodeIntegration:prefs.nodeIntegration,contextIsolation:prefs.contextIsolation,sandbox:prefs.sandbox};}),{nodeIntegration:false,contextIsolation:true,sandbox:true});
 const release=JSON.parse(await readFile(join(dirname(dirname(executablePath)),'native-release.json'),'utf8'));
 if(!release.codeOnly){
  const publicArt=await current.page.evaluate(async()=>await(await fetch('/local-art/manifest.json')).json());assert.equal(publicArt.id,'local-playtest');assert.ok(Object.keys(publicArt.portraits).length>0);assert.ok(Object.keys(publicArt.models).length>0);
  const portrait=Object.values(publicArt.portraits)[0];assert.match(portrait,/^\/local-art\/files\/[^/]+$/);
  const files=release.art.files,paths=['manifest.json','playtest/files/'+portrait.split('/').at(-1),...[/^town\/.+\.png$/, /^officers\/.+\.png$/, /^music\/.+\.ogg$/, /^voices\/.+\.wav$/, /^playtest\/files\/.+\.glb$/, /^playtest\/files\/.+\.png$/].map(pattern=>Object.keys(files).find(path=>pattern.test(path)))];
  for(const path of paths){assert.ok(path,'each artwork kind is present');const response=await current.page.evaluate(async path=>{const url=path.startsWith('playtest/files/')?'/local-art/files/'+path.split('/').at(-1):'/assets/'+path,r=await fetch(url),bytes=await r.arrayBuffer();return {status:r.status,bytes:bytes.byteLength,sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')};},path);assert.deepEqual(response,{status:200,...files[path]},path);}
 }
 const report=current.page.locator('#overlay-root').getByRole('button',{name:'确认',exact:true});
 if(await report.isVisible())await report.click();
 expected=JSON.parse(await current.page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')));
 await current.page.locator('[data-action="settings"]').first().click();
 for(const action of ['save','load','export','import'])await current.page.locator('.modal [data-action="'+action+'"]').waitFor();
 assert.equal(await current.page.evaluate(()=>typeof window.sangoDesktop?.exportSave),'function');
 await current.page.locator('[data-action="export"]').click();await current.page.getByText('存档已导出',{exact:true}).waitFor();
 const files=await readdir(join(userData,'exports'));assert.equal(files.length,1);const saveFile=join(userData,'exports',files[0]);assert.deepEqual(JSON.parse(await readFile(saveFile,'utf8')),expected);
 await current.page.locator('#import-file').setInputFiles(saveFile);await current.page.getByText('存档导入成功',{exact:true}).waitFor();await current.page.locator('.sovereign-hud').waitFor();
 await current.application.close();current=null;
 current=await launch();await current.page.goto('sango://game/#strategy');await current.page.reload();await current.page.locator('.sovereign-hud').waitFor({timeout:60000});assert.deepEqual(JSON.parse(await current.page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'))),expected);
 await verifyOriginalBackup(current);
 assert.deepEqual(errors,[]);await writeFile(join(out,'result.json'),JSON.stringify({passed:true,executablePath,userData,checks:['packaged executable starts','stable application origin','sandboxed renderer','export and import','save survives process restart','normal export rejects invalid JSON','cancelled backup leaves no file or success message','truncated save backed up byte for byte without modifying the slot'],errors},null,2));console.log('Desktop native release verified: '+out);
}catch(error){
 if(current)console.error(await current.page.locator('#overlay-root').innerText().catch(()=>''));
 throw error;
}finally{if(current)await current.application.close();}
