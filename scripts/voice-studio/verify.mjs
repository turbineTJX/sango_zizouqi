// Exercise the real game player with isolated candidate URLs. No game library is changed.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {packPlan,packsPath,readJSON,verifiedAudio,saveJSON} from './engine.mjs';

const key=process.argv[2];
assert.match(key??'',/^[a-f0-9]{24}$/);
const r=await readJSON(join(packsPath,key+'.json'));
assert.equal(packPlan(r.config,r.lines,r.directions).key,key);
assert.equal(r.clips.length,29);
const library={},data=new Map();
for(const c of r.clips){
 const url='./assets/voices/'+c.id+'.wav';
 library[c.id]={url,text:c.text,duration:c.duration,sha256:c.sha256};
 data.set(url.slice(1),await verifiedAudio(c));
}
const browser=await chromium.launch({...(process.platform==='win32'?{channel:'msedge'}:{}),headless:true});
try{
 const page=await browser.newPage();
 await page.route('**/*',async route=>{
  const {origin,pathname}=new URL(route.request().url());
  if(origin!=='http://127.0.0.1:4407')return route.abort();
  if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<button>Play</button><output></output>'});
  if(data.has(pathname))return route.fulfill({contentType:'audio/wav',body:data.get(pathname)});
  if(!/^\/(?:[\w-]+\/)*[\w-]+\.mjs$/.test(pathname))return route.abort();
  const body=await readFile(new URL('../..'+pathname,import.meta.url));
  return route.fulfill({contentType:'text/javascript',body});
 });
 await page.goto('http://127.0.0.1:4407/');
 await page.evaluate(()=>{document.querySelector('button').onclick=()=>{window.ctx=new AudioContext();window.ctx.resume();};});
 await page.click('button');
 const report=await page.evaluate(async({clips,config,library})=>{
  const {OfficerVoicePlayer}=await import('/officer-voice-player.mjs');
  const {officerVoiceLine,resolveNamedRecording}=await import('/officer-voice-lines.mjs');
  const {NAMED_VOICE_ROSTER}=await import('/officer-voice-roster.mjs');
  const person=NAMED_VOICE_ROSTER.find(o=>o.id===config.id);
  const subtitle=document.querySelector('output'),played=[];
  let fetched,ended;
  const p=new OfficerVoicePlayer({context:()=>window.ctx,active:()=>true,speech:null,preferences:()=>({voice:.85,muted:false}),
   fetcher:async(url,options)=>{
    const res=await fetch(url,options);
    const hash=await crypto.subtle.digest('SHA-256',await res.clone().arrayBuffer());
    fetched=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    return res;
   },onVoice:line=>{subtitle.value=line?.text??'';if(!line)ended?.();}});
  p.setLibrary(library);
  if(!p.voicePacks.has(person.id))throw Error('Incomplete game pack');
  for(const c of clips){
   const event=c.eventKey.replace(/^ruler-/,'').replace(/-(rare|alt)$/,'');
   const cue=officerVoiceLine(person,event,{sovereign:c.eventKey.startsWith('ruler-')});
   const resolved=resolveNamedRecording(cue,p.voicePacks,library);
   if(resolved.id!==c.id.replace(/-(rare|alt)$/,''))throw Error('Wrong event: '+c.id);
   fetched=null;ended=null;
   const line={...resolved,voicePack:undefined,id:c.id,text:c.text};
   if(!await p.play(line,{preview:true})||!p.current?.source||p.current.line.id!==c.id||
      subtitle.value!==c.text||fetched!==c.sha256||p.current.source.playbackRate.value!==1)throw Error('Wrong playback: '+c.id);
   const start=window.ctx.currentTime;
   await new Promise(resolve=>{ended=resolve;});
   const seconds=window.ctx.currentTime-start;
   if(Math.abs(seconds-c.duration)>.25||subtitle.value!=='')throw Error('Timing: '+c.id+' '+seconds);
   played.push({id:c.id,seconds,sha256:fetched});
  }
  p.destroy();await window.ctx.close();return played;
 },{clips:r.clips,config:r.config,library});
 assert.equal(report.length,29);
 await saveJSON(join(packsPath,'checks',key+'.json'),report);
 console.log('Verified 29 candidate files, cues, subtitle callbacks, playback rates and timings.');
}finally{await browser.close();}
