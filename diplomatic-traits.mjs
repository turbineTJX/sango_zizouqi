import {actionStyle} from './officer-strategy.mjs';
import {TRAIT_DESIGNS} from './data/design/traits.mjs';
import {workTraitIds} from './work-traits.mjs';
import {DIPLOMACY_DIRECTIONS,DIPLOMACY_RULES as R,DIPLOMACY_RELATION_ACTIONS,ENVOY_TERMS as TERMS} from './data/design/diplomacy-rules.mjs';

export function diplomaticTraits(u,direction){
 return workTraitIds(u).map(id=>({id,...TRAIT_DESIGNS[id]})).filter(t=>t.diplomacy?.directions.includes(direction));
}
export function diplomaticTraitProfile(u,direction){
 const traits=diplomaticTraits(u,direction);
 return {rate:Math.max(1,...traits.map(t=>t.diplomacy.rate||1)),feeDiscount:Math.max(0,...traits.map(t=>t.diplomacy.feeDiscount||0))};
}
export const diplomaticRate=(u,direction)=>Math.max(.5,(u?.[DIPLOMACY_DIRECTIONS[direction]?.stat]||0)/50)*diplomaticTraitProfile(u,direction).rate;
export const diplomaticFee=(fee,u,direction)=>Math.ceil(fee*(1-diplomaticTraitProfile(u,direction).feeDiscount));

// Vary the proposed terms, never approval or what a signed contract pays.
export function envoyMethod(u,direction){
 const prudent=[1,2].includes(actionStyle(u));
 if(direction==='negotiation'){
  const days=prudent?TERMS.longPeace:TERMS.shortPeace;
  if(diplomaticTraits(u,direction).some(t=>t.id==='mediator'))
   return {label:`争取停战${days}天，可随同盟派兵协防`,short:'可协防盟友',days,relief:true};
  return {label:`争取停战${days}天`,short:`停战${days}天`,days};
 }
 if(direction==='commerce'){
  const flexible=prudent||diplomaticTraits(u,direction).length>0;
  return {label:flexible?'钱紧时少量购粮':'足额购粮',short:flexible?'量力购粮':'足额购粮',flexible};
 }
 const generous=!!u&&(!prudent||diplomaticTraits(u,direction).length>0);
 return {label:generous?'临近门槛备厚礼':'常礼往来',short:generous?'择机厚礼':'常礼往来',generous};
}
export function relationAfterGift(relation,amount=R.gift){
 const count=Math.min(TERMS.giftLimit,Math.floor(amount/R.gift));
 for(let i=0;i<count;i++)relation=Math.min(100,relation+Math.max(1,Math.floor(R.giftGain*(1-relation/100))));
 return relation;
}
export function proposedGift(method,relation,available){
 const double=R.gift*TERMS.giftLimit;
 if(!method.generous||available<double)return R.gift;
 const single=relationAfterGift(relation),both=relationAfterGift(relation,double);
 return Object.values(DIPLOMACY_RELATION_ACTIONS).some(a=>a.minimum>single&&a.minimum<=both)?double:R.gift;
}
export function purchaseLot(method,grain,gold,multiplier){
 if(!method.flexible)return grain;
 // Match the two rounding steps of the actual quote.
 const lots=Math.floor(Math.floor(gold/multiplier)/(R.grainPrice*TERMS.grainLot));
 return Math.min(grain,lots*TERMS.grainLot);
}
