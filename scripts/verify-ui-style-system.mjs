import {closeCouncil,councilCommand} from './council-ui-helpers.mjs';
import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
// Cross-page visual contract: readability, matching dialog chrome, viewport bounds
// and unchanged saves. Screenshots are part of the review, not a replacement for it.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
const out=process.env.UI_STYLE_OUT||'work/ui-style-system/current',port=Number(process.env.UI_STYLE_PORT)||4495,origin=`http://127.0.0.1:${port}`;
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},windowsHide:true,stdio:'pipe'});
let browser,page;const errors=[],panels=[],checks=[];
const shot=async name=>{await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:`${out}/${name}.png`,animations:'disabled'});};
const a=name=>page.locator(`[data-action="${name}"]`);
const close=()=>page.locator('.modal-header [data-action="close"]').click();
async function expectToken(selector,property,token){
 const values=await page.locator(selector).first().evaluate((el,{property,token})=>{
  const probe=document.createElement('span');probe.style[property]=`var(${token})`;document.body.append(probe);
  const actual=getComputedStyle(el)[property],expected=getComputedStyle(probe)[property];probe.remove();return {actual,expected};
 },{property,token});
 assert.equal(values.actual,values.expected,selector+' '+property);
}
// CSS viewport sizes, including the usable area of a windowed laptop.
const desktops=[[1280,640],[1280,720],[1366,768],[1536,864],[1600,900],[1920,1080],[2560,1440],[1440,900]]
 .map(([width,height])=>({width,height}));
async function checkDesktopLayout(name,selector,size){
 for(const viewport of desktops){
  await page.setViewportSize(viewport);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const issues=await page.locator(selector).evaluateAll((nodes,size)=>{
   const problems=[];
   for(const el of nodes){
    const r=el.getBoundingClientRect();
    if(!r.width||r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1)problems.push(el.className+' outside viewport');
    if(size&&getComputedStyle(el).fontSize!==size)problems.push(el.className+' '+getComputedStyle(el).fontSize);
    if(el.scrollWidth>el.clientWidth+2)problems.push(el.className+' horizontal overflow');
   }
   return nodes.length?problems:['missing '+size];
  },size);
  assert.deepEqual(issues,[],name+' '+viewport.width+'x'+viewport.height);
  if([1366,2560].includes(viewport.width))await shot(name+'-'+viewport.width);
 }
}
async function inspect(name){
 await page.evaluate(()=>document.fonts.ready);
 const style=await page.locator('.modal').evaluate(el=>{
  const s=getComputedStyle(el),h=getComputedStyle(el.querySelector('.modal-header')),c=getComputedStyle(el.querySelector('.close-button'));
  const lum=rgb=>{const v=rgb.map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4});return v[0]*.2126+v[1]*.7152+v[2]*.0722;};
  const contrast=(a,b)=>{a=lum(a);b=lum(b);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
  const rgb=s=>s.match(/[\d.]+/g)?.slice(0,3).map(Number);
  const box=el.getBoundingClientRect(),probe=document.createElement('span');
  probe.style.color='var(--ui-panel-raised)';el.append(probe);const panel=rgb(getComputedStyle(probe).color);probe.remove();
  return {font:s.fontFamily,color:s.color,background:s.backgroundImage,header:h.backgroundImage,frame:s.borderImageSource,closeRadius:c.borderRadius,closeColor:c.color,
   contrast:contrast(rgb(s.color),panel),inside:box.left>=0&&box.top>=0&&box.right<=innerWidth+1&&box.bottom<=innerHeight+1,
   titleSize:getComputedStyle(el.querySelector('h2')).fontSize};
 });
 assert.ok(style.contrast>=4.5,`${name}: text contrast`);assert.ok(style.inside,`${name}: viewport bounds`);
 assert.match(style.frame,/cloud-jade-frame\.png/,`${name}: shared drawn frame`);
 const cdp=await page.context().newCDPSession(page);
 try{
  await cdp.send('DOM.enable');await cdp.send('CSS.enable');const {root}=await cdp.send('DOM.getDocument');
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'.modal-header h2'});
  style.renderedFonts=(await cdp.send('CSS.getPlatformFontsForNode',{nodeId})).fonts;
  assert.ok(style.renderedFonts.some(f=>f.isCustomFont&&/Noto Serif SC/.test(f.familyName)&&f.glyphCount>0),`${name}: title must render the shipped font, not an installed fallback`);
 }finally{await cdp.detach();}
 panels.push({name,...style});await shot(name);
 if(page.viewportSize().width>=1001)await checkDesktopLayout(name,'.modal');
}
try{
 let serverErrors='';server.stderr.on('data',b=>serverErrors+=b);
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(Error('server '+c+': '+serverErrors)));});
 const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
 browser=await chromium.launch(existsSync(edge)?{executablePath:edge,headless:true}:{channel:'msedge',headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
 page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
 const trialRequests=[];
 page.on('request',request=>{
  const path=new URL(request.url()).pathname;
  if(/^\/(?:formation-trial(?:-view)?\.(?:mjs|css)|trial-muster\.mjs)$/.test(path)) trialRequests.push(path);
 });
 await page.addInitScript(gameOrigin=>{if(window===top&&location.origin===gameOrigin)localStorage.setItem('sango-battle-onboarding-v1',JSON.stringify({version:1,status:'skipped',battleKey:null,step:0}));},origin);
 await page.goto(origin);await page.locator('.mode-selection').waitFor();
 await page.evaluate(async()=>{for(const src of ['/ui-materials/cloud-jade-frame.png','/ui-materials/ink-silk-panel.png']){const img=new Image();img.src=src;await img.decode();if(!img.naturalWidth)throw Error('Missing dialog artwork: '+src);}});
 await shot('01-lobby');
 const titleActions=await page.locator('.title-entry [data-action],.title-footer [data-action]').evaluateAll(items=>items.map(el=>el.dataset.action));
 assert.deepEqual(titleActions,['strategy','campaign-lobby','load','officer-editor','scenario-editor','treasure-editor','exit-game']);
 await a('settings').focus();await page.keyboard.press('Enter');await inspect('02-settings');
 await expectToken('.modal-header h2','fontSize','--ui-text-title');
 await expectToken('.audio-track-picker > span','fontSize','--ui-text-sm');await close();
 assert.ok(await a('settings').evaluate(el=>el===document.activeElement),'Closing settings restores the title-screen keyboard focus');
 // A bookmark to the retired trial must boot into the normal menu, even on a fresh document.
 await page.goto(origin+'/index.html#formation-trial');
 await page.locator('.mode-selection').waitFor();
 assert.equal(await page.locator('[data-action="formation-trial"],.trial-board').count(),0);
 assert.deepEqual(trialRequests,[],'The game must not request the retired scripts or stylesheet');
 await page.keyboard.press('F1');
 await page.locator('.page-guide-speech').waitFor();
 assert.equal(await page.locator('#page-guide-title').innerText(),'选择游戏模式');
 assert.deepEqual(await page.locator('.page-guide-stage-nav [data-guide-index]').evaluateAll(items=>items.map(el=>el.getAttribute('aria-label'))),['战役模式','普通模式','继续游戏']);
 await page.locator('.page-guide-x').click();
 for(const viewport of [{width:667,height:375},{width:390,height:844},...desktops]){
  await page.setViewportSize(viewport);
  const visible=await page.locator('.main-menu [data-action]').evaluateAll(items=>items.filter(el=>{
   const line=document.createRange();line.selectNodeContents(el);
   const r=el.getBoundingClientRect();
   return line.getClientRects().length===1&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1;
  }).map(el=>el.dataset.action));
  assert.deepEqual(visible,titleActions,'All current menu entries must fit the viewport on one line each');
 }
 checks.push('Old trial links open the main menu. Only current game modes appear in the menu and its guide.');
 await a('strategy').click();await page.locator('.scenario-ribbon').first().waitFor();await page.waitForTimeout(600);await shot('03-scenarios');
 const row=page.locator('.scenario-ribbon').nth(1);
 await row.focus();
 assert.equal(await page.locator('.scenario-landscape').getAttribute('data-scenario-preview'),await row.getAttribute('data-scenario'));
 assert.equal(await page.locator('.scenario-landscape .selection-map [data-action]').count(),0);
 await a('lobby').click();await a('campaign-lobby').click();
 const contrast=await page.locator('.historical-map-card').first().evaluate(el=>{
  const s=getComputedStyle(el.querySelector('summary'));return {color:s.color,fontSize:s.fontSize};
 });assert.equal(contrast.color,panels[0].color);await shot('04-historical');
 await a('historical-template').first().click();await a('launch-custom').click();await inspect('05-battle-review');
 await a('scenario-launch-confirm').click();await page.locator('#battle-board').waitFor();await page.waitForTimeout(700);await shot('06-battle');
 await checkDesktopLayout('battle','.arena-strength .strength-breakdown','14px');
 await expectToken('.arena-strength b','fontSize','--ui-text-section');
 await expectToken('.strength-breakdown','fontSize','--ui-text-sm');
 await page.setViewportSize({width:844,height:390});await page.locator('.battle-unit').first().click();await inspect('07-battle-detail-landscape');
 await close();await shot('08-battle-landscape');
 await context.close();
 const campaign=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',hasTouch:true});
 await addSaveFixture(campaign, ({raw,origin}, seedSave)=>{if(window!==top||location.origin!==origin)return;seedSave('sango-sovereign-v2',raw);localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));},{raw:serializeCampaign(newCampaign(203,'guandu-200')),origin});
 page=await campaign.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/#strategy');await page.locator('.national-world').waitFor();await shot('09-map');
 const saved=()=>page.evaluate(async()=>await(await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 const before=await saved();
 await page.locator('[data-action="faction-directory"][data-kind="officer"]').click();await inspect('10-roster');
 await checkDesktopLayout('roster-header','.personnel-table .field-sort','16px');
 await expectToken('.personnel-table .field-sort','fontSize','--ui-text-base');
 await page.locator('[data-action="officer-directory-tab"][data-tab="aptitudes"]').click();
 await expectToken('[data-officer-page="aptitudes"] td.numeric','color','--ui-accent');await shot('10a-aptitudes');
 await page.locator('[data-action="officer-directory-tab"][data-tab="status"]').click();
 await page.locator('.talent-panel>summary').click();await expectToken('.talent-panel>summary','backgroundColor','--ui-panel-recessed');
 await page.locator('.officer-directory [data-action="faction-object"]').first().click();await inspect('11-officer');
 const dossier=page.locator('.modal .info-dossier');
 assert.equal(await dossier.locator('.rating-polygon').count(),1);
 assert.equal(await dossier.locator('.officer-ratings dd').count(),5);
 assert.equal(await dossier.locator('.officer-merit progress').count(),1);
 assert.doesNotMatch(await dossier.innerText(),/距升级/);
 await checkDesktopLayout('officer-fields','.officer-ratings :is(dt,dd),.officer-merit>span,.personal-links>*','16px');
 await dossier.locator('[data-page="技能"]').click();
 for(const name of ['卞氏','仓慈','曹操']){
  await dossier.locator('.info-object-list').getByText(name,{exact:true}).click();
  assert.equal(await dossier.getAttribute('data-info-page'),'兵种适性');
  assert.equal(await dossier.locator('.info-object.selected').innerText(),name);
  assert.equal(await dossier.locator('.info-portrait').getAttribute('data-art-scene'),'portrait');
 }
 await dossier.locator('[data-page="基本"]').click();
 await dossier.locator('[data-kind="stipend"]').click();
 await a('campaign-info-back').click();
 assert.equal(await dossier.locator('.info-object.selected').innerText(),'曹操');
 await a('directory-back').click();await page.setViewportSize({width:844,height:390});await inspect('12-roster-landscape');await close();
 await councilCommand(page,'faction-domestic');await inspect('13-domestic-landscape');await close();await closeCouncil(page);
 await a('settings').click();await inspect('14-settings-landscape');await close();
 await page.setViewportSize({width:1440,height:900});
 await a('campaign-info').click();await page.locator('[data-action="info-menu-list"][data-kind="city"]').click();
 await expectToken('.info-scope-filter button[aria-pressed=true]','backgroundColor','--ui-selected');await close();await close();
 await page.locator('.map-search summary').click();await page.locator('#national-city-search').selectOption('xuchang');
 await page.locator('[data-action="map-city-commands"][data-group="military"]').click();
 await page.locator('.city-command-grid [data-task="draft"]').click();
 await expectToken('.unit-muster','backgroundColor','--ui-panel-recessed');await expectToken('.unit-muster-name','color','--ui-text');
 await inspect('15-muster');await close();
 await page.keyboard.press('F1');await page.locator('.page-guide-speech').waitFor();
 await expectToken('.page-guide-current p','color','--ui-text');await shot('16-guide');
 await expectToken('.page-guide-current p','fontSize','--ui-text-base');
 for(const selector of ['.page-guide-footer [data-guide-done]','.page-guide-details summary','.page-guide-catalogue-link']){
  await expectToken(selector,'fontSize','--ui-text-base');
  assert.ok((await page.locator(selector).boundingBox()).height>=38,selector+' control height');
 }
 for(const viewport of [{width:1440,height:900},{width:844,height:390}]){
  await page.setViewportSize(viewport);await page.waitForTimeout(200);
  assert.ok(await page.locator('.page-guide-speech').evaluate(el=>{
   const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&
    [...el.querySelectorAll('.page-guide-footer button')].every(b=>{const x=b.getBoundingClientRect();return x.left>=r.left&&x.right<=r.right&&x.bottom<=r.bottom;});
  }),'Guide controls remain inside the speech panel and viewport');
 }
 await shot('17-guide-landscape');
 await page.locator('.page-guide-x').click();
 assert.equal(await saved(),before,'Browsing the themed pages must leave the save unchanged.');
 for(const p of panels){assert.equal(p.font,panels[0].font,p.name+' font');assert.equal(p.header,panels[0].header,p.name+' header');assert.equal(p.closeRadius,panels[0].closeRadius,p.name+' close');}
 checks.push('All sampled dialog types render the shipped Noto Serif SC font and share header material and close shape','Readable main text and historical-card disclosure','Aptitude grades, roster details, scope selection, muster and help use shared tokens','Desktop and landscape modal bounds','Campaign save unchanged after all inspections');
 assert.deepEqual(errors,[]);
 await writeFile(`${out}/result.json`,JSON.stringify({passed:true,checks,panels,errors},null,2));console.log(checks.join('\n'));
}catch(error){await page?.screenshot({path:`${out}/failure.png`}).catch(()=>{});throw error;}
finally{await browser?.close();server.kill();}
