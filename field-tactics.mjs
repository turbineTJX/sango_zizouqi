import {rank,fieldSide,fieldUnits,pointsOf,receipt,inOrder,alive,canFight,turned} from './field-rules.mjs';
import {hexDistance,hexNeighbors,insideHexGrid,toAxial,fromAxial} from './hex-grid.mjs';
import {MOVES} from './data/design/battle-branches.mjs';
import {combatFamily,isWeaponTactic} from './troop-equipment.mjs';
import {disarm} from './field-actions.mjs';

export const ordinary=s=>!!MOVES[s.id]&&!isWeaponTactic(s.id);
export const offensive=s=>s.mode!=='support'&&!['phalanx','rally'].includes(s.id);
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
  if(n>=4&&(state.intercepts||0)<n-3){
   state.intercepts=(state.intercepts||0)+1;
   const source=fieldUnits(b,side).find(t=>pointsOf(t).bondStrategist);
   receipt(b,side,'bondStrategist',source,[u],(n===5?'反施':'截下')+s.name);
   return {cancel:n===4,reflect:n===5};
  }
  if(initial&&rank(b,side,'bondDebate')===4){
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
