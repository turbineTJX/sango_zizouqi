import {BATTLE_FORMATIONS} from './data/design/battle-formations.mjs';
import {sideCell,hexDistance} from './hex-grid.mjs';
import {combatFamily} from './troop-equipment.mjs';
export {BATTLE_FORMATIONS};

export const formationId=(side,armyId)=>side?.formations?.[armyId]??'line';
export function formationCell(id,point,side=0){
 const plan=BATTLE_FORMATIONS[id],{x,y}=sideCell(point,side);
 return plan?.cells[plan.rows[y]?.[x]]??null;
}
export function unitFormationCell(b,u,placement){
 const side=b?.sides?.[u.side];
 if(!side||u.isDecoy||!u.armyId)return null;
 const origin=u.deploymentBehavior?.origin??placement??(!b.deploymentLocked&&u.status==='active'?u:null);
 return origin?formationCell(formationId(side,u.armyId),origin,u.side):null;
}
// The same formation tile is used when placing a unit and after its first entry.
export const gatePriorityCell=cell=>cell?.role==='中军'||cell?.role==='殿后';
export function prefersGate(b,u,placement){
 return b.siege?.attackerSide===u.side&&gatePriorityCell(unitFormationCell(b,u,placement));
}
export function cellEffects(cell){
 const parts=[];
 for(const [key,label] of [['attack','攻击'],['defense','防御'],['intent','初始战意']]){
  const n=cell[key];if(n)parts.push(label+(n>0?'+':'')+n+(key==='intent'?'':'%'));
 }
 return parts.length?parts:['无加成'];
}
const arrived=(u,tick)=>u.arrivalConfirmed!==false&&(u.arrivalTick??0)<=tick;
export function formationCommander(b,armyId,side=0){
 const army=b.sides[side],leader=army.commanders.find(c=>c.armyId===armyId&&c.role==='leader');
 return leader&&army.units.find(u=>u.armyId===armyId&&u.id===leader.id&&arrived(u,b.tick)&&u.hp>0&&
  !u.withdrawing&&!u.retreatDispatched&&!u.isDecoy&&!u.cityGuard&&['active','reserve'].includes(u.status));
}
// An arriving army can choose only on its own first council. A later batch
// from the same army cannot change the map under its veterans' feet.
export function canChooseFormation(b,armyId,side=0){
 if(!b||b.result||![0,1].includes(side)||typeof armyId!=='string'||!formationCommander(b,armyId,side))return false;
 if(!b.deploymentLocked)return b.tick===0;
 if(b.reinforcementCouncil!=='open')return false;
 const members=b.sides[side].units.filter(u=>u.armyId===armyId&&arrived(u,b.tick));
 return members.every(u=>u.arrivalTick===b.tick&&!u.deploymentBehavior);
}
export function chooseBattleFormation(b,armyId,id,side=0){
 if(typeof id!=='string'||!Object.hasOwn(BATTLE_FORMATIONS,id))return '请选择有效阵法';
 if(!canChooseFormation(b,armyId,side))return '只能由已抵达的军团长在本军首次军议选阵';
 const choices=b.sides[side].formations;
 if(id==='line')delete choices[armyId];else choices[armyId]=id;
 return null;
}
export function validFormations(choices,units,tick=Infinity){
 return !!choices&&typeof choices==='object'&&!Array.isArray(choices)&&Object.entries(choices).every(([armyId,id])=>
  typeof id==='string'&&Object.hasOwn(BATTLE_FORMATIONS,id)&&units.some(u=>u.armyId===armyId&&arrived(u,tick)&&!u.isDecoy&&!u.cityGuard));
}
export function planFormationsAI(b,side){
 const army=b.sides[side];
 for(const armyId of new Set(army.units.filter(u=>arrived(u,b.tick)).map(u=>u.armyId))){
  if(!canChooseFormation(b,armyId,side))continue;
  const units=army.units.filter(u=>u.armyId===armyId&&arrived(u,b.tick)&&u.hp>0);
  const mobile=units.filter(u=>['archer','cavalry','ship'].includes(combatFamily(u)));
  const plan=b.siege?.gate.side===side?'circle':b.siege&&units.some(u=>u.equipment?.siege)?'wedge':
   mobile.length*2>=units.length?'wings':units.filter(u=>combatFamily(u)==='halberd').length*2>=units.length?'circle':'wedge';
  const error=chooseBattleFormation(b,armyId,plan,side);if(error)throw Error(error);
 }
}

// A small preference within comparable routes. The caller has already resolved
// compulsory targets, contact, siege duty, pursuit and continuity.
export function formationTargetPreference(b,u,targets){
 const cell=unitFormationCell(b,u);
 if(!u.deploymentBehavior||!cell||formationId(b.sides[u.side],u.armyId)==='line'||targets.length<2)return null;
 const origin=u.deploymentBehavior.origin;
 const peers=b.sides[u.side].units.filter(a=>a!==u&&a.hp>0&&a.status==='active'&&!a.isDecoy);
 if(cell.role==='前锋')return target=>target.y===origin.y?4:0;
 const rear=peers.filter(a=>combatFamily(a)==='archer');
 const watch=cell.role==='中军'?peers.filter(a=>a.deploymentBehavior&&unitFormationCell(b,a)?.role==='前锋'&&
  Math.abs(a.deploymentBehavior.origin.y-origin.y)<=1&&targets.filter(t=>hexDistance(a,t)===1).length>=2):
  rear.length?rear:peers.sort((a,c)=>sideCell(a,u.side).x-sideCell(c,u.side).x).slice(0,1);
 if(!watch.length)return null;
 return target=>watch.some(a=>hexDistance(a,target)===1)?8:watch.some(a=>hexDistance(a,target)===2)?3:0;
}
