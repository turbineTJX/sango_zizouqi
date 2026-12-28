import {cityBudget} from '../city-budget.mjs';
import {citySupplyBudgets,forecastArmySupply} from '../city-logistics.mjs';
import {withPlanningQueries} from '../planning-queries.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';
import {rankOfficerCandidates,compareRecommendations} from '../officer-recommendation.mjs';
import {readQueryCache} from '../read-query-scope.mjs';
import {cityForce} from '../city-units.mjs';
import {residentOfficer} from '../city-personnel.mjs';
import {cityFoodReserve} from '../domestic-state.mjs';
import {strategyTraits} from '../officer-strategy.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {factionLord,cityReserve} from '../talent-core.mjs';
import {offensivePlans,plannedGrain} from '../strategic-intent.mjs';
import {FACTION_STRATEGIES} from './faction-methods.mjs';

const OFFENSIVE=ECONOMY_RULES.ai.offensive;
export const ownArmy=(s,f,id)=>s.armies.find(a=>a.faction===f&&!a.disbanded&&a.units.some(u=>u.id===id));
export function plannedCombatForce(s,c,units){
 // The same officers appear in many prefixes and columns. Rank individual
 // candidates once per city and read scope, never by officer id alone.
 function role(key){
  const request={task:'role',role:key,city:c.id};
  const cities=readQueryCache(s,'planned-role-'+key);
  if(!cities)return rankOfficerCandidates(s,units,request)[0]?.unit.id;
  if(!cities.has(c))cities.set(c,new Map());
  const rows=cities.get(c);
  let best;
  for(const u of units){
   if(!rows.has(u))rows.set(u,rankOfficerCandidates(s,[u],request)[0]);
   const row=rows.get(u);
   if(!best||compareRecommendations(row,best)<0)best=row;
  }
  return best?.unit.id;
 }
 return {...cityForce(c),units,leader:role('leader'),advisor:role('advisor')};
}
export function factionStrategicProfile(s,faction){
 const id=factionLord(s,faction),lord=residentOfficer(s,id)?.unit||ownArmy(s,faction,id)?.units.find(u=>u.id===id)||OFFICER_BY_ID[id];
 const stat=key=>Math.max(0,Math.min(100,lord?.[key]??50));
 const disposition=[1,2].includes(lord?.personality)?'cautious':lord?.personality===4?'bold':'balanced';
 const judgment=stat('leadership')*OFFENSIVE.judgmentLeadershipWeight+stat('intellect')*(1-OFFENSIVE.judgmentLeadershipWeight);
 const approach=s.campaign.ai?.factions?.[faction]?.approach??'balanced';
 const style=FACTION_STRATEGIES[approach]?.style||disposition;
 // Army and garrison records carry combat stats only. Read the ruler's
 // preferences from this campaign's active officer catalogue in every post.
 const ruler=OFFICER_BY_ID[id]??lord;
 return {lordId:id,traits:strategyTraits(ruler),manualTraits:!!ruler?.strategyTraits,scenarioId:s.campaign.scenarioId,name:lord?.name||'君主',personality:[1,2,3,4].includes(lord?.personality)?lord.personality:3,leadership:stat('leadership'),intellect:stat('intellect'),politics:stat('politics'),style,approach,judgment,errorBound:(1-judgment/100)*OFFENSIVE.maxEstimateError,developmentWeight:.75+stat('politics')/100};
}
export function occupationRoster(s,c){
 const outgoing=s.campaign.domestic.orders.filter(q=>q.faction===c.owner&&q.cityId===c.id&&q.target!==c.id&&['transfer','expedition','march'].includes(q.kind));
 const leaving=new Set([...outgoing,...offensivePlans(s).filter(p=>p.faction===c.owner)].flatMap(p=>p.officerIds));
 return c.units.filter(u=>!u.mission&&!leaving.has(u.id));
}
export function strategicCityBudget(s,c,options={}){
 return withPlanningQueries(s,()=>{
  const {supplies=citySupplyBudgets(s),supplyForecast=forecastArmySupply(s,{supplies})}=options;
  const budget=cityBudget(s,c,{supplies,supplyForecast,workPolicy:'essential'});
  return {budget,goldNeed:Math.ceil(Math.max(cityReserve(s,c),budget.costs.gold+budget.reserve.gold)),grainNeed:Math.ceil(Math.max(2500,cityFoodReserve(s,c,ECONOMY_RULES.ai.foodReserveDays)+plannedGrain(s,c.id)+c.budget.grainReserve))};
 });
}
