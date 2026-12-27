import './helpers/library-orders.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BattleEffects } from '../battle-effects.mjs';
import {BattleAudioReader} from '../audio-events.mjs';
import {unitCastAction} from '../battle-cast-animation.mjs';
import {observedUnitAction} from '../battle-presentation.mjs';
import {battleUnitSummary} from '../battle-info.mjs';
import { TACTICS_BOOK } from '../tactics.mjs';
import {createScenario} from './helpers/scenarios.mjs';
import {lockDeployment,issueCommand,COMMAND_RESOURCE} from '../engine.mjs';
import {chooseStratagemPoint} from '../stratagem-area.mjs';
import {STRATAGEMS} from '../stratagems.mjs';

// Exercise animation timing without tying game damage to the render frame rate.
function scene(t, reduced = false) {
  const original = new Map();
  const set = (key, value) => { original.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value }); };
  const element = () => ({ children: [], prepend(n) { n.parent=this; this.children.unshift(n); }, append(...nodes) { for (const n of nodes) { n.parent = this; this.children.push(n); } }, remove() { if (this.parent) this.parent.children = this.parent.children.filter(n => n !== this); } });
  const feed = element();
  const context = new Proxy({ measureText: text => ({ width: text.length * 10 }), createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (target, key) => target[key] || ((...args) => { for(const value of args) if(typeof value==='number') assert.ok(Number.isFinite(value),`nonfinite canvas ${String(key)}`); }) });
  const canvas = { width: 0, height: 0, getContext: () => context, getBoundingClientRect: () => ({ width: 700, height: 400 }) };
  let disconnected = false;
  set('document', { hidden: false, createElement: element });
  set('matchMedia', () => ({ matches: reduced })); set('devicePixelRatio', 2);
  set('ResizeObserver', class { observe() {} disconnect() { disconnected = true; } });
  set('requestAnimationFrame', () => 1); set('cancelAnimationFrame', () => {});
  const fx = new BattleEffects(canvas, feed);
  t.after(() => { fx.destroy(); for (const [key, descriptor] of original) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } });
  return { fx, feed, canvas, disconnected: () => disconnected };
}
function event(phase = 'impact') {
  return { from:'liao', to:'shao', damage:phase==='cast'?0:315, skill:true, phase, visual:'charge', troop:'cavalry', side:0, name:'张辽', label:'八百破阵', fromX:4, fromY:3, x:5, y:3 };
}
function battle(e = event()) { return { id:'test', tick:1, sides:[{units:[]},{units:[]}], effects:[e] }; }

test('a missed locked area labels the ground and never targets the departed or hidden original unit',t=>{
 const {fx}=scene(t);fx.result={textContent:'',disabled:true};
 const b=createScenario('custom-battle',521).battle;lockDeployment(b);
 const source=b.sides[0].units.find(u=>u.status==='active'),original=b.sides[1].units.find(u=>u.status==='active');
 const area={kind:'burst',cells:[{x:6,y:3}]},label='神火燎原';
 const entry={...event(),from:source.id,name:source.name,to:original.id,label,visual:'fire',damage:0,x:6,y:3,missed:true,tacticGeometry:area};
 fx.update(b,{paused:true,speed:1});
 for(const text of ['落空','蓄势中断']){
  b.tick++;original.statuses.stealth={until:b.tick+2};b.effects=[{...entry,text}];
  const before=structuredClone(b.effects);fx.update(b,{paused:false,speed:1});
  const e=fx.items.findLast(v=>v.tick===b.tick&&v.label===label),action=fx.actions.find(a=>a.events.includes(e));
  assert.equal(action.major,false);assert.equal(e.to,null);assert.equal(e.targetName,'锁定区域');
  assert.equal(!!unitCastAction([action],source.id),text==='落空');
  assert.deepEqual(observedUnitAction(b,source),{text:label+' · '+text});
  assert.ok(!battleUnitSummary(b,source).some(([key])=>key==='最近作用对象'));
  fx.showResult([e]);assert.ok(fx.result.textContent.includes('锁定区域：'+text));assert.ok(!fx.result.textContent.includes(original.name));
  const labels=[];fx.label=(...args)=>labels.push(args);fx.bodyAnchors=()=>assert.fail('no unit receives a missed impact');
  fx.drawLocalSkill(e,.7,{x:20,y:30},{x:70,y:90},10);
  assert.equal(labels[0][0],text);assert.equal(labels[0][1],text==='落空'?70:20);
  assert.deepEqual(b.effects,before);
 }
 // A hidden enemy whose cast was interrupted gives away neither its name nor its original cell.
 b.tick++;original.statuses.stealth={until:b.tick+2};
 b.effects=[{...entry,side:1,from:original.id,to:source.id,name:original.name,text:'蓄势中断'}];
 fx.update(b,{paused:false,speed:1});
 assert.ok(!fx.items.some(e=>e.from===original.id&&e.tick===b.tick));
});

test('transition audio shares the fatal impact and pause; local transitions do not stop the whole battle',t=>{
 const {fx}=scene(t),u={id:'shao',side:1,name:'袁绍',type:'spear',x:5,y:3,status:'active',hp:315,maxHp:315,statuses:{}};
 const b={id:'transition-audio',tick:1,deploymentLocked:true,sides:[{units:[]},{units:[u]}],effects:[]};
 fx.update(b,{paused:true,speed:1});b.tick++;u.hp=0;u.status='defeated';b.effects=[{...event(),skill:false}];
 fx.update(b,{paused:false,speed:1});let heard=0;
 fx.queueAudio({key:'rout',transition:'rout',unitId:u.id},()=>heard++);
 const transition=fx.transitions.items[0];assert.equal(fx.sounds[0].start,transition.start);
 fx.clock=transition.start-1;fx.draw(100);assert.equal(heard,0);
 fx.update(b,{paused:true,speed:1});fx.draw(200);assert.equal(heard,0);
 fx.update(b,{paused:false,speed:1});fx.clock=transition.start;fx.draw(300);assert.equal(heard,1);
 fx.clock=fx.actions[0].end+1;assert.equal(fx.isPresentationPlaying(),false);assert.equal(fx.isBusy(),true);
 fx.queueAudio({key:'defeat'},()=>{});assert.equal(fx.sounds.at(-1).start,transition.end);
 fx.clock=transition.end;assert.equal(fx.isBusy(),false);
});

test('real military orders queue separately and their status receipts share the title impact',t=>{
 const {fx}=scene(t),b=createScenario('history-guandu').battle;lockDeployment(b);
 fx.update(b,{paused:false,speed:1,mode:'full'});
 b.commandProgress=COMMAND_RESOURCE.capacity;assert.equal(issueCommand(b,'cao-wuchao'),null);
 b.enemyCommand.commandProgress=COMMAND_RESOURCE.capacity;
 assert.equal(issueCommand(b,'fortify',chooseStratagemPoint(b,STRATAGEMS.fortify,1),1),null);
 const before=JSON.stringify(b);fx.update(b,{paused:false,speed:1,mode:'full'});
 const [own,enemy]=fx.signals.orders;assert.equal(own.source.name,'曹操');assert.ok(enemy.start>=own.start+own.duration);
 assert.equal(fx.cinematics.length,0);
 for(const order of [own,enemy]){
  assert.ok(order.events.length>0);
  for(const e of order.events){assert.equal(e.start,order.start);assert.equal(e.duration,order.duration);assert.equal(e.militaryOrder,true);}
 }
 const shield=fx.feedback.changes.find(e=>e.key==='shield');assert.equal(shield.start,enemy.start+enemy.duration*.52);
 const heard=[];
 for(const order of [own,enemy]){
  const prior=fx.sounds.length;
  fx.queueAudio({key:'order',side:order.side,serial:order.serial,priority:7},cue=>heard.push(cue));
  assert.deepEqual(fx.sounds.slice(prior).map(s=>s.start),[order.start+order.duration*.12,order.start+order.duration*.52]);
 }
 fx.clock=own.start+own.duration*.2;fx.draw(100);fx.update(b,{paused:true,speed:4,mode:'full'});fx.draw(300);
 assert.equal(fx.clock,own.start+own.duration*.2);
 assert.equal(fx.signals.orders.length,2);
 assert.deepEqual(heard.map(c=>c.key),['order']);
 fx.update(b,{paused:false,speed:4,mode:'full'});
 for(const time of [own.start+own.duration*.52,enemy.start+enemy.duration*.12,shield.start]){
  fx.clock=time;fx.draw(fx.lastFrame);
 }
 assert.deepEqual(heard.map(c=>c.orderKey||c.key),['order',own.key,'order','fortify']);
 assert.equal(heard.at(-1).style,'shield');
 assert.equal(JSON.stringify(b),before);
});

test('orb preparation stays a small cue and enchanted basics never replay spell announcements',t=>{
  const {fx,feed}=scene(t),b=battle({...event(),label:'火矢',visual:'fire',to:'liao',damage:0,enchantment:true});
  fx.result={textContent:'保留上一条重要战法',disabled:false};
  fx.update(b,{paused:false,speed:1});const result=fx.result.textContent;
  assert.equal(feed.children[0].children[0].textContent,'装填');assert.equal(fx.isCinematicPlaying(),false);
  fx.draw(100);fx.draw(300);
  b.tick++;b.effects=[{...event(),label:'火矢',visual:'fire',skill:false,attackOrb:'fire',orbRemaining:2}];
  fx.update(b,{paused:false,speed:1});fx.draw(400);fx.draw(500);
  assert.equal(feed.children.length,1);assert.equal(fx.result.textContent,result);assert.equal(fx.isCinematicPlaying(),false);
  const labels=[];fx.label=text=>labels.push(text);fx.mode='full';
  fx.drawOrb(fx.items.at(-1),.65,{x:100,y:100},{x:200,y:100},50);
  assert.ok(labels.some(s=>s.includes('−315')),'full mode keeps damage readable alongside the small orb cue');
});

test('trait outcomes get attributed cards and logs without pausing or replaying damage',t=>{
 const {fx,feed}=scene(t),b=battle({...event(),ongoing:true,abilityKind:'trait',traitId:'hero-person-368',traitEffective:true,label:'碧眼',damage:0,outcome:[{name:'袁绍',damage:0,healing:0,absorbed:0,changes:['坚定（3回合）']}]});
 const original=JSON.stringify(b);fx.update(b,{paused:false,speed:4});
 assert.equal(feed.children[0].children[0].textContent,'特性');assert.equal(fx.cues.active[0].label,'碧眼');assert.equal(fx.isCinematicPlaying(),false);assert.equal(fx.cues.active[0].duration,3000);
 fx.update(b,{paused:false,speed:1});assert.equal(feed.children.length,1);assert.equal(fx.cues.active[0].count,1);
 b.tick++;fx.update(b,{paused:false,speed:4});assert.equal(fx.cues.active[0].count,2);assert.equal(feed.children.length,2);
 assert.equal(JSON.stringify({...b,tick:1}),original);
});
test('ordinary abilities keep logs and damage but do not replace featured results or display named cues',t=>{
 const {fx,feed}=scene(t),b=battle();fx.result={textContent:'',disabled:true};fx.update(b,{paused:false,speed:1});const prior=fx.result.textContent;
 b.tick++;b.effects=[{...event(),label:TACTICS_BOOK.phalanx.name},{...event(),label:'武勇',abilityKind:'trait',traitId:'martial',traitEffective:true,ongoing:true}];
 fx.update(b,{paused:false,speed:1});assert.equal(fx.result.textContent,prior);assert.equal(fx.cues.waiting[0].length,0);assert.equal(feed.children.length,3);
 assert.equal(fx.items.at(-2).showCastLabel,false);assert.equal(fx.items.at(-2).damage,315);
});

test('failed trait rolls are logged honestly without a success card; hidden enemy traits are not revealed',t=>{
 const {fx,feed}=scene(t),b=battle({...event(),ongoing:true,abilityKind:'trait',traitId:'hero-person-425',traitEffective:false,text:'飞将 · 未触发',label:'飞将',damage:0});
 fx.update(b,{paused:false,speed:1});assert.equal(fx.cues.active[0],null);assert.equal(feed.children.length,1);
 b.tick++;b.effects=[{...b.effects[0],side:1,traitEffective:true}];b.sides[1].units=[{id:'liao',side:1,status:'active',statuses:{stealth:{until:10}}}];
 fx.update(b,{paused:false,speed:1});assert.equal(feed.children.length,1);assert.equal(fx.cues.active[1],null);
});

test('ongoing recovery, phantom absorption and retaliation do not replay a cast cinematic each tick',t=>{
 const {fx,feed}=scene(t),b=battle({...event(),label:'回春',damage:0,healing:60,ongoing:true});
 b.effects.push({...event(),label:'幻卫',damage:0,absorbed:40,ongoing:true},{...event(),label:'反击',ongoing:true});
 fx.update(b,{paused:false,speed:1});
 assert.equal(fx.items.length,3);assert.equal(feed.children.length,0);assert.equal(fx.isCinematicPlaying(),false);
 b.effects.push({...event(),label:'回春',damage:0});fx.update(b,{paused:false,speed:1});
 assert.equal(feed.children.length,1);assert.equal(fx.isCinematicPlaying(),false);
});

test('ZOC breakthrough is explained on the existing skill row without duplicate announcements',t=>{
  const {fx,feed}=scene(t),b=battle({...event(),label:'冲阵'});
  b.effects.push({...event(),label:'冲阵',damage:0,text:'突入后阵'});
  fx.update(b,{paused:true,speed:1});
  assert.equal(feed.children.length,1);
  assert.equal(feed.children[0].children[2].textContent,'冲阵 · 突入后阵');
});

test('multi-target terrain modifiers share one readable cast announcement',t=>{
  const {fx,feed}=scene(t),b=battle({...event(),label:'火计',terrain:'林地：伤害 +30%'});
  b.effects.push({...event(),label:'火计',to:'other',terrain:'水面：伤害 −40%'});
  fx.update(b,{paused:true,speed:1});
  assert.equal(feed.children.length,1);
  assert.match(feed.children[0].children[2].textContent,/林地：伤害 \+30%.*水面：伤害 −40%/);
});

test('a windup waits for impact before its animation and log row',t=>{
  const {fx,feed}=scene(t),b=battle(event('cast'));
  fx.update(b,{paused:true,speed:1});
  assert.equal(fx.items.length,0);assert.equal(feed.children.length,0);
  b.effects.push(event());fx.update(b,{paused:true,speed:1});
  assert.equal(fx.items.length,1);assert.equal(feed.children.length,1);
  assert.equal(feed.children[0].children[0].textContent,'施放');
});

test('pause freezes effect time and speed/focus redraws never duplicate effects', t => {
  const {fx,feed,canvas} = scene(t), b = battle(event());
  fx.update(b,{paused:true,speed:1}); fx.draw(100); fx.draw(200);
  assert.equal(fx.clock,0); assert.equal(fx.items.length,1); assert.equal(feed.children.length,1);
  fx.update(b,{paused:true,speed:4}); fx.draw(300);
  assert.equal(fx.clock,0); assert.equal(fx.items.length,1); assert.equal(feed.children.length,1);
  fx.update(b,{paused:false,speed:4}); fx.draw(350);
  assert.equal(fx.clock,50); assert.equal(canvas.width,1400); assert.equal(canvas.height,800);
});
test('fatal-hit animation stays busy until finished even when no units remain on the board', t => {
  const {fx} = scene(t);
  fx.update(battle(),{paused:false,speed:4}); assert.equal(fx.isBusy(),true);
  for(let time=50;time<=1700;time+=50) fx.draw(time);
  assert.equal(fx.isBusy(),false); assert.equal(fx.items.length,0);
});
test('effect rendering does not mutate combat events and cleans up hidden-tab animation', t => {
  const {fx,disconnected} = scene(t), b = battle(); const before = JSON.stringify(b);
  fx.update(b,{paused:false,speed:1}); fx.draw(50); fx.draw(100);
  document.hidden = true; fx.draw(180); assert.equal(fx.clock,50);
  document.hidden = false; fx.draw(230); assert.equal(fx.clock,100);
  assert.equal(JSON.stringify(b),before); fx.destroy(); assert.equal(disconnected(),true);
});
test('all six visuals and reduced-motion alternatives can complete their lifecycle', t => {
  const {fx} = scene(t), b = battle();
  b.effects = ['charge','fire','shockwave','banner','volley','slash'].map(visual=>({...event(),visual}));
  fx.update(b,{paused:false,speed:1,mode:'full'});
  for(let time=50;time<=2000;time+=50) fx.draw(time);
  assert.equal(fx.isBusy(),false);
  fx.reduced = true; b.tick++;
  fx.update(b,{paused:false,speed:1});
  for(let time=2050;time<=4000;time+=50) fx.draw(time);
  assert.equal(fx.isBusy(),false);
});

test('paused single stepping never replays a stack of hits from earlier turns', t => {
  const {fx,feed}=scene(t),b=battle();
  for(let tick=1;tick<=10;tick++) {
    b.tick=tick;b.effects=[{...event(),x:tick}];
    fx.update(b,{paused:true,speed:1});
  }
  assert.equal(fx.items.length,1);
  assert.equal(fx.items[0].tick,10);
  assert.ok(feed.children.length>0);
  fx.update(b,{paused:false,speed:1});
  assert.equal(fx.items.length,1);
});

test('clear mode merges the same attacker and ability per target without changing battle events',t=>{
 const {fx}=scene(t),b=battle();
 b.effects=[{...event(),damage:100},{...event(),damage:200},{...event(),to:'yan',damage:50}];
 const before=JSON.stringify(b);fx.update(b,{paused:false,speed:1});
 assert.equal(fx.feedback.hits.filter(e=>e.tick===b.tick).length,2);assert.equal(fx.feedback.hits.filter(e=>e.tick===b.tick).find(e=>e.to==='shao').damage,300);
 assert.equal(fx.clearEffects().length,2);assert.equal(JSON.stringify(b),before);
 b.tick++;b.effects=[{...event(),damage:40}];fx.update(b,{paused:false,speed:1});
 assert.equal(fx.feedback.hits.filter(e=>e.tick===b.tick).find(e=>e.to==='shao').damage,40);
});

test('two attackers hitting the same target retain separate trajectories and attributed damage',t=>{
 const {fx}=scene(t),b=battle({...event(),skill:false,damage:100});
 b.effects.push({...event(),from:'cao',name:'曹操',skill:false,damage:200});
 const before=JSON.stringify(b);fx.update(b,{paused:false,speed:4});
 assert.deepEqual(fx.feedback.hits.filter(e=>e.tick===b.tick).map(e=>[e.name,e.damage]),[['张辽',100],['曹操',200]]);
 assert.ok(fx.items[1].start>fx.items[0].start);fx.clock=fx.items[1].start;assert.equal(fx.clearEffects().length,2);
 assert.equal(JSON.stringify(b),before);
});

test('future multi-target actions never evict the currently playing attack from the clear-mode budget',t=>{
 const {fx}=scene(t),b=battle();b.effects=Array.from({length:14},(_,i)=>Array.from({length:3},(_,j)=>({...event(),skill:false,from:'actor-'+i,to:'target-'+j}))).flat();
 fx.update(b,{paused:false,speed:4});assert.equal(fx.clearEffects().length,3);
 assert.ok(fx.clearEffects().every(e=>e.from==='actor-0'));
});

test('impact sounds follow their scheduled action, stay silent during pause and never replay on redraw',t=>{
 const {fx}=scene(t),b=battle({...event(),skill:false});let heard=0;
 fx.update(b,{paused:false,speed:4});fx.queueAudio({key:'melee',from:'liao',label:'八百破阵'},()=>heard++);
 fx.draw(50);fx.draw(100);assert.equal(heard,0);
 fx.update(b,{paused:true,speed:4});fx.draw(500);assert.equal(heard,0);
 fx.update(b,{paused:false,speed:4});for(let i=0;i<8;i++)fx.draw(fx.lastFrame+50);
 assert.equal(heard,1);fx.update(b,{paused:false,speed:4});fx.draw(fx.lastFrame+50);assert.equal(heard,1);
});

test('arrows sound at release and shield break, never on paused steps or redraws',t=>{
 const {fx}=scene(t),b=createScenario('custom-battle',521).battle,reader=new BattleAudioReader(),heard=[];
 lockDeployment(b);
 const source=b.sides[0].units.find(u=>u.status==='active'),target=b.sides[1].units.find(u=>u.status==='active');
 target.statuses.shield={amount:120,until:30,layers:[{amount:120,until:30,source:'test'}]};
 const update=paused=>{
  fx.update(b,{paused,speed:4});
  for(const cue of reader.read(b))fx.queueAudio(cue,c=>heard.push([c.phase,c.style]));
 };
 update(false);b.tick++;delete target.statuses.shield;
 b.effects=[{...event(),from:source.id,to:target.id,skill:false,visual:'banner',troop:'archer',damage:0,shieldAbsorbed:120}];
 update(false);update(false);
 const a=fx.actions[0],landed=a.start+a.duration*.52;
 fx.clock=a.start+a.duration*.24;fx.draw(50);assert.deepEqual(heard,[['release','arrow']]);
 update(true);fx.draw(1000);assert.equal(heard.length,1);
 update(false);fx.clock=landed;fx.draw(1000);
 assert.deepEqual(heard,[['release','arrow'],['impact','break']]);
 b.tick++;update(true);b.tick++;update(true);update(false);fx.draw(1050);fx.draw(1100);
 assert.equal(heard.length,2);assert.equal(fx.sounds.length,0);
});

test('a cut-in between two ordinary contacts does not consume their sound budget',t=>{
 const {fx}=scene(t),b=battle(),reader=new BattleAudioReader(),heard=[];
 b.effects=[];fx.update(b,{paused:false,speed:1});reader.read(b);b.tick++;
 b.effects=[{...event(),from:'first',skill:false},event(),{...event(),to:'second'}, {...event(),from:'last',skill:false}];
 fx.update(b,{paused:false,speed:1});
 for(const cue of reader.read(b))fx.queueAudio(cue,s=>{if(s.phase==='impact')heard.push(s.from);});
 assert.ok(fx.actions[1].major);
 for(const action of fx.actions){fx.clock=action.start+action.duration*.52;fx.draw(100);}
 assert.deepEqual(heard,['first','liao','last']);
});

test('tactic voices follow the cast window and missing presentations never queue a stray voice',t=>{
 const {fx}=scene(t),b=battle();let heard=0;
 fx.update(b,{paused:false,speed:1});fx.queueAudio({key:'voice',voice:true,from:'liao',label:'八百破阵'},()=>heard++);
 const action=fx.actions[0];assert.equal(fx.sounds[0].start,action.start+action.duration*.08);
 const count=fx.sounds.length;
 fx.queueAudio({key:'voice',voice:true,from:'missing',label:'旧战法'},()=>heard++);
 fx.queueAudio({key:'order',voice:true,side:0,serial:999},()=>heard++);assert.equal(fx.sounds.length,count);
 fx.clock=action.start+action.duration*.1;fx.draw(100);assert.equal(heard,1);
 b.tick++;b.effects=[event()];fx.update(b,{paused:true,speed:1});
 fx.queueAudio({key:'voice',voice:true,from:'liao',label:'八百破阵'},()=>heard++);assert.equal(fx.sounds.length,0);
 fx.update(b,{paused:false,speed:1});fx.draw(200);assert.equal(heard,1);
});

test('new control markers appear at impact instead of revealing a queued result during the windup',t=>{
 const {fx}=scene(t),victim={id:'shao',side:1,name:'袁绍',status:'active',hp:3000,maxHp:3000,statuses:{}};
 const b={id:'control',tick:0,sides:[{units:[]},{units:[victim]}],effects:[]};fx.update(b,{paused:true,speed:1});
 b.tick=1;victim.statuses.confuse={until:8};b.effects=[{...event(),damage:0,outcome:[{id:'shao',name:'袁绍',changes:['混乱（3回合）']}]}];
 const before=JSON.stringify(b);fx.update(b,{paused:false,speed:1});assert.equal(fx.signals.units[0].statuses.length,0);
 fx.clock=fx.actions[0].duration*.53;fx.syncPresentation();assert.ok(fx.signals.units[0].statuses.some(s=>s.key==='confuse'));
 assert.equal(JSON.stringify(b),before);
});

test('displayed troop strength changes on the recorded impact while combat data stays final and untouched',t=>{
 const {fx}=scene(t),victim={id:'shao',name:'袁绍',side:1,status:'active',hp:3000,maxHp:3000,statuses:{}};
 const b={id:'health',tick:0,sides:[{units:[]},{units:[victim]}],effects:[]};
 fx.update(b,{paused:true,speed:1});b.tick=1;victim.hp=2685;b.effects=[{...event(),skill:false}];
 fx.update(b,{paused:false,speed:1});const before=JSON.stringify(b),number={textContent:''},properties=new Map(),caption={style:{getPropertyValue:k=>properties.get(k),setProperty:(k,v)=>properties.set(k,v)}};
 const element={dataset:{unit:'shao'},classList:{toggle(){}},querySelector:s=>s==='.map-troops'?number:s==='.unit-map-caption'?caption:null};
 fx.elements=[element];
 fx.syncPresentation();assert.equal(number.textContent,'3000');assert.equal(properties.get('--troop-health'),'100%');assert.equal(properties.get('--troop-recoverable'),'100%');assert.equal(victim.hp,2685);
 fx.update(b,{paused:true,speed:1});fx.elements=[element];fx.syncPresentation();assert.equal(number.textContent,'3000','pausing must not reveal the hit before its impact');assert.equal(properties.get('--troop-health'),'100%');
 fx.update(b,{paused:false,speed:1});fx.elements=[element];
 fx.clock=fx.actions[0].start+fx.actions[0].duration*.53;fx.syncPresentation();assert.equal(number.textContent,'2685');assert.equal(properties.get('--troop-health'),'89.5%');assert.ok(Math.abs(parseFloat(properties.get('--troop-recoverable'))-2842/3000*100)<1e-9);
 fx.clock=fx.actions[0].end+1;fx.syncPresentation();assert.equal(number.textContent,'2685');assert.equal(JSON.stringify(b),before);
 b.tick=2;victim.hp=2785;victim.battleDamage=315;victim.healed=100;b.effects=[{...event(),damage:0,healing:100,ongoing:true}];
 fx.update(b,{paused:false,speed:1});fx.elements=[element];const healedState=JSON.stringify(b);fx.syncPresentation();assert.equal(number.textContent,'2685','healing waits for its own impact');
 const limit=properties.get('--troop-recoverable');fx.clock=fx.actions[0].start+fx.actions[0].duration*.53;fx.syncPresentation();
 assert.equal(number.textContent,'2785');assert.equal(properties.get('--troop-recoverable'),limit,'healing consumes wounds without restoring the lost ceiling');assert.equal(JSON.stringify(b),healedState);
});

test('intent denial stays visible in clear and full effects, including merged hits and multi-hit cinematics',t=>{
 const {fx}=scene(t),labels=[];fx.label=text=>labels.push(text);fx.focusedUnit='shao';
 for(const mode of ['clear','full']){
  const b=battle({...event(),skill:false,intentDenied:7,intentBlock:'截气'});b.id=mode;
  b.effects.unshift({...event(),skill:false,damage:20});fx.update(b,{paused:false,speed:1,mode});fx.focusedUnit='shao';
  const original=JSON.stringify(b);
  for(let time=50;time<400;time+=50)fx.draw(time+fx.lastFrame);
  assert.ok(labels.some(text=>text.includes('战意获取受阻')),mode);assert.equal(JSON.stringify(b),original);labels.length=0;
 }
 const b=battle({...event(),intentDenied:7,intentBlock:'断势'});b.id='stifle';b.effects.push(event());
 fx.update(b,{paused:false,speed:1,mode:'clear'});fx.focusedUnit='shao';
 for(let i=0;i<28;i++)fx.draw(fx.lastFrame+50);
 assert.ok(labels.some(text=>text.includes('战意获取受阻')));
});

test('clear paused inspection hides transient drawings but preserves event log and clock',t=>{
 const {fx,feed}=scene(t);let draws=0;fx.drawClear=()=>draws++;fx.label=()=>draws++;fx.ctx.stroke=()=>draws++;
 fx.update(battle(),{paused:true,speed:1});fx.draw(50);fx.draw(100);
 assert.equal(draws,0);assert.equal(fx.clock,0);assert.equal(feed.children.length,1);
 fx.update(battle(),{paused:false,speed:1});fx.draw(150);assert.ok(draws>0);
});

test('both factions keep twenty log rows and multi-hit effects do not flood announcements',t=>{
 const {fx,feed}=scene(t),b=battle();
 for(let tick=1;tick<=24;tick++){
   b.tick=tick;b.effects=[0,1].flatMap(side=>[event(),event(),event()].map(e=>({...e,side})));
   fx.update(b,{paused:true,speed:1});
 }
 assert.equal(feed.children.length,40);assert.equal(fx.notices.filter(n=>n.side===0).length,20);assert.equal(fx.notices.filter(n=>n.side===1).length,20);
 fx.destroy();assert.equal(feed.children.length,0);
});

test('speed changes finish the current action without a jump and keep the next hit readable',t=>{
 const {fx}=scene(t),b=battle();fx.update(b,{paused:false,speed:1});fx.draw(50);fx.draw(100);
 const item=fx.items[0],progress=(fx.clock-item.start)/item.duration,oldDuration=item.duration;
 fx.update(b,{paused:false,speed:4});
 assert.equal(item.duration,oldDuration);assert.equal((fx.clock-item.start)/item.duration,progress);
 b.tick++;b.effects=[event()];fx.update(b,{paused:false,speed:4});
 assert.ok(fx.items.at(-1).duration>=1400);
});

test('paused command effects append once at the same tick without replaying earlier hits',t=>{
 const {fx}=scene(t),b=battle();fx.update(b,{paused:true,speed:1});
 b.effects.push({...event(),visual:'banner',damage:0,text:'救治 +240'});fx.update(b,{paused:true,speed:1});
 assert.equal(fx.items.length,2);assert.equal(fx.items[1].text,'救治 +240');
 fx.update(b,{paused:true,speed:4});assert.equal(fx.items.length,2);
 b.tick++;b.effects=[event()];fx.update(b,{paused:false,speed:1});assert.equal(fx.items.length,3);
});

test('local combo gestures survive pause and fatal targets, support reduced motion, and never replay',t=>{
 const {fx,feed}=scene(t),b=battle({...event(),label:'二连携',visual:'shockwave',damage:0,combo:{level:2,bonus:25,targetName:'袁绍',actors:[{id:'liao',name:'张辽',x:3,y:3},{id:'cao',name:'曹操',x:4,y:4}]}});
 fx.update(b,{paused:true,speed:1});fx.draw(50);fx.draw(100);assert.equal(fx.clock,0);assert.equal(feed.children.length,1);assert.match(feed.children[0].className,/combo-announcement/);assert.equal(feed.children[0].children[0].textContent,'二连携');
 fx.update(b,{paused:true,speed:4});assert.equal(fx.items.length,1);assert.equal(feed.children.length,1);
 fx.update(b,{paused:false,speed:1});for(let t=150;t<=3000;t+=50)fx.draw(t);assert.equal(fx.isBusy(),false);
 fx.reduced=true;b.tick++;fx.update(b,{paused:false,speed:1});fx.draw(3050);fx.draw(3100);assert.equal(feed.children.length,2);
});

test('a multi-target cast holds the battlefield once and stays readable at 4x', t => {
  const {fx} = scene(t), b = battle();
  b.effects.push({...event(), to:'yan', x:6}, {...event(), damage:120});
  const before = JSON.stringify(b);
  fx.update(b,{paused:false,speed:4});
  assert.equal(fx.cinematics.length,1);
  assert.ok(fx.cinematics[0].duration>=1400);
  assert.equal(fx.cinematics[0].events.length,3);
  assert.equal(fx.isCinematicPlaying(),true);
  fx.draw(50);
  for(let time=100;time<=600;time+=50) fx.draw(time);
  assert.equal(fx.items.length,3,'hit records remain available until their scheduled impact finishes');
  assert.equal(fx.isBusy(),true, 'fatal impact must not settle while the cut-in is visible');
  fx.update(b,{paused:false,speed:1,mode:'full'});
  assert.equal(fx.cinematics.length,1, 'speed/mode redraws must not replay a cast');
  for(let time=650;time<=2200;time+=50) fx.draw(time);
  assert.equal(fx.isBusy(),false);
  assert.equal(JSON.stringify(b),before);
});

test('simultaneous officers play in sequence and manual pause freezes the entire sequence', t => {
  const {fx} = scene(t), b = battle();
  b.effects.push({...event(),from:'cao',name:'曹操',label:TACTICS_BOOK['unique-person-661'].name});
  fx.update(b,{paused:false,speed:1});fx.draw(50);fx.draw(100);
  assert.equal(fx.cinematics.length,2);
  assert.equal(fx.cinematics[1].start,fx.cinematics[0].duration);
  fx.update(b,{paused:true,speed:1});fx.draw(180);
  assert.equal(fx.clock,50);
  document.hidden=true;fx.update(b,{paused:false,speed:1});fx.draw(260);
  assert.equal(fx.clock,50);
  document.hidden=false;
  for(let time=310;time<=2260;time+=50)fx.draw(time);
  assert.equal(fx.cinematics.length,1);
  assert.equal(fx.cinematics[0].events[0].name,'曹操');
  for(let time=2310;time<=4310;time+=50)fx.draw(time);
  assert.equal(fx.isCinematicPlaying(),false);
});

test('normal attacks and paused inspection never trigger a cinematic; new battles clear it', t => {
  const {fx}=scene(t),b=battle({...event(),skill:false});
  fx.update(b,{paused:false,speed:1});assert.equal(fx.isCinematicPlaying(),false);
  b.tick++;b.effects=[event()];fx.update(b,{paused:true,speed:1});
  fx.update(b,{paused:false,speed:1});assert.equal(fx.isCinematicPlaying(),false);
  b.tick++;fx.update(b,{paused:false,speed:1});assert.equal(fx.isCinematicPlaying(),true);
  b.id='new-battle';b.effects=[];fx.update(b,{paused:false,speed:1});
  assert.equal(fx.isBusy(),false);
});

test('reduced motion uses local static shapes and finishes without impact particles', t => {
  const {fx}=scene(t,true);let impacts=0,focus=0;
  fx.particles=()=>impacts++;fx.ctx.stroke=()=>focus++;
  fx.update(battle(),{paused:false,speed:1});
  for(let time=50;time<=2200;time+=50)fx.draw(time);
  assert.equal(impacts,0);assert.ok(focus>0);assert.equal(fx.isBusy(),false);
});

test('result summary appears at impact, survives expiry, and retains damage alongside control',t=>{
  const {fx,feed}=scene(t);fx.result={};const b=battle({...event(),text:'混乱',outcome:[{id:'shao',name:'袁绍',damage:315,changes:['混乱（3回合）']}]});
  b.effects.push({...event(),from:'cao',name:'曹操',label:TACTICS_BOOK['unique-person-661'].name,damage:0,outcome:[{id:'shao',name:'袁绍',damage:0,changes:['护盾 300（5回合）']}]});
  fx.update(b,{paused:false,speed:4});fx.draw(50);
  assert.doesNotMatch(fx.result.textContent,/张辽|混乱/);
  assert.match(feed.children[1].children[3].children[0].textContent,/实际损兵 315.*混乱/);
  for(let time=100;time<=900;time+=50)fx.draw(time);
  assert.match(fx.result.textContent,/张辽.*\n.*实际损兵 315.*混乱/);
  for(let time=950;time<=2300;time+=50)fx.draw(time);
  assert.match(fx.result.textContent,/曹操/);
  for(let time=2350;time<=3200;time+=50)fx.draw(time);
  assert.equal(fx.isBusy(),false);assert.match(fx.result.textContent,/曹操/);
});

test('combo bonus does not add a second cinematic or replace the actual paused result',t=>{
  const {fx}=scene(t);fx.result={};const b=battle();
  b.effects.push({...event(),label:'二连携',damage:0,combo:{level:2,bonus:25,targetName:'袁绍',actors:[{name:'曹操',x:3,y:3},{name:'张辽',x:4,y:3}]}});
  fx.update(b,{paused:false,speed:1});assert.equal(fx.cinematics.length,1);
  b.tick++;fx.update(b,{paused:true,speed:1});
  assert.match(fx.result.textContent,/实际损兵 315/);
});

test('minor tactics including criticals stay local in both effect modes',t=>{
 const {fx}=scene(t);fx.result={};let lights=0,cutins=0;fx.drawLocalSkill=()=>lights++;fx.drawCutIn=()=>cutins++;
 for(const mode of ['clear','full']){
  const b=battle({...event(),label:'奋击',critical:true});b.id=mode;
  const before=JSON.stringify(b);fx.update(b,{paused:false,speed:1,mode});
  assert.equal(fx.cinematics.length,0);assert.doesNotMatch(fx.result.textContent,/奋击/);
  for(let i=0;i<8;i++)fx.draw(fx.lastFrame+50);
  assert.equal(JSON.stringify(b),before);
 }
 assert.ok(lights>0);assert.equal(cutins,0);
});

test('a linked minor tactic and its multi-hit result get exactly one cut-in',t=>{
 const {fx}=scene(t);fx.result={};const hit={...event(),label:'连弩',comboLevel:2};
 const b=battle(hit);b.effects.push({...hit,damage:100},{...hit,label:'二连携',damage:0,combo:{level:2,bonus:25,targetName:'袁绍',actors:[{name:'曹操',x:3,y:3},{name:'张辽',x:4,y:3}]}});
 const before=JSON.stringify(b);fx.update(b,{paused:false,speed:1});
 assert.equal(fx.cinematics.length,1);assert.equal(fx.cinematics[0].events.length,3);
 fx.draw(50);assert.doesNotMatch(fx.result.textContent,/连弩/);
 for(let time=100;time<=1100;time+=50)fx.draw(time);
 assert.match(fx.result.textContent,/连弩/);assert.match(fx.result.textContent,/415/);
 for(let time=100;time<2200;time+=50)fx.draw(time);
 assert.equal(fx.isBusy(),false);assert.equal(JSON.stringify(b),before);
});

test('one visible signature takes the stage, at impact only, with global and per-officer spacing',t=>{
 const {fx}=scene(t);
 const attack={...event(),label:'破阵',upgrade:'骁袭',targetName:'袁绍',damage:315,
  outcome:[{id:'shao',name:'袁绍',damage:315,changes:['混乱（2回合）：无法行动']}]};
 const assist={...event(),from:'yu',name:'荀攸',label:'振军',upgrade:'余策',damage:0,
  outcome:[{id:'shao',name:'袁绍',changes:['战意 +12']}]};
 const b=battle(assist);b.effects.push(attack);
 const advance=(tick,effects)=>{
  b.tick=tick;b.effects=effects;
  const before=JSON.stringify(b);fx.update(b,{paused:false,speed:1,mode:'full'});
  const picked=fx.actions.filter(a=>a.featured);assert.equal(JSON.stringify(b),before);
  fx.clock=Math.max(fx.clock,...fx.actions.map(a=>a.end))+1;fx.draw(0);
  return picked.map(a=>a.events[0].name);
 };
 assert.deepEqual(advance(1,b.effects),['张辽']);
 assert.deepEqual(advance(3,[assist]),[]);
 assert.deepEqual(advance(6,[attack,assist]),['荀攸']);
 assert.deepEqual(advance(11,[attack]),[]);
 assert.deepEqual(advance(17,[{...attack,missed:true},{...assist,phase:'cast'}]),[]);
 assert.deepEqual(advance(18,[{...attack,ongoing:true}]),[]);
 assert.deepEqual(advance(19,[attack]),['张辽']);
 b.id='fresh';assert.deepEqual(advance(1,[attack]),['张辽']);
});

test('real zero-intent combat only queues effective signatures, major tactics or genuine links',async t=>{
 const {createScenario}=await import('./helpers/scenarios.mjs');
 const {lockDeployment,stepBattle}=await import('../engine.mjs');
 const {isMajorCast}=await import('../battle-effects.mjs');
 const {fx}=scene(t);let small=0;
 for(const seed of [17,18,19,20,21,22,23,24]){
 const state=createScenario('officer-lab',seed,20,['person-661','person-246','person-603','person-404','yu','shao']),b=state.battle;lockDeployment(b);
 while(!b.result){
  stepBattle(b);const before=JSON.stringify(b);fx.update(b,{paused:false,speed:1});
  const queued=fx.cinematics.flatMap(c=>c.events);
  for(const e of fx.items)if(e.skill&&!e.ongoing&&!e.cinematic)small++;
  for(const cast of fx.cinematics){
   assert.ok(isMajorCast(cast.events));
   if(!cast.events.some(e=>e.combo))assert.ok(cast.featured&&cast.events[0].upgrade&&cast.results.length);
  }
  assert.equal(new Set(queued).size,queued.length,'no linked hit is queued twice');
  // Finish presentation time before the next engine step, as the app does.
  fx.clock+=fx.cinematics.reduce((n,c)=>n+c.duration,0)+800;fx.draw(fx.lastFrame+1);
  assert.equal(JSON.stringify(b),before);
 }
 }
 assert.ok(small>0);
});

test('real killing blows drive body reactions on impact without adding words or changing combat',async t=>{
 const {stepBattle}=await import('../engine.mjs'),{fx}=scene(t),b=createScenario('field',17).battle;
 lockDeployment(b);fx.update(b,{paused:false,speed:4});let found=false;
 while(!b.result&&b.tick<300){
  stepBattle(b,{aiSides:[0,1]});const before=JSON.stringify(b);fx.update(b,{paused:false,speed:4});
  const killing=fx.feedback.hits.find(h=>h.defeated);
  if(killing){
   found=true;const target=b.sides.flatMap(s=>s.units).find(u=>u.id===killing.to);assert.equal(target.hp,0);assert.equal(target.status,'defeated');
   assert.notEqual(fx.feedback.reaction(killing.to,killing.start-1)?.hit,killing);
   fx.clock=killing.start+40;const reaction=fx.feedback.reaction(killing.to,fx.clock);assert.ok(reaction.flash>0&&reaction.recoil>0);
   const pending=fx.feedback.hits.filter(h=>h.end>fx.clock);fx.update(b,{paused:true,speed:1});fx.draw(100);fx.draw(500);
   assert.deepEqual(fx.feedback.hits,pending);assert.equal(fx.clock,killing.start+40);assert.equal(JSON.stringify(b),before);break;
  }
  fx.clock=Math.max(fx.clock,...fx.actions.map(a=>a.end))+1;fx.syncPresentation();assert.equal(JSON.stringify(b),before);
 }
 assert.ok(found);
});
test('a hidden cooperation partner never gains a source glint or reveals its position',t=>{
 const {fx}=scene(t),points=[];fx.visibleActorIds=new Set(['seen']);fx.point=(x,y)=>{points.push([x,y]);return {x,y};};
 const e={from:'caster',to:'target',x:7,y:3,combo:{actors:[{id:'seen',x:2,y:3},{id:'hidden',x:11,y:5}]}};
 const before=JSON.stringify(e);fx.drawCombo(e,.2,{x:400,y:200},60);
 assert.deepEqual(points,[[2,3]]);assert.equal(JSON.stringify(e),before);
});
