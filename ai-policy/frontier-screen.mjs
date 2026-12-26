import {armySupplyCapacity} from '../army-supply.mjs';
import {citySupplyBudgets,forecastArmySupply} from '../city-logistics.mjs';
import {findCampaignRoute} from '../campaign-routes.mjs';
import {isJunction,mapNode} from '../road-network.mjs';
import {cityIntelligence,intelligenceWorld} from '../strategic-vision.mjs';
import {forecastRouteSupply} from '../strategic-route-supply.mjs';
import {factionsHostile,diplomaticProtection} from '../diplomacy-relations.mjs';
import {STRATEGIC_PLANNING_RULES as R} from '../data/design/strategic-planning-rules.mjs';
import {STRATEGIC_SUPPORT_RULES as SUPPORT} from '../data/design/strategic-support-rules.mjs';
import {CAMPAIGN_TIME} from '../campaign-calendar.mjs';
import {strategicCityBudget,plannedCombatForce} from './faction-assessment.mjs';
import {strategicPower,strategicTravelDays,strategicArrivalDays,foodUse} from './force-assessment.mjs';
import {macroDefenseThreats,neighbors} from './defense-threats.mjs';
import {cityDefense,besieged} from './departure.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';

const turn=CAMPAIGN_TIME.daysPerTurn;
const hasWar=(s,f,other)=>factionsHostile(s,f,other)&&!diplomaticProtection(s,f,other)&&!diplomaticProtection(s,other,f);
const blocked=a=>a.stage==='force'||a.stage==='carry';
const count=units=>units.reduce((n,u)=>n+u.troops,0);
const approaching=(view,id)=>view.armies.filter(a=>!a.disbanded&&(a.travel?a.travel.to===id:a.location===id));

// A stand-off is a repeated failed review of the same approach. One
// commitment occupies a junction and keeps the main body at home. It
// cannot declare war, reserve an unseen city or authorize an assault.
export function secureApproach(s,faction,context,{availableUnits,commandUnits,expeditionTiming}){
 const ai=s.campaign.ai,day=s.campaign.day,{trace,goal}=ai.factions[faction].strategy;
 if(context.critical||context.defenseShortfalls?.length||goal?.kind!=='develop'
  ||ai.supports.some(q=>q.faction===faction)||trace.length<5)return;
 // A recently cancelled march can still be regrouping. Don't spend its
 // reserves on a patrol while a real siege is still within reach.
 if(s.armies.some(a=>a.faction===faction&&!a.disbanded&&a.task==='回城补给')||ai.plans.some(p=>p.faction===faction&&day-p.updatedDay<=R.recovery.horizonDays))return;
 const current=trace.at(-1),recent=trace.slice(0,-1);
 if(recent.some(t=>t.admission.some(a=>a.stage==='guard'&&a.unitCount>0)))return;
 const view=intelligenceWorld(s,faction),pairs=new Map();
 for(const a of current.admission.filter(blocked)){
  const key=a.staging+'/'+a.target;
  if(pairs.has(key)||recent.slice(-6).filter(t=>t.admission.some(r=>blocked(r)&&r.staging===a.staging&&r.target===a.target)).length<4)continue;
  const c=mapNode(s,a.staging),intel=cityIntelligence(s,a.target,faction);
  if(!c||c.owner!==faction||!intel.data||day-intel.day>R.recovery.freshIntelligenceDays||!hasWar(s,faction,intel.owner)
   ||besieged(s,c.id)||macroDefenseThreats(s,c).length
   ||count(c.units)<2*R.tempo.columnUnits*ECONOMY_RULES.ai.cityTroopTarget)continue;
  const path=findCampaignRoute(view,c.id,a.target,faction);
  if(!path||path.length<2||!isJunction(view,path[0])||!path.slice(0,-1).every(id=>isJunction(view,id)))continue;
  const point=path[0];
  if(view.armies.some(b=>!b.disbanded&&(b.location===point||b.travel?.to===point)))continue;
  // Don't return the next detachment to the scene of a lost encounter.
  const last=view.campaign.battles.findLast(b=>b.settled&&b.cityId===point&&!b.banditCampId&&b.report?.stats.some(t=>t.faction===faction));
  const victor=last?.report.stats[last.report.winner];
  const opposition=victor&&victor.faction===intel.owner?Math.max(victor.remaining,last.report.stats.find(t=>t.faction===faction).initial):0;
  const strength=cityDefense(s,intel.data,faction);
  const near=neighbors(s,a.target);
  const field=context.ownCities.filter(x=>near.includes(x.id)&&!x.besieged).reduce((n,x)=>n+x.power,0);
  if(strength<15000||field<strength*1.05)continue;
  const distance=strategicTravelDays(view,plannedCombatForce(s,c,c.units),[point]);
  pairs.set(key,{c,target:a.target,point,strength,distance,opposition});
 }
 for(const {c,target,point,strength,opposition} of [...pairs.values()].sort((a,b)=>a.distance-b.distance||a.c.id.localeCompare(b.c.id))){
  const b=strategicCityBudget(s,c);
  if(c.gold<b.goldNeed||c.grain<b.grainNeed)continue;
  const units=[],limit=Math.floor(count(c.units)*.30);
  for(const u of availableUnits(s,c,{militaryRank:true})){
   if(count(units)+u.troops>limit||expeditionTiming(s,c.id,[u.id]).choice!=='now')continue;
   units.push(u);
   if(units.length===4)break;
  }
  for(;units.length>=2;units.pop()){
   const force=plannedCombatForce(s,c,units),days=strategicTravelDays(view,force,[point]);
   if(count(units)<=opposition||strategicPower(s,force)<strength*.12||!Number.isFinite(days)||days>SUPPORT.missionDays
    ||c.grain-b.grainNeed<armySupplyCapacity(units))continue;
   // A full return and the intervening planning interval must be covered
   // before departure, without promising captured stores or fresh income.
   if(!forecastRouteSupply(s,force,[point],2*days+turn,{attack:true}).feasible)continue;
   const reason='攻城连续受阻，分兵控制前沿路口，保留主力接应';
   if(!commandUnits(s,c,units,point,'guard',reason))continue;
   ai.supports.push({id:ai.nextSupportId++,faction,kind:'guard',target:point,battleId:null,
    officerIds:units.map(u=>u.id),createdDay:day,lastNeededDay:day,deadline:day+days+3*turn,front:target});
   current.admission.unshift({staging:c.id,target,stage:'guard',reason,unitCount:units.length,troops:count(units)});
   current.admission.length=Math.min(current.admission.length,R.candidateLimit*(R.forceVariants+1));
   return;
  }
 }
}

// At the next planning boundary a second, smaller group may cover a
// forward detachment facing a substantial garrison. Both draw from the
// same corridor. A scheduled departure or a late rescue is not cover.
export function coverApproach(s,q,armies,{availableUnits,commandUnits,expeditionTiming}){
 if(s.campaign.day!==q.createdDay+turn||armies.length!==1)return;
 const [lead]=armies,c=mapNode(s,lead.homeCity),view=intelligenceWorld(s,q.faction);
 if(!lead.travel||lead.travel.to!==q.target||!c||c.owner!==q.faction||besieged(s,c.id)
  ||macroDefenseThreats(s,c).length||lead.hunger||lead.supply<foodUse(lead.units)*turn)return;
 const intel=cityIntelligence(s,q.front,q.faction);
 if(!intel.data||!hasWar(s,q.faction,intel.owner)||s.campaign.day-intel.day>R.recovery.freshIntelligenceDays)return;
 // The first force to clear a camp must carry the loot home. A second
 // column cannot rely on finding it there. Use only our own observations.
 if(view.campaign.bandits?.camps.some(c=>c.nodeId===q.target&&c.clearedDay===null))return;
 const foes=approaching(view,q.target).filter(a=>factionsHostile(s,q.faction,a.faction));
 const contact=Math.min(...foes.map(a=>strategicArrivalDays(view,a,q.target)));
 if(!foes.length&&cityDefense(s,intel.data,q.faction)<2*strategicPower(s,lead))return;
 const budget=strategicCityBudget(s,c),units=[],men=count(lead.units),limit=Math.min(men,(count(c.units)-men)/2);
 if(c.gold<budget.goldNeed||limit<1)return;
 for(const u of availableUnits(s,c,{militaryRank:true})){
  if(count(units)+u.troops>limit||expeditionTiming(s,c.id,[u.id]).choice!=='now')continue;
  units.push(u);if(units.length===3)break;
 }
 for(;units.length;units.pop()){
  const force=plannedCombatForce(s,c,units),days=strategicTravelDays(view,force,[q.target]);
  if(days>contact+R.opposition.minimumBattleDays||days+turn>q.deadline-s.campaign.day
   ||c.grain-budget.grainNeed<armySupplyCapacity(units)
   ||!forecastRouteSupply(s,force,[q.target],2*days+turn,{attack:true}).feasible)continue;
  if(commandUnits(s,c,units,q.target,'guard','前锋接近敌军重镇，复核同路余粮后分批接应')){
   q.officerIds.push(...units.map(u=>u.id));return;
  }
 }
}

export function outmatchedAtApproach(s,q,armies){
 const view=intelligenceWorld(s,q.faction);
 const foes=approaching(view,q.target).filter(a=>factionsHostile(s,q.faction,a.faction));
 if(!foes.length)return false;
 const contact=Math.min(...foes.map(a=>strategicArrivalDays(view,a,q.target)));
 const covering=armies.filter(a=>!a.disbanded&&(a.travel?a.target===q.target:a.location===q.target)
  &&strategicArrivalDays(view,a,q.target)<=contact+R.opposition.minimumBattleDays);
 const strength=covering.reduce((n,a)=>n+strategicPower(s,a),0),enemy=foes.reduce((n,a)=>n+strategicPower(view,a),0);
 return enemy>strength*1.25;
}

export function holdApproach(s,q,armies){
 if(!armies.length)return false;
 // Keep ownership through battle settlement, even past the review deadline.
 if(s.campaign.battles.some(b=>!b.settled&&armies.some(a=>b.armyIds.includes(a.id))))return true;
 if(s.campaign.day>=q.deadline)return false;
 const view=intelligenceWorld(s,q.faction),front=mapNode(view,q.front);
 if(!front||!hasWar(s,q.faction,front.owner))return false;
 if(outmatchedAtApproach(s,q,armies))return false;
 let forecast;
 return armies.every(a=>{
  const c=mapNode(s,a.homeCity);
  if(c?.owner!==q.faction||besieged(s,c.id)||a.hunger||a.task==='回城补给')return false;
  if(a.travel)return a.target===q.target;
  // Baggage alone can cover a short trip. For a longer trip require a
  // funded delivery forecast, including competition for the same road,
  // that leaves enough on hand to go home even if the link is then cut.
  if(a.location!==q.target)return false;
  const back=strategicTravelDays(view,a,[c.id]);
  const use=foodUse(a.units);
  if(a.supply>=use*(back+turn))return true;
  // Observed enemies can block the route, but their private stores are
  // unknown and cannot fund or draw on this faction's depots.
  forecast??=forecastArmySupply(view,{days:turn,funded:true,supplies:citySupplyBudgets(view,{funded:true,faction:q.faction})});
  const row=forecast.armies.find(x=>x.army.id===a.id);
  return row&&!row.unfed&&row.stock>=use*(back+R.opposition.minimumBattleDays);
 });
}
