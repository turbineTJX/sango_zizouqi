import {CITY_EVENTS} from './data/design/events.mjs';
import {CAMPAIGN_TIME} from './campaign-calendar.mjs';
import {cityRecurringIncome} from './city-income.mjs';
import {grainCapacity} from './city-resources.mjs';
import {TECHS,canResearch,localTechnologies} from './city-technology.mjs';
import {cityPersonnel} from './city-personnel.mjs';

export {CITY_EVENTS};
export const isGrainRisk=e=>e.kind==='disaster'||e.kind==='mold';
// A field loss can only reduce an actual harvest. Mold can only damage
// grain still in the warehouse. Protection applies to what was at risk.
export function grainAtRisk(e,available=e.amount,saved=e.saved){
 return Math.floor(Math.min(e.amount,Math.max(0,available))*(1-saved));
}

export function possibleStudies(s,c){
 if(c.domestic.research)return [c.domestic.research.type];
 const researchers=cityPersonnel(s,c.id).filter(o=>o.faction===c.owner&&!o.unit.mission&&!o.unit.scouting&&!o.destination).length;
 return localTechnologies(c).filter(id=>canResearch(c,id,{researchers}));
}

export function rollCityEvent(s,c,roll){
 if(c.owner==='neutral')return null;
 const today=s.campaign.day;
 for(const [kind,rule]of Object.entries(CITY_EVENTS)){
  if(!rule.chance)continue;
  if(roll>=rule.chance){roll-=rule.chance;continue;}
  if(c.domestic.opportunities.some(e=>e.kind===kind))return null;
  const event={kind,expires:today+rule.days-1,amount:0,saved:0};
  if(kind==='master')return possibleStudies(s,c).length?event:null;
  const severity=rule.minShare+roll/rule.chance*(rule.maxShare-rule.minShare);
  let exposed;
  if(kind==='disaster'){
   // Scenarios can start mid-turn. Always settle on a harvest day.
   event.expires-=event.expires%CAMPAIGN_TIME.daysPerTurn;
   exposed=cityRecurringIncome(s,c).grain;
  }else{
   if(c.grain<rule.minimumStock)return null;
   exposed=c.grain*Math.min(1,c.grain/(grainCapacity(c)*rule.fullRiskAt));
  }
  event.amount=Math.min(rule.limit,Math.floor(exposed*severity));
  return event.amount>0?event:null;
 }
 return null;
}

export function capturedEquipment(s,c,battle){
 const winner=battle.result.winner;
 if(winner==null||!c?.domestic||c.kind==='junction'||c.owner==='neutral'||battle.sides[winner].faction!==c.owner||
  !battle.sides[1-winner].units.some(u=>u.type==='siege'||u.type==='crossbow'))return null;
 const expires=s.campaign.day+CITY_EVENTS.capture.days-1;
 const existing=c.domestic.opportunities.find(e=>e.kind==='capture');
 if(existing){
  if(existing.expires>=expires)return null;
  existing.expires=expires;
  return existing;
 }
 const event={kind:'capture',expires,amount:0,saved:0};
 c.domestic.opportunities.push(event);
 return event;
}

export function researchExamples(s,c){
 const types=possibleStudies(s,c);
 return types.length?types.slice(0,2).map(id=>TECHS[id].name).join('、')+(types.length>2?'等':''):'';
}
