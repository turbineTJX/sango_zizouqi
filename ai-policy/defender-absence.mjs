import {macroDefenseThreats,requiredMacroDefensePower} from './macro-defense.mjs';
import {strategicArrivalDays,strategicPower,strategicTravelDays} from '../strategic-ai.mjs';
import {armyWaitingOrder} from '../strategic-orders.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {remainingMarchDays} from '../strategic-movement.mjs';
import {cityForce} from '../city-units.mjs';
import {gateDurability} from '../building-durability.mjs';
import {siegeDefensePlan} from '../siege-defense.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {ACTIONS} from '../domestic-designs.mjs';
import {taskTraits} from '../officer-traits.mjs';
import {workDuration,workProfile} from '../work-traits.mjs';
import {findCampaignRoute} from '../strategic-campaign.mjs';
import {personnelRouteDays} from '../personnel-movement.mjs';

// Use the friendly army's committed route, including progress on its current leg.
// Hostile armies only expose the observed leg through macroDefenseThreats.
export function friendlyArrivals(s,c){
 const rows=[];
 for(const a of s.armies){
  if(a.faction!==c.owner||a.disbanded||a.diplomaticTask||armyWaitingOrder(s,a.id)
   ||s.campaign.battles.some(b=>!b.settled&&b.armyIds.includes(a.id)))continue;
  let days;
  if(!a.travel&&!a.route.length&&a.location===c.id)days=0;
  else if(a.target===c.id&&a.route.at(-1)===c.id){
   const from=a.travel?.to||a.location,path=a.travel?a.route.slice(1):a.route;
   days=remainingMarchDays(s,a)+strategicTravelDays(s,a,path,from);
  }else continue;
  rows.push({days,power:strategicPower(s,a),officerIds:a.units.map(u=>u.id)});
 }
 return rows;
}

export function defenseDuringAbsence(s,c,daysAway){
 const observed=macroDefenseThreats(s,c);
 if(!observed.length)return null;
 const view=intelligenceWorld(s,c.owner);
 const threats=observed.map(row=>({
  days:strategicArrivalDays(view,row.army,c.id),power:row.power,
 })).filter(row=>row.days<=daysAway).sort((a,b)=>a.days-b.days);
 if(!threats.length)return null;

 const aid=friendlyArrivals(s,c),walls=gateDurability(c).hp/6;
 let attackers=0,required=0;
 for(const threat of threats){
  attackers+=threat.power;
  // On the same day the attacker may arrive first. An unmanned wall
  // cannot defend a city. Use the macro-defense field-strength objective.
  const timely=aid.filter(row=>row.days===0||row.days<threat.days).reduce((n,row)=>n+row.power,0);
  required=Math.max(required,Math.max(1,requiredMacroDefensePower(attackers)-walls)-timely-(c.garrison||0));
 }
 const leaving=new Set(s.campaign.domestic.orders.filter(q=>q.faction===c.owner&&q.cityId===c.id
  &&q.target!==c.id&&['expedition','transfer'].includes(q.kind)).flatMap(q=>q.officerIds));
 return {required,leaving,units:c.units.filter(u=>u.troops>0&&!u.mission&&!leaving.has(u.id))};
}

// Talent work and its return journey finish at day end, after armies move.
// Contact on the return day therefore still needs the remaining defenders.
function talentVisitDays(s,c,target,unit,pick){
 const route=findCampaignRoute(s,c.id,target),back=findCampaignRoute(s,target,c.id);
 if(!route||!back)return Infinity;
 const days=(start,path)=>personnelRouteDays(s,{unit,location:start},path);
 const def=ACTIONS[pick.key],work=workDuration(def.days,workProfile(taskTraits(unit,def),def,pick.targetId));
 // Routine continuation happens after today's army move. Its next projected
 // march day is tomorrow, while the officer still travels at today's day end.
 const marchAlreadyRan=s.campaign.phase==='executing';
 return days(c.id,route)+work+days(target,back)-(marchAlreadyRan?1:0);
}

function remainingGarrisonPower(s,c,actor,leaving,cost){
 const away=new Set([...leaving,actor.id]);
 const pendingScouts=new Set(s.campaign.domestic.orders.filter(q=>q.faction===c.owner&&q.cityId===c.id&&q.kind==='scout').flatMap(q=>q.officerIds));
 const available=c.units.filter(u=>!u.mission&&!away.has(u.id)&&(u.troops>0||!pendingScouts.has(u.id)));
 const home={...c,units:available,gold:Math.max(0,c.gold-cost)};
 const view={...s,cities:s.cities.map(x=>x===c?home:x),campaign:{...s.campaign,
  idle:s.campaign.idle.filter(o=>o.location!==c.id||!away.has(o.unit.id)&&!pendingScouts.has(o.unit.id))}};
 // The shared siege muster quotes real reserves and equipment costs.
 // An already funded local unit counts once at its projected strength.
 const plan=siegeDefensePlan(view,c.id);
 const formed=cityPersonnel(view,c.id).filter(o=>!o.army&&(o.cityUnit&&o.unit.troops>0||plan.troops[o.unit.id]>0))
  .map(({unit})=>plan.troops[unit.id]?{...unit,type:plan.types[unit.id],troops:plan.troops[unit.id]}:unit);
 return strategicPower(s,cityForce(home,{units:formed}));
}

export function talentVisitNeedsDefender(s,c,id,target,pick){
 const actor=c.units.find(u=>u.id===id&&u.troops>0&&!u.mission);
 if(!actor||!target||target===c.id)return false;
 const defense=defenseDuringAbsence(s,c,talentVisitDays(s,c,target,actor,pick));
 return !!defense&&!defense.leaving.has(id)
  &&remainingGarrisonPower(s,c,actor,defense.leaving,pick.cost)<defense.required;
}
