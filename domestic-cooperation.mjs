
import {strategicTraits} from './strategic-traits.mjs';
import {relationshipInfo,relationshipKey,changeRelationshipScore} from './relationships.mjs';
import {DOMESTIC_COOPERATION_RULES as R} from './data/design/domestic-actions.mjs';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export const DOMESTIC_STAT_LABELS=Object.freeze({politics:'政治',intellect:'智力',leadership:'统率',charm:'魅力',force:'武力'});
export function compatibilityInfo(a,b){
 const x=a?.compatibility,y=b?.compatibility;
 if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>149||y<0||y>149)return {distance:null,label:'未载',modifier:0,growth:2};
 const distance=Math.min(Math.abs(x-y),150-Math.abs(x-y));
 const [label,modifier,growth]=distance<=10?['很合拍',8,3]:distance<=25?['合拍',4,2]:distance<=45?['一般',0,2]:distance<=60?['不太合拍',-4,1]:['难合拍',-8,1];
 return {distance,label,modifier,growth};
}
export function domesticAbility(u,work){
 const stat=work?.stat;
 if(!stat)throw new Error('工作必须指定单一主属性');
 return clamp(u[stat]??0,0,100);
}
export function cooperationProfile(s,actor,helper,work){
 const relation=relationshipInfo(actor.id,helper.id,s.relationshipScores,s.relationshipTypes),affinity=compatibilityInfo(actor,helper),ability=domesticAbility(helper,work),bonus=Math.max(0,...[actor,helper].flatMap(u=>strategicTraits(u,'crossCooperate').map(t=>t.strategic.cooperationBonus||0)));
 // The pair must be able to do the same work. An absent affinity is not a perfect match.
 const weaker=Math.min(domesticAbility(actor,work),ability);
 const aligned=relation.score>=R.familiar&&affinity.distance<=R.similarDistance&&weaker>=R.similarAbility;
 const close=relation.score>=R.close&&affinity.distance<=R.matchedDistance&&weaker>=R.matchedAbility;
 const matched=actor.id!==helper.id&&affinity.distance!==null&&(aligned||close);
 const excellent=matched&&close&&affinity.distance<=R.excellentDistance&&weaker>=R.excellentAbility;
 const ordinary=clamp(R.baseChance+R.rapport*(relation.score-50)+R.affinity*affinity.modifier,R.minChance,R.maxChance);
 const chance=Math.max(ordinary,excellent?R.excellentChance:matched?R.matchedChance:0);
 const gain=excellent?R.excellentFactor-1:matched?R.matchedFactor-1:(R.gainBase+R.gainAbility*ability)/100;
 const chanceGain=Math.min(R.helpMax,(R.helpBase+R.helpAbility*ability)*(matched?R.matchedFactor:1))/100;
 return {chance:Math.min(.95,chance/100+bonus),gain,chanceGain,relation:relation.score,affinity:affinity.label};
}

// One trial per direction per turn. Only an actual matched pair may use extra
// capacity, and the city has a single running total even if both workers finish.
export const pairFactor=profile=>profile?.gain>=R.matchedFactor-1?1+profile.gain:1;
export const cooperationFactor=r=>r?.success?pairFactor(r):1;
// Only actual progress on a paid building or technology can save work.
// Troop, food and storage limits never turn into a different reward.
export function cooperationSavingRate(profile){
 const factor=pairFactor(profile);
 return factor===R.excellentFactor?R.excellentSaving:factor===R.matchedFactor?R.matchedSaving:0;
}
export const savingLimit=paid=>Math.floor(paid*R.savingLimit/100);
export const specialistSaving=paid=>Math.floor(paid*R.specialistSaving/100);
export function projectSaving(profile,paid,extra,total){
 if(!(paid>0&&extra>0&&total>0))return 0;
 return Math.floor(paid*Math.min(cooperationSavingRate(profile)/100,extra/total));
}
export function constructionHelp(r,remaining){
 if(!r?.success)return 0;
 const factor=cooperationFactor(r);
 if(factor===1)return Math.min(10,remaining)*r.gain;
 return Math.min(R.progressDays*r.gain,remaining*(1-1/factor));
}
export function progressHelp(r){
 if(!r?.success||r.applied)return 0;
 return cooperationFactor(r)>1?r.gain:r.gain*R.progressDays;
}
export function validCooperationRates(r){
 const ordinary=r.gain>=R.gainBase/100&&r.gain<=(R.gainBase+100*R.gainAbility)/100;
 const matched=r.gain===R.matchedFactor-1||r.gain===R.excellentFactor-1;
 return Number.isFinite(r.gain)&&(ordinary||matched)&&Number.isFinite(r.chanceGain)&&
  r.chanceGain>=R.helpBase/100&&r.chanceGain<=(matched?R.helpMax:R.helpBase+100*R.helpAbility)/100;
}
// Production, discounts and shields are fractions. Chance records already use percentage points.
export const fractionalBenefit=def=>def?.kind==='effect'||def?.kind==='discount'||def?.kind==='prepare'&&def.value==='shield';
export const COOPERATION_MODES=Object.freeze({build:'progress',research:'quantity',cash:'quantity',grain:'quantity',effect:'quantity',discount:'quantity',recruit:'quantity',heal:'quantity',repair:'quantity',prepare:'quantity',trade:'chance',rescue:'chance',explore:'chance',hire:'chance',persuade:'chance',reassure:'chance'});
// Strategic events change the world relationship only. Running battles retain
// their opening snapshots, including when one of them is being controlled.
export function growCooperationRelationship(s,a,b,currentTurn){
 const ledger=s.campaign.domestic.cooperationGrowth,key=relationshipKey(a.id,b.id),info=relationshipInfo(a.id,b.id,s.relationshipScores,s.relationshipTypes);
 if(ledger[key]===currentTurn||info.type==='disliked')return 0;
 const world={relationshipScores:s.relationshipScores,relationshipTypes:s.relationshipTypes};
 const error=changeRelationshipScore(world,a.id,b.id,compatibilityInfo(a,b).growth);
 if(error)return 0;
 ledger[key]=currentTurn;
 return relationshipInfo(a.id,b.id,s.relationshipScores,s.relationshipTypes).score-info.score;
}
