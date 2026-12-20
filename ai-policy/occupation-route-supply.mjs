// Occupation-only itinerary: real outward route and camp, no speculative depot.
import {dailyConsumption,supplyConnection} from '../campaign-supply.mjs';
import {citySupplyBudgets,forecastArmySupply} from '../city-logistics.mjs';
import {allocateSupply,citySupplyCapacity,supplyRoadKeys,armySupplyCapacity} from '../army-supply.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {committedCityGrain,activePlans} from '../strategic-intent.mjs';
import {STRATEGIC_PLANNING_RULES as RULES} from '../data/design/strategic-planning-rules.mjs';
import {marchDays} from './march-days.mjs';
import {depotFoodFloor} from './depot-reserve.mjs';

const scopes=new WeakMap();
export function withRouteSupplyQueries(s,evaluate){
 if(scopes.has(s))return evaluate();scopes.set(s,{views:new Map(),forecasts:new Map(),existing:new Map(),connections:new Map()});
 try{return evaluate();}finally{scopes.delete(s);}
}
export function forecastRouteSupply(s,army,path,days,{attack=false}={}){
 const scope=scopes.get(s),key=JSON.stringify([army.id,army.faction,army.location,army.roadPolicy,army.leader,army.morale,army.hunger,army.marchMode,army.cityForce?null:army.supplyCapacity,army.units.map(u=>[u.id,u.troops,u.wounded,u.type,u.equipment]),path,days,attack]);
 if(scope?.forecasts.has(key))return scope.forecasts.get(key);
 const result=forecastCoordinatedSupply(s,[{army,path,days,attack}]);
 scope?.forecasts.set(key,result);return result;
}

const unfunded=(delivered=0)=>({feasible:false,delivered,sourceRequirements:[]});
// The siege endpoint is open to military supply only after reaching camp.
// Granting passage earlier can route another column through the enemy city.
function connection(view,links,column,position){
 const siegeEndpoint=position===column.camp?column.objective:null;
 const key=column.key+JSON.stringify([position.location,position.travel,siegeEndpoint]);
 if(!links.has(key))links.set(key,supplyConnection(view,position,{siegeEndpoint}));
 return links.get(key);
}

export function forecastCoordinatedSupply(s,columns,{underway=false}={}){
 if(!columns.length)return unfunded();
 const faction=columns[0].army.faction,scope=scopes.get(s);
 const horizon=Math.max(...columns.map(c=>(c.delay??0)+Math.ceil(c.days)));
 if(!Number.isInteger(horizon)||horizon>RULES.recovery.maximumForecastDays||columns.some(c=>c.army.faction!==faction||!c.path||c.days<0||!Number.isInteger(c.delay??0)||c.delay<0))return unfunded();
 let view=scope?.views.get(faction);if(!view){view=intelligenceWorld(s,faction);scope?.views.set(faction,view);}
 const leaving=new Set(),loads=new Map(),rows=[];
 for(const {army,path,days,delay=0,attack=true} of columns){
  const id=army.location,objective=attack?path.at(-1):null;
  for(const u of army.units)leaving.add(u.id);
  const capacity=army.cityForce?armySupplyCapacity(army.units):army.supplyCapacity??armySupplyCapacity(army.units);
  const a=underway?army:{...army,id:'forecast:'+army.id,route:path,supplyCapacity:capacity,supply:capacity};
  const need=dailyConsumption(view,a),march=marchDays(view,a,view.campaign.day+delay,objective,{prospective:!underway&&attack});
  if(!march.arrived||march.positions.length>Math.ceil(days))return unfunded();
  if(!underway)loads.set(id,(loads.get(id)||0)+capacity+need*delay);
  const key=JSON.stringify([a.id,faction,a.units.map(u=>[u.id,u.troops])]);
  rows.push({key,id:a.id,need,stock:a.supply,delay,until:delay+Math.ceil(days),positions:march.positions,camp:march.end,objective});
 }

 // Keep all existing traffic and commitments. The current plan's load has
 // already been charged above, including the rations before a delayed start.
 // Marching columns now bring only their real remaining baggage. Remove
 // just those columns from the fixed-position forecast: the shared ledger
 // below charges their changing roads and demands once on each day.
 const moving=new Set(underway?rows.map(r=>r.id):[]);
 const existingKey=JSON.stringify([faction,horizon,...moving]);
 let existing=scope?.existing.get(existingKey);
 if(!existing){
  const supplies=citySupplyBudgets(view).filter(r=>!moving.has(r.army.id));
  existing=forecastArmySupply(view,{days:horizon,supplies});scope?.existing.set(existingKey,existing);
 }
 const ownPlans=activePlans(s).filter(p=>p.faction===faction&&p.officerIds.every(id=>leaving.has(id)));
 const depots=new Map();
 for(const c of view.cities.filter(c=>c.owner===faction)){
  const reserved=ownPlans.reduce((n,p)=>n+(p.reserves[c.id]||0),0);
  const committed=Math.max(0,committedCityGrain(s,c.id)-reserved);
  const stock=c.grain-depotFoodFloor(view,c,horizon+2,leaving)-(c.budget?.grainReserve||0)-existing.cities[c.id].grain-(loads.get(c.id)||0)-committed;
  if(stock<0&&loads.has(c.id))return unfunded();
  depots.set(c.id,{stock:Math.max(0,stock),capacity:citySupplyCapacity(c,view)});
 }
 for(const id of loads.keys())if(!depots.has(id))return unfunded();
 const roadUse=existing.armies.filter(r=>r.link).map(r=>({keys:supplyRoadKeys(r.army,r.link),daily:r.daily}));
 const required=new Map(),links=scope?.connections||new Map();
 let delivered=0;
 // Settle every column on the same day before advancing. Scarcer baggage
 // has priority, with shared daily road and city limits just as in play.
 for(let day=0;day<horizon;day++){
  const edges=new Map(),budgets=new Map();
  for(const r of roadUse)for(const key of r.keys)edges.set(key,(edges.get(key)||0)+r.daily[day]);
  const active=rows.filter(r=>day>=r.delay&&day<r.until);
  active.sort((a,b)=>a.stock/Math.max(1,a.need)-b.stock/Math.max(1,b.need)||a.id.localeCompare(b.id));
  for(const row of active){
   const position=row.positions[day-row.delay]||row.camp;
   const link=connection(view,links,row,position),depot=link&&depots.get(link.source);
   if(depot){
    const id=link.source;
    if(!budgets.has(id))budgets.set(id,depot.capacity-existing.cities[id].daily[day]);
    const amount=allocateSupply({...position,supply:row.stock},link,depot.stock,budgets,edges);
    depot.stock-=amount;row.stock+=amount;delivered+=amount;
    if(amount)required.set(id,(required.get(id)||0)+amount);
   }
   if(row.stock<row.need)return unfunded(delivered);
   row.stock-=row.need;
  }
 }
 return {feasible:true,delivered,sourceRequirements:[...required].map(([cityId,grain])=>({cityId,grain}))};
}
