import {citySupplyCapacity,allocateSupply,supplyRoadKeys} from '../army-supply.mjs';
import {forecastArmySupply,localFoodUse,withCitySupplyQueries} from '../city-logistics.mjs';
import {dailyConsumption,supplyConnection} from '../strategic-campaign.mjs';
import {chosenRoad,movementPoints,roadDistance} from '../strategic-movement.mjs';
import {armyStrategicTrait} from '../strategic-traits.mjs';
import {cityIntelligence,intelligenceWorld} from '../strategic-vision.mjs';
import {activePlans,committedCityGrain} from '../strategic-intent.mjs';
import {diplomaticPassage,factionsHostile} from '../diplomacy-relations.mjs';
import {mapNode,isJunction} from '../road-network.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';
import {STRATEGIC_PLANNING_RULES as RULES} from '../data/design/strategic-planning-rules.mjs';
import {canProvisionOccupation} from './occupation-supply.mjs';

const limit=RULES.recovery.maximumForecastDays;
const unfunded=()=>({feasible:false,days:null,remaining:null,firstShortDay:null});

// Supply is settled before movement. Each sample is the day-opening position,
// including the actual road and progress on an unfinished first leg.
function marchDays(view,army,day,objective=null){
 let current={...army},positions=[];
 while(current.route.length&&positions.length<limit){
  const next=current.route[0],node=mapNode(view,next),last=next===objective&&current.route.length===1;
  if(!node||!isJunction(view,next)&&node.owner!==current.faction&&
   !(last&&(node.owner==='neutral'||factionsHostile(view,current.faction,node.owner)))&&
   !diplomaticPassage(view,current.faction,next,'military',null,current))break;
  const travel=current.travel,road=chosenRoad(view,current.location,next,travel?(travel.road||'main'):current.roadPolicy);
  if(!road||travel&&travel.to!==next)break;
  positions.push(current);
  const moving={...current,hunger:Math.max(0,current.hunger-1)};
  if(current.cooldownDay>day+positions.length-1){current=moving;continue;}
  const length=roadDistance(view,current.location,next),before=travel?.progress||0;
  moving.travel={from:current.location,to:next,road:road.id,terrain:road.terrain,progress:before};
  const speed=movementPoints(moving);
  if(!(speed>0))break;
  const progress=Math.min(length,Math.round((before+speed*length/road.cost)*1000)/1000);
  if(progress<=before&&before<length)break;
  if(moving.marchMode==='forced'&&progress>before){
   const rule=armyStrategicTrait(moving,'forcedMarch')?.strategic;
   if(rule&&moving.morale>=rule.minimum&&!moving.hunger)moving.morale=Math.max(0,moving.morale-rule.morale);
   if(!rule||moving.morale<rule.minimum||moving.hunger>0)moving.marchMode='normal';
  }
  if(progress>=length){
   moving.location=next;moving.travel=null;moving.route=current.route.slice(1);
  }else moving.travel.progress=progress;
  current=moving;
 }
 return {positions,end:current,arrived:!current.route.length};
}

function homewardDays(view,army,day,returnDepot){
 const home=returnDepot(army);
 if(!home)return null;
 let travel=army.travel,location=army.location;
 if(home.reverse&&travel){
  location=travel.to;
  travel={...travel,from:travel.to,to:travel.from,progress:Math.max(0,roadDistance(view,travel.from,travel.to)-travel.progress)};
 }
 const route=travel?[travel.to,...home.path]:home.path;
 const march=marchDays(view,{...army,location,travel,route,roadPolicy:'auto',target:home.c.id},day);
 return march.arrived&&march.end.location===home.c.id?march.positions:null;
}

function assessRoutes(s,army,{target,siegeDays,returnDepot,reviewDays}){
 const day=s.campaign.day,view=intelligenceWorld(s,army.faction);
 const outbound=marchDays(view,army,day,target.id),approachDays=outbound.positions.length;
 const reached=outbound.arrived&&outbound.end.location===target.id;
 const window=Math.ceil(siegeDays)+RULES.tempo.executionBufferDays;
 const approach=reached&&Number.isFinite(window)&&window>=0&&approachDays+window<=limit
  ?[...outbound.positions,...Array(window).fill(outbound.end)]:null;
 const now=homewardDays(view,army,day,returnDepot);
 let later=null;
 if(outbound.positions.length>reviewDays){
  const prefix=outbound.positions.slice(0,reviewDays),back=homewardDays(view,outbound.positions[reviewDays],day+reviewDays,returnDepot);
  if(back)later=[...prefix,...back];
 }
 const need=dailyConsumption(s,army),intel=cityIntelligence(s,target.id,army.faction);
 const conditional=!!approach&&canProvisionOccupation(s,army.faction,intel.data,need,{known:!!intel.data,observedDay:intel.day},day);
 let independent=null;
 if(approach&&!conditional){
  const back=homewardDays(view,outbound.end,day+approach.length,returnDepot);
  if(back)independent=[...approach,...back];
 }
 const schedules=[approach,now,later,independent].filter(path=>path&&path.length<=limit);
 const horizon=Math.max(0,...schedules.map(path=>path.length));
 const supplies=view.armies.filter(a=>!a.disbanded&&a.id!==army.id).map(a=>({
  army:a,need:dailyConsumption(view,a),link:supplyConnection(view,a)
 }));
 const other=forecastArmySupply(view,{days:horizon,supplies});
 const roadUse=Array.from({length:horizon},()=>new Map());
 for(const row of other.armies.filter(row=>row.link)){
  const keys=supplyRoadKeys(row.army,row.link);
  for(let i=0;i<horizon;i++)for(const key of keys)roadUse[i].set(key,(roadUse[i].get(key)||0)+row.daily[i]);
 }
 const ownIds=new Set(army.units.map(u=>u.id));
 const ownPlans=activePlans(s).filter(p=>p.faction===army.faction&&p.officerIds.every(id=>ownIds.has(id)));
 const depots=new Map(view.cities.filter(c=>c.owner===army.faction).map(c=>[c.id,{
  city:c,capacity:citySupplyCapacity(c,view),local:localFoodUse(c),reserved:(c.budget?.grainReserve||0)+committedCityGrain(s,c.id)-ownPlans.reduce((n,p)=>n+(p.reserves[c.id]||0),0)
 }]));
 const links=new Map();
 function linkAt(position){
  const endpoint=!position.travel&&position.location===target.id?target.id:null;
  const key=JSON.stringify([position.location,position.travel,endpoint]);
  if(!links.has(key))links.set(key,supplyConnection(view,position,{siegeEndpoint:endpoint}));
  return links.get(key);
 }
 function evaluate(path){
  if(!path||path.length>limit)return unfunded();
  // Observed traffic retains its supply claims and road usage. Only present
  // warehouse stock above city upkeep, explicit reserves and other orders is available.
  const stock=new Map();
  for(const [id,d] of depots){
   const otherDraw=other.cities[id].daily.slice(0,path.length).reduce((sum,n)=>sum+n,0);
   stock.set(id,Math.max(0,d.city.grain-d.reserved-d.local*(path.length+ECONOMY_RULES.budget.criticalFoodDays)-otherDraw));
  }
  let remaining=army.supply;
  for(let i=0;i<path.length;i++){
   const position=path[i],link=linkAt(position);
   if(link&&depots.has(link.source)){
    const id=link.source,budgets=new Map([[id,depots.get(id).capacity-other.cities[id].daily[i]]]),edges=new Map(roadUse[i]);
    const amount=allocateSupply({...position,supply:remaining},link,stock.get(id),budgets,edges);
    stock.set(id,stock.get(id)-amount);remaining+=amount;
   }
   if(remaining<need)return {feasible:false,days:path.length,remaining:0,firstShortDay:i+1};
   remaining-=need;
  }
  return {feasible:true,days:path.length,remaining,firstShortDay:null};
 }
 const advance=evaluate(approach);
 advance.approachDays=reached?approachDays:null;
 advance.funded=advance.feasible;
 advance.conditional=advance.funded&&conditional;
 advance.feasible=advance.funded&&(conditional||evaluate(independent).feasible);
 return {advance,retreat:evaluate(now),delayedRetreat:outbound.positions.length>reviewDays?evaluate(later):null};
}

export function reviewExpeditionSupply(s,army,options){
 return withCitySupplyQueries(s,()=>assessRoutes(s,army,options));
}
