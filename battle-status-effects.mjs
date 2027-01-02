import {statusRule,fieldUnits,pointsOf} from './field-rules.mjs';
import {STATUS_DEFINITIONS,CONTROL_STATUSES,statusOn,createDecoy} from './battle-status-rules.mjs';
import {traitImmune} from './trait-mechanics.mjs';
import {bondBlocksEffect} from './bond-state.mjs';
import {mergeTreasureStatus} from './treasure-statuses.mjs';

export const NEGATIVE_STATUSES=Object.keys(STATUS_DEFINITIONS).filter(k=>['debuff','control','damage'].includes(STATUS_DEFINITIONS[k].tone));
export function shieldLayers(b,u) {
  const shield=u.statuses?.shield;if(!shield)return [];
  return shield.layers.filter(l=>l.until>b.tick&&l.amount>0).map(l=>({...l}));
}
export const shieldAmount=(b,u)=>shieldLayers(b,u).reduce((n,l)=>n+l.amount,0);
export function refreshShield(b,u,layers=shieldLayers(b,u)) {
  if(!layers.length){if(u.statuses)delete u.statuses.shield;return;}
  u.statuses ||= {};u.statuses.shield={until:Math.max(...layers.map(l=>l.until)),amount:layers.reduce((n,l)=>n+l.amount,0),layers};
}
export function absorbShield(b,u,damage,onBreak=null) {
  damage=Math.max(0,Math.round(damage));
  const layers=shieldLayers(b,u).sort((a,c)=>a.until-c.until||a.source.localeCompare(c.source));
  for(const l of layers){const used=Math.min(l.amount,damage);l.amount-=used;damage-=used;if(used>0&&l.amount===0)onBreak?.(l);if(!damage)break;}
  refreshShield(b,u,layers.filter(l=>l.amount>0));return damage;
}
export const hasStatus = (b,u,key) => key==='shield'?shieldAmount(b,u)>0:statusOn(b,u,key);
export function setStatus(b,u,key,duration,extra={}) {
  if(bondBlocksEffect(b,u,extra,{beneficial:STATUS_DEFINITIONS[key]?.tone==='buff'}))return false;
  if(!Object.hasOwn(STATUS_DEFINITIONS,key)||u.isDecoy||traitImmune(u,key))return false;
  if(NEGATIVE_STATUSES.includes(key)&&(hasStatus(b,u,'stasis')||key!=='hunger'&&hasStatus(b,u,'magicImmune')))return false;
  if(CONTROL_STATUSES.includes(key)&&hasStatus(b,u,'resolve'))return false;
  if(['debuff','control'].includes(STATUS_DEFINITIONS[key].tone)){
   duration=statusRule(b,u,key,duration,extra,CONTROL_STATUSES.includes(key),(actor,k,n,v)=>setStatus(b,actor,k,n,v));
   if(!duration)return false;
  }
  // These are settled counts, unlike potency/fraction/movement rate parameters.
  if(!Number.isFinite(duration)||duration<0)return false;
  duration=Math.round(duration);
  extra={...extra};
  // The active formation may change before the next save. Keep the original
  // order duration for the cast and its separate post-control protection.
  if(key==='stun'&&extra.sourceCommand&&duration!==extra.duration){
    extra.mirrorMembers=fieldUnits(b,u.side).filter(t=>pointsOf(t).bondMirror).map(t=>t.id);
  }
  if(extra.amount!==undefined)extra.amount=Math.max(0,Math.round(extra.amount));
  if(extra.percent!==undefined)extra.percent=Math.round(extra.percent);
  if(key==='decoy')return createDecoy(b,u,extra,duration);
  u.statuses ||= {};
  const provenance=previous=>{
    const origins=[...(previous?.origins||[]),...(extra.sourceSkillName?[{sourceName:extra.sourceName,sourceSkillName:extra.sourceSkillName}]:[])];
    return [...new Map(origins.map(o=>[JSON.stringify(o),o])).values()];
  };
  if(key==='shield') {
    const source=extra.source||'unattributed',layers=shieldLayers(b,u).filter(l=>l.source!==source);
    const amount=Math.max(0,Math.min(extra.amount,u.maxHp-layers.reduce((n,l)=>n+l.amount,0)));
    if(amount)layers.push({source,label:extra.label||'护盾',amount,until:b.tick+duration+1,...(extra.sourceId?{sourceId:extra.sourceId}:{}),...(extra.sourceTreasure?{sourceTreasure:extra.sourceTreasure}:{}),...(extra.bondGuardTier!==undefined?{bondGuardTier:extra.bondGuardTier,castTick:extra.castTick}:{}),...(extra.sourceCommand?{sourceCommand:extra.sourceCommand,castTick:extra.castTick}:{})});
    refreshShield(b,u,layers);return;
  }
  // Independent applications build one bounded fire, not unlimited DOT instances.
  // Retain the stronger per-layer snapshot; follow-up hits refresh using the incoming duration.
  if(key==='burn') {
    const current=hasStatus(b,u,'burn')?u.statuses.burn:null;
    const oldBase=current?.baseAmount??0;
    const stacks=Math.min(3,(current?.stacks||0)+1),baseAmount=Math.max(oldBase,extra.amount);
    const sourceId=oldBase>extra.amount?current.sourceId:extra.sourceId;
    const origin=oldBase>extra.amount?current:extra;
    u.statuses.burn={until:Math.max(current?.until||0,b.tick+duration+1),sourceId,sourceName:origin.sourceName,sourceSkillName:origin.sourceSkillName,origins:provenance(current),baseAmount,stacks,amount:baseAmount*stacks};return;
  }
  if(mergeTreasureStatus(b,u,key,{until:b.tick+duration+1,...extra}))return;
  if(key==='ward'&&hasStatus(b,u,'ward')&&u.statuses.ward.percent>extra.percent)return;
  const prior=hasStatus(b,u,key)?u.statuses[key]:null;
  const magnitude=v=>['powerDown','armorBreak','weaken','valor','nexus'].includes(key)?(v.fraction??(key==='valor'?.25:.2)*(v.potency??1)):(v.percent??v.amount??v.fraction??v.potency??1);
  const next={until:b.tick+duration+1,...extra};
  if(key==='link'){
    if(prior&&(prior.fraction??STATUS_DEFINITIONS.link.fraction)>=(extra.fraction??STATUS_DEFINITIONS.link.fraction))return false;
    u.statuses[key]=next;return;
  }
  if(prior&&magnitude(prior)>magnitude(next))return;
  if(prior&&(extra.sourceCommand||extra.sourceTactic)&&prior.until>next.until&&magnitude(prior)>=magnitude(next))return;
  u.statuses[key]={...next,until:extra.commandRole||extra.sourceCommand||extra.sourceTactic?next.until:Math.max(prior?.until||0,next.until)};
}
