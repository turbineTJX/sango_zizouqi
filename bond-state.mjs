import {REGIONAL_BY_ID} from './data/design/han-regional.mjs';
import {officerTemplate} from './officer-catalog.mjs';
import {BOND_DESIGNS} from './data/design/bonds.mjs';
import {BOND_ASSIGNMENTS} from './data/design/bond-assignments.mjs';
import {troopFamily} from './troop-training.mjs';
import {TREASURE_RULES} from './data/design/treasures.mjs';
import {treasureBondBonuses} from './treasure-battle.mjs';

// Growth and on-field eligibility never apply effects or trigger a new entry.
export const bondCaps=u=>BOND_ASSIGNMENTS[u.id]||REGIONAL_BY_ID[u.id]?.bonds||officerTemplate(u.id)?.bonds||{};
const hash=s=>{let n=2166136261;for(const c of String(s))n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;};
function random(g){g.seed=(Math.imul(g.seed,1664525)+1013904223)>>>0;return g.seed/4294967296;}
export function advanceBonds(u,seed=0){
 if(!u.bondGrowth){
  const regularCaps=Object.entries(bondCaps(u));
  const levels=Object.fromEntries(regularCaps.map(([id])=>[id,1]));
  const g={level:1,seed:hash(`${seed}:${u.id}`),levels,history:[{...levels}]};
  while(g.level<10){
   g.level++;
  // Each missing point has equal probability of arriving at any remaining level.
  const probability=1/(11-g.level);
  for(const [id,cap] of regularCaps){
   const missing=cap-(g.levels[id]||0);
   for(let i=0;i<missing;i++)if(random(g)<probability)g.levels[id]=(g.levels[id]||0)+1;
  }
   g.history.push({...g.levels});
  }
  g.level=1;g.levels={};u.bondGrowth=g;
 }
 const g=u.bondGrowth,level=Math.max(1,Math.min(10,u.level??1)),levels=g.history[level-1],gained=[];
 for(const [id,n]of Object.entries(levels))for(let i=g.levels[id]||0;i<n;i++)gained.push(id);
 g.level=level;g.levels={...levels};
 return gained;
}
export function bondLevels(u){
 if(u.bondGrowth)return u.bondGrowth.levels;
 const copy={id:u.id,level:u.level??1};advanceBonds(copy);return copy.bondGrowth.levels;
}
export function validBondGrowth(u){
 const g=u.bondGrowth,caps=bondCaps(u);
 const valid=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.entries(x).every(([id,n])=>Number.isInteger(n)&&n>0&&n<=(caps[id]||0));
 return !!g&&g.level===(u.level??1)&&Number.isInteger(g.seed)&&g.seed>=0&&g.seed<=0xffffffff&&valid(g.levels)&&Array.isArray(g.history)&&g.history.length===10&&g.history.every((x,i)=>valid(x)&&(i===0?Object.keys(caps).every(id=>x[id]===1):Object.entries(g.history[i-1]).every(([id,n])=>(x[id]||0)>=n)))&&Object.entries(caps).every(([id,n])=>g.history[9][id]===n)&&JSON.stringify(g.levels)===JSON.stringify(g.history[g.level-1]);
}
export const bondOnField=u=>u.status==='active'&&u.hp>0&&!u.isDecoy;
export function sideBondDetails(b,side){
 const sums={},holders={},bonuses={};
 for(const u of b?.sides?.[side]?.units||[])if(bondOnField(u)){
  const levels=bondLevels(u);for(const [id,n] of Object.entries(levels)){sums[id]=(sums[id]||0)+n;holders[id]=(holders[id]||0)+1;}
  for(const bonus of treasureBondBonuses(u,levels))bonuses[bonus.id]=1;
 }
 return Object.fromEntries(Object.entries(sums).map(([id,n])=>{const extra=bonuses[id]||0,points=n+extra,d=BOND_DESIGNS[id],tier=d.thresholds.filter((threshold,i)=>points>=threshold&&(d.grade==='advanced'||holders[id]>=TREASURE_RULES.minimumHolders[i])).length;return [id,{points,tier,holders:holders[id],treasurePoints:extra}];}));
}
export const sideBonds=(b,side)=>Object.fromEntries(Object.entries(sideBondDetails(b,side)).map(([id,{points,tier}])=>[id,{points,tier}]));
export function activeBonds(b,u){
 if(!b||!bondOnField(u))return [];
 return Object.entries(sideBonds(b,u.side)).filter(([id,s])=>s.tier>0&&(BOND_DESIGNS[id].family?troopFamily(u.type)===BOND_DESIGNS[id].family:(bondLevels(u)[id]||0)>0)).map(([id,s])=>({id,...BOND_DESIGNS[id],...s}));
}
export const topBond=(b,u,id)=>activeBonds(b,u).some(x=>x.id===id&&x.tier===x.thresholds.length);

export const bondSource=(b,source)=>b?.sides?.flatMap(s=>s.units||[]).find(u=>u.id===(typeof source==='string'?source:source?.sourceId||source?.id))||null;
export const bondValorRule=(b,u)=>activeBonds(b,u).find(d=>d.special==='valorIntent')||null;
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
 const d=activeBonds(b,u).find(d=>d.special==='swiftBurst');
 return d?{moveBonus:d.values[Math.min(d.tier,s.bondSwiftTier)-1],until:s.until}:null;
}
export function validSwiftStatus(b,u,s){
 const d=BOND_DESIGNS.bondSwift;
 return s.sourceId===u.id&&s.sourceSkillName===d.name&&(bondLevels(u).bondSwift||0)>0&&Number.isInteger(s.bondSwiftTier)&&s.bondSwiftTier>=1&&s.bondSwiftTier<=d.thresholds.length&&Number.isInteger(s.castTick)&&s.castTick>=0&&s.castTick<=b.tick&&u.bondEntry?.tick<=s.castTick&&s.until===s.castTick+d.burstSteps[s.bondSwiftTier-1]&&u.bondState?.swiftReady===s.castTick+d.period;
}
export const bondEntryIgnoresZoc=()=>false;
