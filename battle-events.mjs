import {BATTLE_EVENT_DESIGNS} from './data/design/battle-events.mjs';
import {setStatus} from './tactics.mjs';
import {appendBattleLog} from './battle-log.mjs';
import {battleDays} from './player-time.mjs';
import {hungerPenalty} from './army-supply.mjs';
export const BATTLE_EVENTS=BATTLE_EVENT_DESIGNS;
export function assertBattleEventDesigns(definitions=BATTLE_EVENTS){
 const states={'supply-cut':['hunger'],ambush:['confuse','disrupted']};
 if(Object.keys(definitions).length!==2||Object.entries(states).some(([kind,keys])=>{
  const d=definitions[kind];return !d||typeof d.name!=='string'||!d.name||typeof d.description!=='string'||!d.description||!Number.isInteger(d.duration)||d.duration<1||d.duration>2000||JSON.stringify(d.statuses)!==JSON.stringify(keys)||kind==='supply-cut'&&(!Number.isFinite(d.hunger)||d.hunger<=0||d.hunger>5);
 }))throw Error('定时事件设计数据无效');
}
assertBattleEventDesigns();
export function validateBattleEvents(events=[],limit=480){
 if(!Array.isArray(events)||events.length>32)throw Error('定时事件最多32项');
 return events.map(e=>{
  if(!e||!Object.hasOwn(BATTLE_EVENTS,e.kind)||![0,1].includes(e.side)||!Number.isInteger(e.tick)||e.tick<1||e.tick>=limit||!Number.isInteger(e.duration)||e.duration<1||e.duration>2000)throw Error('定时事件类型、阵营、日期或持续时间无效');
  return {kind:e.kind,side:e.side,tick:e.tick,duration:e.duration};
 });
}
export function applyBattleEvents(b){
 for(const [index,e] of (b.battleEvents||[]).entries()){
  if(b.tick<e.tick)continue;
  const d=BATTLE_EVENTS[e.kind],first=e.triggeredAt===null,until=e.tick+e.duration+1;
  if(first){e.triggeredAt=b.tick;appendBattleLog(b,`${e.side?'敌军':'我军'} · ${d.name}事件触发，${d.description}`,'event',e.side,'event',`${e.side?'敌军':'我军'}遭遇${d.name}。`);}
  if(!first&&e.kind!=='supply-cut'||b.tick>=until)continue;
  for(const u of b.sides[e.side].units){
   if(u.hp<=0||u.withdrawing||u.arrivalConfirmed===false||!['active','reserve'].includes(u.status)||(u.arrivalTick??0)>b.tick||e.kind==='ambush'&&u.status!=='active')continue;
   for(const key of d.statuses){
    if(u.statuses[key]?.until>until||u.statuses[key]?.sourceEvent===index)continue;
    setStatus(b,u,key,until-b.tick-1,{sourceEvent:index,sourceName:'战役事件',sourceSkillName:d.name,...(key==='hunger'?{fraction:hungerPenalty(d)}:{})});
   }
  }
 }
}
export function validBattleEventStatus(b,u,key,s){
 const e=s&&b.battleEvents?.[s.sourceEvent],d=e&&BATTLE_EVENTS[e.kind];
 return Number.isInteger(s.sourceEvent)&&e&&d.statuses.includes(key)&&u.side===e.side&&e.triggeredAt===e.tick&&b.tick>=e.tick&&s.until===e.tick+e.duration+1&&s.sourceName==='战役事件'&&s.sourceSkillName===d.name&&(key!=='hunger'||s.fraction===hungerPenalty(d));
}
export const battleEventSummary=e=>`开战后${battleDays(e.tick)}天，${e.side?'敌军':'我军'}遭遇「${BATTLE_EVENTS[e.kind]?.name||'事件'}」，持续${battleDays(e.duration)}天`;
