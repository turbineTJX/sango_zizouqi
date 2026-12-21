import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {BASE_OFFICER_CATALOG,OFFICER_CATALOG,OFFICER_BY_ID} from '../officer-catalog.mjs';
import {SP11_PEOPLE} from '../data/design/s11-openings.mjs';
import {s11Template} from '../data/design/s11-abilities.mjs';
import {FAMOUS_OFFICERS} from '../famous-officers.mjs';
import {NAMED_VOICE_ROSTER,NAMED_VOICE_TAKES,namedVoiceId} from '../officer-voice-roster.mjs';
import {allOfficerVoiceLines,officerVoiceLine,officerVoiceProfile,officerVoiceOptions,resolveNamedRecording,VOICE_PROFILES} from '../officer-voice-lines.mjs';
import {BattleVoiceReader,StrategicVoiceReader,isVoiceRuler} from '../officer-voice-events.mjs';
import {OfficerVoicePlayer,selectOfficerDeviceVoice} from '../officer-voice-player.mjs';
import {sanitizeVoiceCatalog,catalogAssetURLs} from '../asset-catalog.mjs';
import {bundleAssetPack,validateAssetPack} from '../scripts/asset-pack.mjs';
import {createScenario} from '../scenarios.mjs';
import {lockDeployment,stepBattle} from '../engine.mjs';
import {newCampaign,beginExecution,advanceCampaignDay} from '../strategic-campaign.mjs';
import {appendActivityNode} from '../activity-nodes.mjs';
import {ACTIONS} from '../domestic-designs.mjs';
import {OFFICER_CHARACTER_VOICES} from '../officer-character-voices.mjs';
import {officerQwenVoiceDirection} from '../scripts/officer-qwen-voice-direction.mjs';

test('named voice packs cover every event and ruler role with a stable designed identity',()=>{
 const all=allOfficerVoiceLines(),catalog=new Map(all.map(line=>[line.id,line])),designs=new Set();
 assert.equal(Object.keys(OFFICER_CHARACTER_VOICES).length,12);
 for(const [id,pack] of Object.entries(OFFICER_CHARACTER_VOICES)){
  const officer=OFFICER_BY_ID[id];assert.equal(officer.name,pack.name);
  for(const event of Object.keys(pack.lines)){
   const line=officerVoiceLine(officer,event);assert.equal(line.character,id);assert.equal(catalog.get(line.id)?.text,line.text);
   const {design,speaker}=officerQwenVoiceDirection(catalog.get(line.id));
   assert.equal(speaker,'character:'+id);assert.ok(design.text&&design.instruct);
   designs.add(design.instruct);
   assert.deepEqual(design,officerQwenVoiceDirection(catalog.get('character-'+id+'-start')).design,'the same original identity is reused across contexts');
  }
  for(const event of Object.keys(pack.ruler)){
   const line=officerVoiceLine(officer,event,{sovereign:true});assert.equal(line.character,id);assert.equal(catalog.get(line.id)?.text,pack.ruler[event]);assert.doesNotMatch(line.text,/主公|臣/);
  }
  for(const edited of [{...officer,sex:1-officer.sex},{...officer,personality:officer.personality===4?1:officer.personality+1},{...officer,id:'custom-copy'}]){
   const line=officerVoiceLine(edited,'start',{signature:true});assert.equal(line.character,undefined);assert.ok(catalog.has(line.id));
  }
 }
 assert.equal(designs.size,12);
});

test('all 832 officers have Mandarin dialogue and famous officers resolve by stable ID',()=>{
 const lines=allOfficerVoiceLines(),ids=new Set(lines.map(l=>l.id));assert.equal(ids.size,lines.length);
 for(const o of OFFICER_CATALOG){
  assert.ok(ids.has(officerVoiceLine(o,'start',{signature:true}).id));
  for(const event of ['tactic','order','retreat','victory','acknowledge','complete','recruit','scout'])assert.ok(ids.has(officerVoiceLine(o,event).id));
  if(o.sex===1)assert.equal(VOICE_PROFILES[officerVoiceProfile(o)].gender,'female');
 }
 assert.match(officerVoiceLine(OFFICER_BY_ID['person-433'],'start',{signature:true}).text,/张飞/);
 assert.notEqual(officerVoiceLine(OFFICER_BY_ID.cao,'start',{signature:true}).text,officerVoiceLine(OFFICER_BY_ID['person-290'],'start',{signature:true}).text);
 for(const event of ['acknowledge','complete','discovered','scout']){const line=officerVoiceLine(OFFICER_BY_ID.cao,event,{sovereign:true});assert.ok(ids.has(line.id));assert.doesNotMatch(line.text,/主公|臣/);}
 assert.equal(isVoiceRuler({campaign:{playerFaction:'cao'}},'cao'),true);assert.equal(isVoiceRuler({campaign:{playerFaction:'yuan'}},'cao'),false);
});

test('gender and all four recorded personalities select distinct dialogue independently of abilities',()=>{
 const catalog=new Map(allOfficerVoiceLines().map(line=>[line.id,line]));
 for(const sex of [0,1]){
  const profiles=new Set(),texts=new Set();
  for(const personality of [1,2,3,4]){
   const officer={id:'custom-voice-probe',name:'试听',sex,personality,force:100,intellect:100};
   const profile=officerVoiceProfile(officer),line=officerVoiceLine(officer,'acknowledge');
   profiles.add(profile);texts.add(line.text);assert.equal(VOICE_PROFILES[profile].gender,sex===1?'female':'male');
   assert.equal(officerVoiceProfile({...officer,force:0,intellect:0}),profile);
   assert.equal(catalog.get(line.id)?.profile,profile);
   for(const event of ['acknowledge','complete','discovered','scout']){
    const ruler=officerVoiceLine(officer,event,{sovereign:true});
    assert.equal(catalog.get(ruler.id)?.profile,profile,'female and differently tempered rulers have matching offline recordings');
    assert.doesNotMatch(ruler.text,/主公|臣/);
   }
  }
  assert.equal(profiles.size,4);assert.equal(texts.size,4);
 }
 const edited={...OFFICER_BY_ID.cao,sex:1,personality:4};
 const line=officerVoiceLine(edited,'start',{signature:true});
 assert.equal(line.profile,'female-rash');assert.equal(catalog.get(line.id)?.profile,'female-rash','an edited signature officer must not use the original male recording');
});

test('voice readers observe a complete real battle without changing game state, saves or random sequence',()=>{
 const a=createScenario('custom-battle',521),b=structuredClone(a),reader=new BattleVoiceReader(),heard=new Set();
 assert.deepEqual(reader.read(a.battle),[]);lockDeployment(a.battle);lockDeployment(b.battle);
 for(const c of reader.read(a.battle))heard.add(c.event);
 for(let i=0;i<600&&!a.battle.result;i++){
  stepBattle(a.battle);stepBattle(b.battle);const before=structuredClone(a);
  for(const c of reader.read(a.battle)){heard.add(c.event);assert.ok(c.name&&c.officerId);}
  assert.deepEqual(reader.read(a.battle),[]);assert.deepEqual(a,before);
 }
 assert.ok(a.battle.result);assert.ok(heard.has('start'));assert.ok(heard.has('tactic'));assert.ok(heard.has('victory')||heard.has('draw'));assert.deepEqual(a,b);
 assert.deepEqual(reader.read(structuredClone(a.battle)),[]);
});

test('hidden speakers, hidden targets, decoys and ongoing effects stay silent; multi-target casts speak once',()=>{
 const b=createScenario('custom-battle',521).battle;lockDeployment(b);
 const own=b.sides[0].units.find(u=>u.status==='active'),enemy=b.sides[1].units.find(u=>u.status==='active'),r=new BattleVoiceReader();r.read(b);
 const e={from:enemy.id,to:own.id,label:'火计',skill:true};enemy.statuses.stealth={until:1000};b.effects=[e];assert.deepEqual(r.read(b),[]);
 delete enemy.statuses.stealth;b.tick++;b.effects=[e,{...e,to:enemy.id},{...e,ongoing:true}];assert.equal(r.read(b).length,1);
 b.tick++;b.effects=[{...e,ongoing:true},{...e,enchantment:true},{...e,phase:'cast'}];assert.deepEqual(r.read(b),[]);
 b.tick++;b.effects=[{...e,abilityKind:'trait'},{...e,damageKind:'dot'},{...e,combo:{level:2}}];assert.deepEqual(r.read(b),[]);
 own.withdrawing=true;enemy.status='defeated';b.tick++;b.effects=[];assert.deepEqual(r.read(b),[],'individual withdrawals and casualties do not produce incidental dialogue');
 own.withdrawing=false;enemy.status='active';
 b.tick++;b.effects=[e];assert.deepEqual(r.read(b,{audible:false}),[]);assert.deepEqual(r.read(b),[]);
 enemy.statuses.stealth={until:1000};b.commandSerial++;b.lastCommand={key:'fortify',source:{id:own.id}};b.enemyCommand.commandSerial++;b.enemyCommand.lastCommand={key:'fortify',source:{id:enemy.id}};
 const orders=r.read(b);assert.equal(orders.length,1);assert.equal(orders[0].officerId,own.id);assert.equal(orders[0].side,0);
 r.read(null);assert.deepEqual(r.read(b),[],'returning to a battle primes the current snapshot');
});

test('strategic speech waits for a new important player report to be presented; routine scouting stays silent',()=>{
 const s=newCampaign(41,'guandu-200','cao'),r=new StrategicVoiceReader(),id=s.campaign.idle.find(o=>o.faction==='cao').unit.id;
 assert.deepEqual(r.read(s),[]);
 const add=(sourceId,faction='cao',category='domestic',phase='complete')=>appendActivityNode(s,{sourceId,category,phase,faction,officerId:id,cityId:'xuchang',key:category==='domestic'?Object.keys(ACTIONS).find(k=>ACTIONS[k].kind==='rescue'):null,text:'事项完成',result:{changed:true}});
 const scout=add('voice-scout','cao','personnel','SCOUT_INTEL');assert.deepEqual(r.read(s,{reportIds:[scout.id]}),[]);
 const own=add('voice-own'),enemy=add('voice-enemy','yuan');const before=JSON.stringify(s);
 assert.deepEqual(r.read(s),[],'new ledger entries alone must not start speech');
 const lines=r.read(s,{reportIds:[own.id,enemy.id]});
 assert.equal(lines.length,1);assert.equal(lines[0].officerId,id);assert.equal(lines[0].event,'complete');assert.equal(lines[0].reportId,own.id);assert.match(lines[0].context,/许昌.*任务完成/);assert.equal(JSON.stringify(s),before);
 assert.deepEqual(r.read(s,{reportIds:[own.id]}),[],'redraw and reopening do not repeat a report');
 const hidden=add('voice-hidden');assert.deepEqual(r.read(s,{audible:false,reportIds:[hidden.id]}),[]);assert.deepEqual(r.read(s,{reportIds:[hidden.id]}),[]);
 const loaded=structuredClone(s);assert.deepEqual(r.read(loaded,{reportIds:loaded.campaign.activity.nodes.map(n=>n.id)}),[]);
 assert.deepEqual(r.read(s,{faction:'yuan'}),[]);
});

test('a committed worker day retains new report speech while imported snapshots stay silent',()=>{
 const s=newCampaign(42),reader=new StrategicVoiceReader();reader.read(s);
 const next=structuredClone(s),id=next.campaign.idle.find(o=>o.faction==='cao').unit.id;
 const report=appendActivityNode(next,{sourceId:'worker-voice',category:'talent',phase:'signed',faction:'cao',officerId:id,cityId:'xuchang',text:'人才入仕'});
 reader.continueWithState(s,next);
 const lines=reader.read(next,{reportIds:[report.id]});assert.equal(lines.length,1);assert.equal(lines[0].reportId,report.id);
 assert.deepEqual(reader.read(next,{reportIds:[report.id]}),[]);
 const imported=structuredClone(next);assert.deepEqual(reader.read(imported,{reportIds:[report.id]}),[]);
});

test('report batches speak once and do not queue unseen, read or routine completion reports',()=>{
 const s=newCampaign(42,'guandu-200','cao'),r=new StrategicVoiceReader(),id=s.campaign.idle.find(o=>o.faction==='cao').unit.id;r.read(s);
 const add=(sourceId,category,phase,key=null)=>appendActivityNode(s,{sourceId,category,phase,key,faction:'cao',officerId:id,cityId:'xuchang',text:'事项报告'});
 const found=add('found','talent','discovered'),recruit=add('signed','talent','signed');assert.deepEqual(r.read(s),[]);
 const reportIds=[found.id,recruit.id],lines=r.read(s,{reportIds});assert.equal(lines.length,1);assert.equal(lines[0].event,'recruit');assert.deepEqual(r.read(s,{reportIds}),[]);
 const read=add('already-read','talent','signed');r.read(s);read.read=true;assert.deepEqual(r.read(s,{reportIds:[read.id]}),[]);
 const routine=add('routine','domestic','complete',Object.keys(ACTIONS).find(k=>ACTIONS[k].kind==='cash'));
 assert.deepEqual(r.read(s,{reportIds:[routine.id]}),[]);
 const facility=appendActivityNode(s,{sourceId:'facility',category:'domestic',phase:'complete',key:'build_commerce',faction:'cao',officerId:id,cityId:'xuchang',text:'市场完工',result:{reward:{kind:'building',buildingKey:'commerce'}}});
 assert.deepEqual(r.read(s,{reportIds:[facility.id]}),[]);
 const unseen=add('unseen-before-background','talent','signed');r.read(s);r.read(s,{audible:false});assert.deepEqual(r.read(s,{reportIds:[unseen.id]}),[]);
});

test('strategic voice observation preserves a real campaign through natural daily processing',()=>{
 const a=newCampaign(97,'guandu-200','cao',{allAI:true}),b=structuredClone(a),r=new StrategicVoiceReader();r.read(a);
 for(let i=0;i<15;i++){
  if(a.campaign.phase==='planning'){beginExecution(a);beginExecution(b);}
  advanceCampaignDay(a);advanceCampaignDay(b);r.read(a,{reportIds:a.campaign.activity.nodes.map(n=>n.id)});assert.deepEqual(a,b);
  if(a.pending||a.finished)break;
 }
});

function playbackFixture(options={}){
 let time=10000,active=true;const prefs={muted:false,voice:.8},announced=[],ducks=[],sources=[];
 const context={currentTime:1,destination:{},async decodeAudioData(){return {duration:2};},createBufferSource(){const s={connect(){},disconnect(){},start(){this.started=true;},stop(){this.stopped=true;}};sources.push(s);return s;},createGain(){return {gain:{value:0,setTargetAtTime(){}},connect(){},disconnect(){}};}};
 const p=new OfficerVoicePlayer({context:()=>context,preferences:()=>prefs,active:()=>active,onVoice:l=>announced.push(l),onDuck:v=>ducks.push(v),now:()=>time,speech:null,fetcher:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(4)}),...options});
 return {p,prefs,announced,ducks,sources,context,setTime:t=>time=t,setActive:v=>active=v};
}
const first={...officerVoiceLine(OFFICER_BY_ID.cao,'start',{signature:true}),priority:8};
const clip=line=>({url:'./assets/voices/'+line.id+'.wav',text:line.text,duration:2,sha256:'a'.repeat(64)});
const recordings=()=>Object.fromEntries(allOfficerVoiceLines().map(line=>[line.id,clip(line)]));

test('100 unique voice identities cover both catalogs without joining names or reused slots',()=>{
 const ids=new Set(),profiles=[...BASE_OFFICER_CATALOG,...SP11_PEOPLE];
 assert.equal(NAMED_VOICE_ROSTER.length,100);
 assert.equal(new Set(NAMED_VOICE_TAKES).size,29);
 for(const speaker of NAMED_VOICE_ROSTER){
  for(const row of [speaker,speaker.counterpart].filter(Boolean)){
   assert.ok(!ids.has(row.id),row.id);ids.add(row.id);
   const matches=profiles.filter(o=>o.id===row.id);
   assert.equal(matches.length,1,row.id);
   const [o]=matches;
   assert.equal(namedVoiceId(o),speaker.id,o.name);
   assert.equal(namedVoiceId({...o,id:'custom-copy'}),undefined);
   assert.equal(namedVoiceId({...o,name:'不同人物'}),undefined);
   assert.equal(namedVoiceId({...o,sex:1-o.sex}),undefined);
   assert.equal(namedVoiceId({...o,personality:o.personality%4+1}),undefined);
   if(row!==speaker&&row.id.startsWith('s11-'))assert.equal(s11Template(o).counterpart,speaker.id);
  }
 }
 assert.equal(ids.size,163);
 for(const id of [...Object.keys(FAMOUS_OFFICERS),...Object.keys(OFFICER_CHARACTER_VOICES)])assert.ok(ids.has(id));
 for(const row of profiles.filter(o=>!ids.has(o.id)))assert.equal(namedVoiceId(row),undefined);
});

test('SP11 counterparts keep their scenario speaker ID and use the original voice across all roles',()=>{
 const recorded=recordings();
 const matched=SP11_PEOPLE.filter(o=>OFFICER_CHARACTER_VOICES[namedVoiceId(o)]);
 assert.equal(matched.length,10);
 for(const o of matched){
  const voice=namedVoiceId(o),pack=OFFICER_CHARACTER_VOICES[voice];
  for(const sovereign of [true,false]){
   for(const event of Object.keys(sovereign?pack.ruler:pack.lines)){
    const line=officerVoiceLine(o,event,{sovereign});
    assert.equal(line.character,voice);
    assert.equal(line.officerId,o.id);
    assert.equal(line.id,'character-'+voice+'-'+(sovereign?'ruler-':'')+event);
    assert.equal(recorded[line.id].text,line.text);
   }
  }
  assert.equal(officerVoiceLine({...o,personality:o.personality%4+1},'start').character,undefined);
 }
});

test('the shipped voice catalog resolves every reviewed take, including aliases and ruler variants',async t=>{
 const raw=JSON.parse(await readFile(new URL('../assets/manifest.json',import.meta.url),'utf8'));
 const library=sanitizeVoiceCatalog(raw.voices);
 const {p}=playbackFixture();t.after(()=>p.destroy());p.setLibrary(library);
 const expected=new Set(allOfficerVoiceLines().map(line=>line.id));
 const credits=JSON.parse(await readFile(new URL('../'+raw.voiceCredits,import.meta.url),'utf8'));
 assert.equal(p.voicePacks.size,88);
 for(const person of NAMED_VOICE_ROSTER){
  if(Object.hasOwn(OFFICER_CHARACTER_VOICES,person.id))continue;
  assert.equal(credits.characters[person.id].name,person.name);
  assert.equal(credits.characters[person.id].clips,NAMED_VOICE_TAKES.length);
  for(const key of NAMED_VOICE_TAKES){
   const id='character-'+person.id+'-'+key;
   expected.add(id);
   const event=key.replace(/^ruler-/,'').replace(/-(rare|alt)$/,'');
   for(const o of [person,person.counterpart].filter(Boolean)){
    const cue=officerVoiceLine(o,event,{sovereign:key.startsWith('ruler-')});
    const resolved=resolveNamedRecording(cue,p.voicePacks,library);
    assert.equal(resolved.officerId,o.id);
    assert.equal(resolved.character,person.id);
    const options=officerVoiceOptions(resolved,library);
    assert.ok(options[key.endsWith('-rare')?'rare':'regular'].some(take=>take.id===id&&take.text===library[id].text),id);
   }
  }
 }
 assert.deepEqual(new Set(Object.keys(library)),expected);
 assert.deepEqual(new Set(credits.delivery.map(item=>item.id)),expected);
 assert.equal(credits.clips,expected.size);
 assert.equal(new Set(Object.values(library).map(c=>c.sha256)).size,expected.size);
});

test('partial pack review plays the requested take and reloads a replacement under the same id',async t=>{
 const speaker='person-371',cue=officerVoiceLine(OFFICER_BY_ID[speaker],'acknowledge');
 const id='character-'+speaker+'-acknowledge',library=recordings(),requests=[];
 const candidate={...cue,character:speaker,id,text:'试听用例'};
 const files=new Map();
 const {p,context,announced}=playbackFixture({fetcher:async url=>{
  requests.push(url);
  const bytes=files.get(url);
  return {ok:!!bytes,arrayBuffer:async()=>bytes.buffer};
 }});
 t.after(()=>p.destroy());
 context.decodeAudioData=async bytes=>({duration:2,digest:createHash('sha256').update(new Uint8Array(bytes)).digest('hex')});
 files.set(library[cue.id].url,Uint8Array.of(0));
 for(const version of [1,2]){
  const bytes=Uint8Array.of(version);
  library[id]={...clip(candidate),sha256:createHash('sha256').update(bytes).digest('hex')};
  files.set(library[id].url,bytes);
  p.setLibrary(library);
  assert.ok(!p.voicePacks.has(speaker));
  assert.ok(await p.play(cue,{preview:true}));
  assert.equal(requests.at(-1),library[cue.id].url);
  assert.equal(announced.at(-1).id,cue.id);
  assert.ok(await p.play(candidate,{preview:true}));
  assert.equal(requests.at(-1),library[id].url);
  assert.equal(p.current.source.buffer.digest,library[id].sha256);
  assert.equal(announced.at(-1).id,id);
  assert.equal(announced.at(-1).text,candidate.text);
 }
 assert.equal(requests.length,4);
});

test('new named packs activate atomically and never mix voices, roles or subtitles',async t=>{
 const {p}=playbackFixture({random:()=>0});t.after(()=>p.destroy());
 const speaker='s11-132',alias=OFFICER_BY_ID['person-816'];
 const original=officerVoiceLine(alias,'acknowledge',{sovereign:true});
 const library=recordings();
 assert.ok(library[original.id]);
 const id='character-'+speaker+'-ruler-acknowledge';
 for(const key of NAMED_VOICE_TAKES){
  const keyId='character-'+speaker+'-'+key;
  library[keyId]={...clip({id:keyId,text:'录音 '+key}),sha256:createHash('sha256').update(keyId).digest('hex')};
 }
 const rare=library[id+'-rare'];delete library[id+'-rare'];
 p.setLibrary(library);
 assert.ok(await p.play(original,{preview:true}));assert.equal(p.current.line.id,original.id);
 library[id+'-rare']=library[id];p.setLibrary(library);assert.equal(p.voicePacks.size,0);
 library[id+'-rare']=rare;p.setLibrary(library);
 assert.ok(await p.play(original,{preview:true}));assert.equal(p.current.line.id,id);
 assert.equal(p.current.line.officerId,alias.id);assert.equal(p.current.line.character,speaker);p.stop();
 assert.ok(await p.play(original));assert.equal(p.current.line.id,id+'-rare');
 assert.equal(p.current.line.text,rare.text);
 const other=officerVoiceLine(SP11_PEOPLE.find(o=>o.id===speaker),'acknowledge');
 assert.ok(await p.play(other,{preview:true}));assert.equal(p.current.line.id,'character-'+speaker+'-acknowledge');
 const samples=new Set();
 for(let i=0;i<13;i++){assert.ok(await p.previewSample());samples.add(p.current.line.character);}
 assert.equal(samples.size,13);assert.ok(samples.has(speaker));
 p.setLibrary(recordings());
 assert.ok(await p.play(original,{preview:true}));assert.equal(p.current.line.id,original.id);
});

test('alternative takes keep the matching pack, role and actual subtitle for every voice id',()=>{
 const byId=new Map(allOfficerVoiceLines().map(line=>[line.id,line]));
 for(const line of byId.values()){
  const {regular,rare}=officerVoiceOptions(line),pool=[...regular,...rare];
  assert.equal(new Set(pool.map(t=>t.id)).size,pool.length);
  for(const take of pool){
   const source=byId.get(take.id);
   assert.equal(source.text,take.text);assert.equal(source.profile,line.profile);
   assert.equal(source.character,line.character);
   if(/ruler-|^signature-/.test(line.id))assert.equal(take.id,line.id);
   else assert.doesNotMatch(take.id,/ruler-|^signature-/);
  }
  if(line.event==='start'&&line.character)assert.ok(regular.length>1);
 }
});

test('regular replies vary across officers sharing a profile, without replaying a cue or counting previews',async t=>{
 const f=playbackFixture({random:()=>.99}),{p}=f;t.after(()=>p.destroy());p.setLibrary(recordings());
 const officer={id:'a',name:'甲',sex:0,personality:2};
 const a=officerVoiceLine(officer,'acknowledge'),b=officerVoiceLine({...officer,id:'b',name:'乙'},'acknowledge');
 assert.equal(await p.play(a),true);assert.equal(p.current.line.text,'遵命。');assert.equal(a.text,'谨遵主命。');
 p.stop();f.setTime(21000);assert.equal(await p.play(b),false,'same original cue is still cooling down');
 assert.equal(await p.play(a,{preview:true}),true);assert.equal(p.current.line.id,a.id);p.stop();
 f.setTime(27000);assert.equal(await p.play(b),true);assert.deepEqual(p.current.line,b);p.stop();
 f.setTime(45000);assert.equal(await p.play(a),true);assert.equal(p.current.line.text,'遵命。');
});

test('a rare line is attached to the real event and separated by three audible normal lines',async t=>{
 let roll=.119;
 const f=playbackFixture({random:()=>roll}),{p}=f;t.after(()=>p.destroy());p.setLibrary(recordings());
 const zhang={...officerVoiceLine(OFFICER_BY_ID['person-433'],'start'),side:1,priority:8,label:'开战'};
 const play=async(line,time)=>{
  f.setTime(time);assert.ok(await p.play(line));const heard=f.announced.at(-1);p.stop();return heard;
 };
 const heard=await play(zhang,10000);
 assert.deepEqual(heard,{...zhang,id:'character-person-433-rout',text:'怕什么，俺在这！'});
 assert.equal(await p.play(zhang),false);
 assert.ok(await p.previewSample());p.stop();
 for(let i=1;i<=3;i++)assert.notEqual((await play(first,10000+i*17000)).id,'character-cao-tactic');
 assert.equal((await play(first,78000)).id,'character-cao-tactic');
 roll=.12;
 for(let i=1;i<=4;i++)assert.notEqual((await play(zhang,78000+i*17000)).id,'character-person-433-rout');
});

test('cancelled loading never spends a surprise and a partial pack prefers available matching dialogue',async t=>{
 const f=playbackFixture({random:()=>0}),{p}=f;t.after(()=>p.destroy());p.setLibrary(recordings());
 const pending=p.play(first);p.stop();assert.equal(await pending,false);
 assert.equal(await p.play(first),true);assert.equal(p.current.line.id,'character-cao-tactic');p.stop();
 const other=officerVoiceLine(OFFICER_BY_ID.cao,'order');
 p.setLibrary({[other.id]:clip(other)});f.setTime(31000);
 assert.ok(await p.play(first));assert.ok(p.current.source);assert.equal(p.current.line.text,other.text);
});

test('settings auditions cover all twelve named voices before repeating and do not count as game speech',async t=>{
 const f=playbackFixture({random:()=>.5}),{p}=f;t.after(()=>p.destroy());p.setLibrary(recordings());
 const ids=[];
 for(let i=0;i<24;i++){
  assert.equal(await p.previewSample(),true);ids.push(p.current.line.character);p.stop();
 }
 assert.equal(ids[0],'cao');assert.equal(new Set(ids.slice(0,12)).size,12);
 assert.notEqual(ids[11],ids[12]);assert.equal(new Set(ids.slice(12)).size,12);
 assert.equal(p.cooldowns.size,0);assert.equal(p.lastTakes.size,0);
});

test('recorded speech has one channel, decisive interruptions, cooldowns, ducking and immediate mute',async()=>{
 const f=playbackFixture(),{p}=f;p.setLibrary({[first.id]:clip(first)});
 assert.equal(await p.play(first),true);assert.ok(f.sources[0].started);assert.equal(f.announced.at(-1).officerId,'cao');assert.equal(f.ducks.at(-1),true);
 assert.equal(await p.play(first),false,'same line cannot repeat immediately');
 assert.equal(await p.play({...first,id:'other',priority:5}),false,'low priority does not interrupt');
 const victory={...officerVoiceLine(OFFICER_BY_ID.cao,'victory'),priority:10,terminal:true};p.library[victory.id]=clip(victory);
 assert.equal(await p.play(victory),true);assert.ok(f.sources[0].stopped);assert.equal(p.current.line.event,'victory');
 f.prefs.voice=0;p.updateVolume();assert.equal(p.current,null);assert.equal(f.ducks.at(-1),false);assert.equal(f.announced.at(-1),null);assert.equal(await p.play(first),false);
 p.destroy();
});

test('late or failed clip loads cannot start after hiding, muting, changing scenes or destroying audio',async()=>{
 let resolveFetch;const f=playbackFixture({fetcher:()=>new Promise(ok=>{resolveFetch=ok;})});f.p.setLibrary({[first.id]:clip(first)});
 const loading=f.p.play(first);f.setActive(false);f.p.stop();resolveFetch({ok:true,arrayBuffer:async()=>new ArrayBuffer(4)});
 assert.equal(await loading,false);assert.equal(f.sources.length,0);assert.equal(f.announced.filter(Boolean).length,0);f.p.destroy();
 const unavailable=playbackFixture({fetcher:async()=>{throw Error('offline');}});unavailable.p.setLibrary({[first.id]:clip(first)});assert.equal(await unavailable.p.play(first),false);assert.equal(unavailable.p.lastUnavailable,true);unavailable.p.destroy();
});

test('missing recordings fall back only to Mandarin and stop their utterance on cancellation',async()=>{
 const spoken=[];let cancelled=0;const speech={getVoices:()=>[{lang:'en-US',name:'English'},{lang:'zh-CN',name:'Microsoft Kangkang',localService:true}],speak:u=>{spoken.push(u);u.onstart();},cancel:()=>cancelled++};
 const f=playbackFixture({speech,Utterance:class{constructor(text){this.text=text;}}});assert.equal(await f.p.play(first),true);assert.equal(spoken.length,1);assert.equal(spoken[0].lang,'zh-CN');assert.equal(spoken[0].text,first.text);
 f.p.stop();assert.equal(cancelled,1);assert.equal(f.announced.at(-1),null);f.p.destroy();
 const english=playbackFixture({speech:{...speech,getVoices:()=>[{lang:'en-US',name:'English'}]},Utterance:class{}});assert.equal(await english.p.play(first),false);english.p.destroy();
});

test('device voices match the intended gender and role rather than falling back to the default woman',async()=>{
 const female={lang:'zh-CN',name:'Microsoft Huihui',localService:true},male={lang:'zh-CN',name:'Microsoft Kangkang',localService:true},commander={lang:'zh-CN',name:'Microsoft Yunyang Online (Natural)',localService:false},warrior={lang:'zh-CN',name:'Microsoft Yunjian',localService:true},scholar={lang:'zh-CN',name:'Microsoft Yunxi',localService:true},calmWoman={lang:'zh-CN',name:'Microsoft Xiaoxiao Online (Natural)'},boldWoman={lang:'zh-CN',name:'Microsoft Xiaoyi Online (Natural)'};
 const voices=[female,male,commander,warrior,scholar,calmWoman,boldWoman];
 assert.equal(selectOfficerDeviceVoice(voices,VOICE_PROFILES['male-bold']),commander,'a natural role-matched voice takes priority over the old local synthesizer');
 assert.equal(selectOfficerDeviceVoice([female,male],VOICE_PROFILES['male-bold']),male,'older male voices remain a compatible fallback');
 assert.equal(selectOfficerDeviceVoice([male,warrior],VOICE_PROFILES['male-calm']),warrior,'prefer an available neural Chinese voice over legacy desktop speech');
 assert.equal(selectOfficerDeviceVoice(voices,VOICE_PROFILES['male-rash']),warrior);
 assert.equal(selectOfficerDeviceVoice(voices,VOICE_PROFILES['male-calm']),scholar);
 assert.equal(selectOfficerDeviceVoice(voices,VOICE_PROFILES['female-calm']),calmWoman);
 assert.equal(selectOfficerDeviceVoice(voices,VOICE_PROFILES['female-bold']),boldWoman);
 assert.equal(selectOfficerDeviceVoice([{lang:'en-US',name:'Male'},female],VOICE_PROFILES['male-bold']),null);
 assert.equal(selectOfficerDeviceVoice([{lang:'zh-CN',name:'Unknown Chinese'}],VOICE_PROFILES['male-bold']),null);
 const spoken=[],speech={getVoices:()=>[female],speak:u=>{spoken.push(u);u.onstart();},cancel(){}};
 const f=playbackFixture({speech,Utterance:class{constructor(text){this.text=text;}}});
 assert.equal(await f.p.play(first),false);assert.equal(spoken.length,0,'a male officer stays silent when only a female voice exists');
 const woman=OFFICER_CATALOG.find(o=>o.sex===1);assert.equal(await f.p.play(officerVoiceLine(woman,'acknowledge')),true);assert.equal(spoken[0].voice,female);f.p.destroy();
});

test('device speech waits briefly for the matching voice inventory and recordings retain priority',async()=>{
 let voices=[{lang:'zh-CN',name:'Microsoft Huihui'}],changed;const spoken=[];
 const male={lang:'zh-CN',name:'Microsoft Kangkang'},speech={getVoices:()=>voices,addEventListener:(event,listener)=>{changed=listener;},removeEventListener:(event,listener)=>{assert.equal(listener,changed);},speak:u=>{spoken.push(u);u.onstart();},cancel(){}};
 const f=playbackFixture({speech,Utterance:class{constructor(text){this.text=text;}}}),pending=f.p.play(first);
 assert.equal(spoken.length,0);voices.push(male);changed();assert.equal(await pending,true);assert.equal(spoken[0].voice,male);f.p.destroy();
 const recorded=playbackFixture({speech:{getVoices(){throw Error('Recordings must not need device voices');}}});recorded.p.setLibrary({[first.id]:clip(first)});
 assert.equal(await recorded.p.play(first),true);assert.ok(recorded.p.current.source);recorded.p.destroy();
});

test('slow recording failures and delayed device speech expire instead of speaking outside their event',async()=>{
 const spoken=[],speech={getVoices:()=>[{lang:'zh-CN',name:'Microsoft Kangkang',localService:true}],speak:u=>spoken.push(u),cancel(){}};
 let rejectFetch;const f=playbackFixture({speech,Utterance:class{constructor(text){this.text=text;}},fetcher:()=>new Promise((ok,no)=>{rejectFetch=no;})});
 f.p.setLibrary({[first.id]:clip(first)});const pending=f.p.play(first);f.setTime(12000);rejectFetch(Error('late failure'));
 assert.equal(await pending,false);assert.equal(spoken.length,0);assert.equal(f.p.current,null);f.p.destroy();
 const delayed=playbackFixture({speech,Utterance:class{constructor(text){this.text=text;}}});
 assert.equal(await delayed.p.play(first),true);delayed.setTime(12000);spoken.at(-1).onstart();
 assert.equal(delayed.p.current,null);assert.equal(delayed.announced.filter(Boolean).length,0);delayed.p.destroy();
});

test('voice assets, text and hashes survive independent bundling; malformed or tampered clips fail validation',async t=>{
 const base=resolve(tmpdir()),root=await mkdtemp(join(base,'sango-voices-'));t.after(async()=>{assert.equal(dirname(root),base);assert.ok(basename(root).startsWith('sango-voices-'));await rm(root,{recursive:true,force:true});});
 const source=join(root,'source'),audio=Buffer.from('RIFF-voice-fixture'),entry={...clip(first),sha256:createHash('sha256').update(audio).digest('hex')};await mkdir(join(source,'voices'),{recursive:true});
 const raw={version:1,id:'voice-test',voices:{[first.id]:entry},voiceCredits:'./assets/voices/credits.json'};
 await writeFile(join(source,'manifest.json'),JSON.stringify(raw));await writeFile(join(source,'voices',first.id+'.wav'),audio);await writeFile(join(source,'voices/credits.json'),'{}');await writeFile(join(source,'voices/private.json'),'private');
 const pack=await bundleAssetPack(join(root,'bundle'),source);assert.equal(pack.files.size,2);assert.deepEqual(pack.catalog.voices,raw.voices);assert.ok(catalogAssetURLs(raw).includes(entry.url));assert.ok((await readFile(join(root,'bundle','voices',first.id+'.wav'))).equals(audio));
 for(const patch of [{url:'https://invalid.test/clip.wav'},{duration:Infinity},{duration:20},{sha256:'bad'},{text:''}])assert.deepEqual(sanitizeVoiceCatalog({[first.id]:{...entry,...patch}}),{});
 await writeFile(join(source,'voices',first.id+'.wav'),'tampered');await assert.rejects(validateAssetPack(source),/hash mismatch/);
});
