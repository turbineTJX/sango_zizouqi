import {expandCells} from './field-tactics.mjs';
import {canFight} from './field-rules.mjs';
import {hexDistance,insideHexGrid} from './hex-grid.mjs';
import {tacticShapeCells} from './tactic-positioning.mjs';
import {isTargetable,holdsLine,pinningSpear} from './engagement.mjs';
import {decoyTargets,statusOn,statusValue,STATUS_DEFINITIONS} from './battle-status-rules.mjs';
import {bondBlocksEffect} from './bond-state.mjs';
import {traitImmune} from './trait-mechanics.mjs';
import {battleBuildings} from './building-rules.mjs';

// The inspection panel asks the same questions with visible targets only.
export const breakoutOpening=(b,t)=>['seal','stun','confuse','armorBreak'].some(k=>statusOn(b,t,k));
export const rushBonus=steps=>5+10*steps;
export const lockPower=lead=>80+30*Math.min(5,Math.max(0,Math.floor((lead??0)/10)));
export function lockLead(b,u,t){
 const pinned=b.sides[u.side].units.some(a=>a!==u&&hexDistance(a,t)===1&&holdsLine(b,a)&&canFight(b,a,t));
 return pinned?u.intent-t.intent:null;
}
// A full bond supplies the ordinary follow-up. The stronger strike
// requires a real opening and a charge or a second attacker.
export function pursuitOpening(b,u,t){
 return !t.isDecoy&&['stun','confuse','armorBreak'].some(k=>statusOn(b,t,k))&&
  (statusOn(b,u,'rapidAdvance')||lockLead(b,u,t)!==null)&&!pinningSpear(b,u,{braced:true});
}
export const fireSpreads=(b,u,aim,main)=>main?.id===aim.targetId&&!main.isDecoy&&
 statusOn(b,main,'burn')&&!statusOn(b,main,'invincible')&&!statusOn(b,main,'magicImmune')&&!bondBlocksEffect(b,main,u);

export function createTacticAim(b,u,s,target,range){
 const point={x:target.x,y:target.y},origin={x:u.x,y:u.y};
 return {skillId:s.id,targetId:target.id,origin,point,range,cells:tacticShapeCells(b,origin,s,target,range),startedAt:b.tick,resolveAt:b.tick+s.geometry.delay};
}
export function tacticAimTargets(b,u,aim,s,{impact=false}={}){
 const keys=new Set(aim.cells.map(p=>`${p.x},${p.y}`));
 let targets=b.sides[1-u.side].units.concat(decoyTargets(b,1-u.side)).filter(t=>t.status==='active'&&t.hp>0&&(impact?canFight(b,u,t):isTargetable(b,t,u))&&!statusOn(b,t,'stasis')&&keys.has(`${t.x},${t.y}`));
 // A shot aimed at a gate can splash nearby troops, never another structure.
 if(s.id==='bombard'){
  const target=battleBuildings(b).find(t=>t.id===aim.targetId&&t.side!==u.side&&t.hp>0&&t.x===aim.point.x&&t.y===aim.point.y);
  if(target&&keys.has(`${target.x},${target.y}`))targets.push(target);
 }
 if(s.effect==='status'&&s.statusKey==='link'){
  targets=targets.filter(t=>!t.isDecoy&&!statusOn(b,t,'magicImmune')&&!traitImmune(t,'link')&&!bondBlocksEffect(b,t,u)
   &&(!statusOn(b,t,'link')||statusValue(t,'link','fraction')<STATUS_DEFINITIONS.link.fraction));
  if(targets.length<2)return [];
 }
 targets.sort((a,c)=>Number(c.id===aim.targetId)-Number(a.id===aim.targetId)||hexDistance(aim.point,a)-hexDistance(aim.point,c)||a.id.localeCompare(c.id));
 // Only the original, still burning target can carry fire through the
 // locked cells. An empty aim point or a decoy cannot start a chain.
 const spread=s.id==='wildfire'&&s.upgrade&&fireSpreads(b,u,aim,targets[0]);
 return u.field?.pending?.expand||spread?targets:targets.slice(0,s.geometry.maxTargets);
}
export function validTacticAim(b,u,aim,book){
 if(aim===undefined||aim===null)return true;
 if(!aim||Object.keys(aim).sort().join(',')!=='cells,origin,point,range,resolveAt,skillId,startedAt,targetId')return false;
 const s=book[aim.skillId];
 if(!s?.geometry||!Number.isInteger(aim.startedAt)||aim.startedAt<0||aim.startedAt>b.tick||aim.resolveAt!==aim.startedAt+s.geometry.delay||aim.resolveAt<=b.tick||!Number.isInteger(aim.range)||aim.range<1||aim.range>8)return false;
 if(![aim.origin,aim.point].every(p=>p&&Object.keys(p).sort().join(',')==='x,y'&&insideHexGrid(p.x,p.y))||u.status!=='active'||u.hp<=0||u.withdrawing||u.x!==aim.origin.x||u.y!==aim.origin.y)return false;
 const structure=s.id==='bombard'&&battleBuildings(b).some(t=>t.id===aim.targetId&&t.side!==u.side&&t.x===aim.point.x&&t.y===aim.point.y);
 if((!structure&&!b.sides[1-u.side].units.some(t=>t.id===aim.targetId))||(u.tacticCasts[aim.skillId]||0)<1)return false;
 if(!Array.isArray(aim.cells)||!aim.cells.length||!aim.cells.some(p=>p.x===aim.point.x&&p.y===aim.point.y))return false;
 // A building may have been destroyed since the aim was locked. The stored
 // geometry may be a blocked prefix/subset, never a new or extended area.
 const canonical=tacticShapeCells({...b,buildings:[],siege:undefined},aim.origin,s,aim.point,aim.range);
 const expected=s.geometry.kind==='line'?canonical.slice(0,aim.cells.length):canonical.filter(p=>aim.cells.some(c=>c.x===p.x&&c.y===p.y));
 if(u.field?.pending?.expand){
  const extended=expandCells(tacticShapeCells(b,aim.origin,s,aim.point,aim.range));
  return JSON.stringify(aim.cells)===JSON.stringify(extended);
 }
 return JSON.stringify(aim.cells)===JSON.stringify(expected);
}
