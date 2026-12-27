import {addSaveFixture} from './save-fixture-ui-helpers.mjs';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {fieldFromCity} from '../tests/helpers/field-campaign.mjs';
import {officerActivities} from '../officer-activity.mjs';
import {activityArtScene,OFFICER_ART_KEYS,OFFICER_ART_SOURCE_KEYS} from '../officer-art-scenes.mjs';
import {ASSET_ROOT,OFFICER_ASSET_ROOT,assetFile} from '../asset-workspace.mjs';
import {mergeOfficerFaces} from '../map-art-delivery.mjs';
import {FAMOUS_OFFICERS} from '../famous-officers.mjs';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright'),port='4191',out='outputs/officer-art';mkdirSync(out,{recursive:true});
const manifest=JSON.parse(readFileSync(resolve(OFFICER_ASSET_ROOT,'manifest.json'),'utf8'));
const {portraitSet}=JSON.parse(readFileSync(resolve(ASSET_ROOT,'manifest.json'),'utf8'));
const published=portraitSet?mergeOfficerFaces(manifest.officers,JSON.parse(readFileSync(assetFile(portraitSet),'utf8'))):manifest.officers;
const expectedImages=Object.values(published).reduce((n,s)=>n+Object.keys(s).length,0);
const expectedSources=Object.values(manifest.officers).reduce((n,s)=>n+OFFICER_ART_SOURCE_KEYS.filter(k=>s[k]).length,0);
const indexFile=resolve(OFFICER_ASSET_ROOT,'batches/index.json'),index=existsSync(indexFile)?JSON.parse(readFileSync(indexFile,'utf8')):{batches:[]},latest=index.batches.at(-1);
const batch=latest?JSON.parse(readFileSync(resolve(OFFICER_ASSET_ROOT,'batches',latest+'.json'),'utf8')):{officerIds:[]};
const revisedFile=resolve(OFFICER_ASSET_ROOT,'replacements.json');
const revised=existsSync(revisedFile)?JSON.parse(readFileSync(revisedFile,'utf8')).officers:{};
const sampleIds=[...new Set(['cao','person-99','person-290',...batch.officerIds,...Object.keys(revised)])].filter(id=>manifest.officers[id]);
async function checkFamousGallery(tab){
 const ids=Object.keys(FAMOUS_OFFICERS).filter(id=>revised[id]);
 if(!ids.length)return;
 const previous=tab.viewportSize();
 await tab.setViewportSize({width:1320,height:132+Math.ceil(ids.length/7)*194});
 const urls=await tab.evaluate(async ids=>{
  const {art}=await import('/art-assets.mjs'),{OFFICER_BY_ID}=await import('/officer-catalog.mjs');
  const sheet=document.createElement('div');sheet.id='famous-gallery';
  sheet.style.cssText='position:fixed;inset:0 auto auto 0;z-index:99999;background:#142321;color:#f6e5bc;padding:26px 32px 22px;font:21px var(--serif);width:max-content';
  const title=document.createElement('div');
  title.style.cssText='font-size:30px;letter-spacing:5px;border-bottom:1px solid #a99361;padding-bottom:14px;margin-bottom:18px;display:flex;align-items:baseline;justify-content:space-between';
  title.textContent='三国君临 · 名将图鉴';
  const count=document.createElement('span');count.style.cssText='font-size:18px;letter-spacing:2px;color:#c9b386';
  count.textContent=ids.length+' 人';title.append(count);sheet.append(title);
  const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(7,148px);gap:10px 16px;text-align:center';
  for(const id of ids){
   const card=document.createElement('div'),portrait=document.createElement('div'),name=document.createElement('div');
   portrait.dataset.artPortrait=id;portrait.dataset.artScene='portrait';
   portrait.style.cssText='width:148px;height:148px;outline:1px solid #b89b64aa';
   name.textContent=OFFICER_BY_ID[id].name;name.style.cssText='line-height:36px;letter-spacing:3px';
   card.append(portrait,name);grid.append(card);
  }
  sheet.append(grid);document.body.append(sheet);art.decorate(sheet);
  const imgs=[...sheet.querySelectorAll('img')];
  await Promise.all(imgs.map(el=>{el.loading='eager';return el.decode();}));
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  return imgs.map((img,i)=>{
   const id=ids[i],{crops}=art.resolvePortrait(id,'portrait'),[x,y,w,h]=crops.face;
   const box=img.parentElement.getBoundingClientRect(),r=img.getBoundingClientRect();
   if(Math.abs(r.left+x*r.width-box.left)>1||Math.abs(r.top+y*r.height-box.top)>1||
      Math.abs(w*r.width-box.width)>1||Math.abs(h*r.height-box.height)>1)throw Error('名将头像偏离审定取景 '+id);
   return img.getAttribute('src');
  });
 },ids);
 assert.deepEqual(urls,ids.map(id=>manifest.officers[id].neutral.url));
 const sheet=tab.locator('#famous-gallery');
 await sheet.screenshot({path:out+'/famous-'+ids.length+'.png'});
 await sheet.evaluate(el=>el.remove());
 await tab.setViewportSize(previous);
}
async function checkReplacements(tab,ids,number){
 const loaded=await tab.evaluate(async ids=>{
  const {art}=await import('/art-assets.mjs'),{OFFICER_BY_ID}=await import('/officer-catalog.mjs');
  const sheet=document.createElement('div');sheet.id='revised-portraits';
  sheet.style.cssText='position:fixed;inset:0 auto auto 0;z-index:99999;background:#182321;color:#efe2c8;width:1100px;padding:22px 34px 30px;font:18px var(--serif)';
  const grid='display:grid;align-items:center;justify-items:center;grid-template-columns:112px 190px 168px 150px 1fr 1fr';
  const row=document.createElement('div');row.style.cssText=grid+';height:52px;color:#d8bd86';
  for(const label of ['名将','头像','40 · 36 · 28 px','立绘','办事','指挥']){
   const title=document.createElement('span');title.textContent=label;row.append(title);
  }
  sheet.append(row);
  for(const id of ids){
   const strip=document.createElement('div');strip.style.cssText=grid+';height:264px;border-top:1px solid #aa966354';
   const name=document.createElement('strong');name.textContent=OFFICER_BY_ID[id].name;name.style.fontSize='26px';strip.append(name);
   const portrait=(scene,w,h=w)=>{
    const box=document.createElement('div');box.dataset.artPortrait=id;box.dataset.artScene=scene;
    box.style.cssText='width:'+w+'px;height:'+h+'px;'+(w<=40?'border-radius:50%;outline:1px solid #a08a5f':'');
    return box;
   };
   const small=document.createElement('div');small.style.cssText='display:flex;align-items:center;gap:10px';
   small.append(...[40,36,28].map(n=>portrait('roster',n)));
   strip.append(portrait('portrait',180),small,portrait('detail',144,240),portrait('domestic',190,210),portrait('battle',190,210));
   sheet.append(strip);
  }
  document.body.append(sheet);art.decorate(sheet);
  const imgs=[...sheet.querySelectorAll('img')];
  await Promise.all(imgs.map(img=>{img.loading='eager';return img.decode();}));
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  return imgs.map(img=>{
   const el=img.parentElement;
   if(el.dataset.artSource==='neutral'&&el.dataset.artScene!=='detail'&&img.height<=el.clientHeight)throw Error('头像未按脸部取景');
   return img.getAttribute('src');
  });
 },ids);
 assert.deepEqual(loaded,ids.flatMap(id=>{
  const {neutral,work,command}=manifest.officers[id];
  return [...Array(5).fill(neutral.url),work.url,command.url];
 }));
 const sheet=tab.locator('#revised-portraits');
 await sheet.screenshot({path:out+'/revised-'+number+'.png'});
 await sheet.evaluate(el=>el.remove());
 await checkMiniatures(tab,ids,number);
}
async function checkMiniatures(tab,ids,number){
 const state=newCampaign(203,'guandu-200'),army=fieldFromCity(state,'xuchang',{ids:['cao']});
 await tab.evaluate(async({state,armyId,ids})=>{
  const {art}=await import('/art-assets.mjs'),{OFFICER_BY_ID}=await import('/officer-catalog.mjs');
  const {armyMapMarkers}=await import('/strategic-army-markers.mjs'),{AbilityCues}=await import('/ability-cues.mjs');
  const army=state.armies.find(a=>a.id===armyId),root=document.createElement('div');
  root.id='small-portraits';root.style.cssText='position:fixed;left:0;top:0;z-index:99999;background:#182321;padding:10px;width:max-content';
  document.body.append(root);
  for(const id of ids){
   const {name}=OFFICER_BY_ID[id],row=document.createElement('div');
   row.style.cssText='display:flex;align-items:center;gap:12px;padding:6px';
   army.leader=id;Object.assign(army.units[0],{id,name});
   row.innerHTML='<svg class="strategy-world national-world" style="width:80px;height:66px;position:static" viewBox="-1 -1 80 66">'+armyMapMarkers(state,{},()=>({x:39,y:91}))+'</svg>';
   root.append(row);
   const marker=row.querySelector('[data-map-army-card] pattern'),neutral=art.resolvePortrait(id,'portrait');
   const bounds=row.querySelector('[data-army-portrait]').getBBox();
   if(bounds.width!==30||bounds.height!==40)throw Error('立绘改变军牌点选范围 '+name);
   if(!marker||marker.querySelector('image').getAttribute('href')!==neutral.url||Math.abs(marker.viewBox.baseVal.height-neutral.view.height)>.01)throw Error('军牌头像取景错误 '+name);
   if(getComputedStyle(row.querySelector('.army-portrait-frame')).fill!=='none')throw Error('军牌头像被边框遮挡');
   const host=document.createElement('div');host.style.width='262px';row.append(host);
   const cues=new AbilityCues(host);
   cues.push([{from:id,name,side:0,label:'指挥',skill:true,combo:true,tick:1}],0);
   cues.advance(0);
   const card=host.querySelector('.active'),img=card.querySelector('img');
   card.style.animation='none';host.querySelector(':disabled').remove();
   await img.decode();
   const command=art.resolvePortrait(id,'battle');
   if(img.getAttribute('src')!==command.url)throw Error('战法来源错误 '+name);
   for(const [w,h] of [[23,28],[48,66]]){
    const box=img.parentElement;
    box.style.flexBasis=w+'px';box.style.height=h+'px';
    const frame=box.getBoundingClientRect(),image=img.getBoundingClientRect();
    const [x,y,cw,ch]=command.crops.face;
    if(Math.abs(image.height*ch-frame.height)>1||Math.abs(image.top+y*image.height-frame.top)>1||
       Math.abs(image.left+(x+cw/2)*image.width-frame.left-frame.width/2)>1)throw Error('战法头像取景错误 '+name);
   }
  }
 },{state,armyId:army.id,ids});
 await tab.locator('#small-portraits').screenshot({path:out+'/small-'+number+'.png'});
 await tab.locator('#small-portraits').evaluate(el=>el.remove());
}
async function checkDelayedArmyPortrait(browser){
 const state=newCampaign(203,'guandu-200'),army=fieldFromCity(state,'xuchang',{ids:['dun']});
 const tab=await browser.newPage({serviceWorkers:'block'});
 let resume;
 const promise=new Promise(done=>{resume=done;});
 await tab.route('**/assets/officers/manifest.json',async route=>{await promise;await route.continue();});
 await addSaveFixture(tab,(save,seedSave)=>seedSave('sango-sovereign-v2',save),serializeCampaign(state));
 try{
  await tab.goto(`http://127.0.0.1:${port}/#strategy`,{waitUntil:'domcontentloaded'});
  const marker=tab.locator('[data-campaign-army="'+army.id+'"] [data-army-portrait="dun"]');
  await marker.locator('.army-map-initial').waitFor({state:'attached',timeout:12000});
  const host=await marker.elementHandle();
  resume();
  await marker.locator('pattern image').waitFor({state:'attached',timeout:12000});
  assert.equal(await marker.locator('image').getAttribute('href'),manifest.officers.dun.neutral.url);
  assert.equal(await marker.locator('.army-map-initial').count(),0);
  assert.ok(await host.evaluate(el=>el.isConnected),'late portrait updates the existing card');
 }finally{resume();await tab.close();}
}
const s=newCampaign(81,'guandu-200'),save=serializeCampaign(s),activityScene=activityArtScene(officerActivities(s).get('cao'));
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,SANGO_ART:'off'},stdio:'pipe',windowsHide:true});let browser;
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);server.once('exit',c=>no(Error('server '+c)));});
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await addSaveFixture(page, (save, seedSave)=>{seedSave('sango-sovereign-v2',save);localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));},save);
 await page.goto(`http://127.0.0.1:${port}/#strategy`);await page.locator('.national-world').waitFor();
 const sovereign=page.locator('.sovereign-portrait img'),cao=manifest.officers.cao;
 await sovereign.evaluate(img=>img.decode());
 assert.equal(await sovereign.getAttribute('src'),(cao.portrait||cao.neutral).url);
 // Current campaigns may immediately present existing strategic alerts. Dismiss
 // the real report before measuring read-only officer inspection.
 if(await page.locator('#overlay-root #modal-title').count()){
  assert.equal(await page.locator('#overlay-root #modal-title').innerText(),'战略奏报');
  await page.getByRole('button',{name:'关闭弹窗',exact:true}).click();await page.locator('#overlay-root .modal-backdrop').waitFor({state:'hidden'});
 }
 const before=await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2'));
 await page.locator('[data-action="faction-directory"][data-kind="officer"]').click();await page.locator('[data-action="faction-object"][data-id="cao"]').click();
 const face=page.locator('.info-portrait img');
 // The dossier now has a fixed-size control. Check the illustration inside it.
 async function checkStandee(){
  await face.evaluate(img=>img.decode());
  const source=manifest.officers.cao.neutral;
  assert.equal(await face.getAttribute('src'),source.url);
  const frame=await face.evaluate(img=>{
   const box=img.getBoundingClientRect(),outer=img.parentElement.getBoundingClientRect();
   return {width:img.naturalWidth,height:img.naturalHeight,fit:getComputedStyle(img).objectFit,
    visible:box.width>0&&box.height>0&&box.left>=outer.left-1&&box.right<=outer.right+1&&box.top>=outer.top-1&&box.bottom<=outer.bottom+1};
  });
  assert.deepEqual(frame,{width:source.width,height:source.height,fit:'contain',visible:true});
 }
 await checkStandee();await page.screenshot({path:out+'/detail-desktop.png'});
 await page.locator('[data-action="campaign-info-page"][data-page="当前动态"]').click();await face.evaluate(img=>img.decode());assert.equal(await face.getAttribute('src'),await page.evaluate(async scene=>(await import('/art-assets.mjs')).art.portraitURL('cao',scene),activityScene));
 assert.equal(await page.evaluate(async ()=>await (await import('/save-storage.mjs')).readSavedGame('sango-sovereign-v2')),before);
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);const mobileStandee=await page.locator('.info-portrait').boundingBox();assert.ok(mobileStandee.height<=230&&mobileStandee.y+mobileStandee.height<=844,'complete mobile standee stays in view');await page.screenshot({path:out+'/detail-mobile.png'});
 await page.locator('[data-action="campaign-info-page"][data-page="基本"]').click();await checkStandee();
 const component=await browser.newPage({viewport:{width:1440,height:1000}});await component.goto(`http://127.0.0.1:${port}/assets/officers/gallery.html`);
 const sample=component.locator(sampleIds.map(id=>'section[data-officer-id="'+id+'"] img').join(','));await sample.evaluateAll(imgs=>Promise.all(imgs.map(i=>{i.loading='eager';return i.decode();})));const decodedSampleImages=await sample.count();assert.equal(await component.locator('img').count(),expectedSources);for(const id of sampleIds)await component.locator('section[data-officer-id="'+id+'"]').screenshot({path:out+'/'+id+'-final.png'});
 await component.goto(`http://127.0.0.1:${port}/`);
 // app.js owns initialization. A second init can race it and clear the test data.
 const ready=tab=>tab.evaluate(async()=>{
  const {art}=await import('/art-assets.mjs');
  if(art.hasOfficerArt)return;
  await new Promise((done,fail)=>{
   const timer=setTimeout(()=>fail(Error('没有加载武将清单')),15000);
   document.addEventListener('sango-art-ready',function check(){
    if(!art.hasOfficerArt)return;
    clearTimeout(timer);document.removeEventListener('sango-art-ready',check);done();
   });
  });
 });
 await ready(component);
 const revisedIds=Object.keys(revised);
 await checkFamousGallery(component);
 for(let i=0;i<revisedIds.length;i+=3)await checkReplacements(component,revisedIds.slice(i,i+3),1+i/3);
 if(revised.dun)await checkDelayedArmyPortrait(browser);
 const resolved=await component.evaluate(async()=>{const {art}=await import('/art-assets.mjs');return {active:art.active,pack:art.pack.id,urls:Object.keys(art.officers).flatMap(id=>Object.keys(art.officers[id]).map(scene=>art.portraitURL(id,scene)))};});
 assert.ok(resolved.active);assert.equal(resolved.pack,'builtin');assert.equal(resolved.urls.length,expectedImages);assert.equal(new Set(resolved.urls).size,expectedImages);
 assert.deepEqual(new Set(resolved.urls),new Set(Object.values(published).flatMap(scenes=>Object.values(scenes).map(entry=>entry.url))));
 await component.evaluate(async()=>{
  const {art}=await import('/art-assets.mjs'),{BattleEffects}=await import('/battle-effects.mjs'),{newCampaign}=await import('/strategic-campaign.mjs'),{domesticAlertsMarkup}=await import('/domestic-feedback.mjs');
  const probe=document.createElement('div');probe.id='format-probes';probe.style.cssText='padding:24px;background:#18342b;';probe.innerHTML=domesticAlertsMarkup(newCampaign(81,'guandu-200'),[{id:'art-report-fixture',phase:'complete',category:'domestic',officerId:'cao',siteId:'xuchang',day:1,text:'示例成果奏报',result:{}}]);document.body.append(probe);art.decorate(probe);
  // The probe can be below the viewport; explicitly load its lazy images before decoding.
  await Promise.all([...probe.querySelectorAll('img')].map(async i=>{i.loading='eager';try{await i.decode();}catch(e){throw Error('Report image decode failed: '+i.src,{cause:e});}}));
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=500;canvas.style.cssText='display:block;width:1024px;height:500px;';probe.append(canvas);
  const url=art.portraitURL('cao','battle');art.image(url);await art.images.get(url).decode();const fx=Object.create(BattleEffects.prototype);Object.assign(fx,{canvas,ctx:canvas.getContext('2d'),width:1024,height:500,mode:'full',reduced:false});fx.drawCutIn({events:[{from:'cao',name:'曹操',side:0,label:'魏武之强'}]},.25,'#f6df9e','#c2ae7b');
 });
 const reportFrame=await component.locator('#format-probes .report-portrait').boundingBox();assert.ok(reportFrame.width>0&&reportFrame.height>0);await component.locator('#format-probes canvas').screenshot({path:out+'/battle-wide.png'});await component.locator('#format-probes .report-dispatch').screenshot({path:out+'/report-reused.png'});
 const reuse=await component.evaluate(async()=>{
  const {art}=await import('/art-assets.mjs'),{OFFICER_BY_ID}=await import('/officer-catalog.mjs'),id=Object.keys(art.officers).find(id=>art.officers[id].neutral&&!art.officers[id].neutral.derivedFrom);if(!id)throw Error('需要至少一张已接入的新母图验证裁剪');
  const root=document.createElement('div');root.id='reuse-probes';root.style.cssText='display:flex;gap:20px;padding:20px;background:#20362f';
  root.innerHTML=['roster','detail','domestic','battle'].map(scene=>`<div><p>${scene}</p><div data-art-portrait="${id}" data-art-scene="${scene}" style="width:${scene==='roster'?128:180}px;height:${scene==='detail'?300:scene==='roster'?128:220}px"><span>人物</span></div></div>`).join('');document.body.append(root);art.decorate(root);
  await Promise.all([...root.querySelectorAll('img')].map(i=>{i.loading='eager';return i.decode();}));
  const first=root.querySelector('[data-art-portrait]'),src=first.querySelector('img').getAttribute('src'),faceHeight=parseFloat(first.querySelector('img').style.height);
  first.dataset.artScene='detail';art.decorate(root);await first.querySelector('img').decode();const fullHeight=first.querySelector('img').style.height;
  if(first.querySelector('img').getAttribute('src')!==src||first.dataset.artShape!=='standee'||faceHeight<=128||fullHeight)throw Error('同URL切换用途后裁剪未正确刷新');
  first.dataset.artScene='roster';art.decorate(root);await first.querySelector('img').decode();
  const savedFailed=new Set(art.failed);for(const key of ['work','command'])if(art.officers[id][key])art.failed.add(art.officers[id][key].url);
  art.decorate(root);await Promise.all([...root.querySelectorAll('img')].map(i=>{i.loading='eager';return i.decode();}));
  const fallbackURLs=[...root.querySelectorAll('img')].map(i=>i.getAttribute('src'));
  art.failed=savedFailed;art.decorate(root);await Promise.all([...root.querySelectorAll('img')].map(i=>{i.loading='eager';return i.decode();}));
  const {BattleEffects}=await import('/battle-effects.mjs'),canvas=document.querySelector('#format-probes canvas'),url=art.portraitURL(id,'battle');art.image(url);await art.images.get(url).decode();
  const fx=Object.create(BattleEffects.prototype);Object.assign(fx,{canvas,ctx:canvas.getContext('2d'),width:1024,height:500,mode:'full',reduced:false});fx.ctx.clearRect(0,0,1024,500);fx.drawCutIn({events:[{from:id,name:OFFICER_BY_ID[id].name,side:0,label:'军务部署'}]},.25,'#f6df9e','#c2ae7b');
  if(!fx.ctx.getImageData(0,0,1024,500).data.some(v=>v))throw Error('战法切入为空');
  return {id,url:src,fallbackURLs,expectedPoseURLs:['neutral','work','command'].map(key=>art.officers[id][key]?.url||src),views:[...root.querySelectorAll('[data-art-portrait]')].map(el=>({scene:el.dataset.artScene,source:el.dataset.artSource,background:el.dataset.artBackground,src:el.querySelector('img').getAttribute('src')}))};
 });
 assert.equal(new Set(reuse.fallbackURLs).size,1);assert.equal(new Set(reuse.views.map(v=>v.src)).size,new Set(reuse.expectedPoseURLs).size);await component.locator('#reuse-probes').screenshot({path:out+'/mother-reuse-desktop.png'});await component.locator('#format-probes canvas').screenshot({path:out+'/mother-battle.png'});
 await component.setViewportSize({width:390,height:844});await component.locator('#reuse-probes').evaluate(el=>{el.style.flexWrap='wrap';});await component.locator('#reuse-probes').screenshot({path:out+'/mother-reuse-mobile.png'});
 // A fresh page/context makes the simulated 404 a real first image request,
 // rather than accidentally reusing the cut-in image already decoded above.
 const fallback=await browser.newPage({serviceWorkers:'block'});await fallback.route('**/'+manifest.officers.cao.command.url.slice(2),route=>route.fulfill({status:404,body:'missing'}));
 await fallback.goto(`http://127.0.0.1:${port}/`);
 await ready(fallback);
 await fallback.evaluate(async()=>{const {art}=await import('/art-assets.mjs');const root=document.createElement('div');root.id='art-probe';root.innerHTML='<span data-art-portrait="cao" data-art-scene="battle"><span>曹</span></span>';document.body.append(root);art.decorate(root);});
 await fallback.waitForFunction(expected=>document.querySelector('#art-probe img')?.getAttribute('src')===expected,manifest.officers.cao.neutral.url);
 await fallback.locator('#art-probe img').evaluate(img=>img.decode());
 await fallback.evaluate(async()=>{const {art}=await import('/art-assets.mjs');const root=document.querySelector('#art-probe');root.firstElementChild.dataset.artPortrait='missing-officer';art.decorate(root);});
 assert.equal(await fallback.locator('#art-probe img').count(),0);
 assert.ok(await fallback.locator('#art-probe span span').isVisible());
 assert.deepEqual(errors,[]);writeFileSync(out+'/ui-result.json',JSON.stringify({passed:true,runtimeImages:expectedImages,sourceTargets:expectedSources,decodedSampleImages,sampleIds,reuse,scenes:OFFICER_ART_KEYS,actualActivityScene:activityScene,checks:[...(revised.dun?['map portrait on delayed asset arrival']:[]),...(revisedIds.length?['30x40 map portrait hit bounds','23x28 and 48x66 command cue crops']:[]),'retained portrait thumbnails','full standee aspect and contain','real detail and current activity selection','desktop and mobile','current batch and original smoke sample decode','shared report and battle render','same mother URL supplies four views','same URL scene change refreshes crop','failed pose falls back to neutral','missing officer restores text','viewing preserves campaign save'],errors},null,2));console.log('PASS three-source reuse, '+expectedImages+' runtime references, '+decodedSampleImages+' decoded samples, same-URL cropping, fallback, read-only desktop/mobile');
}catch(e){if(browser){const page=browser.contexts()[0]?.pages()[0];await page?.screenshot({path:out+'/ui-failure.png'});}throw e;}finally{await browser?.close();server.kill();}
