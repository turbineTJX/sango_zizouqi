import {groupBattleActions,missedTacticArea,interruptedTacticArea} from './battle-presentation.mjs';
import {hidden} from './battle-status-rules.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {BattleTransitionReader} from './battle-transition-events.mjs';

const panAt=x=>Number.isFinite(x)?Math.max(-.65,Math.min(.65,(x/13-.5)*1.2)):0;
const orderStyles={
 fortify:'shield',heal:'heal',disrupt:'control','zhou-redcliffs':'fire',swift:'swift',reinforce:'reinforce',
 fireSignal:'ignite',sowDiscord:'drain',holdFirm:'guard',shareIntent:'rally',
};

// A basic attack can carry its officer's personal tactic visual (even a
// banner or a flame). Use the weapon actually wielded for the contact sound.
function weaponStyle(e){
 const family=TROOP_DESIGNS[e.troop]?.family;
 if(family==='siege')return 'impact';
 if(family==='archer'||family==='ship')return e.troop==='crossbow'?'bolt':'arrow';
 if(family==='cavalry')return 'charge';
 if(family==='halberd')return 'slash';
 return !family&&e.visual==='volley'?'arrow':'thrust';
}
function actionCue({events,kind}){
 const hits=events.filter(e=>!e.combo);
 const contact=hits.find(e=>e.critical&&(e.damage>0||e.shieldAbsorbed>0))||
   hits.find(e=>e.damage>0)||hits.find(e=>e.shieldAbsorbed>0);
 const e=contact||hits.find(e=>e.healing>0||e.repaired>0)||hits[0];
 if(!e||(!e.skill&&!contact))return null;
 const weapon=weaponStyle(e);
 let style=weapon;
 if(e.skill){
  if(e.missed)style='miss';
  else if(e.healing>0)style='heal';
  else if(e.repaired>0)style='repair';
  else if(!contact&&hits.every(hit=>hit.resolution?.success===false||['魔免','无敌'].includes(hit.text)))style='resist';
  else if(kind==='fire')style='fire';
  else if(weapon==='impact'&&contact)style='impact';
  else if(kind==='volley')style=weapon==='bolt'?'bolt':'arrow';
  else if(kind==='strike')style=weapon==='thrust'?'thrust':'slash';
  else style=kind;
 }
 const absorbed=hits.some(hit=>hit.shieldAbsorbed>0);
 const blocked=absorbed&&!hits.some(hit=>hit.damage>0);
 const critical=!!contact?.critical&&!blocked;
 const key=e.skill?(style==='heal'||style==='fire'?style:'tactic'):
   critical?'critical':style==='impact'?'impact':['bolt','arrow'].includes(style)?'arrow':'melee';
 return {key,style,from:e.from,label:e.label,pan:panAt(e.x),sourcePan:panAt(e.fromX),
   priority:e.skill?5:critical?4:absorbed?3:2,critical,blocked,absorbed,orb:e.attackOrb,
   linked:events.some(hit=>hit.combo||hit.comboLevel>=2)};
}

// Split release and impact on the presentation clock, so pausing an arrow
// mid-flight also pauses its arrival. Nothing is scheduled on wall time.
export function battleSoundBeats(cue,action,changes){
 const {start,duration,order}=action,impact=start+duration*.52;
 if(order){
  const beats=[{start:start+duration*.12,cue}];
  const style=orderStyles[order.key]||({control:'control',offense:'charge',support:'support'})[order.group];
  const targets=order.events.length?order.targets.filter(u=>order.events.some(e=>e.to===u.id)):order.targets;
  if(style&&targets.length){
   const pan=panAt(targets.reduce((n,u)=>n+u.x,0)/targets.length);
   const key=style==='reinforce'?'reinforcement':style==='fire'||style==='heal'?style:'tactic';
   beats.push({start:impact,cue:{key,style,pan,phase:'impact',priority:6,orderKey:order.key}});
  }
  return beats;
 }
 const beats=[],major=action.major,priority=major?6:cue.priority;
 // The same visible status receipts drive the armor flash and the sound.
 // Expiration, refreshes and effects elsewhere on the board stay silent.
 const applied=changes.filter(c=>c.start===impact&&!c.refresh&&!c.expired&&
   action.events.some(e=>e.to===c.id&&!e.concealedTarget&&!e.combo));
 const broken=cue.absorbed&&applied.some(c=>c.broken);
 const status=applied.find(c=>c.after)?.key;
 const style=broken?'break':cue.blocked?'block':cue.style;
 if(major||cue.linked||['arrow','bolt','charge','impact','miss','slash','thrust','fire'].includes(cue.style)){
  beats.push({start:start+duration*.24,cue:{...cue,phase:'release',pan:cue.sourcePan,major,priority:major?4:1}});
 }
 if(cue.style!=='miss')beats.push({start:impact,cue:{...cue,style,major,status,priority,phase:'impact'}});
 return beats;
}

// One reader survives DOM rebuilds. Restored battles and revisited battles begin
// at their current position; audio never replays saved effects or commands.
export class BattleAudioReader{
 constructor(){this.snapshots=new WeakMap();this.current=null;this.transitions=new BattleTransitionReader();}
 read(b,{audible=true}={}){
  if(!b){this.current=null;this.transitions.reset();return [];}
  const transitions=this.transitions.read(b,{silent:!audible});
  const units=b.sides.flatMap(s=>s.units),byId=new Map(units.map(u=>[u.id,u])),old=this.current===b?this.snapshots.get(b):null,effects=b.effects||[];
  this.current=b;
  const visible=u=>!u||u.side!==1||!hidden(b,u);
  const current={tick:b.tick,count:effects.length,serials:[b.commandSerial||0,b.enemyCommand?.commandSerial||0],locked:!!b.deploymentLocked,result:!!b.result};
  this.snapshots.set(b,current);
  if(!old||!audible||b.tick<old.tick)return [];
  const cues=[],push=(key,pan,priority)=>cues.push({key,pan,priority});
  if(!old.locked&&current.locked)push('start',0,8);
  for(const side of [0,1])if(current.serials[side]>old.serials[side])cues.push({key:'order',pan:side?.35:-.35,priority:7,side,serial:current.serials[side]});
  const offset=old.tick===b.tick?old.count:0,added=[];
  for(let i=offset;i<effects.length;i++){
   const e=effects[i],source=byId.get(e.from),target=byId.get(e.to);
   if(e.ongoing||e.damageKind==='dot'||e.enchantment||e.militaryOrder||e.phase==='cast'||
      interruptedTacticArea(e)||e.missed&&!missedTacticArea(e)||!visible(source)||!missedTacticArea(e)&&!visible(target))continue;
   const weapon=!e.skill&&e.to===b.siege?.gate?.id&&source?.equipment?.siege;
   added.push({...e,effectIndex:i,troop:weapon||e.troop||source?.type,targetSide:target?.side});
  }
  for(const group of groupBattleActions(added)){
   const cue=actionCue(group);
   if(cue)cues.push({...cue,effectIndex:group.events[0].effectIndex});
  }
  // One sound per transition kind per batch; several arrivals form one signal.
  for(const kind of ['rout','retreat','exit','entry']){
   const e=transitions.find(e=>e.kind===kind);if(!e)continue;
   cues.push({key:kind==='entry'?'reinforcement':kind==='exit'?'withdraw':kind,pan:panAt(e.x),priority:8,transition:kind,unitId:e.id});
  }
  if(b.result&&!old.result)push(b.result.winner===0?'victory':b.result.winner===1?'defeat':'draw',0,10);
  // The same tick can span several seconds of cut-ins. Limit simultaneous
  // playback in the mixer, not distinct actions that have yet to start.
  return cues.sort((a,b)=>b.priority-a.priority);
 }
}

export function interactionCue(element){
 if(!element||element.disabled||element.getAttribute?.('aria-disabled')==='true')return null;
 const action=element.dataset?.action||'';
 if(action.startsWith('audio-'))return null;
 if(/^(close|cancel|back|lobby)$|-(cancel|back)$/.test(action))return 'back';
 if(element.matches?.('[data-city],[data-unit],[data-campaign-army],[data-command-city],[data-inspect]')||/select|choose|inspect|detail|unit-stats/.test(action))return 'select';
 return 'tap';
}
