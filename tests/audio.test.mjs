import test from 'node:test';
import assert from 'node:assert/strict';
import {AUDIO_TRACKS,scorePulse,SOUND_CUES} from '../audio-score.mjs';
import {BattleVoiceReader} from '../officer-voice-events.mjs';
import {BattleAudioReader,battleSoundBeats} from '../audio-events.mjs';
import {BattleSignals} from '../battle-signals.mjs';
import {battleMix} from '../battle-audio-mix.mjs';
import {GameAudio,audioPreferences} from '../game-audio.mjs';
import {createScenario} from '../scenarios.mjs';
import {lockDeployment,stepBattle,issueCommand,COMMAND_RESOURCE,STRATAGEMS} from '../engine.mjs';
import {stratagemAiFixture} from './helpers/stratagem-ai.mjs';
import {chooseStratagemPoint} from '../stratagem-area.mjs';

test('weapons use their real troop families, with separate contacts for simultaneous attackers',()=>{
 const b=createScenario('custom-battle',521).battle,reader=new BattleAudioReader();reader.read(b);
 const basic={to:'shao',damage:45,skill:false,visual:'banner',phase:'impact',x:12,fromX:2};
 b.effects=['spear','qingzhou','halberd','tigerCavalry','longbow','crossbow','ship','heavyRam'].map(troop=>({...basic,troop,from:troop}));
 b.effects.push({...basic,troop:'archer',from:'critical',visual:'fire',critical:true},{...basic,from:'dot',damageKind:'dot'});
 const cues=reader.read(b);
 assert.deepEqual(Object.fromEntries(cues.map(c=>[c.from,c.style])),{spear:'thrust',qingzhou:'thrust',halberd:'slash',tigerCavalry:'charge',longbow:'arrow',crossbow:'bolt',ship:'arrow',heavyRam:'impact',critical:'arrow'});
 assert.equal(cues.find(c=>c.from==='critical').key,'critical');
 assert.ok(cues.every(c=>c.pan>0&&c.sourcePan<0));assert.deepEqual(reader.read(b),[]);
});

test('a skill follows the resolved action, with no fake contact on misses, immunity or periodic damage',()=>{
 const b=createScenario('custom-battle',521).battle,reader=new BattleAudioReader();reader.read(b);
 const skill={from:'cao',to:'shao',troop:'spear',skill:true,visual:'slash',phase:'impact',damage:0};
 const cue=(label,extra)=>{b.tick++;b.effects=[{...skill,label,...extra}];return reader.read(b)[0];};
 assert.equal(cue('箭雨',{damage:40}).style,'arrow');
 assert.equal(cue('燎原',{}).style,'fire');
 assert.equal(cue('列阵',{to:'cao'}).style,'shield');
 assert.equal(cue('整队',{to:'cao'}).style,'support');
 assert.equal(cue('救治伤兵',{to:'cao',healing:50}).style,'heal');
 assert.equal(cue('封谋',{resolution:{success:true}}).style,'control');
 assert.equal(cue('封谋',{resolution:{success:false,immune:true}}).style,'resist');
 const miss=cue('箭雨',{missed:true,text:'落空',tacticGeometry:{kind:'burst'}});
 assert.deepEqual(battleSoundBeats(miss,{start:0,duration:480},[]).map(b=>b.cue.phase),['release']);
 assert.equal(cue('箭雨',{missed:true,text:'蓄势中断',tacticGeometry:{kind:'burst'}}),undefined);
 assert.equal(cue('燎原',{damage:50,damageKind:'dot'}),undefined);
});

test('each active stratagem has a distinct impact at its visible recipients after the order signal',()=>{
 const styles=new Set(),mixes=new Set();
 for(const [key,definition] of Object.entries(STRATAGEMS)){
  const b=stratagemAiFixture(key,0).battle,reader=new BattleAudioReader(),signals=new BattleSignals();
  reader.read(b);signals.update(b,0);b.commandProgress=COMMAND_RESOURCE.capacity;
  assert.equal(issueCommand(b,key,chooseStratagemPoint(b,definition,0)),null,key);
  signals.update(b,0);
  const order=signals.orders[0],cue=reader.read(b).find(c=>c.key==='order');
  order.events=b.effects.filter(e=>e.label===order.name||key==='heal'&&e.healing>0);
  const action={start:400,duration:order.duration,order};
  const beats=battleSoundBeats(cue,action,[]);
  assert.deepEqual(beats.map(x=>x.start),[400+order.duration*.12,400+order.duration*.52],key);
  const effect=beats[1].cue;
  assert.equal(effect.orderKey,key);assert.ok(Number.isFinite(effect.pan));styles.add(effect.style);
  mixes.add(JSON.stringify(battleMix(effect)));
  assert.deepEqual(battleSoundBeats(cue,{...action,order:{...order,targets:[]}},[]).map(x=>x.cue.key),['order']);
 }
 assert.equal(styles.size,Object.keys(STRATAGEMS).length);
 assert.equal(mixes.size,styles.size);
});

test('status accents follow a new visible application, never refresh, expiry or a different attack',()=>{
 const cue={key:'melee',style:'thrust'},action={start:100,duration:1000,events:[{to:'target'}]};
 const change={id:'target',start:620,key:'burn',after:{key:'burn'}};
 const sound=changes=>battleSoundBeats(cue,action,changes).at(-1).cue;
 const clean=battleMix(sound([]));
 for(const patch of [{start:600},{id:'other'},{refresh:true},{after:null,expired:true}]){
  assert.deepEqual(battleMix(sound([{...change,...patch}])),clean);
 }
 assert.notDeepEqual(battleMix(sound([change])),clean);
 assert.notDeepEqual(battleMix(sound([{...change,key:'armorBreak'}])),clean);
 action.events[0].concealedTarget=true;assert.deepEqual(battleMix(sound([change])),clean);
});

test('the mixer reserves contact capacity at high speed and softens dense volleys without silencing the next action',()=>{
 const a=new GameAudio(),played=[];
 a.active=true;a.context={state:'running',currentTime:1};a.voice=spec=>{played.push(spec);return {};};
 const play=(style,phase='impact',priority=2)=>a.play('melee',{style,phase,priority});
 assert.ok(play('thrust','release'));assert.ok(play('slash','release'));
 assert.ok(!play('arrow','release'));assert.ok(play('thrust'));assert.ok(!play('thrust'));
 assert.ok(play('slash'));const before=played.length;assert.ok(play('arrow'));assert.ok(!play('bolt'));
 assert.ok(play('impact','impact',5));
 assert.ok(played[before].level<battleMix({style:'arrow',phase:'impact'})[0].level);
 a.context.currentTime+=.12;assert.ok(play('bolt'));
 a.preferences.sfx=0;assert.equal(play('guard'),false);
});

test('a released area can sound over empty ground, while an interrupted cast stays silent',()=>{
 const b=createScenario('custom-battle',521).battle;lockDeployment(b);
 const source=b.sides[0].units.find(u=>u.status==='active'),target=b.sides[1].units.find(u=>u.status==='active');
 const readers=[new BattleAudioReader(),new BattleVoiceReader()];for(const reader of readers)reader.read(b);
 for(const text of ['落空','蓄势中断']){
  b.tick++;target.statuses.stealth={until:b.tick+5};
  b.effects=[{from:source.id,to:target.id,side:0,label:'神火燎原',skill:true,visual:'fire',phase:'impact',damage:0,x:7,y:3,missed:true,text,tacticGeometry:{kind:'burst',cells:[{x:7,y:3}]}}];
  for(const reader of readers)assert.equal(reader.read(b).filter(c=>c.from===source.id).length,text==='落空'?1:0);
 }
});

test('audio presentation observes a complete real battle without changing its state or random sequence',()=>{
 const observed=createScenario('custom-battle',521),silent=structuredClone(observed),reader=new BattleAudioReader(),heard=new Set();
 const b=observed.battle;assert.deepEqual(reader.read(b),[]);assert.equal(lockDeployment(b),null);lockDeployment(silent.battle);
 for(const cue of reader.read(b))heard.add(cue.key);
 for(let i=0;i<600&&!b.result;i++){
  stepBattle(b);stepBattle(silent.battle);const before=structuredClone(observed);
  for(const cue of reader.read(b))heard.add(cue.key);
  assert.deepEqual(observed,before,'audio may not mutate simulation or save data');
  assert.deepEqual(reader.read(b),[],'DOM redraws may not replay a damage batch');
 }
 assert.ok(b.result);assert.ok(heard.has('start'));assert.ok(heard.has('melee')||heard.has('arrow'));assert.ok(heard.has('tactic')||heard.has('fire'));
 assert.ok(['victory','defeat','draw'].some(key=>heard.has(key)));assert.deepEqual(observed,silent);
});

test('restored commands, effects and results stay silent; new paused commands play once',()=>{
 const b=createScenario('custom-battle',521).battle;lockDeployment(b);stepBattle(b);b.commandSerial=2;b.lastCommand={key:'assault',tick:b.tick};
 const reader=new BattleAudioReader();assert.deepEqual(reader.read(b),[]);
 b.commandSerial++;assert.equal(reader.read(b).filter(c=>c.key==='order').length,1);assert.deepEqual(reader.read(b),[]);
 b.result={winner:0};assert.equal(reader.read(b)[0].key,'victory');assert.deepEqual(reader.read(b),[]);
 const reloaded=structuredClone(b);assert.deepEqual(reader.read(reloaded),[]);
 reader.read(null);b.commandSerial++;assert.deepEqual(reader.read(b),[],'returning to a battle may not replay events from another view');
});

test('hidden enemies and ongoing effects produce no cues; a multi-target cast is one gesture',()=>{
 const b=createScenario('custom-battle',521).battle;lockDeployment(b);
 const own=b.sides[0].units.find(u=>u.status==='active'),enemy=b.sides[1].units.find(u=>u.status==='active');
 const reader=new BattleAudioReader();reader.read(b);
 const effect={from:enemy.id,to:own.id,skill:true,visual:'fire',label:'火计',damage:100,x:own.x};
 enemy.statuses.stealth={until:1000};b.effects=[effect];assert.deepEqual(reader.read(b),[]);
 delete enemy.statuses.stealth;b.tick++;b.effects=[effect,{...effect,to:enemy.id}, {...effect,ongoing:true}];
 assert.deepEqual(reader.read(b).map(c=>c.key),['fire']);
 b.tick++;b.effects=[effect];assert.deepEqual(reader.read(b,{audible:false}),[]);assert.deepEqual(reader.read(b),[],'hidden tab must consume, not queue, old events');
 b.tick++;b.effects=[{...effect,skill:false,troop:'siege',visual:'slash'}];assert.deepEqual(reader.read(b).map(c=>c.key),['impact'],'actual siege equipment IDs use the heavy impact cue');
});

test('music loops contain finite playable notes and return to their exact written start',()=>{
 for(const [scene,track]of Object.entries(AUDIO_TRACKS)){
  let events=0;for(let pulse=0;pulse<track.bars*8;pulse++)for(const e of scorePulse(scene,pulse)){
   events++;for(const key of ['hz','length','level','pan','offset'])assert.ok(Number.isFinite(e[key]),scene+':'+key);
   assert.ok(e.hz>20&&e.hz<10000);assert.ok(e.length>0&&e.level>0&&e.level<1);
  }
  assert.ok(events>70);assert.deepEqual(scorePulse(scene,0),scorePulse(scene,track.bars*8));
 }
 assert.deepEqual(scorePulse('missing',0),[]);
 assert.equal(Object.keys(SOUND_CUES).length,22);
 for(const key of ['rout','retreat','withdraw','reinforcement'])assert.ok(SOUND_CUES[key].length>=2);
});

test('unavailable audio and corrupt or blocked preference storage never stop gameplay',async()=>{
 assert.deepEqual(audioPreferences({muted:'false',music:NaN,sfx:2}),{muted:false,music:.32,sfx:1,voice:.85,track:'auto'});
 const messages=[],a=new GameAudio({storage:{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}},contextFactory:()=>null,onError:m=>messages.push(m)});
 assert.equal(await a.unlock(),false);assert.equal(a.play('tap'),false);a.setPreferences({muted:true,music:0});
 assert.equal(messages.length,1);assert.equal(a.preferences.muted,true);assert.equal(a.preferences.music,0);await a.destroy();
});
