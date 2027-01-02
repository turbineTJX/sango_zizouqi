import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {TRAIT_DESIGNS} from './data/design/traits.mjs';
import {workTraitIds} from './work-traits.mjs';
export const STRATEGIC_TRAIT_EFFECTS=['marchFormation','adaptPlans','seekPeers','secondAudience','surveyRoad','dualReturn','marketNetwork','reserveGrain','provision','healRemainder','referral','chain','farmTroops','receiveGrain','resupplyStop','relayCargo','lightMarch','forcedMarch','crossCooperate','cycleCargo','treasureDiscovery','treasureCapture'];
export const strategicTraits=(u,effect)=>workTraitIds(u).map(id=>({id,...TRAIT_DESIGNS[id]})).filter(t=>t.strategic&&(!effect||t.strategic.effect===effect));
export const hasStrategicTrait=(u,effect)=>strategicTraits(u,effect).length>0;
export const armyStrategicTrait=(a,effect)=>strategicTraits(a?.units.find(u=>u.id===a.leader&&u.troops>0),effect)[0];
export const assignedTrait=(s,c,effect,direction)=>s.campaign.domestic.assignments.some(a=>a.cityId===c.id&&(!direction||a.direction===direction)&&!s.campaign.domestic.orders.some(q=>q.officerIds.includes(a.officerId))&&[...c.units,...s.campaign.idle.filter(o=>o.location===c.id&&!o.destination&&o.faction===c.owner).map(o=>o.unit)].some(u=>u.id===a.officerId&&!u.mission&&hasStrategicTrait(u,effect)));
export function marchFactor(a){
 const mode=a.marchMode||'normal';
 const rule=strategicTraits(a.units.find(u=>u.id===a.leader&&u.troops>0)).find(t=>t.domain==='movement')?.strategic;
 if(!rule)return 1;
 if(rule.effect==='marchFormation'){
  const water=a.travel?.terrain==='water',units=a.units.filter(u=>u.troops>0);
  if(water)return rule.route==='water'&&units.every(u=>u.equipment?.ship)?rule.speed:1;
  if(rule.route==='siege'&&units.some(u=>u.equipment?.siege))return rule.speed;
  if(rule.route==='cavalry'&&units.every(u=>!u.equipment?.siege&&TROOP_DESIGNS[u.type]?.family==='cavalry'))return rule.speed;
 }
 if(mode==='light'&&rule.effect==='lightMarch')return rule.speed;
 if(mode==='forced'&&rule.effect==='forcedMarch'&&a.morale>=rule.minimum&&a.hunger===0)return rule.speed;
 return 1;
}
export function marchModes(a){return [{id:'normal',name:'常行'},...(armyStrategicTrait(a,'lightMarch')?[{id:'light',name:'轻装'}]:[]),...(armyStrategicTrait(a,'forcedMarch')?[{id:'forced',name:'急行'}]:[])];}
export function validMarch(a,day){
 if(a.marchMode===undefined)return a.marchRestUntil===undefined&&a.fullSupplyCapacity===undefined;
 if(!['normal','light','forced'].includes(a.marchMode)||!Number.isInteger(a.marchRestUntil)||a.marchRestUntil<0||a.marchRestUntil>day+TRAIT_DESIGNS.forcedMarch.strategic.recovery)return false;
 return a.marchMode==='light'?Number.isSafeInteger(a.fullSupplyCapacity)&&a.fullSupplyCapacity>0&&a.supplyCapacity===Math.floor(a.fullSupplyCapacity*TRAIT_DESIGNS.lightMarch.strategic.capacity):a.fullSupplyCapacity===undefined;
}

export const marchDescription=a=>['lightMarch','forcedMarch','marchFormation','resupplyStop'].map(effect=>armyStrategicTrait(a,effect)?.description).filter(Boolean).join(' ');
