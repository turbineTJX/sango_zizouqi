import {addSaveFixture,importSaveFixture} from './save-fixture-ui-helpers.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {audioBrowser} from './audio-browser.mjs';
import {newCampaign,serializeCampaign,beginExecution,advanceCampaignDay} from '../strategic-campaign.mjs';
import {assignDomestic,ACTIONS,decideDomesticProposal} from '../domestic.mjs';
import {cityStaffStatus,pendingDomesticAlerts,acknowledgeDomesticAlerts} from '../domestic-feedback.mjs';
import {allOfficerVoiceLines} from '../officer-voice-lines.mjs';
import {NAMED_VOICE_ROSTER,NAMED_VOICE_TAKES} from '../officer-voice-roster.mjs';
import {OFFICER_CHARACTER_VOICES} from '../officer-character-voices.mjs';

const host=await audioBrowser(4316),out=fileURLToPath(new URL('../.local/officer-voice-ui/',import.meta.url)),errors=[];
await mkdir(out,{recursive:true});
async function instrument(page){
 page.on('pageerror',e=>errors.push(e.message));
 await page.evaluate(async()=>{
  const {GameAudio}=await import('./game-audio.mjs'),{OfficerVoicePlayer}=await import('./officer-voice-player.mjs');
  window.spoken=[];const unlock=GameAudio.prototype.unlock,start=OfficerVoicePlayer.prototype.start;
  GameAudio.prototype.unlock=function(...args){window.liveAudio=this;return unlock.apply(this,args);};
  window.heardExpectedVoice=event=>spoken.some(l=>(!event||l.event===event)&&(!Object.keys(liveAudio.officerVoice.library).length||l.recorded));
  OfficerVoicePlayer.prototype.start=function(line,...args){const ok=start.call(this,line,...args);if(ok)spoken.push({id:line.id,name:line.name,event:line.event,text:line.text,context:line.context,reportId:line.reportId,recorded:!!this.current.source});return ok;};
 });
}
const guide=()=>localStorage.setItem('sango-page-guides-v1',JSON.stringify({version:1,enabled:false,seen:[]}));
try{
 const page=await host.browser.newPage({viewport:{width:1440,height:1000}});await page.addInitScript(guide);await page.goto(host.url);await page.locator('[data-action="settings"]').waitFor();await instrument(page);
 await page.locator('[data-action="settings"]').click();await page.waitForFunction(()=>liveAudio.active);
 assert.equal(await page.locator('[data-audio-volume="voice"]').inputValue(),'85');
 await page.locator('[data-action="audio-voice-preview"]').click();await page.waitForFunction(()=>heardExpectedVoice());
 assert.ok(await page.locator('#officer-voice').isVisible());assert.match(await page.locator('#officer-voice').innerText(),/曹操/);await page.screenshot({path:out+'settings-desktop.png'});
 const sample=page.locator('[data-action="audio-voice-preview"]');
 for(let i=1;i<NAMED_VOICE_ROSTER.length;i++){
  await sample.click();
  await page.waitForFunction(count=>spoken.length>count,i);
 }
 const samples=await page.evaluate(()=>spoken.slice());
 assert.deepEqual(new Set(samples.map(line=>line.name)),new Set(NAMED_VOICE_ROSTER.map(o=>o.name)));
 assert.ok(samples.every(line=>line.recorded));assert.equal(await page.evaluate(()=>liveAudio.officerVoice.cooldowns.size),0);
 const aside=await page.evaluate(async()=>{
  const {officerVoiceLine}=await import('./officer-voice-lines.mjs'),{OFFICER_BY_ID}=await import('./officer-catalog.mjs');
  const player=liveAudio.officerVoice,original=player.random;
  player.stop();player.random=()=>0;
  try{
   const line=officerVoiceLine(OFFICER_BY_ID['person-433'],'start');
   if(!await player.play(line))return null;
   return {...spoken.at(-1),subtitle:document.querySelector('[data-voice-text]').textContent,rate:player.current.source.playbackRate.value};
  }finally{player.random=original;player.stop();}
 });
 assert.equal(aside.id,'character-person-433-rout');assert.equal(aside.event,'start');assert.equal(aside.text,aside.subtitle);
 assert.equal(aside.name,'张飞');assert.ok(aside.recorded);assert.equal(aside.rate,1);
 const personalityVoices=await page.evaluate(async()=>{
  const {officerVoiceLine,VOICE_PROFILES}=await import('./officer-voice-lines.mjs'),rows=[];
  for(const sex of [0,1])for(const personality of [1,2,3,4]){
   const officer={id:'custom-voice-probe',name:'声线试听',sex,personality};
   for(const sovereign of [false,true]){
    const line=officerVoiceLine(officer,'acknowledge',{sovereign});
    const ok=await liveAudio.playOfficer(line,{preview:true});
    rows.push({sex,personality,sovereign,profile:line.profile,gender:VOICE_PROFILES[line.profile].gender,recorded:ok&&!!liveAudio.officerVoice.current?.source});
   }
  }
  liveAudio.stopOfficerSpeech();return rows;
 });
 assert.equal(new Set(personalityVoices.map(row=>row.profile)).size,8);
 for(const row of personalityVoices){assert.equal(row.gender,row.sex===1?'female':'male');assert.equal(row.recorded,true);}
 const characterVoices=await page.evaluate(async()=>{
  const {OFFICER_CHARACTER_VOICES}=await import('./officer-character-voices.mjs'),{OFFICER_BY_ID}=await import('./officer-catalog.mjs'),{officerVoiceLine}=await import('./officer-voice-lines.mjs'),rows=[];
  for(const id of Object.keys(OFFICER_CHARACTER_VOICES))for(const [event,sovereign] of [['start',false],['acknowledge',false],['complete',false],['acknowledge',true],['complete',true]]){
   const line=officerVoiceLine(OFFICER_BY_ID[id],event,{sovereign}),ok=await liveAudio.playOfficer(line,{preview:true});
   rows.push({officerId:id,event,sovereign,id:line.id,character:line.character,recorded:ok&&!!liveAudio.officerVoice.current?.source});
  }
  liveAudio.stopOfficerSpeech();return rows;
 });
 assert.equal(new Set(characterVoices.map(row=>row.character)).size,12);
 for(const row of characterVoices){assert.equal(row.character,row.officerId);assert.equal(row.recorded,true);}
 const sharedVoices=await page.evaluate(async()=>{
  const {NAMED_VOICE_ROSTER}=await import('./officer-voice-roster.mjs');
  const {SP11_PEOPLE}=await import('./data/design/s11-openings.mjs');
  const {BASE_OFFICER_CATALOG}=await import('./officer-catalog.mjs');
  const officers=new Map([...BASE_OFFICER_CATALOG,...SP11_PEOPLE].map(o=>[o.id,o]));
  const {officerVoiceLine}=await import('./officer-voice-lines.mjs');
  const rows=[];
  for(const {id:expected,counterpart} of NAMED_VOICE_ROSTER){
   if(!counterpart)continue;
   const officer=officers.get(counterpart.id);
   const line=officerVoiceLine(officer,'acknowledge');
   const ok=await liveAudio.playOfficer(line,{preview:true});
   const current=liveAudio.officerVoice.current;
   rows.push({id:officer.id,expected,owner:current?.line.character,officerId:current?.line.officerId,recorded:ok&&!!current?.source});
  }
  liveAudio.stopOfficerSpeech();return rows;
 });
 assert.equal(sharedVoices.length,63);
 for(const row of sharedVoices){assert.equal(row.id,row.officerId);assert.equal(row.owner,row.expected);assert.ok(row.recorded);}
 const prefs=await page.evaluate(()=>({...liveAudio.preferences}));
 await page.locator('[data-audio-volume="voice"]').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.equal(await page.evaluate(()=>liveAudio.officerVoice.current),null);assert.equal(await page.locator('#officer-voice').isVisible(),false);assert.equal(await page.evaluate(()=>liveAudio.preferences.music),prefs.music);assert.equal(await page.evaluate(()=>liveAudio.play('confirm')),true);
 await page.locator('[data-audio-volume="voice"]').evaluate(el=>{el.value='62';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.setViewportSize({width:390,height:844});await page.locator('[data-action="audio-voice-preview"]').click();await page.waitForFunction(()=>liveAudio.officerVoice.current?.source||liveAudio.officerVoice.current?.utterance);
 await page.screenshot({path:out+'settings-mobile.png'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.locator('.audio-settings [data-action="audio-toggle"]').click();assert.equal(await page.evaluate(()=>liveAudio.officerVoice.current),null);await page.locator('.audio-settings [data-action="audio-toggle"]').click();
 await page.reload();await page.locator('[data-action="settings"]').waitFor();await instrument(page);await page.locator('[data-action="settings"]').click();assert.equal(await page.locator('[data-audio-volume="voice"]').inputValue(),'62');await page.locator('.modal [data-action="close"]').click();
 await page.setViewportSize({width:1440,height:1000});await page.locator('[data-action="campaign-lobby"]').click();await page.locator('[data-action="launch-custom"]').click();await page.locator('[data-action="scenario-launch-confirm"]').click();await page.keyboard.press('Escape');
 await page.locator('[data-action="pause"]').click();await page.waitForFunction(()=>heardExpectedVoice('start'),{},{timeout:15000});
 await page.locator('[data-action="speed"]').click();await page.locator('[data-action="speed"]').click();
 await page.waitForFunction(()=>heardExpectedVoice('tactic')||heardExpectedVoice('heal'),{},{timeout:45000});await page.screenshot({path:out+'battle-desktop.png'});
 await page.locator('[data-action="pause"]').click();
 const spokenCount=await page.evaluate(()=>spoken.length);await page.waitForTimeout(400);assert.equal(await page.evaluate(()=>spoken.length),spokenCount);
 const cached=await page.evaluate(async()=>{
  await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(ok=>navigator.serviceWorker.addEventListener('controllerchange',ok,{once:true}));
  await liveAudio.officerVoice.warmLibrary();
  const entries=Object.values(liveAudio.officerVoice.library);
  const urls=new Set((await (await caches.open('sango-assets-v1')).keys()).map(r=>r.url));
  return {count:entries.length,all:entries.every(e=>urls.has(new URL(e.url,location.href).href))};
 });
 const additions=NAMED_VOICE_ROSTER.length-Object.keys(OFFICER_CHARACTER_VOICES).length;
 assert.equal(cached.count,allOfficerVoiceLines().length+additions*NAMED_VOICE_TAKES.length);
 assert.equal(cached.all,true);
 await page.context().setOffline(true);
 const offlineNamed=await page.evaluate(async()=>{
  const {officerVoiceLine}=await import('./officer-voice-lines.mjs');
  const {OFFICER_BY_ID}=await import('./officer-catalog.mjs');
  const p=liveAudio.officerVoice;p.buffers.clear();
  const ok=await liveAudio.playOfficer(officerVoiceLine(OFFICER_BY_ID['person-255'],'start'),{preview:true});
  return {id:p.current?.line.id,recorded:ok&&!!p.current.source,subtitle:document.querySelector('[data-voice-text]')?.textContent};
 });
 assert.deepEqual(offlineNamed,{id:'character-person-255-start',recorded:true,subtitle:'以正合，以奇胜！'});
 const offline=await page.evaluate(async()=>{const {officerVoiceLine}=await import('./officer-voice-lines.mjs'),{OFFICER_BY_ID}=await import('./officer-catalog.mjs');liveAudio.officerVoice.buffers.clear();return liveAudio.playOfficer({...officerVoiceLine(OFFICER_BY_ID.cao,'start',{signature:true}),priority:10},{preview:true});});assert.equal(offline,true);assert.equal(await page.evaluate(()=>!!(liveAudio.officerVoice.current.source||!Object.keys(liveAudio.officerVoice.library).length&&liveAudio.officerVoice.current.utterance)),true);
 const lifecycle=await page.evaluate(async()=>{await liveAudio.setHidden(true);const hidden=liveAudio.officerVoice.current===null&&!liveAudio.voiceSpeaking;await liveAudio.setHidden(false);return {hidden,replayed:liveAudio.officerVoice.current!==null};});assert.deepEqual(lifecycle,{hidden:true,replayed:false});await page.context().setOffline(false);

 // Construction goes to the harvest summary. A successful rescue that actually
 // reduces a loss still raises an individual report and can be spoken.
 const s=newCampaign(1,'guandu-200','cao'),city=s.cities.find(c=>c.id==='xuchang'),officer=cityStaffStatus(s,city).idle[0].unit;
 const key=Object.keys(ACTIONS).find(k=>ACTIONS[k].kind==='rescue'&&ACTIONS[k].value==='disaster'),direction=ACTIONS[key].direction;
 city.grain=1500;city.domestic.opportunities.push({kind:'disaster',expires:8,amount:600,saved:0});
 for(const [k,def]of Object.entries(ACTIONS))if(def.direction===direction&&k!==key)city.domestic.cooldowns[k]=1000;
 // Current approval is triggered by a budget conflict. Reserve existing funds
 // while proposing, then release the reserve so the player may approve/pay.
 const reserve=city.budget.goldReserve;city.budget.goldReserve=city.gold;
 assert.equal(assignDomestic(s,city.id,direction,officer.id),null);beginExecution(s);
 const assignment=s.campaign.domestic.assignments.find(a=>a.officerId===officer.id);assert.ok(assignment.proposal);
 city.budget.goldReserve=reserve;
 acknowledgeDomesticAlerts(s,pendingDomesticAlerts(s).map(n=>n.id));
 const context=await host.browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'}),map=await context.newPage();
 await map.addInitScript(guide);await addSaveFixture(map, (raw, seedSave)=>{if(!localStorage.getItem('voice-fixture-seeded')){seedSave('sango-sovereign-v2',raw);localStorage.setItem('voice-fixture-seeded','1');}},serializeCampaign(s));
 await map.goto(host.url+'/#strategy');await map.locator('.domestic-proposal').first().waitFor();await instrument(map);
 await map.locator('[data-action="domestic-proposal-approve"]').first().click();await map.waitForFunction(()=>heardExpectedVoice('acknowledge'));
 assert.equal(decideDomesticProposal(s,assignment.proposal.id,true),null);
 let completionFixture;
 for(let i=0;i<8;i++){
  if(s.campaign.phase==='planning')beginExecution(s);const before=structuredClone(s),sequence=s.campaign.activity.nextSequence;
  const day=s.campaign.day,step=advanceCampaignDay(s);assert.ok(s.campaign.day>day,'project fixture paused before advancing: '+JSON.stringify(step));
  if(pendingDomesticAlerts(s).some(n=>n.sequence>=sequence&&n.phase==='complete'&&n.key===key&&n.result.changed&&n.officerId===officer.id)){completionFixture=before;break;}
  acknowledgeDomesticAlerts(s,pendingDomesticAlerts(s).map(n=>n.id));
 }
 assert.ok(completionFixture,'prepare the day before a successful rescue report');
 await importSaveFixture(map,serializeCampaign(completionFixture));await map.locator('.national-world').waitFor();await map.locator('[data-action="campaign-run"]').click();
 await map.waitForFunction(()=>heardExpectedVoice('complete'),{},{timeout:20000});await map.screenshot({path:out+'strategy-report-desktop.png'});
 const completion=await map.evaluate(()=>spoken.find(l=>l.event==='complete'));assert.ok(completion.reportId);
 assert.ok(completion.recorded&&completion.id.startsWith('character-'+officer.id+'-complete'),'the actual executing officer uses the new pack');
 assert.ok(await map.locator(`[data-report-node="${completion.reportId}"]`).isVisible(),'completion speech belongs to a displayed report');
 assert.match(await map.locator('#officer-voice [data-voice-name]').innerText(),/任务完成/);
 await map.setViewportSize({width:390,height:844});assert.ok(await map.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await map.screenshot({path:out+'strategy-report-mobile.png'});
 const strategicSamples=await map.evaluate(()=>spoken);
 await map.locator('.modal [data-action="close"]').first().click();assert.equal(await map.evaluate(()=>liveAudio.officerVoice.current),null,'leaving the report immediately stops its speech');
 // Dismissing an automatic report resumes the map. Pause before the next day's reports.
 const running=map.locator('[data-action="campaign-run"][data-running="true"]');
 if(await running.isVisible())await running.click();
 const afterClose=await map.evaluate(()=>spoken.length);await map.locator('[data-action="settings"]').click();await map.waitForTimeout(300);
 assert.equal(await map.evaluate(()=>spoken.length),afterClose,'browsing settings does not replay or invent speech');await map.locator('.modal [data-action="close"]').click();
 await map.reload();await map.locator('.national-world').waitFor();await instrument(map);await map.locator('[data-action="settings"]').click();await map.waitForTimeout(300);assert.equal(await map.evaluate(()=>spoken.length),0,'loading existing reports must not replay speech');
 assert.deepEqual(errors,[]);
 const result={passed:true,battle:await page.evaluate(()=>spoken),strategic:strategicSamples,samples,aside,personalityVoices,characterVoices,sharedVoices,offlineNamed,strategicAcknowledgement:true,realRescueReport:true,voicePlayback:cached.count?'recordings':'device',offline:cached,lifecycle,mobile:true,volumePersisted:true,errors};await writeFile(out+'result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}catch(error){
 const pages=host.browser.contexts().flatMap(c=>c.pages());
 for(const [i,p]of pages.entries()){await p.screenshot({path:out+'failure-'+i+'.png'}).catch(()=>{});console.error(await p.evaluate(()=>({url:location.href,spoken:window.spoken,current:window.liveAudio?.officerVoice.current?.line,active:window.liveAudio?.active,muted:window.liveAudio?.preferences.muted,body:document.body.innerText.slice(-500)})).catch(()=>null));}
 console.error(errors);throw error;
}finally{await host.close();}
