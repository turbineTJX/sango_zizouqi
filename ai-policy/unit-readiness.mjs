import {troopCapacity} from '../troop-capacity.mjs';
import {MIN_UNIT_TROOPS} from '../troop-allocation.mjs';
import {foodConsumption} from '../army-supply.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';
import {STRATEGIC_PLANNING_RULES as PLANNING} from '../data/design/strategic-planning-rules.mjs';

// Ordinary formations prepare half strength, rounded up in half-detachments.
// A quiet rear keeps the legal minimum. A specific front assignment may fill
// all remaining places. None of these targets is a condition for departure.
export function readyStrength(unit,{rear=false,assigned=false}={}){
 const capacity=troopCapacity(unit);
 if(assigned)return capacity;
 const ordinary=Math.ceil(Math.ceil(capacity/MIN_UNIT_TROOPS)*MIN_UNIT_TROOPS/2);
 return Math.min(capacity,rear?MIN_UNIT_TROOPS:Math.max(MIN_UNIT_TROOPS,ordinary));
}

export const musterReserve=()=>MIN_UNIT_TROOPS*PLANNING.tempo.campaignUnits;

// Invert the actual daily food rule, including its rounding. A single allowance
// covers every group drawing from the same store in this planning review.
export function fedRecruits(grain,limit){
 const daily=Math.floor(Math.max(0,grain)/ECONOMY_RULES.ai.recruitReserveDays);
 let lo=0,hi=Math.max(0,Math.floor(limit));
 if(foodConsumption(hi)<=daily)return hi;
 while(lo<hi){
  const mid=Math.ceil((lo+hi)/2);
  if(foodConsumption(mid)<=daily)lo=mid;
  else hi=mid-1;
 }
 return lo;
}
