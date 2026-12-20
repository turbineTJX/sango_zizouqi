import {REGIONAL_BY_ID} from './data/design/han-regional.mjs';
import {officerTemplate} from './officer-catalog.mjs';
import {fieldBondLimit,CORE_BOND_OFFICERS} from './data/design/field-bonds.mjs';
import {BOND_DESIGNS} from './data/design/bonds.mjs';
import {BOND_ASSIGNMENTS} from './data/design/bond-assignments.mjs';
import {troopFamily} from './troop-training.mjs';
import {treasureBondBonuses} from './treasure-battle.mjs';
import {TREASURE_RULES} from './data/design/treasures.mjs';

// Growth and on-field eligibility never apply effects or trigger a new entry.
export const bondCaps=u=>BOND_ASSIGNMENTS[u.id]||REGIONAL_BY_ID[u.id]?.bonds||officerTemplate(u.id)?.bonds||{};
import {contributes,rank} from './field-rules.mjs';
// Keep the existing save envelope. Every level has the same fixed assignment.
export function advanceBonds(u){
 const levels=bondCaps(u),level=Math.max(1,Math.min(10,u.level??1));
 if(!u.bondGrowth)u.bondGrowth={seed:0,history:Array.from({length:10},()=>({...levels}))};
 u.bondGrowth.level=level;u.bondGrowth.levels={...levels};
 return [];
}
export const nativeBondLevels=u=>u.bondGrowth?.levels??bondCaps(u);
// Personal strength is evaluated with the current loadout, even off the field.
// Only a side tally can decide whether two holders or duplicate bonuses count.
export function bondLevels(u){
 const base=nativeBondLevels(u);
 if(!u.treasureId&&!u.treasureIds?.length)return base;
 const bonuses=treasureBondBonuses(u,base);
 if(!bonuses.length)return base;
 const levels={...base};
 for(const {id,points} of bonuses)levels[id]+=points;
 return levels;
}
export function personalBondStrength(u){
 const base=nativeBondLevels(u),levels=bondLevels(u);
 const sum=row=>Object.values(row).reduce((total,n)=>total+n,0);
 const nativePoints=sum(base),points=sum(levels);
 return {base,levels,nativePoints,treasurePoints:points-nativePoints,points};
}
export function validBondGrowth(u){
 const g=u.bondGrowth,caps=bondCaps(u);
 const valid=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===Object.keys(caps).length&&Object.entries(caps).every(([id,n])=>x[id]===n);
 return !!g&&g.level===(u.level??1)&&g.seed===0&&valid(g.levels)&&Array.isArray(g.history)&&g.history.length===10&&g.history.every(valid);
}
export const bondOnField=u=>u.status==='active'&&u.hp>0&&!u.isDecoy;
export function sideBondDetails(b,side){
 const sums={},holders={},bonuses={},cores={},seen=new Set();
 for(const u of b?.sides?.[side]?.units||[])if(contributes(b,u)&&!seen.has(u.id)){
  seen.add(u.id);
  const levels=nativeBondLevels(u);
  for(const bonus of treasureBondBonuses(u,levels))bonuses[bonus.id]=bonus.points;
  for(const [id,n] of Object.entries(levels)){sums[id]=(sums[id]||0)+n;holders[id]=(holders[id]||0)+1;if(n===2)cores[id]=true;}
 }
 return Object.fromEntries(Object.entries(sums).map(([id,base])=>{
  const treasurePoints=bonuses[id]||0,points=base+treasurePoints;
  const d=BOND_DESIGNS[id],missing=points>=4&&!cores[id]&&CORE_BOND_OFFICERS[id];
  const effective=missing?fieldBondLimit(id,false):points;
  const tier=d.thresholds.filter((n,i)=>effective>=n&&holders[id]>=(d.special==='field'?TREASURE_RULES.minimumHolders:d.grade==='advanced'?1:[1,3,6][i])).length;
  return [id,{points,tier,holders:holders[id],treasurePoints,...(missing?{missing}:{})}];
 }));
}
export const sideBonds=(b,side)=>Object.fromEntries(Object.entries(sideBondDetails(b,side)).map(([id,{points,tier}])=>[id,{points,tier}]));
export function activeBonds(b,u){
 if(!b||!bondOnField(u))return [];
 const ids=Object.keys(nativeBondLevels(u));
 if(b.deploymentLocked&&ids.every(id=>BOND_DESIGNS[id]?.special==='field')){
  if(!contributes(b,u))return [];
  return ids.flatMap(id=>{
   const points=rank(b,u.side,id);
   return points?[{id,...BOND_DESIGNS[id],points,tier:points-1}]:[];
  });
 }
 return Object.entries(sideBonds(b,u.side)).filter(([id,s])=>s.tier>0&&(BOND_DESIGNS[id].family?troopFamily(u.type)===BOND_DESIGNS[id].family:(bondLevels(u)[id]||0)>0)).map(([id,s])=>({id,...BOND_DESIGNS[id],...s}));
}
export function libraryBonds(b,u){
 const levels=nativeBondLevels(u);
 for(const id in levels)if(BOND_DESIGNS[id]?.special!=='field')return activeBonds(b,u);
 return [];
}
export const topBond=(b,u,id)=>activeBonds(b,u).some(x=>x.id===id&&x.tier===x.thresholds.length);

export const bondSource=(b,source)=>b?.sides?.flatMap(s=>s.units||[]).find(u=>u.id===(typeof source==='string'?source:source?.sourceId||source?.id))||null;
export const bondValorRule=(b,u)=>libraryBonds(b,u).find(d=>d.special==='valorIntent')||null;
export function bondBlocksEffect(b,u,source,{beneficial=false}={}){
 if(beneficial)return false;
 const actor=bondSource(b,source),d=actor&&actor!==u&&!actor.isDecoy&&u.intent-actor.intent>=BOND_DESIGNS.bondValor.immunityGap?bondValorRule(b,u):null;
 return !!d&&d.tier===d.thresholds.length;
}

// Contribution persists while on the field; active aid has stricter action eligibility.
export const bondOperational=(b,u)=>bondOnField(u)&&!u.withdrawing&&!u.disengage&&!b.sides[u.side].retreat&&!['stun','confuse','stasis'].some(key=>(u.statuses?.[key]?.until||0)>b.tick&&!bondBlocksEffect(b,u,u.statuses[key]));
// The stored window keeps counting while qualification or action eligibility is lost.
export function bondSwiftEffect(b,u){
 const advance=u.statuses?.rapidAdvance;
 const s=advance?.sources?.find(v=>v.bondSwiftTier)||advance;
 if(!s?.bondSwiftTier||!b?.sides?.[u.side])return null;
 if(!b||!s||s.until<=b.tick||!bondOperational(b,u))return null;
 const d=libraryBonds(b,u).find(d=>d.special==='swiftBurst');
 return d?{moveBonus:d.values[Math.min(d.tier,s.bondSwiftTier)-1],until:s.until}:null;
}
export function validSwiftStatus(b,u,s){
 const d=BOND_DESIGNS.bondSwift;
 return s.sourceId===u.id&&s.sourceSkillName===d.name&&(bondLevels(u).bondSwift||0)>0&&Number.isInteger(s.bondSwiftTier)&&s.bondSwiftTier>=1&&s.bondSwiftTier<=d.thresholds.length&&Number.isInteger(s.castTick)&&s.castTick>=0&&s.castTick<=b.tick&&u.bondEntry?.tick<=s.castTick&&s.until===s.castTick+d.burstSteps[s.bondSwiftTier-1]&&u.bondState?.swiftReady===s.castTick+d.period;
}
export const bondEntryIgnoresZoc=()=>false;
