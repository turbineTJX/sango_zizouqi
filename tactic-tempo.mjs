import {COMBAT_TACTICS as TACTIC_DESIGNS} from './data/design/s11-signatures.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {tacticPrimaryCategory} from './data/design/tactic-selection.mjs';
// Thresholds, learning tiers, cooldowns and stocks come from the design table.
// This module derives descriptions and resolves independent usage accounting.
export const TACTIC_RECOVERY_STEPS = 4;
export function tacticThresholdText(s){
 if(s.flankScale)return s.threshold+'（侧翼突击弓弩 '+s.intentCost+'）';
 if(s.holdLine)return s.threshold+'（扇内至少'+s.holdLine.targets+'队 '+s.holdLine.threshold+'）';
 return String(s.threshold);
}
export function describeTacticTempo(skill){
 const s={...skill};
    s.tempoDescription = s.passive ? '首次入场触发，每场一次，不主动施放、不消耗战意'
      : s.tempoRole+'；每场 '+s.maxUses+' 次；战意门槛 '+tacticThresholdText(s)+'，施放消耗 '+s.intentCost+'；施放后 '+TACTIC_RECOVERY_STEPS+' 回合才能再次施放其他战法，期间可普攻';
    if(s.useEffect)s.tempoDescription += s.useEffect==='expand'?'；为受援友军一项已消耗的普通战法增加上限及剩余次数各1，本场每项最多增加1；不清冷却':'；为受援友军一项已消耗的普通战法恢复1次，不超上限、不清冷却';
    return s.tempoDescription;
}
export function tacticSlot(s,u=null){
 if(s.special)return 'special:'+s.id;
 if(s.learningTier==='high')return 'high';
 if(!u)return 'low:'+s.category;
 const o=OFFICER_BY_ID[u.id]||u;
 // Consider every carried form, even when it is not currently deployed.
 // This keeps the same skill on the same stock across land, siege and water.
 const hasSecond=u.tacticLearning?.byTroop?.[u.type]?.low.length===2||
  (u.equipment?.siege&&o.aptitudes?.siege===3)||(u.equipment?.ship&&o.aptitudes?.ship===3);
 return hasSecond&&s.category!==tacticPrimaryCategory(o)?'low:secondary':'low:primary';
}
const slotEntries=(u,map,s)=>Object.entries(u[map]||{}).filter(([id])=>TACTIC_DESIGNS[id]&&tacticSlot(TACTIC_DESIGNS[id],u)===tacticSlot(s,u));
export const tacticSlotTotal=(u,map,s)=>slotEntries(u,map,s).reduce((n,[,v])=>n+v,0);
export const tacticReadyAt=(u,s)=>Math.max(0,...slotEntries(u,'skillReady',s).map(([,n])=>n));
export const tacticUseLimit=(u,s)=>s.maxUses+tacticSlotTotal(u,'tacticUseBonus',s);
export const tacticUsesLeft=(u,s)=>s.passive?0:Math.max(0,tacticUseLimit(u,s)+tacticSlotTotal(u,'tacticRestored',s)+tacticSlotTotal(u,'tacticCommandRestored',s)-tacticSlotTotal(u,'tacticCasts',s));
export const canRestoreTactic=s=>!s.passive&&!s.special&&!s.useEffect;
export function useRecoveryTargets(u,skills,mode='restore'){
  return skills.filter(s=>canRestoreTactic(s)&&tacticUsesLeft(u,s)<tacticUseLimit(u,s)&&(mode!=='expand'||!tacticSlotTotal(u,'tacticUseBonus',s)));
}
export function recoverTacticUses(u,skills,mode='restore',all=false){
  const targets=useRecoveryTargets(u,skills,mode).slice(0,all?Infinity:1);
  for(const s of targets){const map=mode==='expand'?u.tacticUseBonus:u.tacticRestored;map[s.id]=(map[s.id]||0)+1;}
  return targets;
}
