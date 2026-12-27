import {grantReserveEntries,syncPeach} from './bond-reserves-peach.mjs';
import {grantBondEquipment,validBondEquipment} from './bond-equipment.mjs';
import {routDamageBonus,routSpeedBonus} from './bond-battlefield.mjs';
import {BOND_DESIGNS,fieldBondDescription} from './data/design/bonds.mjs';
import {bondCores} from './officer-catalog.mjs';
import {troopFamily} from './troop-training.mjs';
import {grantTreasureEntries} from './treasure-battle.mjs';
import {setStatus} from './battle-status-effects.mjs';
import {STATUS_DEFINITIONS} from './data/design/battle-statuses.mjs';
import {grantBondDebuffs} from './bond-debuffs.mjs';
import {hexDistance} from './hex-grid.mjs';
import {libraryBonds,activeBonds,bondBlocksEffect,nativeBondLevels,bondLevels,bondOnField,bondOperational,bondSource,bondSwiftEffect,bondValorRule,sideBonds} from './bond-state.mjs';
export * from './bond-state.mjs';

export function bondAttributes(b,u){
 const mods={},active=libraryBonds(b,u);
 for(const d of active){
 if(d.special==='field'||d.family||['intentIncome','hitIntentDeny','swiftBurst','songAttack','crusherAttack','disciplineAttack','powerDownAttack','doubtPulse','lureAttack','fireAttack','chainAttack','valorIntent','spreadGuard','finishStrike','counterHorse','siegeStrike','nearAllySpeed','isolatedStrike','escort','physicalGuard','distantStrike','lastStand','entryPower','beautyHit','swornLink','reserveEntry','routMomentum'].includes(d.special))continue;
  (mods[d.stat] ||= []).push({label:`${d.name} ${d.points}点`,factor:1+d.values[d.tier-1]});
  if(d.tier===d.thresholds.length&&d.extraValue)(mods[d.extra] ||= []).push({label:`${d.name}满档`,factor:1+d.extraValue});
 }

 for(const d of active)if(d.special==='swornLink')(mods.discipline ||= []).push({label:'桃园结义',factor:1+d.values[d.tier-1]});
 for(const d of active)if(d.special==='nearAllySpeed'&&adjacentBondAlly(b,u))(mods.attackSpeed ||= []).push({label:'聚势邻接',factor:1+d.values[d.tier-1]});
 for(const d of active)if(d.special==='lastStand'&&u.hp<=u.maxHp*d.hpThreshold)for(const stat of ['attack','martialPower','strategyPower'])(mods[stat] ||= []).push({label:'背水反击',factor:1+d.values[d.tier-1]});
 const speed=b?routSpeedBonus(b,u):0;if(speed)(mods.attackSpeed ||= []).push({label:'破军乘胜',factor:1+speed});
 return mods;
}
export function bondList(u,b){
 const current=bondLevels(u),native=nativeBondLevels(u),side=sideBonds(b,u.side),active=new Set(activeBonds(b,u).filter(x=>x.special!=='entryPower'||(u.bondEntry?.powerUntil||0)>(b?.tick||0)).map(x=>x.id));
 if(u.hp>u.maxHp*BOND_DESIGNS.bondLastStand.hpThreshold)active.delete('bondLastStand');
 if(!adjacentBondAlly(b,u))active.delete('bondMuster');
 if(!bondSwiftEffect(b,u))active.delete('bondSwift');
 if(adjacentBondAlly(b,u))active.delete('bondSpread');
 return Object.entries(current).map(([id,level])=>{
  const nativePoints=native[id]||0,treasurePoints=level-nativePoints;
  const description=bondCores[id]?fieldBondDescription(id,bondCores[id]):BOND_DESIGNS[id].description;
  return {id,...BOND_DESIGNS[id],domain:'battle',level,unlocked:!!level,cap:level,nativePoints,treasurePoints,state:active.has(id)?'在场生效':'未生效',
   description:'个人贡献 '+level+' 点'+(treasurePoints?'（含宝物 +'+treasurePoints+'）':'')+'；'+(b?'场上合计 '+(side[id]?.points||0)+' 点；':'')+description};
 });
}
export const adjacentBondAlly=(b,u)=>(b?.sides?.[u.side]?.units||[]).some(v=>v!==u&&bondOnField(v)&&hexDistance(v,u)===1);
export function bondDamage(b,u,target,kind){
 if(target.isDecoy)return 1;
 if(kind==='dot')return bondValorDamage(b,u,target);
 if(target.type==='gate')return libraryBonds(b,u).filter(d=>d.special==='siegeStrike').reduce((factor,d)=>factor*(1+d.values[d.tier-1]),1);
 let factor=(1+routDamageBonus(b,u))*bondValorDamage(b,u,target);
 for(const d of libraryBonds(b,u)){
  if(d.special==='lowIntent'&&kind==='intellect'&&target.intent<d.intentThreshold&&Object.keys(STATUS_DEFINITIONS).some(key=>['control','debuff','damage'].includes(STATUS_DEFINITIONS[key].tone)&&bondStatus(b,target,key)))factor*=1+d.openingBonus[d.tier-1];
  if(d.special==='finishStrike'&&target.hp<=target.maxHp*d.hpThreshold)factor*=1+d.values[d.tier-1];
  if(d.special==='counterHorse'&&troopFamily(target.type)==='cavalry')factor*=1+d.values[d.tier-1];
  if(d.special==='isolatedStrike'&&!adjacentBondAlly(b,target))factor*=1+d.values[d.tier-1];
  if(d.special==='distantStrike'&&hexDistance(u,target)>=d.minDistance){factor*=1+d.values[d.tier-1];if(bondControlled(b,target))factor*=1+d.controlBonus[d.tier-1];}
 }
 return factor;
}
export function bondProtection(b,u,kind){
 if(kind==='dot')return 1;
 let factor=1;
 for(const d of libraryBonds(b,u)){
  if(d.special==='spreadGuard'&&kind==='intellect'&&!adjacentBondAlly(b,u))factor*=1-d.values[d.tier-1];
  if(d.special==='physicalGuard'&&['basic','force'].includes(kind))factor*=1-d.values[d.tier-1];
  if(d.special==='lastStand'&&u.hp<=u.maxHp*d.hpThreshold)factor*=1-d.protection[d.tier-1];
  if(d.special==='swornLink')factor*=1-d.protection[d.tier-1];
 }
 return factor;
}
export const bondCommandMultiplier=()=>1;
export function grantBondEntries(b,side=null,entryOrder=[]){
 syncPeach(b);
 if(!b.deploymentLocked)return;
 for(const army of b.sides){
  const pending=army.units.filter(u=>bondOnField(u)&&!u.bondEntry&&(side===null||u.side===side));
  pending.sort((a,c)=>entryOrder.indexOf(a.id)-entryOrder.indexOf(c.id));
  grantReserveEntries(b,pending,b.sides.indexOf(army));
  if(!pending.length)continue;
  const sums=sideBonds(b,pending[0].side),tier=id=>sums[id]?.tier||0;
  for(const u of pending){
   grantBondEquipment(b,u,sums);
   u.bondEntry={tick:b.tick};
  }
  grantTreasureEntries(b,pending,(u,key,steps,extra)=>setStatus(b,u,key,steps,extra));
 }
 grantBondDebuffs(b);
}
export function validBondEntry(b,u){
 const e=u.bondEntry;
 if(u.bondFormation!==undefined||u.bondOpeningFormations!==undefined||b.sides[u.side].bondFormationChoice!==undefined||(u.statuses?.shield?.layers||[]).some(l=>l.source?.startsWith('formation:'))||!validBondEquipment(b,u))return false;
 // Reserves withdrawn by an army retreat never entered the field or received entry rewards.
 if(!e)return !b.deploymentLocked||u.status==='reserve'||u.status==='withdrawn'&&b.sides[u.side]?.retreat&&u.x===-1&&u.y===-1&&!u.participated;
 return b.deploymentLocked&&Object.keys(e).length===1&&Number.isInteger(e.tick)&&e.tick>=0&&e.tick<=b.tick;
}
export const bondStratagemStrength=()=>0;
export const validBondStrength=value=>value===0;

export function bondIntentIncomeFactor(b,u){
 const d=libraryBonds(b,u).find(d=>d.special==='intentIncome');return d?1+d.incomeBonus[d.tier-1]:1;
}
export function bondHitIntentDenialChance(b,u,target){
 if(!b||!target||!bondOperational(b,u)||!bondOnField(target)||target.side===u.side||bondBlocksEffect(b,target,u))return 0;
 const d=libraryBonds(b,u).find(d=>d.special==='hitIntentDeny');return d?d.chance[d.tier-1]:0;
}

export function bondHitEffect(b,u){const d=libraryBonds(b,u).find(d=>d.special==='beautyHit');return d?{intentDrain:d.intentDrain[d.tier-1],chance:d.statusChance[d.tier-1],steps:d.statusSteps,statuses:d.statuses,spread:d.tier===d.thresholds.length}:null;}

export function bondDamageImmunity(b,u,source){
 const actor=bondSource(b,source);
 if(!actor||actor===u||actor.isDecoy||u.intent-actor.intent<BOND_DESIGNS.bondValor.immunityGap)return 0;
 const d=bondValorRule(b,u);return d?d.immunityChance[d.tier-1]:0;
}
export function bondValorDamage(b,u,target){
 if(!u||!target||target.isDecoy||target.type==='gate'||u.side===target.side||!(target.intent<u.intent))return 1;
 const d=bondValorRule(b,u);return d?1+d.values[d.tier-1]:1;
}
const bondStatus=(b,u,key)=>(u.statuses?.[key]?.sources||[u.statuses?.[key]]).some(s=>s?.until>b.tick&&!bondBlocksEffect(b,u,s));
export const bondControlled=(b,u)=>['stun','confuse','seal','disrupted'].some(key=>bondStatus(b,u,key));
export const bondFinisherCritical=(b,u,target)=>{
 if(target.isDecoy||target.type==='gate'||target.hp>target.maxHp*BOND_DESIGNS.bondFinisher.hpThreshold||!bondStatus(b,target,'armorBreak'))return 0;
 const d=libraryBonds(b,u).find(d=>d.special==='finishStrike');return d?d.criticalChance[d.tier-1]:0;
};
export function bondDefenseIgnore(b,u,target,kind){
 const d=libraryBonds(b,u).find(d=>d.special==='distantStrike');
 return d&&['basic','force'].includes(kind)&&!target.isDecoy&&target.type!=='gate'&&d.tier===d.thresholds.length&&hexDistance(u,target)>=d.minDistance&&bondControlled(b,target)?d.defenseIgnore:0;
}
