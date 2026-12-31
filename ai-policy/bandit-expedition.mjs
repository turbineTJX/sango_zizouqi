import {runDecisionModule} from './action-runtime.mjs';
import {isAITurnStart} from '../ai-turn.mjs';
import {BANDIT_RULES as R} from '../data/design/bandits.mjs';
import {knownBanditCamps} from '../bandit-state.mjs';
import {cityForce} from '../city-units.mjs';
import {armySupplyCapacity,foodConsumption} from '../army-supply.mjs';
import {launchExpedition} from '../campaign-armies.mjs';
import {findCampaignRoute} from '../campaign-routes.mjs';
import {strategicDepartureError} from './departure.mjs';
import {strategicCityBudget} from './faction-assessment.mjs';
import {marchItinerary} from '../strategic-movement.mjs';
import {plannedOfficer} from '../strategic-intent.mjs';
import {staffingOfficer} from '../strategic-staffing.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {cityReserve} from '../talent-core.mjs';
import {assessCombatForce} from '../strategic-combat-assessment.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {withPlanningQueries} from '../planning-queries.mjs';

// The AI reads dated camp observations and its own real people/budget only.
// It proposes the same expedition command used by the player; no gifts or
// special battle outcome, and never reallocates an existing offensive plan.
function policy_planBanditExpedition(s,faction){
 if(!isAITurnStart(s))return;
 const view=intelligenceWorld(s,faction),known=knownBanditCamps(view,faction).filter(c=>c.clearedDay===null);
 if(!known.length||s.armies.some(a=>a.faction===faction&&a.banditTarget))return null;
 const d=s.campaign.domestic,candidates=withPlanningQueries(s,()=>{
 const candidates=[];
 for(const c of s.cities.filter(c=>c.owner===faction)){
  if(s.campaign.battles.some(r=>!r.settled&&r.kind==='siege'&&r.cityId===c.id)||c.gold<cityReserve(s,c))continue;
  const local=cityPersonnel(s,c.id),free=c.units.filter(u=>u.troops>0&&!u.mission&&!u.scouting&&c.governor!==u.id&&!plannedOfficer(s,u.id)&&!staffingOfficer(s,u.id)&&!d.assignments.some(a=>a.officerId===u.id&&(a.action||['agriculture','commerce'].includes(a.direction)))&&!d.orders.some(q=>q.officerIds.includes(u.id))&&!s.campaign.diplomacy.assignments.some(a=>a.officerId===u.id)).sort((a,b)=>b.troops-a.troops||a.id.localeCompare(b.id));
  if(free.length<=R.aiReserveUnits||local.length<3)continue;
  const budget=strategicCityBudget(s,c);if(c.gold<budget.goldNeed)continue;
  for(const camp of known){
   const route=findCampaignRoute(view,c.id,camp.nodeId,faction);if(!route)continue;
   for(let count=1;count<=Math.min(R.aiMaximumUnits,free.length-R.aiReserveUnits);count++){
    const units=free.slice(0,count),a={...cityForce({...c,units}),units,leader:units[0].id,advisor:[...units].sort((a,b)=>b.intellect-a.intellect)[0].id},trip=marchItinerary(view,c.id,route,a,'auto'),defender={units:camp.units,leader:camp.units[0]?.id,advisor:camp.units[0]?.id,morale:70};
    if(!Number.isFinite(trip.days)||trip.days>R.aiMaximumDays||c.grain<armySupplyCapacity(units)+budget.grainNeed||armySupplyCapacity(units)<foodConsumption(units.reduce((n,u)=>n+u.troops,0),units.reduce((n,u)=>n+u.wounded,0))*(trip.days*2+10))continue;
    const attack=assessCombatForce(a,{opponents:camp.units}),defense=assessCombatForce(defender,{opponents:units});if(attack.power<defense.power*R.aiAdvantage)continue;
    candidates.push({camp,days:trip.days,q:{cityId:c.id,officerIds:units.map(u=>u.id),leader:a.leader,advisor:a.advisor,target:camp.nodeId,banditTarget:camp.id,policy:'auto',...(route.length?{route}:{})}});break;
   }
  }
 }
 return candidates.sort((a,b)=>a.days-b.days||a.camp.id.localeCompare(b.camp.id));
 });
 for(const p of candidates){if(strategicDepartureError(s,{...p.q,faction}))continue;const error=launchExpedition(s,p.q,{scheduled:true,faction});if(!error){const a=s.armies.at(-1);return {armyId:a.id,campId:p.camp.id};}}
 return null;
}

export function planBanditExpedition(...args){return runDecisionModule('planBanditExpedition',args,()=>policy_planBanditExpedition(...args));}
