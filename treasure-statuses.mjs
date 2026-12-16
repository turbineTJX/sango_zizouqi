import {treasureDesign} from './data/design/treasures.mjs';
import {BOND_DESIGNS} from './data/design/bonds.mjs';
// Shared sources retain their own strength and expiry, including opening debuffs.
const shared=new Set(['ward','invincible','rapidAdvance','resolve']);
const eligible=new Set([...shared,'valor','attackHaste','phase','resolve','longRange','haste','regrowth','nexus','camp','bulwark','armorBreak','powerDown','disciplineDown']);
export const statusMagnitude=(s,key)=>key==='rapidAdvance'&&s.bondSwiftTier ? .5 : ['armorBreak','powerDown','disciplineDown'].includes(key)?(s.fraction??.2*(s.potency??1)):key==='attackHaste'?(s.fraction??.2):s.amount??s.fraction??s.percent??s.potency??1;
const live=(b,u,s)=>s.until>b.tick&&(!s.sourceTreasure||!u.treasureEntries?.[s.sourceTreasure]?.removed&&u.status==='active'&&u.hp>0&&!u.withdrawing&&!u.disengage&&!b.sides[u.side].retreat);
export function refreshTreasureStatus(b,u,key,sources=u.statuses[key]?.sources){
 if(!sources)return;
 const remaining=sources.filter(s=>live(b,u,s));
 if(!remaining.length){delete u.statuses[key];return;}
 remaining.sort((a,c)=>statusMagnitude(c,key)-statusMagnitude(a,key)||c.until-a.until);
 u.statuses[key]=remaining.length>1||remaining.some(s=>s.sourceTreasure||s.sourceBond)?{...remaining[0],sources:remaining}:{...remaining[0]};
}
export function mergeTreasureStatus(b,u,key,next){
 const prior=u.statuses[key];
 if(!eligible.has(key)||!shared.has(key)&&!next.sourceTreasure&&!next.sourceBond&&!prior?.sources&&!prior?.sourceTreasure)return false;
 const sources=(prior?.sources||[prior]).filter(s=>s&&live(b,u,s));
 const origin=s=>s.sourceTreasure?'treasure:'+s.sourceTreasure:(s.sourceCommand?'command:'+s.sourceCommand:(s.sourceBond?'bond:'+s.sourceBond+':':'')+(s.sourceId||'')+':'+(s.sourceSkillName||key));
 const id=origin(next),same=sources.find(s=>origin(s)===id);
 if(same&&statusMagnitude(same,key)>statusMagnitude(next,key)){refreshTreasureStatus(b,u,key,sources);return true;}
 refreshTreasureStatus(b,u,key,[...sources.filter(s=>origin(s)!==id),{...next}]);return true;
}
export function refreshTreasureStatuses(b,u){
 for(const e of Object.values(u.treasureEntries||{})){
 if(u.status!=='active'||u.hp<=0||u.withdrawing||u.disengage||b.sides[u.side].retreat)e.removed=true;
 const shield=u.statuses?.shield;
 if(e.removed&&shield){shield.layers=shield.layers.filter(l=>l.source!=='treasure:'+e.id);}
 }
 for(const key of eligible)if(u.statuses?.[key]?.sources)refreshTreasureStatus(b,u,key);
}
export function treasureHealBudget(u,status,amount){
 if(!status.sourceTreasure)return amount;
 const e=u.treasureEntries?.[status.sourceTreasure];
 return e&&status.sourceTreasure===e.id?Math.max(0,Math.min(amount,e.total-e.healed)):0;
}
export function debitTreasureHealing(u,status,n){if(status.sourceTreasure&&u.treasureEntries?.[status.sourceTreasure])u.treasureEntries[status.sourceTreasure].healed+=n;}
export function validateTreasureStatus(b,u,key,s,fail){
 if(s.sources){fail(Array.isArray(s.sources)&&s.sources.length>0&&s.sources.length<=64&&(shared.has(key)||s.sources.some(v=>v?.sourceTreasure||v?.sourceBond))&&s.sources.every(v=>v&&!v.sources&&Number.isFinite(v.until)&&v.until>=0),'宝物或羁绊状态来源无效');const {sources,...root}=s;fail(JSON.stringify(root)===JSON.stringify(sources[0])&&sources.every(v=>statusMagnitude(v,key)<=statusMagnitude(root,key)),'宝物或羁绊状态汇总无效');for(const v of sources)validateTreasureStatus(b,u,key,v,fail);}
 if(s.sourceBond){
  const d=BOND_DESIGNS[s.sourceBond],source=b.sides[1-u.side].units.find(v=>v.id===s.sourceId),tier=s.bondDebuffTier;
  const opening=b.sides[1-u.side].bondDebuffCasts?.find(e=>e.id===s.sourceBond);
  fail(d?.onceDebuff===true&&d.statusKey===key&&source&&opening?.sourceId===s.sourceId&&opening?.tier===tier&&opening.targets.includes(u.id)&&(source.bondGrowth?.levels?.[s.sourceBond]||0)>0&&s.sourceName===source.name&&s.sourceSkillName===d.name&&!s.sourceCommand&&!s.sourceTreasure&&Number.isInteger(tier)&&tier>=1&&tier<=d.thresholds.length,'羁绊削弱来源无效');
  fail(s.fraction===d.values[tier-1]&&s.until===opening.until&&s.until===opening.castTick+d.debuffSteps+1&&s.castTick===opening.castTick,'羁绊削弱幅度或时长无效');
 }
 if(s.sourceTreasure){
  const d=treasureDesign(s.sourceTreasure,u),e=u.treasureEntries?.[s.sourceTreasure];
  fail(d?.kind==='entry'&&d.status===key&&e?.id===s.sourceTreasure&&s.sourceId===u.id&&s.sourceName===u.name&&s.sourceSkillName===d.name&&s.until===e.until,'宝物状态快照无效');
  if(key==='regrowth')fail(s.amount===e.amount,'宝物休整额度无效');
  fail(!s.sourceCommand&&s.potency===undefined&&s.fraction===undefined&&(key==='ward'?s.percent===20:s.percent===undefined)&&s.castTick===undefined&&(s.amount===undefined||key==='regrowth'),'宝物不能伪造其他强度来源');
 }
}
