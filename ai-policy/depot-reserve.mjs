import {cityBaseIncome} from '../city-income.mjs';
import {localFoodUse} from '../city-logistics.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';

// The initial local food reserve must already be in the warehouse.
// Only later garrison meals may rely on ordinary harvests, without a governor.
// A siege suspends production. No harvest is credited to expedition stock.
export function depotFoodFloor(view,c,days,leaving=new Set()){
 const local=localFoodUse(leaving.size?{...c,units:c.units.filter(u=>!leaving.has(u.id))}:c);
 const reserve=Math.min(days,ECONOMY_RULES.ai.foodReserveDays);
 if(days===reserve||!local||view.campaign.battles.some(b=>!b.settled&&b.kind==='siege'&&b.cityId===c.id))return days*local;
 const income=Math.floor(cityBaseIncome(view,c).grain/ECONOMY_RULES.budget.days);
 return reserve*local+(days-reserve)*Math.max(0,local-income);
}
