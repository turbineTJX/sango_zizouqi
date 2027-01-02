import {workTraitIds} from './work-traits.mjs';
import {DAY} from './skill-time.mjs';
import {rank,fieldSide,fieldUnits,pointsOf,receipt,inOrder,alive,canFight,turned,contributes,ready} from './field-rules.mjs';
import {ARCHER_COVER,FIELD_BONDS,TACTIC_BONDS} from './data/design/field-bonds.mjs';
import {charm} from './field-events.mjs';
import {appendBattleLog} from './battle-log.mjs';
import {unitTactics} from './unit-tactics.mjs';
import {tacticUsesLeft,clearSlotCooldown} from './tactic-tempo.mjs';
import {hexDistance,hexNeighbors,insideHexGrid,toAxial,fromAxial} from './hex-grid.mjs';
import {MOVES} from './data/design/battle-branches.mjs';
import {officerUpgradeId} from './officer-catalog.mjs';
import {combatFamily,isWeaponTactic} from './troop-equipment.mjs';
import {disarm} from './field-actions.mjs';
import {isTargetable} from './engagement.mjs';
import {statusOn} from './battle-status-rules.mjs';

export const ordinary=s=>!!MOVES[s.id]&&!isWeaponTactic(s.id);
export const offensive=s=>s.mode!=='support'&&!['phalanx','rally'].includes(s.id);
export const canDivide=(u,s)=>s.id==='silencePlan'&&!u.isDecoy&&workTraitIds(u).includes('division');
// Check at impact: an ally may have routed while this move was travelling.
export function tacticBond(b,u,s){
 if(s.reprise||s.reflected||!contributes(b,u))return;
 const full=id=>rank(b,u.side,id)===FIELD_BONDS[id].actions.length+1;
 if(canDivide(u,s))return full('bondCharm')?'bondCharm':undefined;
 if(!s.upgrade||officerUpgradeId(u.id)!==s.id)return;
 return TACTIC_BONDS[s.id]?.bonds.find(full);
}
// Reuse the ordinary stock ledger. A full party can recover an exhausted
// personal upgrade once. A different form or a borrowed upgrade cannot qualify.
export function rallyStatus(b,u){
 const id=officerUpgradeId(u.id);
 if(!TACTIC_BONDS[id]||!u.tacticCasts[id]||u.tacticRestored[id])return;
 const skill=unitTactics(u).find(s=>s.id===id);
 if(!skill||tacticUsesLeft(u,skill)||!tacticBond(b,u,skill))return;
 if(id==='wildfire'){
  const burning=fieldUnits(b,1-u.side).filter(t=>isTargetable(b,t)&&statusOn(b,t,'burn')).length;
  if(burning<2)return {missing:skill.name+'还需点燃 '+(2-burning)+' 队可见敌军，再施军略'};
 }
 return {skill};
}
export function rallyCandidate(b,u){
 return rallyStatus(b,u)?.skill;
}
export function rallyUpgrades(b,side){
 const restored=[];
 for(const u of fieldUnits(b,side)){
  const skill=rallyCandidate(b,u);
  if(!skill)continue;
  const id=skill.id;
  u.tacticRestored[id]=1;
  clearSlotCooldown(u,skill);
  u.intent=Math.max(u.intent,skill.threshold);
  restored.push(u.name+'·'+skill.name);
 }
 if(restored.length)appendBattleLog(b,'军略重整　'+restored.join('、'),'event',side);
}
// Handle extra effects once for the whole cast. The two attacks with
// conditional damage already used the same snapshot in resolveBranch.
export function finishTacticBond(b,u,s,hit,api){
 if(!hit.length||!alive(u)||b.result||s.reprise||s.reflected||turned(b,u))return;
 if(canDivide(u,s)){
  const army=b.sides[1-u.side].units.filter(t=>alive(t)&&turned(b,t));
  if(!army.length){
   const next=charm(b,u.side,hit);
   if(next)api.signal(u,'离间 · 策反'+next[0].name,{ongoing:true});
  }else if(api.link==='bondCharm'){
   if(army.some(t=>t.field.turnedUntil<b.tick+DAY)){
    for(const t of army)t.field.turnedUntil=b.tick+DAY;
    api.signal(u,'离间 · '+army.map(t=>t.name).join('、')+'倒戈续至 1 天',{ongoing:true});
   }
   const guards=hit.filter(t=>alive(t)&&!turned(b,t));
   if(guards.length>=2)for(const t of guards)api.drain(t,18);
  }
  return;
 }
 if(!api.link||TACTIC_BONDS[s.id]?.rallyOnly)return;
 let detail='',covered=false;
 if(s.id==='spearThrust'){
  const nearby=fieldUnits(b,u.side).filter(t=>t!==u&&hexDistance(u,t)<=ARCHER_COVER.range);
  const guards=nearby.sort((a,c)=>a.hp/a.initial-c.hp/c.initial||inOrder(a,c)).slice(0,2);
  if(!guards.length)return;
  for(const t of guards)api.shield(t,.12);
  detail='护住'+guards.map(t=>t.name).join('、');
  if(api.link==='bondSiege'&&contributes(b,u)){
   const cover=nearby.filter(t=>combatFamily(t)==='archer'&&ready(b,t)&&
    !(t.field?.disarmUntil>b.tick)&&!(t.statuses.disarm?.until>b.tick)).slice(0,ARCHER_COVER.limit);
   // One layer per cast. A second archer increases its size, not its lifetime.
   if(cover.length&&api.shield(u,cover.length*ARCHER_COVER.fraction)>0){
    covered=true;
    detail+='，'+cover.map(t=>t.name).join('、')+'掩护'+u.name;
   }
  }
 }else if(s.id==='rush'){
  api.advance(u);detail='突进';
 }else if(s.id==='silencePlan'){
  const targets=hit.filter(t=>alive(t)&&api.status(t,'armorBreak',5,{potency:1}));
  if(!targets.length)return;
  detail='破甲 '+targets.map(t=>t.name).join('、');
 }else detail='全力一击';
 const label=FIELD_BONDS[api.link].name+' · '+s.name+'　'+detail;
 api.signal(u,label,covered?{tacticCooperation:true}:{ongoing:true});
}
export function expandCells(cells){
 const result=new Map();
 for(const p of cells)for(const [x,y] of [[p.x,p.y],...hexNeighbors(p)])if(insideHexGrid(x,y))result.set(x+','+y,{x,y});
 return [...result.values()];
}
export function castStart(b,u,s,target){
 if(!ordinary(s)||!u.field)return {};
 const first=!u.field.used.includes(s.id);
 if(first)u.field.used.push(s.id);
 const hostile=offensive(s),side=1-u.side;
 if(hostile){
  const initial=!u.field.hostile;
  u.field.hostile=true;
  const n=rank(b,side,'bondStrategist'),state=fieldSide(b,side);
  if(n>=4&&!state.intercepts){
   state.intercepts=(state.intercepts||0)+1;
   const source=fieldUnits(b,side).find(t=>pointsOf(t).bondStrategist);
   receipt(b,side,'bondStrategist',source,[u],(n===5?'反施':'截下')+s.name);
   return {cancel:n===4,reflect:n===5};
  }
  // Intercept after 谋主 and before 论客. The original cast is spent, including its chance to reprise.
  if(s.category==='intellect'&&!state.receipts.bondIntegrity&&rank(b,side,'bondIntegrity')===4){
   const source=fieldUnits(b,side).find(t=>pointsOf(t).bondIntegrity);
   receipt(b,side,'bondIntegrity',source,[u],'截断 '+u.name+'的'+s.name);
   return {cancel:true};
  }
  if(initial&&(state.receipts.bondDebate?.count||0)<2&&rank(b,side,'bondDebate')===4){
   const speaker=fieldUnits(b,side).sort(inOrder).find(t=>pointsOf(t).bondDebate&&!t.field.debated);
   if(speaker){
    speaker.field.debated=u.id;u.intent=0;
    receipt(b,side,'bondDebate',speaker,[u],'驳回 '+u.name+'的'+s.name);
    return {cancel:true,refund:true};
   }
  }
 }
 return {repeat:first&&rank(b,u.side,'bondMusic')===4,expand:hostile&&rank(b,u.side,'bondScheme')===4,
  ambush:!!(hostile&&u.field.ambush&&rank(b,u.side,'bondAmbush')===4)};
}
export function reflectedTargets(b,u,s,target,range,cells){
 const anchor=toAxial(target),center=toAxial(u);
 const reversed=(cells||[target]).map(p=>{
  const v=toAxial(p);
  return fromAxial({q:center.q+anchor.q-v.q,r:center.r+anchor.r-v.r});
 }).filter(p=>insideHexGrid(p.x,p.y));
 const targets=[u,...fieldUnits(b,u.side).filter(t=>t!==u&&reversed.some(p=>p.x===t.x&&p.y===t.y))];
 return {targets,aim:{point:{x:u.x,y:u.y},cells:reversed},path:[],reflected:true};
}
export function singleTargets(b,u,t,expand){
 if(!expand)return [t];
 return [t,...b.sides[1-u.side].units.filter(v=>v!==t&&alive(v)&&canFight(b,u,v)&&hexDistance(t,v)===1&&!(v.statuses?.stasis?.until>b.tick))];
}
export function afterTactic(b,u,s,targets,effective,flags,api){
 if(!ordinary(s)||!alive(u)||!effective||s.reprise||s.reflected||turned(b,u))return;
 const hit=targets.filter(v=>alive(v)&&canFight(b,u,v));
 if(flags.expand&&targets.length>1)receipt(b,u.side,'bondScheme',u,targets,'覆盖 '+targets.length+' 队');
 if(flags.ambush)for(const t of hit)api.control(u,t,3,'confuse','奇兵');
 const level=rank(b,u.side,'bondSpear'),slot=MOVES[s.id].slot%3;
 if(combatFamily(u)==='spear'&&level>=4&&level+slot>=6){
  const victims=offensive(s)?hit:fieldUnits(b,1-u.side).filter(t=>canFight(b,u,t)&&hexDistance(u,t)===1);
  for(const t of victims)disarm(b,u,t);
 }
}
