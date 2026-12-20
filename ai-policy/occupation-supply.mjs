import {forecastRouteSupply,forecastCoordinatedSupply} from '../strategic-route-supply.mjs';
import {cityCaptureResources} from '../city-resources.mjs';
import {STRATEGIC_PLANNING_RULES as R} from '../data/design/strategic-planning-rules.mjs';
import {foodConsumption} from '../army-supply.mjs';
import {cityBaseIncome} from '../economy.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {dailyConsumption} from '../campaign-supply.mjs';
import {forecastRouteSupply as forecastOutbound,forecastCoordinatedSupply as forecastOutboundColumns} from './occupation-route-supply.mjs';

// Only a successful occupation can release these stores. Route funding is
// settled separately from current baggage and friendly warehouses.
export function canProvisionOccupation(s,faction,target,use,intelligence,day){
 const fresh=intelligence.known&&intelligence.observedDay!==null&&day-intelligence.observedDay<=R.recovery.freshIntelligenceDays;
 if(!fresh||!target)return false;
 const retained=cityCaptureResources(target).retained.grain;
 const production=Math.floor(cityBaseIncome(intelligenceWorld(s,faction),target).grain*R.recovery.horizonDays/10*.25);
 return retained+production>=use*R.recovery.horizonDays;
}

// First check the independent home-funded round trip. If that is impossible,
// a known provisioned objective may support an occupation operation instead.
// Real current depots must cover approach, estimated siege AND a full extra
// execution window. Conditional stores only justify the subsequent stay; they
// never appear in the route allocator, action budget or opening baggage.
export function occupationSupply(s,{force,path,target,columns,approachDays,siegeDays,intelligence,day}){
 const roundDays=approachDays*2+siegeDays+2;
 const forecast=(days,round)=>columns
  ?(round?forecastCoordinatedSupply:forecastOutboundColumns)(s,columns.map(c=>({army:c.force,path:c.route,days:round?c.days*2+siegeDays+2:days-(approachDays-c.days),delay:approachDays-c.days})))
  :(round?forecastRouteSupply:forecastOutbound)(s,force,path,days,{attack:true});
 const full=forecast(roundDays,true);
 if(full.feasible)return {supply:full,days:roundDays,conditional:false};
 const use=foodConsumption(force.units.reduce((n,u)=>n+u.troops,0),force.units.reduce((n,u)=>n+u.wounded,0));
 const days=approachDays+siegeDays+R.tempo.executionBufferDays;
 if(days>=roundDays||!canProvisionOccupation(s,force.faction,target,use,intelligence,day))return {supply:full,days:roundDays,conditional:false};
 const outbound=forecast(days,false);
 return outbound.feasible?{supply:outbound,days,conditional:true}:{supply:full,days:roundDays,conditional:false};
}

export function jointAdvanceFunded(s,armies,intel,approachDays,siegeDays){
 const day=s.campaign.day,use=armies.reduce((n,a)=>n+dailyConsumption(s,a),0);
 if(!canProvisionOccupation(s,armies[0].faction,intel.data,use,{known:!!intel.data,observedDay:intel.day},day))return false;
 const days=approachDays+siegeDays+R.tempo.executionBufferDays;
 return forecastOutboundColumns(s,armies.map(army=>({army,path:army.route,days})),{underway:true}).feasible;
}
