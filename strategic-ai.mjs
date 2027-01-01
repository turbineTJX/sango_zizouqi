import {actionStyle} from './officer-strategy.mjs';
import {runDecisionModule,recordFactionMethod} from './ai-policy/action-runtime.mjs';
import {occupationPayoff} from './ai-policy/campaign-payoff.mjs';
import {scoreCapturePurpose,purposeReason} from './ai-policy/action-purpose.mjs';
import {jointFormations} from './ai-policy/army-formations.mjs';
import {complementaryColumns} from './ai-policy/assault-columns.mjs';
import {addPostApproaches,throughOwnPosts} from './ai-policy/frontier-routes.mjs';
import {recallConflictingGifts,reviewCampaignTruces} from './ai-policy/diplomatic-purpose.mjs';
import {reconcileDiplomaticOrigins} from './ai-policy/diplomatic-handoff.mjs';
import {operationObservationContext,rememberOperationObservation} from './ai-policy/operation-observation.mjs';
import {queuedSupplyCompatible} from './ai-policy/queued-supply.mjs';
import {troopCapacity,MAX_ARMY_UNITS} from './troop-capacity.mjs';
import {reliefPosts} from './war-recovery.mjs';
import {MIN_UNIT_TROOPS} from './troop-allocation.mjs';
import {readyStrength,musterReserve,fedRecruits} from './ai-policy/unit-readiness.mjs';
import {withFactionTask,frontlineMissions,frontlineCompatible,transferFrontlineToConcentration,reviewFrontlineMissions,handoffFrontlineToPlan,coordinationPairs,closeFrontlineMission,assignFrontlineDuty,captureMethod} from './ai-policy/faction-coordination.mjs';
import {rearOperatingSurplus,mayReleaseRearWorker,frontlineDemand} from './ai-policy/faction-demand.mjs';
import {newCoordination,validateCoordination} from './ai-policy/chronicle.mjs';
import {musterMacroDefense,reviewMacroDefense,waitingForCityRelief} from './ai-policy/macro-defense.mjs';
import {cityFoodRelief,planCommitsCityResources} from './ai-policy/food-relief.mjs';
import {closeConcentration,activeConcentration,adoptConcentration,progressConcentrations,validateConcentrations} from './strategic-concentration.mjs';
import {planBanditExpedition} from './ai-policy/bandit-expedition.mjs';
import {isAITurnStart} from './ai-turn.mjs';
import {gateDurability} from './building-durability.mjs';
import {armySupplyCapacity} from './army-supply.mjs';
import {cityBudget} from './city-budget.mjs';
import {citySupplyBudgets,forecastArmySupply,cityFoodRequirement,localFoodUse,withCitySupplyQueries,sharePersonnelSupplyRoutes} from './city-logistics.mjs';
import {economicStaffingError,cityNeedsAgriculture,cityNeedsCommerce,sustainableRecruitment} from './economy.mjs';
import {cityWoundedRecovery} from './city-wounded.mjs';
import {domesticStaffing} from './domestic-staffing.mjs';
import {personnelCityBorder,personnelCityRole,personnelCityProfile,staffingDepartureError,personnelRoleScore} from './strategic-personnel.mjs';
import {personnelRouteDays} from './personnel-journey.mjs';
import {troopTypes,equipmentTypes,canEquip,equipmentCost} from './troop-equipment.mjs';
import {cityIntelligence,cityObservation,visionEnabled,cityVisible,intelligenceWorld,withIntelligenceQueries,supplyRoutingWorld} from './strategic-vision.mjs';
import {planStrategicScouting,waitingForStrategicScout} from './strategic-scouting-ai.mjs';
import {formingCommand,hanFront,frontierProfile} from './ai-policy/han-fronts.mjs';
import {committedAssaultHolds,frontierPreference,regionalPreference,validApproach} from './ai-policy/faction-methods.mjs';
import {scoutAssignment} from './scouting-state.mjs';
import {MOVEMENT_RULES} from './data/design/movement-rules.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {trainingCost,trainingRate,affordableTraining} from './troop-training.mjs';
import {changeCityTroop,equipCityUnit,prepareCityUnits,disbandCityUnits,recruitLocalUnits} from './campaign-muster.mjs';
import {marchItinerary,chosenRoad,roadCost,roadDistance,remainingMarchDays,validMapRoute} from './strategic-movement.mjs';
import {adjacentCityPath,isJunction,inheritRoadQueries,mapNode as town} from './road-network.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {cityCaptureResources,grainCapacity} from './city-resources.mjs';
import {DIRECTION_STATS} from './domestic-designs.mjs';
import {CAMPAIGN_TIME} from './combat-rules.mjs';
import {isAIControlled} from './player-faction.mjs';
import {rankOfficerCandidates} from './officer-recommendation.mjs';
import {cityForce} from './city-units.mjs';
import {cityPersonnel,residentOfficer} from './city-personnel.mjs';
import {canTrain,canRefill,assignmentFor,pendingDomesticOrder,reservedMen,cityFoodReserve} from './domestic-state.mjs';
import {DIRECTIONS,ACTIONS} from './domestic-designs.mjs';
import {removeDomesticOrder} from './domestic-appointments.mjs';
import {campaignFactions} from './revolt-state.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {armyWaitingOrder,CAMPAIGN,armyBattle as fighting} from './campaign-state.mjs';
import {requestFactionOrder} from './strategic-orders.mjs';
import {lightReliefOfficers} from './ai-policy/light-defense-relief.mjs';
import {findCampaignRoute} from './campaign-routes.mjs';
import {orderCampaignArmy,consolidateCityArmies,expeditionError} from './campaign-armies.mjs';
import {campaignBattleSide,campaignBattleTerrain} from './campaign-battlefield.mjs';
import {factionLord} from './talent-core.mjs';
import {withPlanningQueries} from './planning-queries.mjs';
import {readQueryCache} from './read-query-scope.mjs';
import {orderedDomesticRules} from './ai-policy/rule-match.mjs';
import {inheritMetropolitanTopology} from './metropolitan-areas.mjs';
import {activePlans,offensivePlans,plannedOfficer,plannedGrain,plannedCargo} from './strategic-intent.mjs';
import {factionsHostile,diplomaticAssignment,diplomaticProtection,diplomaticPassage} from './diplomacy-relations.mjs';
import {diplomaticActionUnlocked} from './diplomatic-access.mjs';
import {isMainCity} from './city-classification.mjs';
import {declareDiplomaticWar} from './diplomatic-operations.mjs';
import {diplomaticRoute} from './diplomatic-travel.mjs';
import {planStrategicSupport} from './strategic-support-ai.mjs';
import {secureApproach} from './ai-policy/frontier-screen.mjs';
import {STRATEGIC_SUPPORT_RULES as SUPPORT} from './data/design/strategic-support-rules.mjs';
import {hasStrategicTrait,armyStrategicTrait} from './strategic-traits.mjs';
import {assessRecoveryCapacity,recoveryCityFacts} from './ai-policy/pool-recovery.mjs';
import {blockedOperation,fundedOperationAdvantage} from './ai-policy/operation-risk.mjs';
import {occupationSupply,jointAdvanceFunded} from './ai-policy/occupation-supply.mjs';
import {reviewExpeditionSupply} from './ai-policy/expedition-march-supply.mjs';
import {cityBaseIncome as observedBaseIncome} from './city-income.mjs';
import {withRouteSupplyQueries as withOccupationSupplyQueries} from './ai-policy/occupation-route-supply.mjs';
import {strategicContext,victoryContext} from './strategic-context.mjs';
import {recoveryAdvantageRequirement,continuationAdvantageRequirement,recoveryFailureReason,addRecoveryRequirements} from './strategic-recovery.mjs';
import {drawFactionTemperament,temperamentTolerance,temperamentAdvantage,validTemperament} from './strategic-temperament.mjs';
import {assessWarTempo} from './ai-policy/force-scale.mjs';
import {planVictoryStrategy,emptyVictoryValue,victoryValueReason} from './strategic-victory.mjs';
import {newFactionStrategy,chooseFactionStrategy,constrainedFront} from './strategic-policy.mjs';
import {captureTasks,updateCaptureTasks,validateCaptureTasks,validateFactionStrategy,validMilitaryEvidence} from './strategic-planner.mjs';
import {STRATEGIC_PLANNING_RULES as PLANNING} from './data/design/strategic-planning-rules.mjs';
import {forecastStrategicPreparation} from './strategic-forecast.mjs';
import {runStrategicAlgorithm,strategicAlgorithmProfile} from './strategic-algorithms.mjs';
import {manageArmyManagementAI} from './strategic-management-ai.mjs';
import {staffingOfficer,progressStrategicStaffing,validateStrategicStaffing} from './strategic-staffing.mjs';
import {forecastRouteSupply,withRouteSupplyQueries} from './strategic-route-supply.mjs';
import {rememberedGarrison,assessStrategicOpposition} from './strategic-opposition.mjs';
import {assessCombatForce,createCombatReview,estimateCombatLossFraction} from './strategic-combat-assessment.mjs';
import {foodUse,dailyGateDamage,strategicPower,strategicCapabilities,strategicTravelDays,strategicArrivalDays} from './ai-policy/force-assessment.mjs';
import {safeStrategicTransportRoute} from './ai-policy/transport-route.mjs';
import {STYLES,style,neighbors,forces,observeStrategicThreat,reserveNeed} from './ai-policy/defense-threats.mjs';
import {ownArmy,plannedCombatForce,factionStrategicProfile,occupationRoster,strategicCityBudget} from './ai-policy/faction-assessment.mjs';
import {besieged,cityDefense,occupationGuardReady,insufficientDepartureGuard,strategicDepartureError} from './ai-policy/departure.mjs';

export {strategicPower,strategicCapabilities,strategicTravelDays,strategicArrivalDays} from './ai-policy/force-assessment.mjs';
export {safeStrategicTransportRoute} from './ai-policy/transport-route.mjs';
export {observeStrategicThreat} from './ai-policy/defense-threats.mjs';
export {plannedCombatForce,factionStrategicProfile,occupationRoster,strategicCityBudget} from './ai-policy/faction-assessment.mjs';
export {strategicDepartureError} from './ai-policy/departure.mjs';

const OFFENSIVE=ECONOMY_RULES.ai.offensive;
export const STRATEGIC_AI=Object.freeze({version:23,attackRatio:1.7,foodDays:5});
const offensivePolicy=(s,f)=>{const p=OFFENSIVE.styles[s.campaign.ai?.factions[f]?.style||'balanced'];return s.campaign.ai?.algorithms.selector==='faction-methods-v1'?{...p,minimumValue:0}:p;};
const recovered=u=>u.wounded/Math.max(1,u.troops+u.wounded)<=OFFENSIVE.maxWoundedShare;
const homeFood=(s,c)=>Math.max(2500,cityFoodReserve(s,c,OFFENSIVE.homeFoodDays));
const busy=(s,id,allowStaffing=false,ignoreConcentration=false)=>!!scoutAssignment(s,id)||!!pendingDomesticOrder(s,id)||!!diplomaticAssignment(s,id)||plannedOfficer(s,id,{ignoreConcentration})||!allowStaffing&&staffingOfficer(s,id);
function observedCity(s,c,faction){
 if(!visionEnabled(s)||c.owner===faction)return c;
 const i=cityIntelligence(s,c.id,faction);if(i.data)return i.data;
 const known=cityObservation(s,c.id,faction);
 return {...known,grain:0,commerce:1,buildings:{walls:{[known.id]:{hp:MOVEMENT_RULES.vision.unknownGateHp,maxHp:MOVEMENT_RULES.vision.unknownGateHp}}}};
}
// The view, including its dated reports, stays fixed throughout a review.
function observedForces(view){
 const cache=readQueryCache(view,'observed-forces');
 if(!cache)return forces(view);
 if(!cache.has('roster'))cache.set('roster',forces(view));
 return cache.get('roster');
}
function occupationCounterRisk(s,view,faction,target,opposition,deadline,powers){
 const fought=new Set([...opposition.reinforcements,...opposition.contenders].map(r=>r.id));
 const late=new Map(opposition.lateArrivals.map(r=>[r.id,r]));
 const adjacent=new Set(neighbors(view,target.id)),byFaction={},immediate={};
 for(const e of observedForces(view)){
  if(e.faction===faction||e.faction==='neutral'||fought.has(e.id)||(!e.travel&&e.location===target.id))continue;
  if(e.faction!==target.owner&&!factionsHostile(s,e.faction,faction))continue;
  if(view.campaign.battles.some(b=>!b.settled&&b.armyIds.includes(e.id)))continue;
  const next=e.travel?.to||e.location,known=late.get(e.id);
  if(!known&&next!==target.id&&!adjacent.has(next))continue;
  const eta=known?.eta??(arrivalDays(view,e,target.id)+(e.cityForce?PLANNING.opposition.cityResponseDays:0));
  if(!Number.isFinite(eta)||eta>deadline)continue;
  if(powers&&!powers.has(e))powers.set(e,strategicPower(view,e));
  const available=(powers?powers.get(e):strategicPower(view,e))*(e.cityForce?1-style(s,faction).reserve:1);
  byFaction[e.faction]=(byFaction[e.faction]||0)+available;
  // A response within the contact window leaves no time for a trip home
  // to refill. Its estimated strength already retains its own home reserve.
  if(known)immediate[e.faction]=(immediate[e.faction]||0)+known.power;
 }
 const estimate=groups=>estimateStrategicEnemy(s,faction,target.id,Math.max(0,...Object.values(groups)));
 return {counterEstimate:estimate(byFaction),immediateCounter:estimate(immediate)};
}
function canHoldAfterCapture(survivors,peripheral,immediate,policy){
 return survivors>=Math.max(peripheral,immediate*policy.ratio);
}
function observedOpponents(view,target,opposition){
 const ids=new Set([...opposition.reinforcements,...opposition.contenders].map(r=>r.id));
 const known=rememberedGarrison(view,target).flatMap(r=>r.army?.units||[]);
 return observedForces(view).filter(a=>a.location===target.id&&!a.travel||ids.has(a.id)).flatMap(a=>a.units).concat(known);
}
const perceivedRoute=(s,from,to,faction)=>findCampaignRoute(supplyRoutingWorld(s,faction,{blockadesOnly:true}),from,to,faction);
function assaultTravelDays(s,force,target){
 if(!isMainCity(town(s,target))||!isMainCity(town(s,force.location)))return strategicTravelDays(s,force,[target]);
 const route=perceivedRoute(s,force.location,target,force.faction);
 if(!route)return Infinity;
 return strategicTravelDays(s,force,throughOwnPosts(s,force.faction,route)?route:[target]);
}
// A stable, bounded assessment error, not a combat bonus or a rerolled daily die.
// Own resources, legal routes and physical presence are always checked exactly.
export function estimateStrategicEnemy(s,faction,targetId,power){
 const profile=factionStrategicProfile(s,faction);let hash=2166136261;
 for(const char of `${profile.lordId}:${targetId}`)hash=Math.imul(hash^char.charCodeAt(0),16777619)>>>0;
 return power*(1+(hash/4294967295*2-1)*profile.errorBound);
}
// The required garrison depends on the home city and prospective opponent,
// not on which officers a proposed column takes. Reassess the remainder below.
function departureDefense(s,c,prospectiveFaction){
 const cities=readQueryCache(s,'departure-defense');
 const values=cities?.get(c)??new Map();
 if(!values.has(prospectiveFaction)){
  values.set(prospectiveFaction,Math.max(0,reserveNeed(s,c,observeStrategicThreat(s,c,{prospectiveFaction}))));
  cities?.set(c,values);
 }
 return values.get(prospectiveFaction);
}
// Game adapter: measure own resources and lawful observations once. Algorithms
// receive detached values; shared admission rules retain the final veto.
export function offensiveFacts(s,proposal){
 return measureOffensive(s,proposal);
}
function offensiveFront(s,{faction,staging,target,groups,assaultDays,siegeDays,columns=null},review){
 target=observedCity(s,target,faction);const view=intelligenceWorld(s,faction);
 const units=groups.flatMap(g=>g.units),force=plannedCombatForce(s,staging,units),terrain=campaignBattleTerrain(s,staging.id,target.id);
 const assembly=columns?0:Math.max(0,...groups.map(g=>g.days));
 const gateDays=Math.max(siegeDays,2,Math.ceil(gateDurability(target).hp/Math.max(1,dailyGateDamage(units,review?.gateDamage))));
 const matchup={opponents:units,terrain,review:review?.combat};
 const opposition=assessStrategicOpposition(s,{faction,target,approachDays:assembly+assaultDays,siegeDays:gateDays,power:(v,a)=>strategicPower(v,a,matchup),arrivalDays});
 const assessment=assessCombatForce(force,{opponents:observedOpponents(view,target,opposition),terrain,review:review?.combat});
 siegeDays=opposition.total===0?0:gateDays;
 const defense=estimateStrategicEnemy(s,faction,target.id,opposition.total);
 const intel=cityIntelligence(s,target.id,faction),intelligence={known:!!intel.data,visible:intel.visible,observedDay:intel.day},day=s.campaign.day;
 const logistics=occupationSupply(s,{force:{...cityForce(staging),units},path:perceivedRoute(view,staging.id,target.id,faction),target,columns,approachDays:assaultDays,siegeDays,intelligence,day});
 return {target,view,units,assembly,siegeDays,opposition,assessment,defense,intelligence,day,logistics};
}
function measureOffensive(s,proposal,review=null,front=offensiveFront(s,proposal,review)){
 const {faction,staging,groups,assaultDays,columns=null,victoryAssessment=null,context=null}=proposal;
 const {target,view,units,assembly,siegeDays,opposition,assessment,defense,intelligence,logistics}=front;
 const profile=factionStrategicProfile(s,faction),selected=new Set(units.map(u=>u.id)),supply=logistics.supply;
 const counter=occupationCounterRisk(s,view,faction,target,opposition,assembly+assaultDays+siegeDays+PLANNING.assemblyDays,review?.counterPowers);
 const budget=c=>review?review.budget(c):strategicCityBudget(s,c);
 const sources=groups.map(g=>({
  cityId:g.c.id,men:g.units.reduce((n,u)=>n+u.troops,0),days:g.days,foodUse:foodUse(g.units),carry:armySupplyCapacity(g.units),
  manpower:g.c.manpower-reservedMen(g.c)-plannedCargo(s,g.c.id,'manpower'),gold:g.c.gold-budget(g.c).goldNeed,
  remainingPower:review?review.remainingPower(g):strategicPower(s,cityForce({...g.c,units:g.c.units.filter(u=>!selected.has(u.id))})),defenseNeed:departureDefense(s,g.c,target.owner),
  staffingError:economicStaffingError(s,g.c,g.units.map(u=>u.id))||null}));
 const victoryValue=(victoryAssessment||planVictoryStrategy(victoryContext(s,faction,view),s.campaign.ai?.factions[faction]?.strategy.victory)).targets[target.id]||emptyVictoryValue();
 const sourceSupply=!!columns||groups.every(g=>forecastRouteSupply(s,{...cityForce(g.c),units:g.units},perceivedRoute(view,g.c.id,staging.id,faction),g.days+2).feasible);
 const ownContext=context||strategicContext(s,faction),duration=assembly+assaultDays*2+siegeDays+2;
 // A centrally assembled army actually returns to the staging depot. Assess
 // that same depot before gathering, rather than borrowing all source budgets.
 const recoveryGroups=columns?groups:[{c:staging,units}],arrivals=columns?[]:units.filter(u=>!staging.units.some(v=>v.id===u.id));
 const recoveryInputs={day:s.campaign.day,returnDays:duration,cities:recoveryGroups.map(g=>({
  ...(review?review.recovery(g):recoveryCityFacts(s,g.c,g.units,budget(g.c),ownContext)),
  manpower:Math.max(0,g.c.manpower-reservedMen(g.c)-plannedCargo(s,g.c.id,'manpower')),
  trainingRate:g.units.reduce((n,u)=>n+u.troops*trainingRate(u,g.c),0)/Math.max(1,g.units.reduce((n,u)=>n+u.troops,0))}))};
 // Admission must retain the same departure load as daily execution. An
 // existing plan already reserves that load through cityBudget; a candidate
 // must subtract its prospective load once, without spending it or counting
 // an existing reservation a second time.
 for(const [i,g]of recoveryGroups.entries()){
  const carry=armySupplyCapacity(g.units),committed=activePlans(s).filter(p=>p.officerIds.some(id=>selected.has(id))).reduce((n,p)=>n+(p.reserves[g.c.id]||0),0);
  const depot=recoveryInputs.cities[i];
  depot.grain=Math.max(0,depot.grain-Math.max(0,carry-committed));
  // Credit only the shared time away for staggered columns. Retain the
  // full home ration through assembly, and any withdrawals on the route.
  const delay=columns?Math.max(0,...columns.filter(col=>col.cityId===g.c.id).map(col=>assaultDays-col.days)):0;
  const start=assembly+delay,days=Math.max(0,logistics.days-2*delay);
  const staying={...g.c,units:g.c.units.filter(u=>!selected.has(u.id))};
  const daily=localFoodUse(g.c)-localFoodUse(staying)+foodUse(arrivals);
  const draw=supply.sourceRequirements.find(r=>r.cityId===g.c.id)?.grain||0;
  depot.baggage={start,days,daily,paid:Math.min(carry,Math.max(0,days*daily-draw))};
 }
 if(arrivals.length)recoveryInputs.cities[0].dailyFood+=foodUse(arrivals);
 const men=units.reduce((n,u)=>n+u.troops,0),use=foodUse(units),combatLossFraction=estimateCombatLossFraction(assessment.power,defense);
 const payoff=occupationPayoff(view,target,{intelligence,day:s.campaign.day,units,foodUse:use,approachDays:assembly+assaultDays,siegeDays,ownLosses:Math.ceil(men*combatLossFraction)});
 return {facts:{version:5,faction,day:s.campaign.day,target:{id:target.id,kind:target.kind,commerce:target.commerce,grain:target.grain},occupationPayoff:payoff,observedStockValue:observedTargetStockValue(intelligence,target,s.campaign.day),victoryValue,opposition,oppositionLossFactor:PLANNING.opposition.lossFactor,combatLossFraction,combatAssessment:assessment,recoveryInputs,siegeDays,intelligence,
  purposeNeeds:{grain:ownContext.ownCities.reduce((n,c)=>n+c.costs.grain*2,0),gold:ownContext.ownCities.reduce((n,c)=>n+c.costs.gold*2,0),manpower:ownContext.ownCities.reduce((n,c)=>n+c.troops*.2+c.wounded,0),standingTroops:ownContext.ownCities.reduce((n,c)=>n+c.troops,0)},
  fieldPower:assessment.power,defense,men,foodUse:use,carry:armySupplyCapacity(units),supply,sourcesSupplied:sourceSupply,
  duration:logistics.conditional?assembly+logistics.days:duration,assaultSupplyDays:logistics.days,
  assemblyGrain:columns?0:groups.reduce((n,g)=>n+foodUse(g.units)*g.days,0),
  refillGoldWeight:recoveryGroups.reduce((n,g)=>n+g.units.reduce((m,u)=>m+u.troops*trainingRate(u,g.c),0),0),
  maintenanceGold:ECONOMY_RULES.maintenance.goldPerThousandTroops,
  ...counter,
  relieveBorder:neighbors(s,target.id).some(id=>cityObservation(s,id,faction)?.owner===faction),sources,
  work:units.flatMap(u=>{const job=assignmentFor(s,u.id),action=job?.action;return action&&!action.paused?[{ability:u[DIRECTION_STATS[job.direction]]||0,cost:action.cost||0,remaining:Math.max(0,Math.ceil(action.remaining))}]:[];})},profile};
}
export function evaluateOffensive(s,proposal){
 return withPlanningQueries(s,()=>offensiveEvaluation(s,proposal));
}
export function observedTargetStockValue(intelligence,target,day){
 const age=day-intelligence.observedDay;
 if(!intelligence.known||!Number.isFinite(age)||age<0||age>PLANNING.recovery.freshIntelligenceDays)return 0;
 const {retained}=cityCaptureResources(target),value=retained.gold+retained.grain*ECONOMY_RULES.value.grain;
 return Math.min(PLANNING.victory.maxObservedStockBonus,value*PLANNING.victory.observedStockShare/PLANNING.victory.observedStockGoldPerPoint);
}
function offensiveEvaluation(s,proposal){
 return evaluateOffensiveFacts(s,proposal,offensiveFacts(s,proposal));
}
function evaluateOffensiveFacts(s,proposal,{facts:f,profile}){
 const algorithms=s.campaign.ai?.algorithms||PLANNING.algorithms;
 const prediction=runStrategicAlgorithm('battlePredictor',algorithms,{facts:f,profile,rules:OFFENSIVE});
 const recovery=assessRecoveryCapacity(f.recoveryInputs,prediction.estimatedLosses);
 const evaluation=runStrategicAlgorithm('offensiveEvaluator',algorithms,{facts:{...f,recovery},prediction,profile,rules:OFFENSIVE});
 const {estimatedLosses,consumedGrain,replacementGold,militaryGold}=prediction;
 const counterPower=Math.max(prediction.counterPower,f.immediateCounter);
 const {benefit,cost,workCost}=evaluation,policy=offensivePolicy(s,proposal.faction);
 const temperament=proposal.temperament===undefined?s.campaign.ai.factions[proposal.faction].temperament:proposal.temperament;
 const tolerance=temperamentTolerance(temperament,estimatedLosses/Math.max(1,f.men),recovery),score=evaluation.score+tolerance.valueBonus;
 const survivors=f.fieldPower*(1-estimatedLosses/Math.max(1,f.men)),requiredAdvantage=fundedOperationAdvantage(temperamentAdvantage(recoveryAdvantageRequirement(policy.ratio,recovery,f.intelligence,f.day),tolerance),{facts:f,recovery,prediction});
 // A repairable resource shortage removes the economic risk allowance. If
 // the same force meets the existing margin after funding that exact deficit,
 // preserve the resource diagnosis so bounded preparation can act on it.
 // Hypothetical stock never permits launch or changes saved military evidence.
 let preparedAdvantage=requiredAdvantage;
 if(!recovery.feasible&&recovery.rows.every(r=>r.repairable)){
  const funded=assessRecoveryCapacity({...f.recoveryInputs,cities:f.recoveryInputs.cities.map(c=>{
   const row=recovery.rows.find(r=>r.cityId===c.cityId);
   return {...c,...Object.fromEntries(['gold','grain','manpower'].map(k=>[k,c[k]+row.shortfall[k]]))};
  })},estimatedLosses);
  if(funded.feasible)preparedAdvantage=temperamentAdvantage(recoveryAdvantageRequirement(policy.ratio,funded,f.intelligence,f.day),temperamentTolerance(temperament,estimatedLosses/Math.max(1,f.men),funded));
 }
 // If a relief force just turned us back and help is still visible, do
 // not send the same unsupported column beyond its safe return range.
 // Shorter routes, stronger forces and a funded round trip stay available.
 const previous=!proposal.columns&&proposal.assaultDays>ECONOMY_RULES.capacity.armyFoodDays
  &&f.assaultSupplyDays<proposal.assaultDays*2+f.siegeDays+2&&f.opposition.reinforcementPower>0
  &&s.campaign.ai.plans.findLast(p=>p.faction===proposal.faction&&p.staging===proposal.staging.id&&p.target===proposal.target.id);
 const reliefRisk=previous?.phase==='cancelled'&&previous.military?.reinforcementPower>0
  &&previous.military.attackPower<previous.military.defensePower
  &&previous.military.observedDay!=null&&f.day-previous.military.observedDay<=PLANNING.recovery.freshIntelligenceDays
  &&f.fieldPower<previous.military.defensePower;
 let reason=null;
 if(f.fieldPower<=f.defense*preparedAdvantage)reason='预计攻守优势不足';
 else if(reliefRisk)reason='此路刚因增援受阻，现有兵力仍难应对，另择进军方向';
 else if(!f.supply.feasible||!f.sourcesSupplied)reason='实际携粮与安全粮道不足以覆盖预计行军与攻城';
 else if(f.sources.some(g=>g.remainingPower<g.defenseNeed))reason='出兵后本城守备不足';
 else if(f.sources.some(g=>g.staffingError))reason='钱粮预算需要保留本城经济负责人，先安排替代人手';
 else if(!recovery.feasible)reason=recoveryFailureReason(recovery);
 else if(f.sources.some(g=>g.gold<0||g.gold<militaryGold*g.men/Math.max(1,f.men)))reason='预计出征军费超出本城可用金';
 else if(!canHoldAfterCapture(survivors,prediction.counterPower,f.immediateCounter,policy))reason='预计攻下后难以抵挡周边反攻';
 else if(score<policy.minimumValue)reason=workCost>benefit/2?'抽调内政人员代价高，优先发展':'目标收益不足以抵偿行军、战损与补给成本';
 const advantage=f.defense>0?f.fieldPower/f.defense:null;
 const purpose=algorithms.offensiveEvaluator==='action-purpose-v1'?scoreCapturePurpose(f,prediction,profile):null;
 return {accepted:!reason,reason:reason||(purpose?purposeReason(purpose):`${tolerance.active?'君主本旬愿意承担有限战争风险；':''}${victoryValueReason(f.victoryValue)}；预计战损${estimatedLosses}兵，现有兵粮与回城后补兵能力可承担`),score,rawScore:evaluation.score,benefit,cost,estimatedLosses,consumedGrain,replacementGold,militaryGold,workCost,counterPower,judgment:profile.judgment,victoryValue:f.victoryValue,opposition:f.opposition,recovery,advantage,requiredAdvantage,supplyDays:f.assaultSupplyDays,
  purpose,
  supplyForecast:f.supply,payoff:f.occupationPayoff,military:{model:'static-v2-no-bonds',attackOutput:f.combatAssessment.output,attackDurability:f.combatAssessment.durability,attackPower:f.fieldPower,defensePower:f.defense,requiredAdvantage,estimatedLosses,emergencyMen:f.opposition.emergencyMen,reinforcementPower:f.opposition.reinforcementPower,contestingPower:f.opposition.contestingPower,staleMargin:f.opposition.staleMargin,observedDay:f.intelligence.observedDay,recovery,temperament:structuredClone(temperament??null)}};
}

// A conditional observation method, never an attack authorization. Its only
// possible effect is paying for one ordinary scouting assignment. No enemy
// state is changed or consulted beyond the faction's saved report.
function observationEstimate(s,faction,{target:city,intelligence,view,day}){
 const observation=operationObservationContext(s,faction,city.id,intelligence.observedDay);
 if(observation.repeated)return null;
 const observed=view.cities.find(c=>c.id===city.id);
 // Only a value-of-information upper bound: known ordinary production could
 // have replenished an old warehouse. New appointments and unseen facilities
 // are excluded. This object never becomes intelligence or spendable stock.
 const age=Math.min(PLANNING.recovery.maximumForecastDays,Math.max(0,day-intelligence.observedDay)),income=observedBaseIncome(view,observed);
 const target={...observed,grain:Math.min(grainCapacity(observed),observed.grain+Math.floor(income.grain*age/10))};
 return {observation,target};
}
function usefulOperationObservation(s,{proposal,front,measured},review){
 if(!front.intelligence.known||front.intelligence.visible||!front.opposition.staleMargin)return null;
 const estimate=review.observation(front);
 if(!estimate)return null;
 const {observation,target}=estimate,{view,units,day}=front;
 const intelligence={known:true,visible:false,observedDay:day};
 const logistics=occupationSupply(s,{force:{...cityForce(proposal.staging),units},path:perceivedRoute(view,proposal.staging.id,target.id,proposal.faction),target,columns:proposal.columns,approachDays:proposal.assaultDays,siegeDays:proposal.siegeDays,intelligence,day});
 // Even the favourable report cannot pay for the approach. Otherwise finish
 // measuring the original proposal before repricing it, including its return
 // baggage and source checks. A scout may reopen a previously blocked route.
 if(review.standard&&!logistics.supply.feasible)return null;
 measured??=measureOffensive(s,proposal,review,front);
 const {facts:f}=measured;
 if(!f.sourcesSupplied||f.sources.some(c=>c.staffingError||c.remainingPower<c.defenseNeed))return null;
 // A stale report is an interval, not a promise that the old garrison can
 // only grow. Test the favourable end solely to price fresh observation.
 // Only the real scout's result can enter a subsequent attack authorization.
 const uncertainty=(1-f.opposition.staleMargin)/(1+f.opposition.staleMargin);
 const stillObserved=f.opposition.reinforcementPower+f.opposition.contestingPower+f.opposition.emergencyPower;
 const defense=observation.changedFront?estimateStrategicEnemy(s,proposal.faction,proposal.target.id,stillObserved+(stillObserved>0?f.opposition.walls:0)):f.defense*uncertainty;
 const confirmed={...f,defense,intelligence,supply:logistics.supply,assaultSupplyDays:logistics.days,duration:logistics.conditional?(proposal.columns?0:Math.max(0,...proposal.groups.map(g=>g.days)))+logistics.days:f.duration,combatLossFraction:estimateCombatLossFraction(f.fieldPower,defense),opposition:{...f.opposition,total:f.opposition.total*uncertainty,staleMargin:0},
  observedStockValue:observedTargetStockValue(intelligence,target,f.day),
  occupationPayoff:occupationPayoff(view,target,{intelligence,day:f.day,units,foodUse:f.foodUse,approachDays:proposal.assaultDays,siegeDays:proposal.siegeDays,ownLosses:Math.ceil(f.men*estimateCombatLossFraction(f.fieldPower,defense))})};
 const result=evaluateOffensiveFacts(s,proposal,{facts:confirmed,profile:measured.profile});
 if(!result.accepted)return null;
 return {kind:'observe-to-decide',faction:proposal.faction,staging:proposal.staging.id,target:target.id,observedDay:f.intelligence.observedDay,
  observationKey:observation.key,observationSignature:observation.signature,
  reason:observation.changedFront?'已观察的城战或领土变化使旧驻军报告不足以决定下一步，实际侦察核实可进攻机会；不预先视为空城':'现有部队与粮道已具备条件，实际侦察若确认旧报告即可重新核对进攻；不提前承诺战果',
  evidence:{attackPower:f.fieldPower,reportedDefense:defense,uncertainDefense:f.defense,scoreIfConfirmed:result.score,payoffIfConfirmed:result.payoff}};
}
export function newFactionAI(s,f){
 const personality=actionStyle(OFFICER_BY_ID[factionLord(s,f)]);
 return {style:personality<=2?'cautious':personality===4?'bold':'balanced',lastReviewTurn:0,temperament:null,stance:'develop',strategy:newFactionStrategy(s.cities.filter(isMainCity).length,s.cities.filter(c=>c.owner===f&&isMainCity(c)).length)};
}
export function initializeStrategicAI(s){
 const factions=campaignFactions(s.campaign).filter(f=>isAIControlled(s,f));
 s.campaign.ai={version:STRATEGIC_AI.version,coordination:newCoordination(),temperamentSeed:(s.seed^0x5e73b91d)>>>0,algorithms:strategicAlgorithmProfile({...PLANNING.algorithms,selector:'faction-methods-v1',offensiveEvaluator:'action-purpose-v1'}),lastPlanDay:0,lastEconomyTurn:0,nextPlanId:1,nextSupportId:1,plans:[],supports:[],staffing:[],concentrations:[],cities:{},factions:Object.fromEntries(factions.map(f=>[f,newFactionAI(s,f)])),decisions:[]};
}
export function setFactionStrategies(s,choices){
 const {ai,phase,day,startDay=1}=s.campaign;
 if(!ai||phase!=='planning'||day!==startDay||ai.lastPlanDay||ai.lastEconomyTurn)throw Error('仅可在新开局时设置势力策略');
 const pairs=Object.entries(choices);
 if(pairs.some(([f,id])=>!Object.hasOwn(ai.factions,f)||!validApproach(id)))throw Error('电脑势力或策略无效');
 for(const [f,id] of pairs){
  ai.factions[f].approach=id;
  ai.factions[f].style=factionStrategicProfile(s,f).style;
 }
}
// Only complete forces from the observer's report use this lookup. Projected
// attack columns use their own march itinerary with their actual composition.
function arrivalDays(view,army,target){
 const routes=readQueryCache(view,'observed-arrivals');
 if(!routes)return strategicArrivalDays(view,army,target);
 const source=army.cityForce?army.location:army;
 if(!routes.has(source))routes.set(source,new Map());
 const days=routes.get(source);
 if(!days.has(target))days.set(target,strategicArrivalDays(view,army,target));
 return days.get(target);
}
function record(s,id,kind,target,reason){
 const ai=s.campaign.ai,previous=ai.decisions.find(d=>d.armyId===id);
 if(previous?.kind===kind&&previous.target===target&&previous.reason===reason)return;
 const a=s.armies.find(a=>a.id===id),c=town(s,id.replace('city-force:',''));
 ai.decisions.unshift({day:s.campaign.day,armyId:id,faction:a?.faction||c?.owner,name:a?.name||c?.name||'军令',kind,target,reason});ai.decisions=ai.decisions.slice(0,80);
}
function occupationReinforcements(s,c){
 const personnel=s.campaign.idle.filter(o=>o.faction===c.owner&&(o.relayDestination||o.destination)===c.id
  &&o.journey&&!o.journey.blocked&&!o.convoyCycle&&!o.retreating).map(o=>o.unit);
 const orders=s.campaign.domestic.orders.filter(q=>q.faction===c.owner&&q.target===c.id);
 const queues=orders.filter(q=>q.kind==='expedition'||q.kind==='transfer'&&!q.cycles)
  .flatMap(q=>town(s,q.cityId)?.units.filter(u=>q.officerIds.includes(u.id))||[]);
 const armies=s.armies.filter(a=>{
  if(a.faction!==c.owner||a.disbanded||a.diplomaticTask||fighting(s,a.id))return false;
  const march=armyWaitingOrder(s,a.id);
  return march?march.target===c.id:a.target===c.id&&(a.route.length||a.travel);
 }).flatMap(a=>a.units);
 return [...new Map([...personnel,...queues,...armies].map(u=>[u.id,u])).values()];
}
function availableUnits(s,c,{ignoreConcentration=false,militaryRank=false,defenseTarget=null}={}){
 return withPlanningQueries(s,()=>{
 const a=cityForce(c),available=a.units.filter(u=>u.troops>0&&(defenseTarget||!formingCommand(s,c,u.id))&&!busy(s,u.id,false,ignoreConcentration));
 if(!available.length)return [];
 const ranked=militaryRank?available.map(u=>({u,power:strategicPower(s,plannedCombatForce(s,c,[u]))})).sort((a,b)=>b.power-a.power||a.u.id.localeCompare(b.u.id)).map(x=>x.u)
  :rankOfficerCandidates(s,available,{task:'expedition',city:c.id}).map(x=>x.unit);
 const selected=[],need=Math.max(0,reserveNeed(s,c,observeStrategicThreat(s,c),defenseTarget));
 for(const u of ranked){
  const ids=new Set([...selected.map(v=>v.id),u.id]);if(economicStaffingError(s,c,[...ids]))continue;
 // Frontage and appointment stats make composition strength non-additive. Measure the
  // actual remaining roster instead of subtracting isolated unit ratings.
  if(strategicPower(s,cityForce({...c,units:a.units.filter(v=>!ids.has(v.id))}))<need)continue;
  selected.push(u);
 }
 return selected;
 });
}
// A captured settlement can inherit paid work at a neighbouring enemy city.
// A temporary road interruption, siege, or an old pause flag after recovery
// is not evidence of a lost work site.
function strandedBuilder(s,c){
 const project=c.project;
 if(!project?.domestic||project.actionId==null||!s.cities.some(t=>t.id===project.siteId))return null;
 const job=s.campaign.domestic.assignments.find(a=>a.cityId===c.id&&a.action?.id===project.actionId);
 if(!job?.action.paused||job.action.siteId!==project.siteId)return null;
 const site=cityObservation(s,project.siteId,c.owner);
 return site&&site.owner!==c.owner?job:null;
}
// Check physical presence before examining work. A home-city registration on an
// officer's away mission is not evidence that they can depart from that city.
export function expeditionTiming(s,cityId,officerIds,{arrivalDeadline=null,travelDays=0,assaultTarget=null}={}){
 const c=town(s,cityId),people=officerIds.map(id=>residentOfficer(s,id));
 if(!c||!officerIds.length||people.some(o=>!o||o.location!==cityId||o.faction!==c.owner||o.unit.mission))return {error:'参战武将尚未实际驻扎本据点',choice:null};
 if(people.some(o=>o.unit.scouting))return {error:'参战武将正在负责侦察工作',choice:null};
 const assigned=people.map(o=>assignmentFor(s,o.unit.id)?.action).filter(Boolean);
 if(!assigned.length)return {choice:'now',reason:'参战武将均在据点且没有正在办理的事务'};
 // A paid city project survives its worker's departure. When this operation
 // must recover the site, its remaining work cannot finish before the march.
 const job=assaultTarget&&strandedBuilder(s,c);
 const recover=job&&job.action.siteId===assaultTarget;
 const reform=job&&!recover&&offensivePlans(s).some(p=>p.faction===c.owner&&p.target===assaultTarget
  &&p.phase==='prepare'&&s.campaign.day>p.deadline&&p.officerIds.includes(job.officerId));
 const work=assigned.filter(a=>!((recover||reform)&&a===job.action));
 if(!work.length)return recover?{choice:'now',reason:'须先收复停工地点，原城保留已付工程与进度'}
  :{choice:'now',reform:true,reason:'异地工程无法复工，立即重编出征部队'};
 const remaining=Math.max(...work.map(a=>a.remaining));
 if(arrivalDeadline!==null&&travelDays<=arrivalDeadline-s.campaign.day&&remaining+travelDays>arrivalDeadline-s.campaign.day)return {choice:'now',reason:'等待事务结束将错过救援时限，立即出征'};
 if(work.some(a=>a.remaining<=2))return {choice:'after',reason:'当前事务已近完成，短暂等待后出征'};
 if(work.some(a=>{const total=Math.max(1,ACTIONS[a.key]?.days||s.campaign.day-a.startedDay+a.remaining);return a.cost>=500&&a.remaining/total<=.3;}))return {choice:'after',reason:'高投入事务已完成大半，完成后再出征'};
 return {choice:'now',reason:'出征优先于尚需较长时间的内政事务，立即执行'};
}
function commandUnits(s,c,units,target,kind,reason,timingOptions={}){
 if(!units.length||target===c.id||kind!=='reinforce'&&economicStaffingError(s,c,units.map(u=>u.id)))return false;
 const leader=rankOfficerCandidates(s,units,{task:'role',role:'leader',city:c.id})[0].unit.id,advisor=rankOfficerCandidates(s,units,{task:'role',role:'advisor',city:c.id})[0].unit.id;
 const path=perceivedRoute(s,c.id,target,c.owner);if(!path)return false;
 const travelDays=strategicTravelDays(s,{...cityForce(c),units,leader},path),timing=expeditionTiming(s,c.id,units.map(u=>u.id),{...timingOptions,travelDays});if(timing.error||timing.reform)return false;
 if(timingOptions.arrivalDeadline!==undefined&&travelDays>timingOptions.arrivalDeadline-s.campaign.day)return false;
 const support=['reinforce','guard'].includes(kind),capacity=armySupplyCapacity(units),journeyFood=Math.ceil(foodUse(units)*(travelDays+SUPPORT.guardFoodDays));
 if(support&&journeyFood>capacity&&!forecastRouteSupply(s,plannedCombatForce(s,c,units),path,travelDays+SUPPORT.guardFoodDays).feasible)return false;
 if(kind==='attack'){
  const force={...cityForce(c),units,leader,advisor},observed=observedCity(s,town(s,target),c.owner);
  const siege=Math.max(PLANNING.opposition.minimumBattleDays,Math.ceil(gateDurability(observed).hp/Math.max(1,dailyGateDamage(units))));
  if(!queuedSupplyCompatible(s,{army:force,path,days:travelDays*2+siege+2,delay:Math.max(0,(timingOptions.notBeforeDay||s.campaign.day)-s.campaign.day)},{coordinatedOfficerIds:timingOptions.coordinatedOfficerIds}))return false;
 }
 const equipmentGold=units.reduce((n,u)=>n+equipmentCost(u.equipment,c.units.find(x=>x.id===u.id).equipment,u.troops+u.wounded,c),0);
 if(equipmentGold){if(c.gold-equipmentGold<strategicCityBudget(s,c).goldNeed)return false;for(const u of units)if(equipCityUnit(s,c.id,u.id,u.equipment,{scheduled:true,faction:c.owner}))return false;}
 const result=requestFactionOrder(s,c.owner,{kind:'expedition',cityId:c.id,officerIds:units.map(u=>u.id),leader,advisor,target,route:path,policy:'auto',...(timingOptions.notBeforeDay?{notBeforeDay:timingOptions.notBeforeDay}:{}),minSupply:support?Math.min(capacity,journeyFood):capacity},timing.choice);
 if(result.error)return false;
 const a=ownArmy(s,c.owner,units[0].id);if(a)a.task={attack:'择敌出征',stage:'前线集结',reinforce:'增援',guard:'保护粮路'}[kind];
 record(s,a?.id||`city-force:${c.id}`,kind,target,reason+'；'+timing.reason);return true;
}
// An engine is worthwhile only when its siege time saving pays for its real
// round-trip movement penalty. This is a static estimate from lawful reports;
// it does not preview combat or change an already committed expedition.
export function usefulSiegeEquipment(s,c,officerId,equipment,units,targets){
 if(!equipment||!units.some(u=>u.id===officerId))return false;
 return withPlanningQueries(s,()=>{
 const plain=units.map(u=>({...u,equipment:{...u.equipment,siege:null}}));
 const loaded=plain.map(u=>u.id===officerId?{...u,equipment:{...u.equipment,siege:equipment}}:u);
 const a=plannedCombatForce(s,c,plain),b=plannedCombatForce(s,c,loaded);
 const plainSiege=dailyGateDamage(plain),loadedSiege=dailyGateDamage(loaded);
 return targets.some(id=>{
  const target=observedCity(s,town(s,id),c.owner),path=perceivedRoute(s,c.id,id,c.owner);
  if(!path||target.owner===c.owner||cityDefense(s,target,c.owner)<=0)return false;
  const gate=gateDurability(target).hp;
  const plainDays=strategicTravelDays(s,a,path)*2+Math.max(2,Math.ceil(gate/Math.max(1,plainSiege)));
  const loadedDays=strategicTravelDays(s,b,path)*2+Math.max(2,Math.ceil(gate/Math.max(1,loadedSiege)));
  return loadedDays<plainDays;
 });
 });
}
function cityCommitments(s,c,plans=offensivePlans(s).filter(p=>p.faction===c.owner)){
 const id=c.id;
 return [s.campaign.ai.factions[c.owner].strategy.goal?.requirements.find(r=>r.cityId===id),
  ...plans.map(p=>p.requirements.find(r=>r.cityId===id)),
  ...frontlineMissions(s,c.owner).filter(m=>m.cityId===id).map(m=>m.requirements)].filter(Boolean);
}
// The forward replacement allowance may fund actual training. The civil share,
// payroll and every explicit operation remain protected, including during refills.
function trainingFloor(s,c,b,opening=c.gold,commitments=cityCommitments(s,c),own=null){
 return Math.max(b.goldNeed,Math.ceil(opening/2),...commitments.filter(r=>r!==own).map(r=>r.gold));
}
// The muster review records arrivals before handing them to a frontline
// mission. Let the whole available home column prepare in that interval.
// A partial journey or a dated sighting is not a reason to fill the ranks.
function assembledColumn(s,c){
 const p=activeConcentration(s,c.owner);
 if(!p||p.staging!==c.id||!cityVisible(s,p.target,c.owner))return null;
 if(!p.intendedIds.every(id=>{
  const o=residentOfficer(s,id);
  return p.arrivedIds.includes(id)&&o?.faction===c.owner&&o.location===c.id&&!o.army&&!o.destination;
 }))return null;
 const target=cityObservation(s,p.target,c.owner);
 if(!target||target.owner===c.owner||target.owner==='neutral')return null;
 const units=availableUnits(s,c,{ignoreConcentration:true,militaryRank:true}).filter(recovered);
 if(units.length<PLANNING.tempo.columnUnits)return null;
 const defense=cityDefense(s,target,c.owner);
 if(!defense||strategicPower(s,cityForce(c,{units}))<defense)return null;
 return new Set(units.map(u=>u.id));
}
// Use the same residents, wounds and readiness for actual training and convoys.
// A preparation mission can spend its own earmark only on its named arrivals.
// All other missions, civilian work and the opening treasury share keep priority.
function refillGroups(s,c,b,{rear=false,opening=c.gold}={}){
 const duties=new Map();
 for(const m of frontlineMissions(s,c.owner).filter(m=>m.cityId===c.id))
  for(const id of m.officerIds)duties.set(id,m);
 const groups=new Map(),commitments=cityCommitments(s,c),assembled=assembledColumn(s,c);
 for(const o of cityPersonnel(s,c.id)){
  const u=o.unit;
  if(!(o.cityUnit||o.army)||u.mission||u.scouting||!canRefill(c,u))continue;
  const duty=duties.get(u.id),mobilized=assembled?.has(u.id);
  const cap=readyStrength(u,{rear,assigned:!!duty||mobilized});
  if(u.troops+u.wounded>=cap)continue;
  const own=duty?.purpose==='preparation'&&duty.requirements.manpower>0?duty.requirements:null;
  const key=duty||(mobilized?assembled:cap);
  if(!groups.has(key)){
   const floor=trainingFloor(s,c,b,opening,commitments,own);
   groups.set(key,{units:[],cap:duty||mobilized?Infinity:cap,floor,own});
  }
  groups.get(key).units.push(u);
 }
 const order=(a,b)=>a.troops-b.troops||a.id.localeCompare(b.id);
 for(const g of groups.values())g.units.sort(order);
 return [...groups.values()].sort((a,b)=>Number(!!b.own)-Number(!!a.own)||Number(b.cap===Infinity)-Number(a.cap===Infinity)||order(a.units[0],b.units[0]));
}
// Extra formations compete with the army's baggage at an established front.
// A rich city may support them with recurring production. A temporary excess
// must fit actual free stores over the journey and the recovery window.
function growthAllowance(s,c,b){
 const limit=sustainableRecruitment(s,c),force=c.units.filter(u=>u.troops>0&&!u.mission);
 if(!limit||force.length<PLANNING.tempo.columnUnits||foodUse(force)*100<2*PLANNING.tempo.columnUnits*ECONOMY_RULES.ai.cityTroopTarget
  ||observeStrategicThreat(s,c).power>0||offensivePlans(s).some(p=>p.faction===c.owner&&p.origins.some(o=>o.cityId===c.id))
  ||frontlineMissions(s,c.owner).some(m=>m.cityId===c.id&&m.purpose==='preparation'))return limit;
 const view=intelligenceWorld(s,c.owner),army=plannedCombatForce(s,c,force);
 const days=Math.min(...neighbors(s,c.id).filter(id=>town(view,id).owner!==c.owner).map(id=>strategicTravelDays(view,army,[id])));
 if(!Number.isFinite(days))return limit;
 const horizon=2*days+PLANNING.opposition.minimumBattleDays+PLANNING.recovery.horizonDays;
 const work=c.domestic.production;
 const direct=work?.turn===s.turn-1?work.grain:0;
 const use=b.budget.dailyGrain,free=Math.max(0,c.grain-b.grainNeed-direct);
 const extra=Math.floor(((b.budget.grainProduction+direct)/CAMPAIGN_TIME.daysPerTurn-use+free/horizon)*100);
 return Math.min(limit,Math.max(0,extra));
}
function refillCity(s,c,b,rear,opening,rearFloor,allowance){
 const groups=refillGroups(s,c,b,{rear,opening});
 if(!groups.length)return;
 const reserved=reservedMen(c),promised=plannedCargo(s,c.id,'manpower');
 let remaining=fedRecruits(c.grain-b.grainNeed,Math.min(c.manpower-reserved-promised,allowance));
 for(const {units,cap,floor,own} of groups){
  if(!remaining)break;
  const goldReserve=rear&&!own?Math.max(floor,rearFloor):floor;
  if(c.gold<=goldReserve)continue;
  const stock=c.manpower,cash=c.gold;
  recruitLocalUnits(s,c,units.map(u=>u.id),{faction:c.owner,grainReserve:b.grainNeed,
   manpowerReserve:Math.max(promised,stock-reserved-remaining),goldReserve,cap});
  remaining-=stock-c.manpower;
  if(own&&stock>c.manpower){
   own.gold=Math.max(0,own.gold-(cash-c.gold));
   own.manpower=Math.max(0,own.manpower-(stock-c.manpower));
  }
 }
}
function policy_manageStrategicEconomy(s){
 if(!isAITurnStart(s))return;
 const ai=s.campaign.ai;if(ai.lastEconomyTurn===s.turn)return;ai.lastEconomyTurn=s.turn;
 const openingBudgets=withCitySupplyQueries(s,()=>new Map(s.cities.filter(c=>Object.hasOwn(ai.factions,c.owner)).map(c=>[c.id,strategicCityBudget(s,c)])));
 prepareStrategicTurn(s);
 for(const faction of Object.keys(ai.factions))musterMacroDefense(s,faction);
 // Recruitment may use half the opening treasury. Keep the other half for
 // officer-led civil work, rather than spending every available coin first.
 const supplies=citySupplyBudgets(s),supplyForecast=forecastArmySupply(s,{supplies}),budgets=withCitySupplyQueries(s,()=>new Map(s.cities.filter(c=>Object.hasOwn(ai.factions,c.owner)).map(c=>[c.id,strategicCityBudget(s,c,{supplies,supplyForecast})])));
 // Reorganising or recalling an army does not replenish its former depot.
 // Keep that turn's real supply provision through optional spending; the
 // logistics method may hand the reserve to the new garrison by actual cargo.
 for(const [id,b]of budgets){const before=openingBudgets.get(id);if(before){b.goldNeed=Math.max(b.goldNeed,before.goldNeed);b.grainNeed=Math.max(b.grainNeed,before.grainNeed);}}
 const openingGold=new Map([...budgets.keys()].map(id=>[id,town(s,id).gold]));
 const trainingFloors=Object.fromEntries([...budgets].map(([id,b])=>[id,trainingFloor(s,town(s,id),b)]));
 const floors=Object.fromEntries([...budgets.keys()].map(id=>[id,Math.max(trainingFloors[id],ai.cities[id]?.goldNeed||0)]));
 for(const c of s.cities.filter(c=>Object.hasOwn(ai.factions,c.owner))){
  if(besieged(s,c.id)||budgets.get(c.id).budget.shortages.grain)continue;
  const {view,needsShip,siegeOfficer,siegeType,usefulSiege}=withPlanningQueries(s,()=>{
  const plan=offensivePlans(s).find(p=>p.faction===c.owner&&p.staging===c.id),path=plan&&perceivedRoute(s,c.id,plan.target,c.owner);
  const view=intelligenceWorld(s,c.owner),front=neighbors(s,c.id).filter(id=>factionsHostile(s,town(view,id).owner,c.owner));
  const needsShip=path?.some((id,i)=>chosenRoad(s,i?path[i-1]:c.id,id)?.terrain==='water')||front.some(id=>adjacentCityPath(s,c.id,id)?.some((next,i,route)=>chosenRoad(s,i?route[i-1]:c.id,next)?.terrain==='water'));
  // Preparation cannot depend on already passing the siege/carry admission.
  const needsSiege=plan?cityDefense(s,town(s,plan.target),c.owner)>0:front.some(id=>cityDefense(s,town(view,id),c.owner)>0);
  const siegeCandidates=plan?c.units.filter(u=>plan.officerIds.includes(u.id)):availableUnits(s,c).filter(recovered);
  const siegeRoster=siegeCandidates.slice(0,10),siegeOfficer=siegeRoster.find(u=>u.equipment.siege)?.id||siegeRoster[0]?.id;
  const siegeTargets=plan?[plan.target]:front;
  const siegeType=equipmentTypes('siege').filter(id=>canEquip(c,id)).sort((a,b)=>TROOP_DESIGNS[b].tier-TROOP_DESIGNS[a].tier||TROOP_DESIGNS[a].goldPerThousand-TROOP_DESIGNS[b].goldPerThousand)[0]||null;
  const usefulSiege=needsSiege&&usefulSiegeEquipment(s,c,siegeOfficer,siegeType,siegeRoster,siegeTargets);
  return {view,needsShip,siegeOfficer,siegeType,usefulSiege};
  });
  // These optional upgrades outfit expeditions. A committed local defender
  // retains the paid muster configuration and still receives ordinary refills.
  const guards=new Set(ai.supports.filter(q=>q.faction===c.owner&&q.kind==='city-relief'&&q.target===c.id).flatMap(q=>q.officerIds));
  for(const u of c.units.filter(u=>u.troops>0&&!u.mission&&!guards.has(u.id))){
   const family=TROOP_DESIGNS[u.type].family,preferred={spear:u.force>=u.intellect?'qingzhou':'baier',halberd:u.force>u.leadership?'greatHalberd':'rattan',cavalry:u.force>=u.intellect?'tigerCavalry':'whiteHorse',archer:u.force>=u.intellect?'longbow':'crossbow'}[family];
   const options=troopTypes().filter(id=>TROOP_DESIGNS[id].family===family&&TROOP_DESIGNS[id].tier===1&&canTrain(c,id)),target=options.includes(preferred)?preferred:options[0];
   if(TROOP_DESIGNS[u.type].tier===0&&target&&c.gold-trainingCost(target,u.troops+u.wounded,c)>=floors[c.id])changeCityTroop(s,c.id,u.id,target,{scheduled:true,faction:c.owner});
   const e=structuredClone(u.equipment);
   if(needsShip&&!e.ship)e.ship=equipmentTypes('ship').filter(id=>canEquip(c,id)).sort((a,b)=>TROOP_DESIGNS[b].tier-TROOP_DESIGNS[a].tier||TROOP_DESIGNS[a].goldPerThousand-TROOP_DESIGNS[b].goldPerThousand)[0]||null;
   if(!busy(s,u.id)&&!pendingDomesticOrder(s,u.id))e.siege=usefulSiege&&u.id===siegeOfficer?siegeType:null;
   if(c.gold-equipmentCost(e,u.equipment,u.troops+u.wounded,c)>=floors[c.id])equipCityUnit(s,c.id,u.id,e,{scheduled:true,faction:c.owner});
  }
  const idle=s.campaign.idle.filter(o=>o.faction===c.owner&&o.location===c.id&&!o.destination&&!o.retreating&&!o.unit.mission&&!o.unit.scouting&&!busy(s,o.unit.id)&&canTrain(c,o.unit.type));
  for(const duty of frontlineMissions(s,c.owner).filter(m=>m.cityId===c.id&&m.purpose==='preparation')){
   const arrivals=s.campaign.idle.filter(o=>duty.officerIds.includes(o.unit.id)&&o.location===c.id&&!o.destination&&!o.unit.mission&&!o.unit.scouting&&canTrain(c,o.unit.type));
   if(arrivals.length)withFactionTask(s,duty,()=>prepareCityUnits(s,c.id,arrivals.map(o=>o.unit.id),{scheduled:true,faction:c.owner}));
  }
  const expanded=!budgets.get(c.id).budget.shortages.gold&&!budgets.get(c.id).budget.shortages.grain&&c.units.filter(u=>u.troops>0&&!u.mission).length>=PLANNING.tempo.campaignUnits;
  const rear=personnelCityRole(s,c)==='rear'&&!activeConcentration(s,c.owner)?.intendedIds.some(id=>c.units.some(u=>u.id===id))&&observeStrategicThreat(s,c).power===0;
  const column=PLANNING.tempo.columnUnits;
  const unitTarget=rear?ECONOMY_RULES.ai.rearUnitTarget:expanded?Math.min(MAX_ARMY_UNITS*PLANNING.tempo.maxOperations,Math.max(column,...neighbors(s,c.id).filter(id=>town(view,id).owner!==c.owner).map(id=>town(view,id).units.filter(u=>u.troops>0).length+(MAX_ARMY_UNITS-column)))):column;
  const budget=budgets.get(c.id),allowance=withIntelligenceQueries(s,()=>growthAllowance(s,c,budget));
  const fresh=idle.filter(o=>!c.units.some(u=>u.id===o.unit.id)&&canRefill(c,o.unit)&&trainingCost(o.unit,MIN_UNIT_TROOPS,c)<=c.gold-trainingFloors[c.id]);
  if(fresh.length&&c.units.length<unitTarget&&c.manpower-reservedMen(c)-plannedCargo(s,c.id,'manpower')>=MIN_UNIT_TROOPS&&c.grain>budget.grainNeed){
   const candidates=rankOfficerCandidates(s,fresh.map(o=>o.unit),{task:'draft',city:c.id});
   const funded=fedRecruits(c.grain-budget.grainNeed,Math.min(allowance,c.manpower-reservedMen(c)-plannedCargo(s,c.id,'manpower')));
   const count=Math.min(Math.floor(funded/MIN_UNIT_TROOPS),unitTarget-c.units.length,expanded?Math.min(2,Math.max(0,fresh.filter(o=>o.unit.id!==c.governor).length-1)):fresh.length);
   const ids=candidates.slice(0,count).map(x=>x.unit.id);if(ids.length)prepareCityUnits(s,c.id,ids,{scheduled:true,faction:c.owner});
  }
  refillCity(s,c,budget,rear,openingGold.get(c.id),floors[c.id],allowance);
 }
}
function refreshCityIntents(s,faction){
 return withCitySupplyQueries(s,()=>refreshCityIntentFacts(s,faction));
}
function refreshCityIntentFacts(s,faction){
 const ai=s.campaign.ai,plans=offensivePlans(s).filter(p=>p.faction===faction),view=intelligenceWorld(s,faction);
 for(const c of s.cities.filter(c=>c.owner===faction)){
  const threat=observeStrategicThreat(view,c),front=neighbors(s,c.id).some(id=>town(view,id).owner!==faction);
  const role=threat.power>0?'front':activePlans(s).some(q=>q.faction===faction&&q.phase==='consolidate'&&q.target===c.id)?'recovery':plans.some(p=>p.staging===c.id)?'staging':cityPersonnel(s,c.id).length<2&&c.kind==='city'?'talent':front?'front':'rear';
  const demands=cityCommitments(s,c,plans);
  const required=Object.fromEntries(['gold','grain','manpower'].map(k=>[k,Math.max(0,...demands.map(r=>r[k]))]));
  // Build a real forward depot before affordability can admit an operation.
  // This is a stock target for normal transports, never spendable future food.
  if(front&&c.units.filter(u=>u.troops>0&&!u.mission).length>=PLANNING.tempo.campaignUnits){
   const force=plannedCombatForce(s,c,c.units.filter(u=>u.troops>0&&!u.mission));
   const days=Math.min(...neighbors(s,c.id).filter(id=>town(view,id).owner!==faction&&!diplomaticProtection(s,faction,town(view,id).owner)&&!diplomaticProtection(s,town(view,id).owner,faction)).map(id=>strategicTravelDays(s,force,[id])));
   if(Number.isFinite(days)){
    const horizon=Math.min(PLANNING.recovery.maximumForecastDays,days*2+PLANNING.opposition.minimumBattleDays+PLANNING.recovery.horizonDays);
    const capacity=grainCapacity(c);
    required.grain=Math.max(required.grain,Math.min(capacity,Math.ceil(localFoodUse(c)*horizon+plannedGrain(s,c.id))));
    required.gold=Math.max(required.gold,strategicCityBudget(s,c).goldNeed+Math.ceil(c.units.reduce((n,u)=>n+u.troops*trainingRate(u,c),0)*.25));
   }
  }
  ai.cities[c.id]={faction,role,defenseNeed:Math.ceil(Math.max(0,reserveNeed(s,c,threat))),goldNeed:required?.gold||0,grainNeed:Math.ceil(Math.max(required?.grain||0,2500,cityFoodReserve(s,c,ECONOMY_RULES.ai.foodReserveDays)+c.budget.grainReserve+plannedGrain(s,c.id),homeFood(s,c)+plannedGrain(s,c.id))),manpowerNeed:Math.max((required?.manpower||0)-reservedMen(c),['front','staging','recovery'].includes(role)&&c.units.length?musterReserve():0),updatedDay:s.campaign.day};
 }
}
// A change of allegiance releases reservations. Do not issue new movement
// orders to the old faction's field armies during end-of-turn settlement.
export function releaseRevoltCommitments(s,parent,cityId,residents){
 const ai=s.campaign.ai,reason='将领离任，解除原调度';
 const lost=p=>p.faction===parent&&p.officerIds.some(id=>residents.has(id));
 ai.staffing=ai.staffing.filter(p=>!residents.has(p.officerId));
 ai.supports=ai.supports.filter(p=>!lost(p));
 for(const m of frontlineMissions(s,parent))if(m.cityId===cityId||lost(m))closeFrontlineMission(s,m,'cancelled',reason);
 for(const p of ai.concentrations)if(lost(p)||p.faction===parent&&p.staging===cityId)closeConcentration(s,p,'cancelled',reason);
 for(const p of ai.plans)if(!['complete','cancelled'].includes(p.phase)&&
    (lost(p)||p.faction===parent&&(p.staging===cityId||p.phase==='consolidate'&&p.target===cityId))){
  Object.assign(p,{phase:'cancelled',updatedDay:s.campaign.day,reason,reserves:{},repairSince:null});
  const goal=ai.factions[parent]?.strategy.goal;
  if(goal?.planId===p.id)Object.assign(goal,{status:'cancelled',reason});
 }
 if(cityId)delete ai.cities[cityId];
}
function cancelPlan(s,p,reason){
 const operational=p.phase!=='consolidate';
 p.phase='cancelled';p.updatedDay=s.campaign.day;p.reason=reason;p.reserves={};p.repairSince=null;
 if(operational)for(const q of [...s.campaign.domestic.orders])if(q.faction===p.faction&&q.kind==='expedition'&&q.officerIds.some(id=>p.officerIds.includes(id)))removeDomesticOrder(s,q.id,reason);
 const policy=s.campaign.ai.factions[p.faction];if(!policy.strategy.goal?.planId||policy.strategy.goal.planId===p.id)policy.stance='develop';
 record(s,`city-force:${p.staging}`,'hold',p.target,reason);
 if(operational)for(const a of s.armies.filter(a=>a.faction===p.faction&&a.units.some(u=>p.officerIds.includes(u.id))&&!fighting(s,a.id)))retreatArmy(s,a,reason);
}
function nearestReturnDepot(s,a,canSupply){
 return withPlanningQueries(s,()=>{
  const view=intelligenceWorld(s,a.faction),t=a.travel;
  const depots=s.cities.filter(c=>c.owner===a.faction&&!besieged(s,c.id)&&canSupply(c));
  let best=null;
  function consider(from,legDays,reverse,canPass=null){
   for(const c of depots){
    const path=findCampaignRoute(view,from,c.id,a.faction);
    if(!path||canPass&&!path.every(canPass))continue;
    const days=legDays+strategicTravelDays(view,a,path,from);
    if(!Number.isFinite(days))continue;
    if(!best||days<best.days||days===best.days&&reverse===best.reverse&&c.id.localeCompare(best.c.id)<0)
     best={c,path,days,reverse};
   }
  }
  if(!t){consider(a.location,0,false);return best;}

  const reversed={...t,from:t.to,to:t.from,progress:Math.max(0,roadDistance(s,t.from,t.to)-t.progress)};
  consider(t.from,remainingMarchDays(s,{...a,travel:reversed}),true);
  // Continuing the current leg must not turn a withdrawal into an attack.
  // Only its observed endpoint and lawful transit are available to the AI.
  const blocked=new Set(view.armies.filter(e=>!e.disbanded&&!e.travel&&factionsHostile(view,a.faction,e.faction)&&e.units.some(u=>u.troops>0)).map(e=>e.location));
  for(const battle of view.campaign.battles)if(!battle.settled)blocked.add(battle.cityId);
  const canPass=id=>{
   if(blocked.has(id))return false;
   const owner=town(view,id)?.owner;
   if(isJunction(view,id)||owner===a.faction)return true;
   return !!owner&&owner!=='neutral'&&diplomaticPassage(view,a.faction,id,'military',null,a);
  };
  if(canPass(t.to))consider(t.to,remainingMarchDays(s,a),false,canPass);
  return best;
 });
}
function returnDepotEligibility(s,a){
 const view=intelligenceWorld(s,a.faction),days=ECONOMY_RULES.budget.criticalFoodDays;
 const supplies=citySupplyBudgets(view).filter(x=>x.army.id!==a.id);
 const armyNeed=foodUse(a.units)*days,eligible=new Map();
 return c=>{
  if(!eligible.has(c.id))eligible.set(c.id,c.grain>=Math.max(500,cityFoodRequirement(view,c,days,{supplies})+armyNeed));
  return eligible.get(c.id);
 };
}
function retreatArmy(s,a,reason,originalDepot=null){
 if(a.task==='回城补给'&&a.route.length&&town(s,a.target)?.owner===a.faction)return;
 const canSupply=returnDepotEligibility(s,a);
 let home;
 if(originalDepot){
  if(originalDepot.owner!==a.faction||besieged(s,originalDepot.id)||!canSupply(originalDepot))return;
  // A return order leads to our own depot; third-party towns and military
  // obstacles on the route must pass the current faction's passage checks.
  const view=intelligenceWorld(s,a.faction),from=a.travel?.to||a.location;
  const path=from===originalDepot.id?[]:diplomaticRoute(view,from,originalDepot.id,a.faction,null,'military');
  if(!path||!(a.travel?[from,...path]:path).every(id=>isJunction(view,id)||town(view,id)?.owner===a.faction||diplomaticPassage(view,a.faction,id,'military',null,a)))return;
  home={c:originalDepot,path,reverse:false};
 }else home=nearestReturnDepot(s,a,canSupply);
 if(!home){record(s,a.id,'hold',a.location,'没有可达粮仓，保持现有位置');return;}
 const error=orderCampaignArmy(s,a.id,home.c.id,'auto',{scheduled:true,faction:a.faction,reverse:home.reverse,...(home.path.length?{path:home.path}:{})});
 if(!error){a.task='回城补给';record(s,a.id,'retreat',home.c.id,reason);}
}
function interruptedFieldOrder(s,a){
 if(a.task!=='整队'||a.stationary||a.target||a.route.length
  ||a.diplomaticTask||a.diplomaticWithdrawal||armyWaitingOrder(s,a.id))return null;
 const battle=s.campaign.battles.findLast(b=>b.armyIds.includes(a.id));
 if(!battle?.settled||battle.kind!=='field'||battle.endedDay+2!==a.cooldownDay
  ||battle.report?.winner!==campaignBattleSide(s,battle,a))return null;
 // Settlement is the sole writer of this regroup/cooldown pair. Use the
 // latest battle's real incoming order and the army's current position.
 const before=battle.armies.find(row=>row.id===a.id);
 if(before?.faction!==a.faction||before.location!==a.location
  ||before.travel?.from!==a.travel?.from||before.travel?.to!==a.travel?.to||before.travel?.progress!==a.travel?.progress
  ||!before.target||before.route?.at(-1)!==before.target)return null;
 if(s.campaign.diplomacy.orders.some(q=>q.officerIds.some(id=>a.units.some(u=>u.id===id))))return null;
 return before;
}
function interruptedReturnDepot(s,a){
 const before=interruptedFieldOrder(s,a);
 if(before?.task!=='回城补给'||s.campaign.day<a.cooldownDay
  ||(!a.travel&&town(s,a.location)?.owner===a.faction)||a.units.some(u=>plannedOfficer(s,u.id)))return null;
 return s.cities.find(c=>c.id===before.target&&c.owner===a.faction);
}
function interruptedAssault(s,a,p){
 const before=interruptedFieldOrder(s,a);
 if(!before||!['择敌出征','出征','行军'].includes(before.task)||before.target!==p.target||p.phase!=='attack'||p.faction!==a.faction)return false;
 const roster=p.columns?p.columns.find(c=>c.officerIds.includes(a.units[0]?.id))?.officerIds:p.officerIds;
 return roster?.length===a.units.length&&a.units.every(u=>roster.includes(u.id))
  &&p.tasks.some(t=>t.kind==='assault'&&t.status==='running'&&t.refs.includes('army:'+a.id));
}
function followsApprovedAssault(s,a,p){
 const roster=p?.columns?p.columns.find(c=>c.officerIds.includes(a.units[0]?.id))?.officerIds:p?.officerIds;
 return p?.phase==='attack'&&p.faction===a.faction&&p.target===a.target
  &&a.route.at(-1)===p.target&&!a.diplomaticTask&&!a.diplomaticWithdrawal&&!armyWaitingOrder(s,a.id)
  &&roster?.length===a.units.length&&a.units.every(u=>roster.includes(u.id))
  &&p.tasks.some(t=>t.kind==='assault'&&t.status==='running'&&t.refs.includes('army:'+a.id));
}
function emergencyOrders(s){
 const ai=s.campaign.ai,reviewDays=CAMPAIGN_TIME.daysPerTurn,forecast=forecastArmySupply(s,{days:ECONOMY_RULES.ai.foodReserveDays+reviewDays,funded:true});
 for(const a of [...s.armies].filter(a=>Object.hasOwn(ai.factions,a.faction)&&!a.disbanded)){
  const b=fighting(s,a.id);
  if(b){
   continue;
  }
  if(a.diplomaticWithdrawal&&(a.travel||a.route.length||town(s,a.location)?.owner!==a.faction))continue;
  const interrupted=interruptedReturnDepot(s,a);
  if(interrupted){
   retreatArmy(s,a,'野战获胜，继续原回城补给军令',interrupted);
   if(a.task==='回城补给')continue;
  }
  if(a.diplomaticTask&&a.hunger<1&&a.supply>=foodUse(a.units)*2)continue;
  const consumption=foodUse(a.units),predicted=forecast.armies.find(x=>x.army.id===a.id);
  const urgent=a.hunger>=1||a.supply<consumption*2&&town(s,a.location)?.owner!==a.faction;
  const p=offensivePlans(s).find(p=>p.faction===a.faction&&p.officerIds.some(id=>a.units.some(u=>u.id===id)));
  if(!urgent){
   // The active assault has its own turn review using its remaining march,
   // the estimated siege and a lawful withdrawal from its actual position.
   if(followsApprovedAssault(s,a,p))continue;
   if(predicted?.firstShortDay==null)continue;
   // Cover the wait until the next review and the actual journey to a depot.
   const home=nearestReturnDepot(s,a,c=>c.grain>=consumption*3);
   if(predicted.firstShortDay>reviewDays+(home?.days??Infinity)+ECONOMY_RULES.budget.criticalFoodDays)continue;
  }
  if(p)cancelPlan(s,p,'军团预计无法维持补给，取消进攻并提前回撤');
  else {
   const support=ai.supports.find(q=>q.faction===a.faction&&q.officerIds.some(id=>a.units.some(u=>u.id===id)));
   const retreat=()=>retreatArmy(s,a,'携粮或粮道预算不足，沿道路提前回城补给');
   if(support)withFactionTask(s,support,retreat);else retreat();
  }
 }
}
export function strategicColumnTravelDays(s,force,path,from=force.location){
 return marchItinerary(s,from,path,force,force.roadPolicy||'auto').days;
}
function operationColumns(s,faction,target,groups,limit,compact=true){
 const result=[],formations=jointFormations(groups,limit,{compact});if(!formations)return null;
 for(const g of formations){const route=perceivedRoute(s,g.c.id,target.id,faction);if(!route)return null;
   const units=g.units;
   const force=plannedCombatForce(s,g.c,units),days=strategicColumnTravelDays(s,force,route);
   if(!Number.isFinite(days))return null;result.push({cityId:g.c.id,officerIds:units.map(u=>u.id),route:[...route],days,force});
 }return result;
}
function createPlan(s,faction,defenseShortfalls){return withRouteSupplyQueries(s,()=>withOccupationSupplyQueries(s,()=>reviewPlan(s,faction,defenseShortfalls)));}
// Score the same lawful fronts without adopting a plan, changing controllers,
// scouting, or declaring war. The council gets value records, never AI orders.
export function rulerFronts(state,faction,approach,protectedIds){
 const s=structuredClone(state),ai=s.campaign.ai;
 ai.factions[faction]={...newFactionAI(s,faction),approach};
 ai.factions[faction].style=factionStrategicProfile(s,faction).style;
 refreshCityIntents(s,faction);
 return withRouteSupplyQueries(s,()=>withOccupationSupplyQueries(s,()=>reviewPlan(s,faction,undefined,{protectedIds})));
}
function reviewPlan(s,faction,defenseShortfalls,advice=null){
 const ai=s.campaign.ai,policy=ai.factions[faction],running=offensivePlans(s).filter(p=>p.faction===faction),existing=running[0];
 const context=strategicContext(s,faction),previous=policy.strategy,routeView=intelligenceWorld(s,faction);
 context.defenseShortfalls=defenseShortfalls;
 const victoryAssessment=planVictoryStrategy(context,previous.victory);
 const focus=victoryAssessment.victory.focus;
 const profile=frontierProfile(s,context,factionStrategicProfile(s,faction));
 const front=hanFront(context,profile);
 const priority=(id,from)=>(victoryAssessment.targets[id]?.score||0)+(front(from,id)?.score||0);
 // Seeing one foreign city on the map does not prove it is the last.
 // With no second seat and a hostile neighbour, keep the peace with a
 // potential ally until we have current evidence to justify another war.
 const exposed=context.neighbors.some(f=>context.hostile[f])&&
  context.territory.cities.filter(c=>c.owner===faction&&isMainCity(c)).length===1;
 const verifyFirst=new Set(exposed?context.reports.filter(r=>
  r.owner!=='neutral'&&!context.hostile[r.owner]&&!r.visible&&
  (!r.known||context.day-r.observedDay>PLANNING.recovery.freshIntelligenceDays)&&
  diplomaticActionUnlocked(s,faction,r.owner,'alliance')).map(r=>r.id):[]);
 // Information is a prerequisite to choosing a method, not a reward for
 // already having a sufficient army. Observe the selected strategic front
 // before reserving combat officers, even while development is still needed.
 const observationFronts=[...new Set(s.cities.filter(c=>c.owner===faction).flatMap(c=>neighbors(s,c.id)))].filter(id=>{
  const owner=cityObservation(s,id,faction)?.owner;
  return owner!==faction&&!diplomaticProtection(s,faction,owner)&&!diplomaticProtection(s,owner,faction);
 }).sort((a,b)=>(front(null,b)?.score||0)-(front(null,a)?.score||0)||Number(b===focus?.targetCity)-Number(a===focus?.targetCity)||(victoryAssessment.targets[b]?.score||0)-(victoryAssessment.targets[a]?.score||0)||a.localeCompare(b)).slice(0,2);
 if(!advice)planStrategicScouting(s,faction,{prospectiveTarget:focus?.targetCity,prospectiveTargets:observationFronts});
 const cities=s.cities.filter(c=>c.owner===faction&&!besieged(s,c.id)),pool=withPlanningQueries(s,()=>new Map(cities.map(c=>[c.id,availableUnits(s,c,{ignoreConcentration:true,militaryRank:true}).filter(recovered)]))),options=[],goals=[],admission=[];
 if(advice)for(const [id,units] of pool)pool.set(id,units.filter(u=>!advice.protectedIds.has(u.id)));
 const tempo=assessWarTempo(context,pool),canPlan=!existing||policy.approach!=='guard'&&running.length<tempo.operationLimit&&running.every(p=>p.phase==='attack')&&!context.critical;
 const candidateTolerance=temperamentTolerance(policy.temperament,0,{feasible:true});
 // Secondary fronts have independent home depots. Shared road capacity is
 // still measured against all actual armies by the normal supply forecast.
 const committedCities=new Set(running.flatMap(p=>[p.staging,...p.origins.map(g=>g.cityId)]));
 if(existing)for(const id of committedCities)pool.set(id,[]);
 const explain=(staging,target,stage,reason,units=[])=>admission.push({staging:staging.id,target:target.id,stage,reason,unitCount:units.length,troops:units.reduce((n,u)=>n+u.troops,0)});
 const reports=new Map(),defenses=new Map(),assemblyPairs=[],informationMethods=[];
 const observe=id=>{if(!reports.has(id))reports.set(id,observedCity(s,town(s,id),faction));return reports.get(id);};
 // Candidate comparison is read-only. Drop all observation and supply caches
 // before adopting the goal, reserving people, declaring war or issuing orders.
 withPlanningQueries(s,()=>{
 const depots=cities.filter(c=>!committedCities.has(c.id));
 const borders=depots.flatMap(staging=>neighbors(s,staging.id).map(id=>({staging,target:observe(id)})))
  .filter(x=>!running.some(p=>p.target===x.target.id)&&x.target.owner!==faction&&!diplomaticProtection(s,faction,x.target.owner)&&!diplomaticProtection(s,x.target.owner,faction)&&!(cityVisible(s,x.target.id,faction)&&besieged(s,x.target.id)))
  .filter(({staging,target})=>{
   if(!verifyFirst.has(target.id))return true;
   explain(staging,target,'guard','仅余一座主城且边境仍有敌手，先查明友邻军情再议开战');
   return false;
  });
 if(canPlan)addPostApproaches(routeView,faction,depots,borders);
 const pairs=borders.map(x=>{
   if(!defenses.has(x.target.id))defenses.set(x.target.id,cityDefense(s,x.target,faction));
   const path=x.path||adjacentCityPath(routeView,x.staging.id,x.target.id),empty=defenses.get(x.target.id)===0;
   return {...x,empty,visible:empty&&cityVisible(s,x.target.id,faction),
    distance:x.distance??(path?path.reduce((n,id,i)=>n+roadCost(routeView,i?path[i-1]:x.staging.id,id),0):Infinity)};
  })
  .sort((a,b)=>Number(b.target.id===previous.goal?.targetCity)-Number(a.target.id===previous.goal?.targetCity)||Number(b.empty)-Number(a.empty)||priority(b.target.id,b.staging.id)-priority(a.target.id,a.staging.id)||a.distance-b.distance||b.target.commerce-a.target.commerce||a.target.id.localeCompare(b.target.id)||a.staging.id.localeCompare(b.staging.id));
 const orderedPairs=coordinationPairs(s,faction,pairs,PLANNING.pairLimit);
 // Candidate fronts often draw the same ranked units from a depot.
 // The estimates below expire when this read-only comparison ends.
 // Prefixes repeat across joint armies. This pool has one real unit per id
 // and one group per depot. Only reuse the part independent of other cities,
 // the destination and the schedule. Reassess load and timing for every expedition.
 const groupPowers=new Map(),budgets=new Map(),remaining=new Map(),recovery=new Map(),observations=new Map();
 const ratio=offensivePolicy(s,faction).ratio;
 const groupKey=g=>JSON.stringify([g.c.id,...g.units.map(u=>u.id)]);
 const review={
  // Registered extensions still see every measured candidate in order.
  standard:ai.algorithms.battlePredictor==='attrition-v3'&&['cost-benefit-v3','action-purpose-v1'].includes(ai.algorithms.offensiveEvaluator),
  combat:createCombatReview(),gateDamage:new WeakMap(),counterPowers:new WeakMap(),
  observation(front){
   const id=front.target.id;
   if(!observations.has(id))observations.set(id,observationEstimate(s,faction,front));
   return observations.get(id);
  },
  budget(c){
   if(!budgets.has(c))budgets.set(c,strategicCityBudget(s,c));
   return budgets.get(c);
  },
  remainingPower(g){
   const key=groupKey(g);
   if(!remaining.has(key)){
    const leaving=new Set(g.units.map(u=>u.id));
    remaining.set(key,strategicPower(s,cityForce({...g.c,units:g.c.units.filter(u=>!leaving.has(u.id))})));
   }
   return remaining.get(key);
  },
  recovery(g){
   const key=groupKey(g);
   if(!recovery.has(key))recovery.set(key,recoveryCityFacts(s,g.c,g.units,this.budget(g.c),context));
   return recovery.get(key);
  }
 };
 function groupPower(g){
  const key=groupKey(g);
  if(!groupPowers.has(key))groupPowers.set(key,assessCombatForce({...cityForce(g.c),units:g.units}).power);
  return groupPowers.get(key);
 }
 // Keep this worker in the garrison for unrelated assaults. Recompute
 // readiness, defence, route and supplies for the actual remaining roster.
 const builders=cities.map(c=>strandedBuilder(s,c)).filter(Boolean);
 // Keep each forecast with the exact formation it describes. An observation
 // reprices this same snapshot, including when the packed column replaces it.
 function assess(proposal){
  const front=offensiveFront(s,proposal,review);
  const blocked=review.standard&&blockedOperation({supply:front.logistics.supply,fieldPower:front.assessment.power,
   defense:front.defense,intelligence:front.intelligence,day:front.day},ratio,candidateTolerance);
  if(blocked)return {proposal,front,blocked};
  const measured=measureOffensive(s,proposal,review,front);
  return {proposal,front,measured,evaluation:evaluateOffensiveFacts(s,proposal,measured)};
 }
 function assaultPool(target){
  if(!builders.length)return pool;
  const eligible=new Map(pool);
  for(const job of builders)if(job.action.siteId!==target.id)
   eligible.set(job.cityId,pool.get(job.cityId).filter(u=>u.id!==job.officerId));
  return eligible;
 }
 if(canPlan)for(const {staging,target,path:approach} of orderedPairs){
  const pairPool=assaultPool(target);
  // Compare every pair in the bounded geography shortlist. Several roster
  // variants for one city must not consume the entire target search budget.
  if(observeStrategicThreat(s,staging).power>cityDefense(s,staging)){explain(staging,target,'guard','集结城已有来袭威胁，先保境');continue;}
  const defenseNeed=departureDefense(s,staging,target.owner),localPower=strategicPower(s,cityForce(staging));
  if(localPower<defenseNeed){
   explain(staging,target,'guard','当前守备尚不足，先调运真实部队补齐守备');
   const donors=cities.filter(c=>c.id!==staging.id).map(c=>({c,units:pairPool.get(c.id).filter(u=>u.id!==c.governor).slice(0,10),path:safeStrategicTransportRoute(routeView,c.id,staging.id,faction)})).filter(g=>g.path&&g.units.length&&personnelRouteDays(routeView,{unit:g.units[0],location:g.c.id,destination:staging.id,cargo:{gold:0,grain:0,manpower:0}},g.path)<=PLANNING.preparationTurns*10);
   const incoming=s.campaign.idle.filter(o=>o.faction===faction&&o.destination===staging.id&&!o.journey?.blocked&&o.unit.troops>0);
   const available=donors.reduce((n,g)=>n+strategicPower(s,{...cityForce(g.c),units:g.units}),0)+incoming.reduce((n,o)=>n+strategicPower(s,{...cityForce(staging),units:[o.unit]}),0);
   const targetPower=estimateStrategicEnemy(s,faction,target.id,cityDefense(s,target,faction));
   if(available>=defenseNeed-localPower+targetPower*temperamentAdvantage(style(s,faction).ratio,candidateTolerance)){
    const requirements=[{cityId:staging.id,gold:strategicCityBudget(s,staging).goldNeed,grain:Math.ceil(homeFood(s,staging)+localFoodUse(staging)*PLANNING.preparationTurns*10),manpower:0,defensePower:Math.ceil(defenseNeed)}];
    const forecast=forecastStrategicPreparation(context,requirements,ai.algorithms);if(forecast.feasible)forecast.reason='钱粮可准备，仍须部队实际到达并复核守备与出征资格';
    const victoryValue=victoryAssessment.targets[target.id]||emptyVictoryValue();
    if(forecast.feasible)goals.push({candidateId:'capture-garrison:'+staging.id+':'+target.id,kind:'capture',targetFaction:target.owner,targetCity:target.id,staging:staging.id,ready:false,score:OFFENSIVE.objectiveValues.city+victoryValue.score-PLANNING.preparationPenalty-targetPower/OFFENSIVE.securityPowerPerPoint,reason:'先经安全道路调运真实部队补齐集结地守备，再重新评估出征',requirements,forecast,victoryValue});
   }
   continue;
  }
   const groups=cities.map(c=>{const path=perceivedRoute(routeView,c.id,staging.id,faction),units=tempo.phase==='early'?pairPool.get(c.id).slice(0,10):pairPool.get(c.id),a={...cityForce(c),units};return {c,units,path,days:path?strategicTravelDays(s,a,path):Infinity};}).filter(x=>x.units.length&&(x.days<=tempo.assemblyDays||tempo.phase==='joint'&&neighbors(routeView,x.c.id).includes(target.id)&&perceivedRoute(routeView,x.c.id,target.id,faction))).sort((a,b)=>a.days-b.days||a.c.id.localeCompare(b.c.id));
   const selected=[];let power=0,variants=0;const defense=estimateStrategicEnemy(s,faction,target.id,cityDefense(s,target,faction)),required=defense*temperamentAdvantage(Math.max(PLANNING.recovery.minimumAdvantage,style(s,faction).ratio-PLANNING.recovery.maximumAdvantageRelief),candidateTolerance);
   // An isolated source is a transfer candidate, not a joint army. It must
   // not invalidate independent formations already present at other depots.
   const combatGroups=tempo.phase==='joint'?groups.flatMap(g=>{
    if(jointFormations([g],CAMPAIGN.maxUnits,{compact:true}))return [g];
    // A weak last column must not veto a complete army from this depot.
    // Leave the surplus at home and evaluate the same ranked prefix normally.
    if(g.units.length<=CAMPAIGN.maxUnits)return [];
    const lead={...g,units:g.units.slice(0,CAMPAIGN.maxUnits)};
    return jointFormations([lead],CAMPAIGN.maxUnits,{compact:true})?[lead]:[];
   }):groups;
   // Units on another front can unlock joint planning without providing any
   // reachable columns here. Keep the ordinary local expedition in that case.
   if(!combatGroups.length){
    const local=groups.find(g=>g.c.id===staging.id&&g.units.length<=CAMPAIGN.maxUnits);
    if(local)combatGroups.push(local);
   }
   const primary=combatGroups.flatMap(x=>x.units.map((u,index)=>({x,u,index}))).sort((a,b)=>a.x.days-b.x.days||a.index-b.index||a.u.id.localeCompare(b.u.id));
   // A long column ahead of the other depot can monopolize the road.
   // When the normal roster cannot launch, try drawing one column from
   // each nearby source before filling a second column at either one.
   const rosters=[primary];
   if(tempo.phase==='joint'&&combatGroups.length>1&&combatGroups.some(g=>g.units.length>tempo.columnUnits)
    &&previous.trace.slice(-3).every(t=>t.admission.some(a=>a.target===target.id&&['force','carry'].includes(a.stage)))&&previous.trace.length>=3){
    const parallel=primary.filter(v=>v.index<CAMPAIGN.maxUnits&&neighbors(routeView,v.x.c.id).includes(target.id));
    parallel.sort((a,b)=>a.index-b.index||a.x.days-b.x.days||a.x.c.id.localeCompare(b.x.c.id));
    if(new Set(parallel.map(v=>v.x.c.id)).size>=2)rosters.push(parallel);
   }
   // A long approach and a short road seldom sustain identical columns.
   // Compare intact pairs if the ordinary choice cannot leave this turn.
   const alternatives=tempo.phase==='joint'&&combatGroups.length>1&&target.owner!=='neutral'&&defense>0
    ?complementaryColumns(routeView,combatGroups,staging,target,(c,u)=>expeditionTiming(s,c.id,[u.id],{assaultTarget:target.id}).choice==='now'):[];
   const tried=new Set();
   let immediate=0;
   for(const candidates of [...rosters,...alternatives]){
   const pair=!rosters.includes(candidates);
   if(immediate>=2*PLANNING.forceVariants||immediate&&!pair)break;
   if(variants&&!pair)continue;
   selected.length=0;
   for(const [index,{x,u}] of candidates.entries()){
   let group=selected.find(g=>g.c.id===x.c.id);
   if(!group){group={...x,units:[]};selected.push(group);}
   group.units.push(u);
   if(pair&&index+1<candidates.length)continue;
   power=selected.reduce((n,g)=>n+groupPower(g),0);
   if(pair&&power<=defense*PLANNING.recovery.minimumAdvantage)continue;
   // Even the final insufficient force needs a lawful information-value
   // check: a stale margin can be the only obstacle. This never admits it.
   if(power<=required&&selected.reduce((n,g)=>n+g.units.length,0)<candidates.length)continue;
   // Keep the complete middle/late force as an alternative. Three nearby
   // small variants must not hide the troops already gathered at the front.
   if(variants>=PLANNING.forceVariants&&!(tempo.phase!=='early'&&selected.flatMap(g=>g.units).length===candidates.length))continue;
   const units=selected.flatMap(x=>x.units),a={...cityForce(staging),units};
   const rosterKey=units.map(u=>u.id).join(',');
   if(pair&&tried.has(rosterKey))continue;
   tried.add(rosterKey);
   if(tempo.phase!=='joint'&&units.length>10&&!jointFormations([{c:staging,units}],10))continue;
   // Joint capability is an option, not an obligation to split a sufficient
   // single depot's seven-to-ten-unit army into two incomplete columns.
   const coordinated=tempo.phase==='joint'&&(units.length>CAMPAIGN.maxUnits||selected.length>1);let columns=coordinated?operationColumns(s,faction,target,selected,tempo.columnUnits):null;
   if(coordinated&&!columns){const packed=operationColumns(s,faction,target,selected,CAMPAIGN.maxUnits,candidates!==primary||units.length===candidates.length);if(packed?.length>1)columns=packed;}
   if(coordinated&&!columns){assemblyPairs.push({staging,target});continue;}
   if(!columns&&selected.some(g=>!Number.isFinite(g.days)||g.days>tempo.assemblyDays))continue;
   let assaultDays=columns?Math.max(...columns.map(c=>c.days)):strategicTravelDays(s,a,approach||[target.id]);const siegeDays=defense===0?0:Math.max(2,Math.ceil(gateDurability(target).hp/Math.max(1,dailyGateDamage(units,review.gateDamage))));
   if(!Number.isFinite(assaultDays))continue;
   let assessed=assess({faction,staging,target,groups:selected,assaultDays,siegeDays,columns,victoryAssessment,context});
   // Pack a shared road only when the ordinary six-unit columns cannot feed
   // themselves and the legal ten-unit alternative demonstrably can.
   // jointFormations divides each city's ordered roster evenly. If packing
   // cannot change any column count, it yields the same review or no army.
   if(columns&&!assessed.front.logistics.supply.feasible&&
    selected.some(g=>Math.ceil(g.units.length/CAMPAIGN.maxUnits)!==columns.filter(col=>col.cityId===g.c.id).length)){
    const packed=operationColumns(s,faction,target,selected,CAMPAIGN.maxUnits,units.length===candidates.length);
    if(packed&&packed.length>1){
     const days=Math.max(...packed.map(c=>c.days)),alternative=assess({...assessed.proposal,columns:packed,assaultDays:days});
     if(alternative.front.logistics.supply.feasible){columns=packed;assaultDays=days;assessed=alternative;}
     else if(!informationMethods.some(m=>m.target===target.id)){const observation=usefulOperationObservation(s,alternative,review);if(observation)informationMethods.push(observation);}
    }
   }
   const {evaluation,blocked,front}=assessed;
   if(!evaluation?.accepted&&!informationMethods.some(m=>m.target===target.id)){
    const observation=usefulOperationObservation(s,assessed,review);if(observation)informationMethods.push(observation);
   }
   // Continue adding actual troops after a weak force fails admission. Such a
   // force must not exhaust the three genuinely viable composition alternatives.
   if(blocked==='weak'||evaluation?.reason==='预计攻守优势不足')continue;
   const routeSupply=front.logistics.supply;
   if(!routeSupply.feasible||!columns&&selected.some(x=>!forecastRouteSupply(s,{...cityForce(x.c),units:x.units},x.path,x.days+2).feasible)){explain(staging,target,'carry','实际携粮与安全粮道不足以完成本次往返与攻城',units);assemblyPairs.push({staging,target});continue;}
   const supplyDays=evaluation.supplyDays,grain=armySupplyCapacity(units);
   const origins=selected.map(x=>({cityId:x.c.id,officerIds:x.units.map(u=>u.id),grain:armySupplyCapacity(x.units)}));
   const waiting=waitingForStrategicScout(s,faction,target.id);
   const men=units.reduce((n,u)=>n+u.troops,0),requirements=selected.map(g=>({cityId:g.c.id,
     gold:Math.ceil(strategicCityBudget(s,g.c).goldNeed+evaluation.militaryGold*g.units.reduce((n,u)=>n+u.troops,0)/Math.max(1,men)),
     grain:Math.ceil(homeFood(s,g.c)+(columns?armySupplyCapacity(g.units):g.c.id===staging.id?grain:armySupplyCapacity(g.units))),manpower:reservedMen(g.c)}));
   if(!requirements.some(r=>r.cityId===staging.id)&&!columns)requirements.push({cityId:staging.id,gold:strategicCityBudget(s,staging).goldNeed,grain:Math.ceil(homeFood(s,staging)+grain),manpower:0});
   addRecoveryRequirements(requirements,evaluation.recovery,id=>town(s,id));
   for(const supply of routeSupply.sourceRequirements){
    const c=town(s,supply.cityId),r=requirements.find(r=>r.cityId===c.id);
    if(r){
     // The departure check reserves a full garrison before loading. After
     // departure the same soldiers eat in the column, not at home as well.
     const group=columns&&selected.find(g=>g.c.id===c.id);
     const released=group?homeFood(s,c)-homeFood(s,{...c,units:c.units.filter(u=>!group.units.includes(u))}):0;
     r.grain+=Math.max(0,supply.grain-released);
    }else requirements.push({cityId:c.id,gold:strategicCityBudget(s,c).goldNeed,grain:Math.ceil(homeFood(s,c)+supply.grain),manpower:0});
   }
   const forecast=forecastStrategicPreparation(context,requirements,ai.algorithms),funded=requirements.every(r=>{const c=town(s,r.cityId);return ['gold','grain','manpower'].every(k=>c[k]>=r[k]);});
   const preparable=evaluation.accepted||recoverableBudget(evaluation)&&evaluation.score>=offensivePolicy(s,faction).minimumValue;
   const ready=evaluation.accepted&&funded&&!waiting;
   const reason=waiting?'等待斥候取得目标情报后再评估出征':!funded&&preparable?forecast.reason:evaluation.reason;
   explain(staging,target,ready?'ready':waiting?'scout':preparable?'budget':'value',reason,units);
   if(preparable&&forecast.feasible){
    variants++;
    const report=cityIntelligence(s,target.id,faction),age=report.day===null?PLANNING.maximumUncertainty:Math.min(PLANNING.maximumUncertainty,Math.max(0,s.campaign.day-report.day-PLANNING.recovery.freshIntelligenceDays)*PLANNING.uncertaintyPerDay);
    const candidateId=['capture',staging.id,target.id,units.map(u=>u.id).join(',')].join(':');
    const localColumn=ready&&!columns&&selected.length===1&&selected[0].c.id===staging.id;
    const retainsGarrison=localColumn&&staging.units.some(u=>u.troops>=MIN_UNIT_TROOPS&&!units.includes(u)&&!u.mission&&!u.scouting&&!plannedOfficer(s,u.id));
    const canDepartNow=ready&&(localColumn||!!columns)&&selected.every(g=>
     expeditionTiming(s,g.c.id,g.units.map(u=>u.id),{assaultTarget:target.id}).choice==='now');
    if(canDepartNow)immediate++;
    goals.push({candidateId,kind:'capture',targetFaction:target.owner,targetCity:target.id,staging:staging.id,ready,score:evaluation.score-offensivePolicy(s,faction).minimumValue-age,reason,requirements,forecast,forces:{unitCount:units.length,troops:men},offensiveEvaluation:evaluation,victoryValue:evaluation.victoryValue,
     assaultDays,localColumn,retainsGarrison,canDepartNow,independentApproaches:!!columns&&selected.length>=2});
   }
   if(!ready)record(s,`city-force:${staging.id}`,'hold',target.id,reason);
   // A real supply preparation may reserve officers before arrival. Daily
   // execution still requires actual stock and the shared departure checks.
   if(!evaluation.accepted||waiting||!funded&&!forecast.feasible)continue;
   options.push({candidateId:['capture',staging.id,target.id,units.map(u=>u.id).join(',')].join(':'),staging,target,origins,columns,units:[...units],grain,score:evaluation.score,reason:evaluation.reason,military:evaluation.military,payoff:evaluation.payoff,requirements,ready,executionDays:Math.ceil((forecast.feasible?Math.max(0,forecast.readyDay-s.campaign.day):0)+(columns?0:Math.max(0,...selected.map(g=>g.days)))+evaluation.supplyDays-assaultDays-2+PLANNING.tempo.executionBufferDays)});
   // A single-column mission stops at its first fully funded, sufficient
   // force. Additional soldiers increase cost and travel without filling a
   // missing requirement. Joint campaigns still compare their full formation,
   // and all geographical targets retain a candidate for payoff comparison.
   if(ready&&tempo.phase!=='joint'&&ai.algorithms.selector==='faction-methods-v1'&&Object.entries(PLANNING.algorithms).every(([k,v])=>k==='selector'||ai.algorithms[k]===v))break;
  }
  }
  if(variants===0){explain(staging,target,'force','当前合法可用编组不足以满足预计攻守优势',selected.flatMap(g=>g.units));assemblyPairs.push({staging,target});}
 }
 // A failed expedition is not a reason to leave the same soldiers spread
 // across rear depots forever. Prepare a forward concentration through real
 // personnel transfers, then reconsider combat only after actual arrival.
 if(canPlan&&!context.critical&&!goals.some(g=>g.ready)){
  const commitment=activeConcentration(s,faction);
  if(commitment){const staging=cities.find(c=>c.id===commitment.staging),target=observe(commitment.target);if(staging)assemblyPairs.unshift({staging,target});}
  const seen=new Set();let prepared=0;
  for(const pair of assemblyPairs){const key=pair.staging.id+':'+pair.target.id;if(seen.has(key))continue;seen.add(key);
   if(!(commitment?.staging===pair.staging.id&&commitment.target===pair.target.id)&&goals.some(g=>g.staging===pair.staging.id&&g.targetCity===pair.target.id))continue;
   const candidate=captureAssemblyCandidate(s,faction,pair,new Map([...assaultPool(pair.target)].map(([id,units])=>[id,units.filter(u=>assemblyOfficerCompatible(s,faction,u,pair.staging,pair.target))])),cities,context,victoryAssessment,candidateTolerance)
    ||mobilizationCandidate(s,faction,pair,cities,context,victoryAssessment);
   if(candidate){
    // Macro defense has already assigned its responders. A remote shortfall
    // need not recall an affordable siege muster on a separate, safe road.
    if(defenseShortfalls?.length&&isMainCity(pair.staging)&&isMainCity(pair.target)){
     const {intendedIds,full}=candidate.concentration;
     const dispatched=commitment?.staging===candidate.staging&&commitment.target===candidate.targetCity
      &&commitment.officerIds.length===intendedIds.length;
     const path=perceivedRoute(routeView,pair.staging.id,pair.target.id,faction);
     candidate.independentMuster=(full||dispatched)&&!!path&&!path.some(id=>defenseShortfalls.includes(id))
      &&!cities.some(c=>defenseShortfalls.includes(c.id)&&c.units.some(u=>intendedIds.includes(u.id)));
    }
    goals.push(candidate);if(++prepared>=PLANNING.forceVariants)break;
   }
  }
 }
 });
 if(advice){
  const fronts=[];
  chooseFactionStrategy(context,profile,previous,goals,{algorithms:ai.algorithms,inspect:(best,choices)=>{
   for(const g of [best,...choices]){
    if(fronts.some(x=>x.kind===g.kind&&x.targetCity===g.targetCity))continue;
    const formation=options.find(o=>o.candidateId===g.candidateId);
    const columns=formation?.columns?.map(({cityId,officerIds,days,route})=>({cityId,officerIds,days,route}));
    const ids=g.concentration?.intendedIds||formation?.units.map(u=>u.id)||[];
    if(ids.some(id=>advice.protectedIds.has(id)))continue;
    fronts.push({kind:g.kind,targetCity:g.targetCity,targetFaction:g.targetFaction,staging:g.staging,ready:g.ready,
     reason:g.reason,ids,columns,requirements:g.requirements||[],days:g.assaultDays});
   }
  }});
  return fronts;
 }
 if(!options.some(o=>o.ready)&&informationMethods.length){
  const method=informationMethods[0],before=new Set(s.campaign.scouting.tasks.map(t=>t.id));
  planStrategicScouting(s,faction,{prospectiveTarget:method.target});
  // This last reconnaissance pass can invalidate a waiting force before
  // strategy selection. Do not carry its old officer claims into a new plan.
  const scouts=new Set(s.campaign.scouting.tasks.filter(t=>t.faction===faction).map(t=>t.officerId));
  const stale=new Set(options.filter(o=>o.units.some(u=>scouts.has(u.id))).map(o=>o.candidateId));
  for(const list of [options,goals])for(let i=list.length-1;i>=0;i--)if(stale.has(list[i].candidateId))list.splice(i,1);
  const assigned=s.campaign.scouting.tasks.find(t=>t.faction===faction&&t.targetCity===method.target);
  if(assigned){rememberOperationObservation(s,method);recordFactionMethod(s,{...method,taskId:assigned.id,continued:before.has(assigned.id)});}
 }
 policy.strategy=chooseFactionStrategy(context,profile,previous,goals,{activePlan:existing,force:previous.critical!==context.critical,algorithms:ai.algorithms,admission,temperament:policy.temperament});
 if(existing&&!canPlan)return;
 options.sort((a,b)=>b.score-a.score||a.target.id.localeCompare(b.target.id)||a.staging.id.localeCompare(b.staging.id));
 const goal=existing?chooseFactionStrategy(context,profile,{...previous,goal:null,trace:[]},goals.filter(g=>g.ready),{force:true,algorithms:ai.algorithms,admission,temperament:policy.temperament}).goal:policy.strategy.goal;
 if(!existing)adoptConcentration(s,faction,goals.find(g=>g.candidateId===goal?.candidateId));
 const best=goal?.kind==='capture'&&options.find(o=>o.candidateId===goal.candidateId&&(!existing||o.ready));if(!best){
  for(const m of frontlineMissions(s,faction))if(!goals.some(g=>g.staging===m.cityId&&g.targetCity===m.target&&g.forecast?.feasible)){
   const c=town(s,m.cityId),enemy=cityObservation(s,m.target,faction);
   const preparing=c?.owner===faction&&m.purpose==='preparation'&&cityPersonnel(s,c.id).some(o=>m.officerIds.includes(o.unit.id)&&!o.destination&&(!o.cityUnit||o.unit.wounded>0||o.unit.troops+o.unit.wounded<troopCapacity(o.unit)))&&c.manpower>0&&c.gold>strategicCityBudget(s,c).goldNeed&&!cityFoodRelief(s,c).urgent;
   if(preparing)continue;
   const duty=c?.owner===faction&&neighbors(s,c.id).includes(m.target)&&factionsHostile(s,faction,enemy?.owner)&&c.units.some(u=>m.officerIds.includes(u.id)&&u.troops>0)&&!cityFoodRelief(s,c).urgent;
   if(duty)assignFrontlineDuty(s,m,{cityId:c.id,gold:strategicCityBudget(s,c).goldNeed,grain:Math.ceil(homeFood(s,c)),manpower:0,defensePower:Math.ceil(Math.max(0,reserveNeed(s,c)))});
   else closeFrontlineMission(s,m,'cancelled','本旬没有可实施的准备或真实前线驻守职责，结束承诺');
  }
  if(!existing&&!activeConcentration(s,faction)&&!options.some(o=>o.ready))
   secureApproach(s,faction,context,{availableUnits,commandUnits,expeditionTiming});
  policy.stance=existing?'attack':'develop';return;
 }
 const contract=captureMethod(s,faction,best);if(!contract)return;
 recordFactionMethod(s,{kind:'capture',faction,staging:best.staging.id,target:best.target.id,reason:best.reason,payoff:best.payoff});
 if(!factionsHostile(s,faction,best.target.owner)){
  const error=declareDiplomaticWar(s,faction,best.target.owner,{approved:true});
  if(error){if(!existing){goal.status='cancelled';goal.reason=error;goal.requirements=[];policy.stance='develop';}return;}
 }
 const reserves=best.columns?{}:{[best.staging.id]:best.grain};for(const g of best.origins)if(best.columns||g.cityId!==best.staging.id)reserves[g.cityId]=(reserves[g.cityId]||0)+g.grain;
 const report=cityIntelligence(s,best.target.id,faction);
 // A compact column may contain four or five veterans. Ordinary packing
 // requires exactly six. Preserve either departure layout on the next review.
 const columnUnits=best.columns?.some(c=>c.officerIds.length!==tempo.columnUnits)?CAMPAIGN.maxUnits:tempo.columnUnits;
 const p={id:ai.nextPlanId++,faction,phase:'prepare',target:best.target.id,staging:best.staging.id,officerIds:best.units.map(u=>u.id),origins:best.origins,reserves,requirements:structuredClone(best.requirements),columnUnits,columns:best.columns?.map(({cityId,officerIds,route,days})=>({cityId,officerIds,route,days,departureDay:null}))||null,repairSince:null,military:structuredClone(best.military),createdDay:s.campaign.day,updatedDay:s.campaign.day,deadline:s.campaign.day+best.executionDays,reason:best.reason,tasks:captureTasks(s.campaign.day),intelligence:{day:report.day,visible:report.visible}};
 handoffFrontlineToPlan(s,p);ai.plans.push(p);if(!existing){policy.strategy.goal.planId=p.id;policy.strategy.goal.status='running';}policy.stance='attack';record(s,`city-force:${p.staging}`,'stage',p.target,p.reason);
}
function assemblyOfficerCompatible(s,faction,u,staging,target){
 if(frontlineCompatible(s,u.id,staging.id,target.id))return true;
 const duties=frontlineMissions(s,faction).filter(m=>m.officerIds.includes(u.id));
 if(!duties.length||duties.some(m=>m.target!==target.id))return false;
 const view=intelligenceWorld(s,faction),distance=from=>{const path=perceivedRoute(view,from,target.id,faction);if(!path)return Infinity;return path.reduce((n,id,i)=>n+roadCost(view,i?path[i-1]:from,id),0);};
 const forward=distance(staging.id);
 // The purpose is shortening the real approach and supply corridor, while
 // actual source defense, paid work and destination funding still admit it.
 return Number.isFinite(forward)&&duties.every(m=>forward<distance(m.cityId));
}
function captureAssemblyCandidate(s,faction,{staging,target},pool,cities,context,victoryAssessment,tolerance){
 const commitment=activeConcentration(s,faction);
 if(commitment?.purpose==='mobilize'&&commitment.staging===staging.id&&commitment.target===target.id){
  const forecast=forecastStrategicPreparation(context,commitment.requirements,s.campaign.ai.algorithms);
  return forecast.feasible?{candidateId:'capture-assembly:'+staging.id+':'+target.id,kind:'capture',targetFaction:target.owner,targetCity:target.id,staging:staging.id,ready:false,
   score:commitment.score,reason:commitment.reason,requirements:structuredClone(commitment.requirements),forecast,victoryValue:victoryAssessment.targets[target.id]||emptyVictoryValue(),concentration:{full:false,intendedIds:commitment.intendedIds,purpose:'mobilize'}}:null;
 }
 if(commitment&&commitment.staging===staging.id&&commitment.target===target.id){
  const local=pool.get(staging.id),incoming=commitment.intendedIds.map(id=>residentOfficer(s,id)||s.campaign.idle.find(o=>o.unit.id===id&&o.destination===staging.id&&!o.journey?.blocked)).filter(o=>o?.faction===faction).map(o=>o.unit);
  const units=[...new Map([...local,...incoming].map(u=>[u.id,u])).values()],force=plannedCombatForce(s,staging,units),path=perceivedRoute(s,staging.id,target.id,faction);
  if(!path)return null;
  const days=strategicTravelDays(s,force,path);if(!Number.isFinite(days))return null;
  const opposition=assessStrategicOpposition(s,{faction,target,approachDays:days,siegeDays:PLANNING.opposition.minimumBattleDays,power:strategicPower,arrivalDays});
  const required=estimateStrategicEnemy(s,faction,target.id,opposition.total)*temperamentAdvantage(style(s,faction).ratio,tolerance),power=assessCombatForce(force).power,baseline=assessCombatForce(plannedCombatForce(s,staging,local)).power;
  const full=power>required,siegeDays=required?Math.max(2,Math.ceil(gateDurability(target).hp/Math.max(1,dailyGateDamage(units)))):0;
  if(full&&!forecastRouteSupply(s,force,path,days*2+siegeDays+2,{attack:true}).feasible)return null;
  if(!full&&(power-baseline)/Math.max(1,required-baseline)<PLANNING.concentration.minimumGapProgress)return null;
  const requirements=structuredClone(commitment.requirements),budget=strategicCityBudget(s,staging),arrivals=units.filter(u=>!staging.units.some(v=>v.id===u.id));
  requirements[0].gold=budget.goldNeed;requirements[0].grain=Math.ceil(homeFood(s,staging)+foodUse(arrivals)*PLANNING.preparationTurns*10+armySupplyCapacity(units));
  const forecast=forecastStrategicPreparation(context,requirements,s.campaign.ai.algorithms);if(!forecast.feasible)return null;
  const victoryValue=victoryAssessment.targets[target.id]||emptyVictoryValue();
  return {candidateId:'capture-assembly:'+staging.id+':'+target.id,kind:'capture',targetFaction:target.owner,targetCity:target.id,staging:staging.id,ready:false,
   score:OFFENSIVE.objectiveValues.city+victoryValue.score-PLANNING.preparationPenalty-days*OFFENSIVE.dayCost-(full?0:PLANNING.preparationPenalty*(1-Math.min(1,power/Math.max(1,required)))),reason:commitment.reason,requirements,forecast,victoryValue,concentration:{full,intendedIds:commitment.intendedIds}};
 }
 const local=pool.get(staging.id),view=intelligenceWorld(s,faction),path=perceivedRoute(view,staging.id,target.id,faction);
 if(!path)return null;
 const incoming=s.campaign.idle.filter(o=>o.faction===faction&&o.destination===staging.id&&!o.journey?.blocked&&o.unit.troops>0).map(o=>o.unit);
 const queued=s.campaign.domestic.orders.filter(q=>q.faction===faction&&q.kind==='transfer'&&q.target===staging.id).flatMap(q=>town(s,q.cityId)?.units.filter(u=>q.officerIds.includes(u.id))||[]);
 let prospects=[...local,...incoming,...queued];const ids=new Set(prospects.map(u=>u.id));
 const donors=cities.filter(c=>c.id!==staging.id).flatMap(c=>{const units=pool.get(c.id).filter(u=>u.id!==c.governor&&!ids.has(u.id)),route=units.length&&safeStrategicTransportRoute(view,c.id,staging.id,faction);if(!route)return [];
  return units.map(u=>({u,days:personnelRouteDays(view,{unit:u,location:c.id,destination:staging.id,cargo:{gold:0,grain:0,manpower:0}},route)})).filter(x=>Number.isFinite(x.days)&&c.grain>=homeFood(s,c)+foodUse([x.u])*(x.days+(assignmentFor(s,x.u.id)?.action?.remaining||0)));
 }).sort((a,b)=>a.days-b.days||a.u.id.localeCompare(b.u.id));
 const sample=plannedCombatForce(s,staging,prospects.length?prospects:donors.slice(0,1).map(d=>d.u)),approachDays=strategicTravelDays(s,sample,path);
 if(!Number.isFinite(approachDays))return null;
 const opposition=assessStrategicOpposition(s,{faction,target,approachDays,siegeDays:PLANNING.opposition.minimumBattleDays,power:strategicPower,arrivalDays});
 const required=estimateStrategicEnemy(s,faction,target.id,opposition.total)*temperamentAdvantage(style(s,faction).ratio,tolerance);
 const strength=units=>assessCombatForce(plannedCombatForce(s,staging,units)).power;
 const localPower=strength(local);
 if(localPower>required)return null;
 const baseline=[...prospects],baselinePower=baseline.length===local.length?localPower:strength(baseline);
 let power=baselinePower;
 for(const donor of donors){
  if(power>required)break;
  prospects.push(donor.u);power=strength(prospects);
 }
 // First price the actual complete formation. A large realm may have
 // enough people in total, but no depot that can house them all at once.
 const reached=power>required;
 if(reached){
  const ready=priceBatch(prospects,power,true);
  if(ready||baselinePower>required)return ready;
 }
 // A limited preparation must still close a meaningful part of the gap.
 // Only downsize a failed full proposal. Do not relax existing partial
 // commitments or fund a new batch on the promise of future deliveries.
 prospects=[...baseline];power=baselinePower;
 for(const donor of donors){
  if(prospects.length-baseline.length>=PLANNING.concentration.partialUnits)break;
  const next=strength([...prospects,donor.u]);
  if(next>power){prospects.push(donor.u);power=next;}
 }
 while(prospects.length>baseline.length){
  if((power-baselinePower)/Math.max(1,required-baselinePower)<PLANNING.concentration.minimumGapProgress)return null;
  if(power<=required){
   const batch=priceBatch(prospects,power,false);
   if(batch)return batch;
  }
  if(!reached)break;
  prospects.pop();power=strength(prospects);
 }
 return null;

 function priceBatch(prospects,power,full){
  const intendedIds=prospects.filter(u=>!baseline.some(v=>v.id===u.id)).map(u=>u.id);if(!intendedIds.length)return null;
  const force=plannedCombatForce(s,staging,prospects),days=strategicTravelDays(s,force,path),siegeDays=required?Math.max(2,Math.ceil(gateDurability(target).hp/Math.max(1,dailyGateDamage(prospects)))):0;
  // A representative officer's route does not prove the assembled roster can
  // traverse it: adding a shipless unit can make a water leg impassable.
  if(!Number.isFinite(days))return null;
  // Only a fully proposed assault must already pass its complete supply
  // forecast. Partial preparation pays for the safe move and funded depot;
  // actual attack admission is deferred until arrival and the next review.
  if(full&&!forecastRouteSupply(s,force,path,days*2+siegeDays+2,{attack:true}).feasible)return null;
  const arrivals=prospects.filter(u=>!staging.units.some(v=>v.id===u.id)),budget=strategicCityBudget(s,staging);
  const preparationDays=Math.max(PLANNING.preparationTurns*10,...donors.filter(d=>intendedIds.includes(d.u.id)).map(d=>d.days+(assignmentFor(s,d.u.id)?.action?.remaining||0)));
  const requirements=[{cityId:staging.id,gold:budget.goldNeed,grain:Math.ceil(homeFood(s,staging)+foodUse(arrivals)*preparationDays+armySupplyCapacity(prospects)),manpower:0,
   defensePower:Math.ceil(strategicPower(s,cityForce({...staging,units:[...staging.units,...arrivals]})))}];
  if(reached&&!full&&(requirements[0].grain>Math.min(staging.grain,grainCapacity(staging))||requirements[0].gold>staging.gold))return null;
  const forecast=forecastStrategicPreparation(context,requirements,s.campaign.ai.algorithms);if(!forecast.feasible)return null;
  const victoryValue=victoryAssessment.targets[target.id]||emptyVictoryValue();
  return {candidateId:'capture-assembly:'+staging.id+':'+target.id,kind:'capture',targetFaction:target.owner,targetCity:target.id,staging:staging.id,ready:false,
   score:OFFENSIVE.objectiveValues.city+victoryValue.score-PLANNING.preparationPenalty-days*OFFENSIVE.dayCost-(full?0:PLANNING.preparationPenalty*(1-Math.min(1,power/Math.max(1,required)))),
   reason:full?'先经安全道路将真实现役集中到前沿，实际到达后重新核对出征、守备与补给':'先完成一批有实际收益的前沿集结，减少兵力缺口；实际到达后重评，不提前开战',requirements,forecast,victoryValue,concentration:{full,intendedIds}};
 }
}
function mobilizationCandidate(s,faction,{staging,target},cities,context,victoryAssessment){
 if(activeConcentration(s,faction)||besieged(s,staging.id)||cityFoodRelief(s,staging).urgent)return null;
 const count=cityPersonnel(s,staging.id).filter(o=>o.unit.troops>0||frontlineMissions(s,faction).some(m=>m.officerIds.includes(o.unit.id))).length;
 // A small realm may have enough real people and stores for two independent
 // armies. Territory count cannot cap a stalled front at one army forever.
 // Each additional officer still needs a safe paid move, local formation and
 // funded replenishment; the final assault keeps its full admission checks.
 if(count>=CAMPAIGN.maxUnits*PLANNING.tempo.maxOperations)return null;
 const view=intelligenceWorld(s,faction),budget=strategicCityBudget(s,staging);
 const donors=cities.filter(c=>c.id!==staging.id&&rearOperatingSurplus(s,c)).sort((a,b)=>Math.hypot(a.x-staging.x,a.y-staging.y)-Math.hypot(b.x-staging.x,b.y-staging.y)||a.id.localeCompare(b.id));
 for(const from of donors){
  const route=safeStrategicTransportRoute(view,from.id,staging.id,faction);if(!route)continue;
  const eligible=cityPersonnel(s,from.id).filter(o=>!o.army&&!o.destination&&!o.unit.troops&&!o.unit.wounded&&!o.unit.mission&&!o.unit.scouting&&!formingCommand(s,from,o.unit.id)&&!busy(s,o.unit.id)&&canRefill(staging,o.unit)&&mayReleaseRearWorker(s,from,o.unit.id,{afterWork:true,operationalDemand:true})&&!economicStaffingError(s,from,[o.unit.id]));
  for(const {unit:u}of rankOfficerCandidates(s,eligible.map(o=>o.unit),{task:'expedition',city:from.id})){
   const days=personnelRouteDays(view,{unit:u,location:from.id,destination:staging.id,cargo:{gold:0,grain:0,manpower:0}},route)+(assignmentFor(s,u.id)?.action?.remaining||0);
   if(!Number.isFinite(days))continue;
   // Budget the first viable formation. The real assault only considers
   // soldiers already paid for and present.
   const men=Math.min(readyStrength(u),staging.manpower-reservedMen(staging)-plannedCargo(s,staging.id,'manpower'),
    affordableTraining(u,staging.gold-trainingFloor(s,staging,budget),staging),growthAllowance(s,staging,budget));
   if(men<MIN_UNIT_TROOPS)continue;
   const raised=[{...u,troops:men}];
   const requirements=[{cityId:staging.id,gold:budget.goldNeed+trainingCost(u,men,staging),grain:Math.ceil(homeFood(s,staging)+foodUse(raised)*Math.max(days,PLANNING.preparationTurns*10)+armySupplyCapacity(raised)),manpower:reservedMen(staging)+men,defensePower:Math.ceil(strategicPower(s,cityForce(staging)))+1}];
   if(!['gold','grain','manpower'].every(k=>staging[k]>=requirements[0][k]))continue;
   const forecast=forecastStrategicPreparation(context,requirements,s.campaign.ai.algorithms);if(!forecast.feasible)continue;
   const victoryValue=victoryAssessment.targets[target.id]||emptyVictoryValue();
   return {candidateId:'capture-assembly:'+staging.id+':'+target.id,kind:'capture',targetFaction:target.owner,targetCity:target.id,staging:staging.id,ready:false,
    score:OFFENSIVE.objectiveValues.city+victoryValue.score-PLANNING.preparationPenalty-days*OFFENSIVE.dayCost,reason:'前线有真实编制与整补预算，从安全后方调入适任人员；到达后实际付费成军',
    requirements,forecast,victoryValue,concentration:{full:false,intendedIds:[u.id],purpose:'mobilize'}};
  }
 }
 return null;
}
function releaseSourceCarry(s,p,c){
 delete p.reserves[c.id];const goal=s.campaign.ai.factions[p.faction].strategy.goal;
 const r=goal?.planId===p.id&&goal.requirements.find(r=>r.cityId===c.id);if(r)r.grain=Math.ceil(homeFood(s,c));
 const demand=p.requirements.find(r=>r.cityId===c.id);if(demand)demand.grain=Math.ceil(homeFood(s,c));
}
function prepareGarrison(s,faction){
 const g=s.campaign.ai.factions[faction].strategy.goal;
 const concentration=activeConcentration(s,faction);
 const demands=[...(g?.kind==='capture'&&g.status==='preparing'&&!g.candidateId.startsWith('capture-assembly:')?g.requirements:[]),...offensivePlans(s).filter(p=>p.faction===faction&&p.repairSince!==null).flatMap(p=>p.requirements)];
 // Occupation was reviewed first, with its own incoming guards and food
 // floor. A staging request may name that same city in this planning turn.
 const consolidating=new Set(activePlans(s).filter(p=>p.faction===faction&&p.phase==='consolidate').map(p=>p.target));
 for(const r of demands)if(r.defensePower&&!consolidating.has(r.cityId))prepareCityGarrison(s,faction,r);
 if(concentration)for(let n=0;n<PLANNING.concentration.partialUnits;n++)if(!prepareCityGarrison(s,faction,concentration.requirements[0],concentration))break;
}
function prepareCityGarrison(s,faction,r,concentration=null){
 const c=town(s,r.cityId);if(!c||c.owner!==faction||besieged(s,c.id))return;
 if(concentration&&(!concentration.full&&concentration.officerIds.length>=PLANNING.concentration.partialUnits||c.grain<r.grain||c.gold<r.gold))return;
 if(concentration?.purpose==='mobilize'){
  for(const id of concentration.intendedIds.filter(id=>!concentration.officerIds.includes(id))){
   const o=residentOfficer(s,id),from=o&&town(s,o.location);if(!o||o.faction!==faction||!from||o.army||o.destination||!mayReleaseRearWorker(s,from,id,{afterWork:true,operationalDemand:true})||economicStaffingError(s,from,[id]))continue;
   const path=safeStrategicTransportRoute(s,from.id,c.id,faction);if(!path)continue;
   const result=withFactionTask(s,concentration,()=>requestFactionOrder(s,faction,{kind:'transfer',cityId:from.id,officerIds:[id],target:c.id,cargo:{gold:0,grain:0,manpower:0},route:path,safeOnly:true},assignmentFor(s,id)?.action?'after':'now'));
   if(!result.error){concentration.officerIds.push(id);concentration.lastProgressDay=s.campaign.day;record(s,'city-force:'+from.id,'transfer',c.id,'按照前线成军需求调任实际人员，保留后方基本岗位及已付事务');return true;}
  }
  return false;
 }
 const occupation=r.purpose==='occupation';
 const roster=occupation?occupationRoster(s,c):c.units;
 let expected;
 if(occupation)expected=occupationReinforcements(s,c);
 else{
  const queued=s.campaign.domestic.orders.filter(q=>q.faction===faction&&q.kind==='transfer'&&q.target===c.id).flatMap(q=>town(s,q.cityId)?.units.filter(u=>q.officerIds.includes(u.id))||[]);
  const incoming=s.campaign.idle.filter(o=>o.faction===faction&&o.destination===c.id&&!o.journey?.blocked).map(o=>o.unit);
  expected=[...incoming,...queued];
 }
 const projected=[...roster,...expected];
 if(occupation){
  if(occupationGuardReady(s,c,projected))return;
 }else if(strategicPower(s,cityForce({...c,units:projected}))>=Math.max(r.defensePower,reserveNeed(s,c)))return;
 const grainFloor=occupation?strategicCityBudget(s,c).grainNeed:0;
 const view=intelligenceWorld(s,faction),donors=s.cities.filter(x=>x.owner===faction&&x.id!==c.id&&!besieged(s,x.id)).map(from=>({from,units:availableUnits(s,from,{ignoreConcentration:!!concentration}).filter(recovered).filter(u=>u.id!==from.governor),path:safeStrategicTransportRoute(view,from.id,c.id,faction)})).filter(x=>x.units.length&&x.path).sort((a,b)=>a.path.length-b.path.length||a.from.id.localeCompare(b.from.id));
 for(const {from,units,path}of donors){
  const remaining=occupation?occupationRoster(s,from):[];
  const choices=occupation?units:units.filter(u=>!concentration||concentration.intendedIds.includes(u.id)).slice(0,1);
  for(const u of choices){
   const work=assignmentFor(s,u.id)?.action;
   if(occupation){
    if(work||c.grain<grainFloor+foodUse([...expected,u])*OFFENSIVE.homeFoodDays)continue;
    if(!occupationGuardReady(s,from,remaining.filter(v=>v.id!==u.id)))continue;
   }
   const days=personnelRouteDays(view,{unit:u,location:from.id,destination:c.id,cargo:{gold:0,grain:0,manpower:0}},path);
   if(!Number.isFinite(days))continue;
   if(concentration){const extra=[...expected,u],daysLeft=days+(work?.remaining||0);if(c.grain<homeFood(s,c)+foodUse(extra)*daysLeft+armySupplyCapacity(extra))continue;}
   const timing=expeditionTiming(s,from.id,[u.id],{travelDays:days});if(timing.error)continue;
   // A resumed research job can have a zero charge on this work attempt.
   const research=from.domestic.research;
   const paidWork=work&&(work.cost>0||ACTIONS[work.key].kind==='research'&&research?.type===work.targetId&&research.spent>0);
   const transfer=()=>requestFactionOrder(s,faction,{kind:'transfer',cityId:from.id,officerIds:[u.id],target:c.id,cargo:{gold:0,grain:0,manpower:0},route:path,safeOnly:true},paidWork?'after':timing.choice);
   if(concentration&&!assemblyOfficerCompatible(s,faction,u,c,town(s,concentration.target)))continue;
   const result=concentration?transferFrontlineToConcentration(s,concentration,u.id,transfer):transfer();
   if(result.error)continue;
   if(concentration){if(!concentration.officerIds.includes(u.id))concentration.officerIds.push(u.id);concentration.lastProgressDay=s.campaign.day;}
   record(s,'city-force:'+from.id,'transfer',c.id,occupation?'调现役部队接防新占据点，抵达后复核守备':'按主攻准备调运现役部队补齐集结地守备，实际到达后重评');
   return true;
  }
 }
}
function waitForPlanRepair(s,p,reason){
 const forecast=forecastStrategicPreparation(strategicContext(s,p.faction),p.requirements,s.campaign.ai.algorithms);
 if(!forecast.feasible){cancelPlan(s,p,'当前准备无法补齐：'+reason);return false;}
 // A power gap needs actual eligible reinforcements, not another timeout.
 if(reason==='预计攻守优势不足'&&!s.cities.some(c=>c.owner===p.faction&&!besieged(s,c.id)&&perceivedRoute(s,c.id,p.columns?p.target:p.staging,p.faction)&&availableUnits(s,c).some(recovered))){cancelPlan(s,p,'当前无可用增援补齐攻守缺口');return false;}
 if(p.repairSince===null)p.repairSince=s.campaign.day;
 p.reason=reason+'，保留目标并等待真实准备';return true;
}
function reinforcePreparingPlans(s,faction){
 for(const plan of offensivePlans(s).filter(p=>p.faction===faction&&p.repairSince!==null&&p.reason.startsWith('预计攻守优势不足')&&(!p.columns||p.columns.every(c=>c.departureDay===null)))){
  // A new origin can make the column layout or route impossible. Keep its
  // officers and supplies uncommitted until the entire replacement is valid.
  const p=plan.columns?structuredClone(plan):plan;
  const staging=town(s,p.staging),target=observedCity(s,town(s,p.target),faction),actors=p.officerIds.map(id=>residentOfficer(s,id)?.unit||ownArmy(s,faction,id)?.units.find(u=>u.id===id)).filter(Boolean);
  if(actors.length!==p.officerIds.length)continue;
  const donors=s.cities.filter(c=>c.owner===faction&&!besieged(s,c.id)).map(c=>({c,path:perceivedRoute(s,c.id,p.columns?p.target:p.staging,faction),units:availableUnits(s,c).filter(recovered)})).filter(g=>g.path).sort((a,b)=>a.path.length-b.path.length||a.c.id.localeCompare(b.c.id));
  let added=0;
  for(const donor of donors)for(const u of donor.units){
   if(added>=PLANNING.forceVariants||strategicCapabilities(s,plannedCombatForce(s,staging,actors)).field>=p.military.defensePower*p.military.requiredAdvantage)break;
   let g=p.origins.find(g=>g.cityId===donor.c.id);
   if(strategicDepartureError(s,{cityId:donor.c.id,faction,officerIds:[...donor.c.units.filter(v=>p.officerIds.includes(v.id)).map(v=>v.id),u.id],target:p.target}))continue;
   if(!g){g={cityId:donor.c.id,officerIds:[],grain:0};p.origins.push(g);}g.officerIds.push(u.id);p.officerIds.push(u.id);actors.push(u);added++;
   const grain=armySupplyCapacity([u]);g.grain+=grain;p.reserves[donor.c.id]=(p.reserves[donor.c.id]||0)+grain;
   if(!p.columns&&donor.c.id!==p.staging)p.reserves[p.staging]=(p.reserves[p.staging]||0)+grain;
   for(const id of new Set([donor.c.id,...(!p.columns?[p.staging]:[])])){let r=p.requirements.find(r=>r.cityId===id);const c=town(s,id);if(!r){r={cityId:id,gold:strategicCityBudget(s,c).goldNeed,grain:0,manpower:0};p.requirements.push(r);}r.grain=Math.ceil(homeFood(s,c)+(p.reserves[id]||0));}
  }
  if(!added)continue;
  if(p.columns){
   const groups=p.origins.map(g=>({c:town(s,g.cityId),units:actors.filter(u=>g.officerIds.includes(u.id))}));
   const columns=operationColumns(s,faction,target,groups,p.columnUnits);
   if(!columns||columns.length<2)continue;
   plan.columns=columns.map(({cityId,officerIds,route,days})=>({cityId,officerIds,route,days,departureDay:null}));
   plan.origins=p.origins;plan.officerIds=p.officerIds;
   plan.requirements=p.requirements;plan.reserves=p.reserves;
  }
  plan.reason='旬初为原目标补充真实现役部队，重新复核全部预算与守备';
 }
}
function keepRecoveryBudget(s,p,assessment,groups,returnDays){
 const context=strategicContext(s,p.faction);
 for(const g of groups){const c=g.c,b=strategicCityBudget(s,c),own=recoveryCityFacts(s,c,g.units,b,context),row=assessment.recovery.rows.find(r=>r.cityId===c.id);
  const sustainingGold=Math.max(0,own.recurringGold-own.income.gold)*Math.ceil((returnDays+PLANNING.recovery.horizonDays)/10),men=row?.men||0;
  const r=p.requirements.find(r=>r.cityId===c.id)||{cityId:c.id,gold:0,grain:0,manpower:0};
  r.gold=b.goldNeed+Math.min((row?.gold||0)+sustainingGold,Math.max(0,c.gold-b.goldNeed));r.manpower=reservedMen(c)+Math.min(men,Math.max(0,c.manpower-reservedMen(c)));
  // The loading event releases baggage only. Keep the already budgeted
  // road deliveries for every column drawing from this same depot.
  const delivery=assessment.supplyForecast.sourceRequirements.find(x=>x.cityId===c.id)?.grain||0;
  r.grain=Math.ceil(Math.max(homeFood(s,c)+(p.reserves[c.id]||0)+delivery,b.budget.reserve.grain+(row?.required.grain||0)));delete r.defensePower;if(!p.requirements.includes(r))p.requirements.push(r);
 }
 const goal=s.campaign.ai.factions[p.faction].strategy.goal;if(goal?.planId===p.id)goal.requirements=structuredClone(p.requirements);
}
function planDepartureBlocked(s,p,c,ids){
 const error=strategicDepartureError(s,{cityId:c.id,faction:p.faction,officerIds:ids,target:p.target});if(!error)return false;
 if(error===insufficientDepartureGuard&&waitingForCityRelief(s,c)){
  p.reason=`${c.name}等待援军实际接防，主攻部队留城待命`;return true;
 }
 if(observeStrategicThreat(s,c).power>cityDefense(s,c)){cancelPlan(s,p,c.name+'已有真实来袭且守备不足，终止进攻');return true;}
 // A cash forecast cannot fix an unstaffed farm. Re-form before dispatch
 // so availableUnits can keep an indispensable worker at home.
 const staffing=economicStaffingError(s,c,ids);
 // A manual post is an outside commitment. Preserve the objective while
 // its owner arranges a replacement, just as for an outstanding delivery.
 if(staffing&&p.phase==='prepare'&&!p.officerIds.some(id=>ownArmy(s,p.faction,id))&&
  ids.every(id=>{
   const job=assignmentFor(s,id);
   return !job||job.automatic||!['agriculture','commerce'].includes(job.direction);
  })){
  cancelPlan(s,p,'本城必要农商岗位无人接替，保留经办人并重新选择出征编组');return true;
 }
 if(!staffing){
  const desired=Math.ceil(Math.max(0,reserveNeed(s,c))+strategicPower(s,plannedCombatForce(s,c,c.units.filter(u=>ids.includes(u.id)))));
  let r=p.requirements.find(r=>r.cityId===c.id);if(!r){r={cityId:c.id,gold:strategicCityBudget(s,c).goldNeed,grain:Math.ceil(homeFood(s,c)),manpower:0};p.requirements.push(r);}r.defensePower=desired;
 }
 waitForPlanRepair(s,p,error);return true;
}
function progressCoordinatedPlan(s,p,actors,staging,target){
 const day=s.campaign.day,launched=actors.some(o=>o.army),groups=p.origins.map(g=>({c:town(s,g.cityId),units:actors.filter(o=>g.officerIds.includes(o.unit.id)).map(o=>o.unit),days:0}));
 if(groups.some(g=>g.c.owner!==p.faction)){cancelPlan(s,p,'军团整补基地失守，撤销协同进攻');return;}
 if(launched&&!continueOperation(s,p,actors,staging,target))return;
 if(p.phase==='attack')return;
 for(const g of groups){const pending=g.c.units.filter(u=>p.officerIds.includes(u.id));if(pending.length&&planDepartureBlocked(s,p,g.c,pending.map(u=>u.id))){if(launched&&p.phase!=='cancelled')cancelPlan(s,p,'协同发令后出兵条件变化，终止原接敌安排');return;}}
 const columns=operationColumns(s,p.faction,target,groups,p.columnUnits);
 if(!columns){cancelPlan(s,p,'协同路线失去控制，撤销未执行军令');return;}
 // Before the first departure, every real column must be supplied and able to
 // depart. Then save the common contact schedule; reloads never reset it.
 if(p.columns.every(c=>c.departureDay===null)){
  if(actors.some(o=>o.army||o.location!==p.origins.find(g=>g.officerIds.includes(o.unit.id)).cityId||!recovered(o.unit))){waitForPlanRepair(s,p,'参战部队尚未在本地整补就绪');return;}
  if(waitingForStrategicScout(s,p.faction,p.target)){p.reason='等待斥候更新目标情报后安排协同接敌';return;}
  for(const g of groups){const timing=expeditionTiming(s,g.c.id,g.units.map(u=>u.id),{assaultTarget:p.target});if(timing.error||timing.choice==='after'){p.reason=timing.error||timing.reason;return;}}
  const approach=Math.max(...columns.map(c=>c.days)),cap=strategicCapabilities(s,plannedCombatForce(s,staging,actors.map(o=>o.unit))),siegeDays=Math.max(2,Math.ceil(gateDurability(target).hp/Math.max(1,cap.siege)));
  const assessment=evaluateOffensive(s,{faction:p.faction,staging,target,groups,columns,assaultDays:approach,siegeDays,temperament:p.military.temperament});p.military=structuredClone(assessment.military);
  if(!assessment.accepted){handlePreparationFailure(s,p,assessment);return;}
  if(s.armies.length+columns.length>CAMPAIGN.maxArmies){p.reason='等待实际军团数量空额';return;}
  for(const c of columns){const home=town(s,c.cityId),ids=c.officerIds,q={cityId:c.cityId,officerIds:ids,leader:c.force.leader,advisor:c.force.advisor,target:p.target,route:c.route,policy:'auto'};
   const error=expeditionError(s,q,{scheduled:true,faction:p.faction});if(error){waitForPlanRepair(s,p,error);return;}
   if(home.grain<homeFood(s,home)+plannedGrain(s,home.id)){waitForPlanRepair(s,p,'本地出征口粮尚未实际到齐');return;}
  }
  p.columns=columns.map(({cityId,officerIds,route,days})=>({cityId,officerIds,route,days,departureDay:day+approach-days}));p.phase='assemble';p.updatedDay=day;p.repairSince=null;
  keepRecoveryBudget(s,p,assessment,groups,assessment.supplyDays);
 }
 for(const column of p.columns){
  if(column.officerIds.every(id=>ownArmy(s,p.faction,id)))continue;
  if(column.officerIds.every(id=>pendingDomesticOrder(s,id)?.notBeforeDay===column.departureDay))continue;
  if(day>column.departureDay){cancelPlan(s,p,'原定协同出发未能执行，旬初重新评估');return;}
  const c=town(s,column.cityId),units=column.officerIds.map(id=>c.units.find(u=>u.id===id));
  if(units.some(u=>!u)){cancelPlan(s,p,'协同军团人员离开原出发地');return;}
  const path=perceivedRoute(s,c.id,p.target,p.faction),force=plannedCombatForce(s,c,units);
  if(!path||JSON.stringify(path)!==JSON.stringify(column.route)||column.departureDay+strategicColumnTravelDays(s,force,path)>p.updatedDay+Math.max(...p.columns.map(c=>c.days))+PLANNING.tempo.contactWindowDays){cancelPlan(s,p,'协同路线或速度变化，无法在约定窗口接敌');return;}
  const timing=expeditionTiming(s,c.id,column.officerIds,{assaultTarget:p.target});if(timing.error||timing.choice==='after'){cancelPlan(s,p,'协同出发条件变化，无法按约接敌');return;}
  const grainBefore=c.grain;
  if(c.grain<homeFood(s,c)+plannedGrain(s,c.id)||!commandUnits(s,c,units,p.target,'attack','旬初保存各军团的接敌时间、路线、人员与任命',{notBeforeDay:column.departureDay,coordinatedOfficerIds:p.officerIds,assaultTarget:p.target})){cancelPlan(s,p,'协同出发的实际粮草或共同军令复核失败');return;}
  const remaining=c.units.filter(u=>p.officerIds.includes(u.id));if(remaining.length)p.reserves[c.id]=armySupplyCapacity(remaining);else delete p.reserves[c.id];
  const r=p.requirements.find(r=>r.cityId===c.id);if(r)r.grain=Math.ceil(Math.max(homeFood(s,c)+(p.reserves[c.id]||0),r.grain-(grainBefore-c.grain)));
 }
 if(p.officerIds.every(id=>ownArmy(s,p.faction,id))){if(p.phase!=='attack')p.updatedDay=day;p.phase='attack';p.repairSince=null;p.reason='各军团已从真实基地出发，按约定窗口协同接敌';}
 else p.reason='远路军团先行，近路军团按保存时间出发';
}
function recoverableBudget(assessment){
 return assessment.reason==='预计出征军费超出本城可用金'||!assessment.recovery.feasible&&assessment.recovery.rows.every(r=>r.repairable)&&assessment.reason===recoveryFailureReason(assessment.recovery);
}
function handlePreparationFailure(s,p,assessment){
 const recoverable=recoverableBudget(assessment)||assessment.reason==='预计攻守优势不足'&&assessment.military.attackPower>=assessment.military.defensePower*Math.max(PLANNING.tempo.minimumContinuationAdvantage,assessment.requiredAdvantage-PLANNING.tempo.continuationMargin);
 if(recoverable){
  addRecoveryRequirements(p.requirements,assessment.recovery,id=>town(s,id));
  if(assessment.reason==='预计出征军费超出本城可用金'){
   const total=assessment.recovery.rows.reduce((n,r)=>n+r.men,0);
   for(const row of assessment.recovery.rows){const r=p.requirements.find(r=>r.cityId===row.cityId),share=total?row.men/total:1/assessment.recovery.rows.length;r.gold=Math.max(r.gold,Math.ceil(strategicCityBudget(s,town(s,row.cityId)).goldNeed+assessment.militaryGold*share));}
  }
  waitForPlanRepair(s,p,assessment.reason);return;
 }
 cancelPlan(s,p,assessment.reason);
}
function continueOperation(s,p,actors,staging,target){
 const day=s.campaign.day,engaged=actors.some(o=>o.army&&fighting(s,o.army.id));
 if(!engaged){
  const armies=[...new Set(actors.map(o=>o.army).filter(Boolean))],unitForce={...plannedCombatForce(s,staging,actors.map(o=>o.unit)),morale:Math.min(80,...armies.map(a=>a.morale)),hunger:Math.max(staging.hunger||0,...armies.map(a=>a.hunger||0))};
  const view=intelligenceWorld(s,p.faction),terrain=campaignBattleTerrain(s,staging.id,target.id);let cap=strategicCapabilities(s,unitForce,{terrain});
  const approach=Math.max(0,...actors.map(o=>{
   if(o.army)return arrivalDays(view,o.army,p.target)+Math.max(0,(o.army.cooldownDay||0)-day);
   const c=p.columns?.find(c=>c.officerIds.includes(o.unit.id));
   return c?Math.max(0,c.departureDay-day)+c.days:assaultTravelDays(view,unitForce,p.target);
  }));
  const gateDays=Math.max(2,Math.ceil(gateDurability(target).hp/Math.max(1,cap.siege))),opposition=assessStrategicOpposition(s,{faction:p.faction,target,approachDays:approach,siegeDays:gateDays,power:(v,a)=>strategicPower(v,a,{opponents:unitForce.units,terrain}),arrivalDays});
  // Admission and turn review must agree: an observed undefended city is
  // occupied on arrival. Its intact gate cannot invent a months-long siege.
  const siegeDays=opposition.total===0?0:gateDays;
  cap=strategicCapabilities(s,unitForce,{opponents:observedOpponents(view,target,opposition),terrain});
  const defense=estimateStrategicEnemy(s,p.faction,target.id,opposition.total),losses=Math.ceil(unitForce.units.reduce((n,u)=>n+u.troops,0)*estimateCombatLossFraction(cap.field,defense)),context=strategicContext(s,p.faction);
  const homeIds=[...new Set(actors.map(o=>o.army?.homeCity||o.location))];
  const cities=homeIds.map(id=>{const c=town(s,id),units=actors.filter(o=>(o.army?.homeCity||o.location)===id).map(o=>o.unit);if(c?.owner!==p.faction||!units.length)return null;return {...recoveryCityFacts(s,c,units,strategicCityBudget(s,c),context),trainingRate:units.reduce((n,u)=>n+u.troops*trainingRate(u,c),0)/Math.max(1,units.reduce((n,u)=>n+u.troops,0))};}).filter(Boolean);
  if(!cities.length){cancelPlan(s,p,'实际返城补兵基地已失守，保存部队');return false;}
  const returnDays=Math.max(0,...homeIds.map(id=>{const units=actors.filter(o=>(o.army?.homeCity||o.location)===id).map(o=>o.unit),path=perceivedRoute(s,target.id,id,p.faction);return path?(p.columns?strategicColumnTravelDays:strategicTravelDays)(s,{...unitForce,units},path,target.id):Infinity;}));
  const recovery=assessRecoveryCapacity({day,returnDays:approach+siegeDays+returnDays+2,cities},losses),intel=cityIntelligence(s,target.id,p.faction);
  const temperament=p.military.temperament,tolerance=temperamentTolerance(temperament,losses/Math.max(1,unitForce.units.reduce((n,u)=>n+u.troops,0)),recovery);
  // Paid costs may reduce the cash buffer, but cannot raise an already
  // accepted combat margin. New opposition, food and recovery still veto.
  let required=Math.min(p.military.requiredAdvantage,temperamentAdvantage(continuationAdvantageRequirement(offensivePolicy(s,p.faction).ratio,recovery,{known:!!intel.data,observedDay:intel.day},day),tolerance));
  // Once both approaches are committed to a last stronghold, a small
  // change in the replacement buffer need not send both armies home.
  // Unknown defenders, new relief and incomplete columns get no discretion.
  const jointFinalAssault=homeIds.length>1&&p.columns&&actors.every(o=>o.army)&&armies.length===p.columns.length
   &&intel.data&&day-intel.day<=CAMPAIGN_TIME.daysPerTurn&&!opposition.reinforcementPower&&!opposition.contestingPower
   &&recovery.feasible&&recovery.projectedCoverage>=1.5&&recovery.currentCoverage>=.9
   &&losses<=PLANNING.temperament.maximumLossShare*unitForce.units.reduce((n,u)=>n+u.troops,0)
   &&!!planVictoryStrategy(context).targets[p.target]?.elimination;
  if(jointFinalAssault)
   required=Math.min(required,Math.max(PLANNING.recovery.minimumAdvantage,required-PLANNING.tempo.continuationMargin));
  const previousRelief=p.military.reinforcementPower;
  p.military={model:'static-v2-no-bonds',attackOutput:cap.assessment.output,attackDurability:cap.assessment.durability,attackPower:cap.field,defensePower:defense,requiredAdvantage:required,estimatedLosses:losses,emergencyMen:opposition.emergencyMen,reinforcementPower:opposition.reinforcementPower,contestingPower:opposition.contestingPower,staleMargin:opposition.staleMargin,observedDay:intel.day,recovery,temperament:structuredClone(temperament)};
  if(cap.field<defense*required&&!committedAssaultHolds({
   approach:s.campaign.ai.factions[p.faction].approach,ratio:cap.field/defense,required,previousRelief,opposition,recovery,
   jointFinalAssault:jointFinalAssault&&intel.visible,
   fresh:!!intel.data&&day-intel.day<=CAMPAIGN_TIME.daysPerTurn,
   allMarching:!unitForce.hunger&&actors.every(o=>o.army?.target===p.target&&o.army.supply>0&&o.army.travel),
   lossShare:losses/Math.max(1,unitForce.units.reduce((n,u)=>n+u.troops,0))
  })){cancelPlan(s,p,'新情报显示敌军动员或增援后优势不足，保存部队');return false;}
  const counter=occupationCounterRisk(s,view,p.faction,target,opposition,approach+siegeDays+PLANNING.assemblyDays);
  const survivors=cap.field*(1-losses/Math.max(1,unitForce.units.reduce((n,u)=>n+u.troops,0)));
  if(!canHoldAfterCapture(survivors,counter.counterEstimate*OFFENSIVE.counterattackWeight,counter.immediateCounter,offensivePolicy(s,p.faction))){cancelPlan(s,p,'新情报显示敌军增援可在占领后反攻，预计守城优势不足，保存部队');return false;}
  if(!recovery.feasible){cancelPlan(s,p,recoveryFailureReason(recovery)+'，保存部队');return false;}
  // Winning a field engagement clears the march order, not the position
  // on the road. Recheck each interrupted column from that actual point.
  // Do not issue a partial restart before the other columns pass review.
  const coordinated=p.columns&&armies.length===p.columns.length&&armies.every(a=>followsApprovedAssault(s,a,p))
   &&jointAdvanceFunded(s,armies,intel,approach,siegeDays);
  const resumes=[];
  for(const a of armies){
   if(coordinated)continue;
   const resume=interruptedAssault(s,a,p);
   if(!resume&&!followsApprovedAssault(s,a,p))continue;
   let column=a;
   if(resume){
    const from=a.travel?.to||a.location,path=findCampaignRoute(view,from,p.target,p.faction);
    if(!path||(!a.travel&&!path.length)){cancelPlan(s,p,'野战后原进攻路线不再可用，撤回整补');return false;}
    column={...a,target:p.target,roadPolicy:'auto',route:a.travel?[from,...path]:path};
    resumes.push({a,path});
   }
   const canSupply=returnDepotEligibility(s,a);
   const supply=reviewExpeditionSupply(s,column,{target,siegeDays,reviewDays:CAMPAIGN_TIME.daysPerTurn,
    returnDepot:position=>nearestReturnDepot(s,position,canSupply)});
   if(!supply.advance.feasible&&(!supply.advance.funded||!supply.delayedRetreat?.feasible)){
    const reason=supply.retreat.feasible
     ?'现有粮道难以支持接敌后驻守或返仓，趁归路粮草尚足回撤'
     :'现有粮道不足以维持本次进攻，回城补给';
    cancelPlan(s,p,reason);return false;
   }
  }
  for(const {a,path} of resumes){
   // The shared order handler prepends an unfinished leg itself. When that
   // leg reaches the objective there is no additional route to specify.
   const error=orderCampaignArmy(s,a.id,p.target,'auto',{scheduled:true,faction:p.faction,...(path.length?{path}:{})});
   if(error){cancelPlan(s,p,'野战后无法续行原进攻军令，撤回整补');return false;}
   record(s,a.id,'attack',p.target,'野战获胜，复核守军、战力和粮道后继续原攻势');
  }
 }
 if(!actors.some(o=>o.army&&(o.army.route.length||o.army.travel||fighting(s,o.army.id)))){cancelPlan(s,p,'进攻部队已撤回，结束本次计划');return false;}
 return true;
}
function progressPlan(s,p){return withFactionTask(s,p,()=>executeCapturePlan(s,p));}
function executeCapturePlan(s,p){
 const day=s.campaign.day,target=observedCity(s,town(s,p.target),p.faction),staging=town(s,p.staging);
 if(p.phase==='consolidate'&&target.owner!==p.faction){cancelPlan(s,p,'原占领城市失守，结束当地巩固');return;}
 if(target.owner!==p.faction&&!factionsHostile(s,p.faction,target.owner)){cancelPlan(s,p,'外交约定已改变敌对关系，撤销未执行的进攻');return;}
 if(target.owner===p.faction){if(p.phase!=='consolidate'){p.phase='consolidate';p.updatedDay=day;p.reserves={};p.repairSince=null;p.reason='目标已占领，恢复守备与粮道';}
  if(besieged(s,target.id))p.reason='新占据点正受围攻，继续巩固';
  else if(!occupationGuardReady(s,target,occupationRoster(s,target)))p.reason='新占据点实际守备不足，等待接防';
  else if(target.grain<homeFood(s,target))p.reason='新占据点留粮不足，等待补给';
  else if(!target.units.every(recovered))p.reason='新占据点驻军尚待休整';
  else{
   p.phase='complete';p.updatedDay=day;p.reason='新占据点守备与留粮已落实，完成巩固';
   if(s.campaign.ai.factions[p.faction].strategy.goal?.planId===p.id)s.campaign.ai.factions[p.faction].stance='develop';
  }
  return;
 }
 if(staging.owner!==p.faction){cancelPlan(s,p,'集结地失守，撤销作战计划');return;}
 const actors=p.officerIds.map(id=>{const o=residentOfficer(s,id),a=ownArmy(s,p.faction,id);return o?.faction===p.faction?o:a?{unit:a.units.find(u=>u.id===id),army:a,location:a.location,faction:p.faction}:null;}).filter(Boolean);
 if(actors.length!==p.officerIds.length){cancelPlan(s,p,'人员损失或离队，重新评估战力');return;}
 // Release an obsolete reservation before the normal review this turn.
 // Never redirect a column already in the field or free a worker by force.
 if(p.phase==='prepare'&&day>p.deadline&&actors.every(o=>!o.army)&&p.origins.some(g=>{
  const c=town(s,g.cityId),job=c.owner===p.faction&&strandedBuilder(s,c);
  return job&&g.officerIds.includes(job.officerId)&&expeditionTiming(s,c.id,[job.officerId],{assaultTarget:p.target}).reform;
 })){cancelPlan(s,p,'异地工程停工，原经办人留守，重新评估进攻编组');return;}
 if(p.columns){progressCoordinatedPlan(s,p,actors,staging,target);return;}
 if(p.phase==='attack'){continueOperation(s,p,actors,staging,target);return;}
 if(actors.some(o=>!recovered(o.unit))){waitForPlanRepair(s,p,'参战部队伤兵过多，先救治整补');return;}
 if(p.phase!=='attack'&&strategicCapabilities(s,plannedCombatForce(s,staging,actors.map(o=>o.unit))).field<estimateStrategicEnemy(s,p.faction,target.id,cityDefense(s,target,p.faction))*1.05){cancelPlan(s,p,'目标增援后优势消失，暂缓进攻');return;}
 // Check every remaining source before dispatching any part of an assembly.
 for(const c of s.cities.filter(c=>c.owner===p.faction)){
  const ids=c.units.filter(u=>p.officerIds.includes(u.id)).map(u=>u.id);
  if(ids.length&&planDepartureBlocked(s,p,c,ids))return;
 }
 let dispatched=false;
 for(const g of p.origins){
  const c=town(s,g.cityId);if(c.owner!==p.faction){cancelPlan(s,p,'出兵城失守，撤销未执行军令');return;}
  if(c.id===p.staging)continue;
  if(!c.units.some(u=>g.officerIds.includes(u.id)))releaseSourceCarry(s,p,c);
  const units=c.units.filter(u=>g.officerIds.includes(u.id)&&!u.mission&&!u.scouting&&!pendingDomesticOrder(s,u.id));if(!units.length)continue;
  if(!perceivedRoute(s,c.id,p.staging,p.faction)){cancelPlan(s,p,'集结通道失去控制');return;}
  if(c.grain<g.grain+homeFood(s,c))continue;
  if(commandUnits(s,c,units,p.staging,'stage','按势力计划赴前线集结',{assaultTarget:p.target})){dispatched=true;if(!c.units.some(u=>g.officerIds.includes(u.id)))releaseSourceCarry(s,p,c);}
 }
 if(dispatched){p.repairSince=null;if(p.phase==='prepare'){p.phase='assemble';p.updatedDay=day;}}
 const ready=actors.every(o=>!o.army&&!o.unit.mission&&!o.unit.scouting&&o.location===p.staging&&staging.units.includes(o.unit)&&!pendingDomesticOrder(s,o.unit.id));
 if(!ready||besieged(s,staging.id)){p.reason=besieged(s,staging.id)?'集结地遭围城，先守城':p.officerIds.some(id=>pendingDomesticOrder(s,id))?'等待参战武将完成事务后集结':'各城部队正在集结，等待全部到齐';return;}
 const units=actors.map(o=>o.unit),leave=strategicPower(s,cityForce({...staging,units:staging.units.filter(u=>!p.officerIds.includes(u.id))}));
 if(waitingForStrategicScout(s,p.faction,p.target)){p.reason='等待斥候更新目标情报后再决定进攻';return;}
 if(leave<Math.max(0,reserveNeed(s,staging))){planDepartureBlocked(s,p,staging,units.map(u=>u.id));return;}
 if(staging.grain<plannedGrain(s,staging.id)+homeFood(s,staging)){p.reason='保留本城口粮后出征粮草不足，等待实际运输到达';return;}
 // Evaluate the whole assembled force before interrupting anybody or launching
 // a column, so a protected worker cannot cause a partial assault.
 const timing=expeditionTiming(s,staging.id,units.map(u=>u.id),{assaultTarget:p.target});
 if(timing.error||timing.choice==='after'){p.reason=timing.error||timing.reason;return;}
 const cap=strategicCapabilities(s,{...cityForce(staging),units}),defense=cityDefense(s,target,p.faction);
 const assaultDays=assaultTravelDays(s,{...cityForce(staging),units},target.id);
 if(!Number.isFinite(assaultDays)){cancelPlan(s,p,'当前军团缺少船只或路线已无法通行');return;}
 const formations=units.length<=10?[{c:staging,units}]:jointFormations([{c:staging,units}],10);
 if(!formations){cancelPlan(s,p,'实际到齐人员不足以组成完整协同军团，重新集结');return;}
 const columns=formations.length>1?operationColumns(s,p.faction,target,[{c:staging,units}],10):null;
 if(formations.length>1&&!columns){cancelPlan(s,p,'完整军团无法沿实际道路出征');return;}
 const assessment=evaluateOffensive(s,{faction:p.faction,staging,target,groups:[{c:staging,units,days:0}],columns,assaultDays:columns?Math.max(...columns.map(c=>c.days)):assaultDays,siegeDays:defense===0?0:Math.max(2,Math.ceil(gateDurability(target).hp/Math.max(1,cap.siege))),temperament:p.military.temperament});
 p.military=structuredClone(assessment.military);
 if(!assessment.accepted){handlePreparationFailure(s,p,assessment);return;}
 if(s.armies.length+formations.length>CAMPAIGN.maxArmies)return;
 for(const f of formations){const ids=f.units.map(u=>u.id);if(expeditionError(s,{cityId:staging.id,officerIds:ids,leader:ids[0],advisor:ids[0],target:p.target,policy:'auto'},{scheduled:true,faction:p.faction}))return;}
 let sent=0;for(const f of formations)if(commandUnits(s,staging,f.units,p.target,'attack',assessment.reason,{coordinatedOfficerIds:p.officerIds,assaultTarget:p.target}))sent++;
 if(sent){p.phase='attack';p.updatedDay=day;p.reserves={};p.repairSince=null;p.reason=assessment.reason;
  const b=strategicCityBudget(s,staging);
  const own=recoveryCityFacts(s,staging,units,b,strategicContext(s,p.faction)),returnDays=assessment.supplyDays;
  const sustainingGold=Math.max(0,own.recurringGold-own.income.gold)*Math.ceil((returnDays+PLANNING.recovery.horizonDays)/10);
  p.requirements=[{cityId:staging.id,gold:b.goldNeed+Math.min(assessment.replacementGold+sustainingGold,Math.max(0,staging.gold-b.goldNeed)),grain:Math.ceil(Math.max(homeFood(s,staging),b.budget.reserve.grain+(assessment.recovery.rows.find(r=>r.cityId===staging.id)?.required.grain||0))),manpower:reservedMen(staging)+Math.min(assessment.estimatedLosses,Math.max(0,staging.manpower-reservedMen(staging)))}];
  const g=s.campaign.ai.factions[p.faction].strategy.goal;if(g?.planId===p.id)g.requirements=structuredClone(p.requirements);
 }
}
// Size a shipment against vacancies that can actually be filled at the front.
// Expected local recovery only reduces requests. Nothing is credited in advance.
function fundedRefillTarget(s,c,intent,b){
 if(!['front','staging','recovery'].includes(intent?.role)||c.hunger||b.budget.shortages.grain||c.grain<=b.grainNeed)return 0;
 let cash=c.gold,men=0;
 for(const {units,cap,floor} of refillGroups(s,c,b)){
  for(const u of units){
   const gap=Math.min(troopCapacity(u),cap)-u.troops-u.wounded;
   const n=Math.min(gap,affordableTraining(u,cash-floor,c));
   men+=n;cash-=trainingCost(u,n,c);
  }
 }
 if(men<=intent.manpowerNeed)return 0;
 const fed=fedRecruits(c.grain-b.grainNeed,Math.min(men,growthAllowance(s,c,b)));
 const local=b.budget.income.manpower+Math.min(c.wounded,10*cityWoundedRecovery(c,s));
 return Math.max(0,fed-local);
}
function logistics(s,faction){
 const ai=s.campaign.ai,cities=s.cities.filter(c=>c.owner===faction&&!besieged(s,c.id));
 const priority=withCitySupplyQueries(s,()=>new Map(cities.map(c=>[c.id,cityBudget(s,c,{includeWork:false})])));
 cities.sort((a,b)=>Number(priority.get(b.id).shortages.grain>0||priority.get(b.id).shortages.gold>0)-Number(priority.get(a.id).shortages.grain>0||priority.get(a.id).shortages.gold>0)||(priority.get(a.id).daysSupply??Infinity)-(priority.get(b.id).daysSupply??Infinity)||a.gold-b.gold||a.id.localeCompare(b.id));
 const inbound=(id,key)=>s.campaign.idle.filter(o=>o.faction===faction&&(o.relayDestination||o.convoyCycle?.target||o.destination)===id).reduce((n,o)=>n+(key==='grain'&&o.convoyCycle?o.cargo.grain+o.convoyCycle.batch*(o.convoyCycle.remaining-(o.convoyCycle.leg==='out'?1:0)):o.cargo?.[key]||0),0)+s.campaign.domestic.orders.filter(q=>q.faction===faction&&q.kind==='transfer'&&q.target===id).reduce((n,q)=>n+(q.cargo?.[key]||0)*(key==='grain'?q.cycles||1:1),0);
 const outbound=(id,key)=>s.campaign.domestic.orders.filter(q=>q.faction===faction&&q.kind==='transfer'&&q.cityId===id).reduce((n,q)=>n+(q.cargo?.[key]||0),0);
 const funds=new Map();
 const budgetFor=c=>{
  if(!funds.has(c.id))funds.set(c.id,strategicCityBudget(s,c));
  return funds.get(c.id);
 };
 // Keep a donor's own funded replacements. Existing commitments remain floors.
 const targets=withPlanningQueries(s,()=>new Map(cities.map(c=>{
  const intent=ai.cities[c.id];
  return [c.id,Math.max(intent?.manpowerNeed||0,fundedRefillTarget(s,c,intent,budgetFor(c)))];
 })));
 const minimum=SUPPORT.minimumCargo;
 // The assembly forecast counts local soldiers as well as units en route.
 // Ordinary shipments (including empty trips to a depot) must not transfer
 // those locals away while the incoming batch is still being gathered.
 const assembly=activeConcentration(s,faction)?.staging;
 const spareMen=x=>x.manpower-reservedMen(x)-Math.max(musterReserve(),targets.get(x.id))-outbound(x.id,'manpower');
 for(const c of cities){
  const intent=ai.cities[c.id],budget=budgetFor(c);
  const capacity=ECONOMY_RULES.capacity.manpowerMax-reservedMen(c);
  // A saturated front can consume the next convoy before another carrier
  // arrives. Replenish one turn of recurring deficit, less all grain already
  // travelling. This demand never credits the depot before actual delivery.
  const short=constrainedFront(c,intent)
   ?Math.max(0,budget.budget.costs.grain-budget.budget.grainProduction):0;
  const grainDemand=Math.max(intent?.grainNeed||2500,Math.min(grainCapacity(c),intent?.grainNeed||0)+short);
  // A post accepts grain and reserves only. Never attach an illegal gold shipment.
  const need={gold:isMainCity(c)?Math.max(0,Math.max(budget.goldNeed+500,intent?.goldNeed||0)-c.gold-inbound(c.id,'gold')):0,grain:Math.max(0,grainDemand-c.grain-inbound(c.id,'grain')),manpower:Math.max(0,Math.min(capacity,targets.get(c.id))-c.manpower+reservedMen(c)-inbound(c.id,'manpower'))};
  const emergency=need.grain>0&&(c.hunger>0||budget.budget.daysSupply!==null&&budget.budget.daysSupply<ECONOMY_RULES.budget.criticalFoodDays);
  if(need.gold<minimum.gold&&need.grain<minimum.grain&&need.manpower<minimum.manpower)continue;
  const routeView=intelligenceWorld(s,faction);
  // A transfer leaves the escort stationed at the destination. A full,
  // defended depot needs supplies, not another combat formation.
  const stockedGarrison=!emergency&&intent&&intent.role!=='staging'&&
   c.units.filter(u=>u.troops&&!u.mission).length>=PLANNING.tempo.jointUnits&&
   strategicPower(s,cityForce(c))>=intent.defenseNeed;
  const daily=localFoodUse(c);
  // Recompute for each destination after previous deliveries were ordered.
  // Share read-only depot forecasts within this scan; release the scope before
  // ranking or dispatch can appoint a courier, spend stock or queue an order.
  const sources=withCitySupplyQueries(s,()=>cities.filter(x=>x.id!==c.id).flatMap(x=>{
   const keepTroops=stockedGarrison||(!emergency&&x.id===assembly);
   const units=cityPersonnel(s,x.id).filter(({unit:u,army})=>
    !army&&!u.mission&&!u.wounded&&u.id!==x.governor&&(!keepTroops||!u.troops)&&
    (emergency||!formingCommand(s,x,u.id))&&!busy(s,u.id,emergency)&&!economicStaffingError(s,x,[u.id])&&
    (!u.troops||!strategicDepartureError(s,{faction,cityId:x.id,target:c.id,officerIds:[u.id]})&&
     (!personnelCityBorder(s,x)||personnelCityBorder(s,c)||emergency))).map(o=>o.unit);
   if(!units.length)return [];
   const sourceBudget=budgetFor(x),cargo={gold:Math.floor(Math.max(0,Math.min(need.gold,x.gold-Math.max(sourceBudget.goldNeed,ai.cities[x.id]?.goldNeed||0)-1000))),grain:Math.floor(Math.max(0,Math.min(need.grain,x.grain-Math.max(3500,sourceBudget.grainNeed,ai.cities[x.id]?.grainNeed||0)))),manpower:Math.max(0,Math.min(need.manpower,spareMen(x)))};
   if(cargo.gold<minimum.gold&&cargo.grain<minimum.grain&&cargo.manpower<minimum.manpower)return [];
   const path=safeStrategicTransportRoute(routeView,x.id,c.id,faction);
   if(!path)return [];
   const distance=path.reduce((n,id,i)=>n+roadCost(routeView,i?path[i-1]:x.id,id),0);
   const ordinaryGrain=!emergency&&cargo.grain>0&&!cargo.gold&&!cargo.manpower;
   if(ordinaryGrain){
    // An adjacent, well-fed front can also accept a real redistribution.
    // Moving m soldiers reduces the absolute gap iff 0 < m < source - dest.
    const redistribute=intent?.role==='front'&&ai.cities[x.id]?.role==='front'&&
     neighbors(s,c.id).includes(x.id)&&!budget.budget.shortages.grain&&!sourceBudget.budget.shortages.grain;
    const troops=city=>city.units.reduce((n,u)=>n+u.troops,0);
    const gap=redistribute?troops(x)-troops(c):0;
    for(let i=units.length-1;i>=0;i--){
     const u=units[i];
     if(!u.troops)continue;
     const after=localFoodUse({...c,units:[...c.units,u]});
     if(u.troops<gap&&c.grain>=after*ECONOMY_RULES.ai.foodReserveDays)continue;
     const added=after-daily;
     if(cargo.grain<=added*OFFENSIVE.homeFoodDays)units.splice(i,1);
    }
    if(!units.length)return [];
   }
   const escort=ordinaryGrain?Math.min(...units.map(u=>u.troops)):0;
   return [{c:x,path,units,sourceBudget,cargo,distance,escort,ordinaryGrain}];
  }).sort((a,b)=>a.distance-b.distance||a.escort-b.escort||a.c.id.localeCompare(b.c.id)));
  if(!sources.length){
   // A depot with stock but only its governor cannot originate a convoy.
   // Send a real eligible carrier there first; a later turn review may load
   // actual stock only after arrival through the normal transfer handler.
   const fetchMen=need.gold<minimum.gold&&need.grain<minimum.grain&&need.manpower>=minimum.manpower&&targets.get(c.id)>(intent?.manpowerNeed||0);
   const depots=cities.filter(x=>x.id!==c.id&&!s.campaign.idle.some(o=>o.faction===faction&&o.destination===x.id)&&!s.campaign.domestic.orders.some(q=>q.faction===faction&&q.kind==='transfer'&&q.target===x.id))
    .filter(x=>{
     if(fetchMen)return spareMen(x)>=minimum.manpower;
     const b=budgetFor(x);
     return need.grain>=300&&x.grain-Math.max(b.grainNeed,ai.cities[x.id]?.grainNeed||0)>=3000||need.gold>=100&&x.gold-Math.max(b.goldNeed,ai.cities[x.id]?.goldNeed||0)>=1000;
    })
    .map(x=>({c:x,path:safeStrategicTransportRoute(routeView,c.id,x.id,faction)})).filter(x=>x.path);
   const carriers=cityPersonnel(s,c.id).filter(o=>!o.army&&!formingCommand(s,c,o.unit.id)&&!o.unit.mission&&!o.unit.wounded&&o.unit.id!==c.governor&&!busy(s,o.unit.id)&&!economicStaffingError(s,c,[o.unit.id]))
    .map(o=>o.unit).sort((a,b)=>a.troops-b.troops||a.id.localeCompare(b.id));
   let sent=false;
   for(const depot of depots){
    for(const u of carriers){
     if(!emergency&&c.id===assembly&&u.troops)continue;
     if(fetchMen&&(u.troops||assignmentFor(s,u.id)))continue;
     if(strategicDepartureError(s,{faction,cityId:c.id,target:depot.c.id,officerIds:[u.id]}))continue;
     const days=personnelRouteDays(routeView,{unit:u,location:c.id,destination:depot.c.id,cargo:{gold:0,grain:0,manpower:0}},depot.path);
     if(days+(assignmentFor(s,u.id)?.action?.remaining||0)>PLANNING.preparationTurns*10||depot.c.grain<homeFood(s,depot.c)+foodUse([u])*(days+OFFENSIVE.homeFoodDays))continue;
     funds.clear();
     const result=requestFactionOrder(s,faction,{kind:'transfer',cityId:c.id,officerIds:[u.id],target:depot.c.id,cargo:{gold:0,grain:0,manpower:0},route:depot.path,safeOnly:true},'after');
     if(!result.error){record(s,'city-force:'+c.id,'transfer',depot.c.id,'派实际人员前往有库存的后方粮仓，抵达后再复核装运支援');sent=true;break;}
    }
    if(sent)break;
   }
  }
  for(const x of sources){
   const {sourceBudget,cargo}=x;
   const units=x.units.filter(u=>{
    const reserved=formingCommand(s,x.c,u.id);
    if(!u.troops&&!reserved)return true;
    const days=personnelRouteDays(routeView,{unit:u,location:x.c.id,destination:c.id,cargo},x.path);
    if(days>20&&reserved)return false;
    if(!u.troops)return true;
    return c.grain+cargo.grain+inbound(c.id,'grain')>=homeFood(s,c)+foodUse([u])*(days+OFFENSIVE.homeFoodDays);
   });
   const pureGrain=cargo.grain>0&&!cargo.gold&&!cargo.manpower;
   const u=rankOfficerCandidates(s,units,{task:'transfer',city:x.c.id,destination:c.id,cargo}).sort((a,b)=>Number(staffingOfficer(s,a.unit.id))-Number(staffingOfficer(s,b.unit.id))||Number(a.unit.troops>0)-Number(b.unit.troops>0)||(x.ordinaryGrain?a.unit.troops-b.unit.troops:0)||Number(pureGrain&&hasStrategicTrait(b.unit,'cycleCargo'))-Number(pureGrain&&hasStrategicTrait(a.unit,'cycleCargo'))||b.recommendation.score-a.recommendation.score||a.unit.id.localeCompare(b.unit.id))[0]?.unit;if(!u)continue;
   const cycles=pureGrain&&!u.troops&&hasStrategicTrait(u,'cycleCargo')?Math.min(SUPPORT.maximumCycles,Math.floor(cargo.grain/SUPPORT.minimumCargo.grain),Math.floor(Math.max(0,x.c.grain-sourceBudget.grainNeed)/Math.max(SUPPORT.minimumCargo.grain,Math.ceil(cargo.grain/2)))):0;
   if(cycles>=2)cargo.grain=Math.max(SUPPORT.minimumCargo.grain,Math.ceil(cargo.grain/cycles));
   const relay=hasStrategicTrait(u,'relayCargo')?x.path.slice(0,-1).find(id=>s.cities.some(t=>t.id===id&&t.owner===faction))||null:null;
   const staffing=staffingOfficer(s,u.id);
   // Discard every budget before the shared handler can change staff, stock
   // or commitments, including a rejected request with partial preparation.
   funds.clear();
   const result=requestFactionOrder(s,faction,{kind:'transfer',cityId:x.c.id,officerIds:[u.id],target:c.id,cargo,route:x.path,relay,cycles:cycles>=2?cycles:0,safeOnly:true},emergency?'now':'after');
   if(!result.error){if(staffing)ai.staffing=ai.staffing.filter(p=>p.officerId!==u.id);record(s,`city-force:${x.c.id}`,'transport',c.id,`${staffing?'口粮救急优先于原调任任务；':''}调运${cargo.gold}金、${cargo.grain}粮、${cargo.manpower}预备兵支援${c.name}，实际沿路运输`);break;}
  }
 }
 funds.clear();
 // Receive-grain commanders can meet a real city-to-city convoy at a safe
 // intermediate node. Handoff still happens only on actual co-location.
 for(const a of s.armies.filter(a=>a.faction===faction&&!a.disbanded&&!a.travel&&!fighting(s,a.id)&&isJunction(s,a.location)&&armyStrategicTrait(a,'receiveGrain')&&a.supply<Math.min(a.supplyCapacity,foodUse(a.units)*8))){
  if(s.campaign.idle.some(o=>o.faction===faction&&o.cargo?.grain&&[o.location,...(o.journey?.route||[])].includes(a.location))||s.campaign.domestic.orders.some(q=>q.faction===faction&&q.kind==='transfer'&&q.cargo.grain&&q.route?.includes(a.location)))continue;
  const routeView=intelligenceWorld(s,faction);
  const choices=[];for(const from of cities){const first=safeStrategicTransportRoute(routeView,from.id,a.location,faction);if(!first)continue;for(const to of cities.filter(c=>c.id!==from.id)){const last=safeStrategicTransportRoute(routeView,a.location,to.id,faction);if(!last)continue;const path=[...first,...last];if(new Set([from.id,...path]).size!==path.length+1)continue;choices.push({from,to,path,cost:path.reduce((n,id,i)=>n+roadCost(s,i?path[i-1]:from.id,id),0)});}}
  choices.sort((x,y)=>x.cost-y.cost||x.from.id.localeCompare(y.from.id)||x.to.id.localeCompare(y.to.id));
  for(const x of choices){const b=strategicCityBudget(s,x.from),grain=Math.floor(Math.min(a.supplyCapacity-a.supply,Math.max(0,x.from.grain-b.grainNeed)));if(grain<SUPPORT.minimumCargo.grain)continue;
   const units=cityPersonnel(s,x.from.id).filter(o=>!o.army&&!o.unit.mission&&!o.unit.troops&&!o.unit.wounded&&o.unit.id!==x.from.governor&&!busy(s,o.unit.id)&&!economicStaffingError(s,x.from,[o.unit.id])).map(o=>o.unit),cargo={gold:0,grain,manpower:0},u=rankOfficerCandidates(s,units,{task:'transfer',city:x.from.id,destination:x.to.id,cargo})[0]?.unit;if(!u)continue;
   const result=requestFactionOrder(s,faction,{kind:'transfer',cityId:x.from.id,officerIds:[u.id],target:x.to.id,cargo,route:x.path,safeOnly:true},'after');if(!result.error){record(s,'city-force:'+x.from.id,'transport',x.to.id,'粮车沿实际道路经过驻军节点，抵达后由接粮军团交接');break;}
  }
 }
}
function policy_planStrategicPersonnel(s,faction,advice=null){
 if(!isAITurnStart(s))return;
 const cities=s.cities.filter(c=>c.owner===faction&&!besieged(s,c.id));
 const roles=new Map(cities.map(c=>[c.id,personnelCityRole(s,c)]));
 const residents=c=>cityPersonnel(s,c.id).filter(o=>!o.unit.scouting&&!busy(s,o.unit.id));
 const rebuilding=c=>Object.values(c.domestic.war).some(Boolean);
 const needs=new Set(frontlineDemand(s,faction).map(c=>c.id));
 for(const c of [...cities].sort((a,b)=>Number(rebuilding(b))-Number(rebuilding(a))||Number(needs.has(b.id))-Number(needs.has(a.id))||residents(a).length-residents(b).length||a.id.localeCompare(b.id))){
  if(advice?.destination&&advice.destination!==c.id)continue;
  const personnelArrival=o=>!o.convoyCycle&&!['gold','grain','manpower'].some(k=>o.cargo?.[k]>0);
  if(s.campaign.ai.staffing.some(p=>p.faction===faction&&p.cityId===c.id)||s.campaign.idle.some(o=>o.faction===faction&&o.destination===c.id&&personnelArrival(o))||s.campaign.domestic.orders.some(q=>q.faction===faction&&q.kind==='transfer'&&q.target===c.id&&personnelArrival(q)))continue;
  const slots=new Map(Object.keys(DIRECTIONS).map(d=>[d,domesticStaffing(s,c.id,d)]));
  const directions=Object.keys(DIRECTIONS).filter(d=>slots.get(d).remaining&&slots.get(d).used<(c.domestic.war[reliefPosts[d]]?2:['agriculture','commerce','military'].includes(d)?ECONOMY_RULES.ai.economicWorkersPerDirection:1));if(!directions.length)continue;
  // Match the first lawful vacancy/source/officer. Expensive hypothetical work
  // is checked only for the current match, never for every officer/job pair.
  const best=withPlanningQueries(s,()=>{
   const foodPriority=cityNeedsAgriculture(s,c),cashPriority=cityNeedsCommerce(s,c);
   directions.sort((a,b)=>Number(!!c.domestic.war[reliefPosts[b]])-Number(!!c.domestic.war[reliefPosts[a]])||(foodPriority?Number(b==='agriculture')-Number(a==='agriculture'):0)||(cashPriority?Number(b==='commerce')-Number(a==='commerce'):0)||(needs.has(c.id)?Number(b==='military')-Number(a==='military'):0)||slots.get(a).used-slots.get(b).used);
   const donors=cities.filter(x=>x.id!==c.id&&(needs.has(c.id)&&rearOperatingSurplus(s,x)||residents(x).length>residents(c).length+1)).sort((a,b)=>
    (roles.get(c.id)==='rear'?Number(roles.get(a.id)==='front')-Number(roles.get(b.id)==='front'):0)||Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y)||a.id.localeCompare(b.id));
   const paths=new Map(),profiles=new Map();
   for(const direction of directions)for(const from of donors){
    if(!paths.has(from.id))paths.set(from.id,safeStrategicTransportRoute(s,from.id,c.id,faction));
    const path=paths.get(from.id);if(!path)continue;
    if(!profiles.has(from))profiles.set(from,personnelCityProfile(s,from));
    const fromProfile=profiles.get(from),people=residents(from).filter(o=>!formingCommand(s,from,o.unit.id)&&!o.army&&!o.unit.wounded&&o.unit.id!==from.governor);
    const ordered=orderedDomesticRules(people.map(o=>o.unit),direction,(u,score)=>personnelRoleScore(s,u,from,score,roles.get(from.id),roles.get(c.id)));
    for(const {unit:u,score}of ordered){
     if(advice?.protectedIds.has(u.id))continue;
     if(score<=0)continue;
     if(economicStaffingError(s,from,[u.id])||staffingDepartureError(s,from,[u.id],fromProfile))continue;
     const current=assignmentFor(s,u.id);
     if(current&&(current.action||current.proposal||rankOfficerCandidates(s,[u],{task:'domestic',city:from.id,direction:current.direction})[0].recommendation.available)&&!(needs.has(c.id)&&mayReleaseRearWorker(s,from,u.id,{afterWork:true})))continue;
     const days=personnelRouteDays(s,{unit:u,location:from.id,destination:c.id,cargo:{gold:0,grain:0,manpower:0}},path);if(days+(current?.action?.remaining||0)>PLANNING.preparationTurns*10||score-days*5<=0)continue;
     if(u.troops+u.wounded>0&&(c.grain<homeFood(s,c)+foodUse([u])*OFFENSIVE.homeFoodDays||strategicDepartureError(s,{faction,cityId:from.id,target:c.id,officerIds:[u.id]})))continue;
     const preview={...s,cities:s.cities.map(x=>({...x,units:x.units.filter(v=>v.id!==u.id)})),campaign:{...s.campaign,idle:[...s.campaign.idle.filter(x=>x.unit.id!==u.id),{unit:u,faction,location:c.id}]}};
     inheritMetropolitanTopology(s,preview);inheritRoadQueries(s,preview);sharePersonnelSupplyRoutes(s,preview);
     const match=rankOfficerCandidates(preview,[u],{task:'domestic',city:c.id,direction})[0];if(!match?.recommendation.available)continue;
     if(u.troops>0&&fromProfile.role==='front'&&roles.get(c.id)==='rear'){
      const shortages=strategicCityBudget(s,c).budget.fundingShortages;
      const essential=!slots.get(direction).used&&residents(c).length<4&&residents(from).length>=8;
      if(!(essential||c.domestic.war[reliefPosts[direction]]||direction==='agriculture'&&shortages.grain>0||direction==='commerce'&&shortages.gold>0))continue;
     }
     return {from,u,path,direction};
    }
   }
   return null;
  });
  if(!best)continue;
  if(advice){advice.transfer(best,c);continue;}
  const result=requestFactionOrder(s,faction,{kind:'transfer',cityId:best.from.id,officerIds:[best.u.id],target:c.id,cargo:{gold:0,grain:0,manpower:0},route:best.path,safeOnly:true},'after');
  if(!result.error){s.campaign.ai.staffing.push({faction,officerId:best.u.id,cityId:c.id,direction:best.direction,createdDay:s.campaign.day,arrivedDay:null,phase:'travel'});record(s,`city-force:${best.from.id}`,'transfer',c.id,`调任${best.u.name}补充当地${DIRECTIONS[best.direction]}人手，${roles.get(c.id)==='front'?'兼顾前线军事适性与留守':'优先后方内政适性'}，实际到达后委任`);}
 }
}

function relieveCityFood(s,faction){
 for(const c of s.cities.filter(c=>c.owner===faction&&!besieged(s,c.id))){
  const {urgent,toHarvest,inbound}=cityFoodRelief(s,c);if(!urgent)continue;
  for(const p of activePlans(s).filter(p=>p.faction===faction&&p.phase!=='consolidate'&&planCommitsCityResources(s,p,c)))cancelPlan(s,p,`${c.name}口粮告急，释放实际占用本城的进攻人员及携粮承诺`);
  const candidates=[...c.units].filter(u=>!u.mission&&!busy(s,u.id)).sort((a,b)=>strategicPower(s,{...cityForce(c),units:[a]})-strategicPower(s,{...cityForce(c),units:[b]})||a.id.localeCompare(b.id));
  for(const u of candidates){
   if(c.grain+inbound>=localFoodUse(c)*toHarvest)break;
   const remaining={...cityForce(c),units:c.units.filter(x=>x.id!==u.id)};
   if(strategicPower(s,remaining)<Math.max(0,reserveNeed(s,c)))continue;
   if(!disbandCityUnits(s,c.id,[u.id],{scheduled:true,faction}))record(s,'city-force:'+c.id,'recover',c.id,'口粮即将耗尽且无及时运输，部分驻军转回预备兵，保留守备与真实兵员');
  }
 }
}
function quietMilitaryTurns(s,faction){
 let lastTurn=1;
 for(const b of s.campaign.battles){
  if(!b.battle?.sides.some(side=>side.faction===faction)&&!b.report?.stats.some(side=>side.faction===faction))continue;
  const day=b.settled?b.endedDay:s.campaign.day;
  lastTurn=Math.max(lastTurn,Math.floor((day-1)/10)+1);
 }
 return Math.max(0,s.turn-lastTurn);
}
function concentrationChecksFor(s){
 return {power:c=>strategicPower(s,cityForce(c)),unsafe:(p,c)=>withIntelligenceQueries(s,()=>{
  const owner=cityObservation(s,p.target,p.faction)?.owner;
  return besieged(s,c.id)||observeStrategicThreat(s,c).power>cityDefense(s,c)||owner===p.faction
   ||!perceivedRoute(s,c.id,p.target,p.faction)||diplomaticProtection(s,p.faction,owner)||diplomaticProtection(s,owner,p.faction);
 })};
}
function prepareStrategicTurn(s){
 const coordination=s.campaign.ai.coordination;if(coordination.reviewDay===s.campaign.day)return;
 coordination.reviewDay=s.campaign.day;
 runDecisionModule('reconcileFactionTasks',[s],()=>{
 reconcileDiplomaticOrigins(s);
 const concentrationChecks=concentrationChecksFor(s);
 reviewFrontlineMissions(s,{unsafe:(m,c)=>concentrationChecks.unsafe({...m,staging:m.cityId},c)||cityFoodRelief(s,c).urgent,canPrepare:(m,c)=>{
  const own=cityPersonnel(s,c.id).filter(o=>m.officerIds.includes(o.unit.id)).map(o=>o.unit);
  // A funded resident force, current recovery/recruitment or real incoming
  // support is a concrete preparation method; a date alone is not one.
  return own.length>0&&(m.purpose==='garrison'&&own.some(u=>u.troops>0)||c.manpower>0&&c.gold>strategicCityBudget(s,c).goldNeed||own.some(u=>u.wounded>0)||s.campaign.idle.some(o=>o.faction===m.faction&&o.destination===c.id)||Math.ceil(strategicPower(s,cityForce(c)))>=m.requirements.defensePower);
 }});
 progressConcentrations(s,concentrationChecks);
 progressStrategicStaffing(s);
 manageArmyManagementAI(s);
 consolidateCityArmies(s);emergencyOrders(s);
 });
}
function policy_planStrategicAI(s){
 if(!isAITurnStart(s)||s.campaign.ai.lastPlanDay===s.campaign.day)return;
 const lightOfficers=lightReliefOfficers(s);
 prepareStrategicTurn(s);const concentrationChecks=concentrationChecksFor(s);
 const ai=s.campaign.ai;ai.lastPlanDay=s.campaign.day;
 for(const faction of Object.keys(ai.factions)){
  runDecisionModule('observeOperationalNeeds',[s,faction],()=>{
  const context=victoryContext(s,faction);
  const {targets}=planVictoryStrategy(context,ai.factions[faction].strategy.victory);
  const profile=frontierProfile(s,context,factionStrategicProfile(s,faction)),regional=regionalPreference(context,profile),front=hanFront(context,profile);
  planStrategicScouting(s,faction,{frontierValue:(staging,targetCity,days)=>
   (targets[targetCity]?.score||0)+(front(staging,targetCity,{assaultDays:days})?.score||0)+(regional({staging,targetCity})?6:0)-1.5*days+frontierPreference(profile.approach,targets[targetCity],days)});
  });
  const policy=ai.factions[faction],review=policy.lastReviewTurn!==s.turn;policy.style=factionStrategicProfile(s,faction).style;
  let defenseShortfalls;
  runDecisionModule('defendAndFulfilCommitments',[s,faction],()=>{
  if(review)defenseShortfalls=reviewMacroDefense(s,faction,{availableUnits,commandUnits,cancelPlan,record,expeditionTiming},lightOfficers);
  refreshCityIntents(s,faction);
  planStrategicSupport(s,faction,{availableUnits,commandUnits,retreatArmy,cancelPlan,expeditionTiming});
  for(const p of activePlans(s).filter(p=>p.faction===faction))progressPlan(s,p);
  for(const p of activePlans(s).filter(p=>p.faction===faction&&p.phase==='consolidate')){
   prepareCityGarrison(s,faction,{cityId:p.target,purpose:'occupation'});
  }
  });
  // All strategic policies run once at the ten-day planning boundary.
  // Daily simulation only executes the orders saved during this review.
  runDecisionModule('chooseOperationalMethod',[s,faction],()=>{
   if(review){progressConcentrations(s,{...concentrationChecks,reviewFaction:faction});policy.lastReviewTurn=s.turn;drawFactionTemperament(ai,faction,s.turn,factionStrategicProfile(s,faction),quietMilitaryTurns(s,faction));reinforcePreparingPlans(s,faction);createPlan(s,faction,defenseShortfalls);}prepareGarrison(s,faction);
  });
  runDecisionModule('sustainAndStaffOperations',[s,faction],()=>{
   refreshCityIntents(s,faction);logistics(s,faction);relieveCityFood(s,faction);refreshCityIntents(s,faction);if(review){planStrategicPersonnel(s,faction);planBanditExpedition(s,faction);}
  });
  for(const p of activePlans(s).filter(p=>p.faction===faction))progressPlan(s,p);
  for(const p of ai.plans.filter(p=>p.faction===faction))updateCaptureTasks(s,p,{waitingForScout:waitingForStrategicScout,homeFood});
  recallConflictingGifts(s,faction);
  if(review&&!defenseShortfalls.length)reviewCampaignTruces(s,faction);
  const goal=policy.strategy.goal,p=ai.plans.find(p=>p.id===goal?.planId);
  if(goal?.kind==='capture'&&p){goal.status=p.phase==='complete'?'complete':p.phase==='cancelled'?'cancelled':'running';goal.reason=p.reason;goal.military=structuredClone(p.military);goal.requirements=['complete','cancelled'].includes(goal.status)?[]:structuredClone(p.requirements);}
 }
 for(const [id,v] of Object.entries(ai.cities))if(town(s,id)?.owner!==v.faction)delete ai.cities[id];
 const closed=ai.plans.filter(p=>['complete','cancelled'].includes(p.phase));if(closed.length>20){const remove=new Set(closed.slice(0,closed.length-20).map(p=>p.id));ai.plans=ai.plans.filter(p=>!remove.has(p.id));}
}
export function validateStrategicAI(s){
 const ai=s.campaign.ai,fail=(ok,msg='战略AI存档无效')=>{if(!ok)throw new Error(msg);},int=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
 const factions=campaignFactions(s.campaign).filter(f=>isAIControlled(s,f));
 fail(ai?.version===STRATEGIC_AI.version,'战略AI存档版本不兼容，请重新开始');fail(!Object.hasOwn(ai,'treasuries'));
 fail(ai.algorithms&&typeof ai.algorithms==='object');
 strategicAlgorithmProfile(ai.algorithms);
 fail(int(ai.temperamentSeed,0xffffffff)&&int(ai.lastPlanDay,s.campaign.day)&&int(ai.lastEconomyTurn,s.turn)&&Array.isArray(ai.decisions)&&ai.decisions.length<=80);
 fail(ai.factions&&Object.keys(ai.factions).length===factions.length&&factions.every(f=>{const p=ai.factions[f];return p&&(!Object.hasOwn(p,'approach')||validApproach(p.approach))&&Object.hasOwn(STYLES,p.style)&&int(p.lastReviewTurn,s.turn)&&validTemperament(p.temperament,s.turn,id=>!!OFFICER_BY_ID[id])&&(p.lastReviewTurn===0?p.temperament===null:p.temperament?.turn===p.lastReviewTurn)&&['develop','attack'].includes(p.stance)&&!Object.hasOwn(p,'nextOffensiveDay');}));
 validateCoordination(ai.coordination,s.campaign.day,id=>!!OFFICER_BY_ID[id],id=>!!town(s,id),f=>factions.includes(f),fail,s.campaign.startDay);
 validateStrategicStaffing(s,fail);
 for(const f of factions)validateFactionStrategy(ai.factions[f].strategy,s,f,fail);
 fail(ai.cities&&Object.entries(ai.cities).every(([id,c])=>town(s,id)&&factions.includes(c.faction)&&['front','staging','rear','recovery','talent'].includes(c.role)&&int(c.defenseNeed)&&int(c.goldNeed)&&int(c.grainNeed)&&int(c.manpowerNeed)&&int(c.updatedDay,s.campaign.day)));
 fail(int(ai.nextPlanId)&&ai.nextPlanId>0&&Array.isArray(ai.plans)&&ai.plans.length<=20+factions.length*PLANNING.tempo.maxOperations+s.cities.length);
 const ids=new Set(),claimed=new Set([...ai.staffing.map(p=>p.officerId),...frontlineMissions(s).flatMap(m=>m.officerIds)]),active=new Set(),consolidating=new Set();
 for(const p of ai.plans){
  fail(p&&int(p.id)&&p.id>0&&p.id<ai.nextPlanId&&!ids.has(p.id)&&factions.includes(p.faction));ids.add(p.id);
  fail(['prepare','assemble','attack','consolidate','complete','cancelled'].includes(p.phase)&&town(s,p.target)&&town(s,p.staging)&&p.target!==p.staging&&int(p.createdDay,s.campaign.day)&&p.createdDay>0&&int(p.updatedDay,s.campaign.day)&&p.updatedDay>=p.createdDay&&int(p.deadline)&&p.deadline>=p.createdDay&&typeof p.reason==='string'&&p.reason.length<=120&&!/[<>]/.test(p.reason));
  fail(Array.isArray(p.officerIds)&&p.officerIds.length>0&&p.officerIds.length<=Object.keys(OFFICER_BY_ID).length&&new Set(p.officerIds).size===p.officerIds.length&&p.officerIds.every(id=>OFFICER_BY_ID[id]));
  fail(Array.isArray(p.origins)&&p.origins.length>0&&p.origins.every(g=>town(s,g.cityId)&&int(g.grain)&&Array.isArray(g.officerIds)&&g.officerIds.length>0&&g.officerIds.length<=p.officerIds.length&&g.officerIds.every(id=>p.officerIds.includes(id))));
  const originIds=p.origins.flatMap(g=>g.officerIds);fail(originIds.length===p.officerIds.length&&new Set(originIds).size===originIds.length);
  fail(p.repairSince===null||int(p.repairSince)&&p.repairSince>=p.createdDay&&p.repairSince<=s.campaign.day);
  fail(validMilitaryEvidence(p.military,s.campaign.day,id=>!!town(s,id))&&p.military.temperament!==null);
  fail(p.columns===null||Array.isArray(p.columns)&&p.columns.length>1&&[10,PLANNING.tempo.columnUnits].includes(p.columnUnits)&&p.columns.every(c=>town(s,c.cityId)&&Array.isArray(c.officerIds)&&c.officerIds.length>0&&c.officerIds.length<=p.columnUnits&&c.officerIds.every(id=>p.origins.some(g=>g.cityId===c.cityId&&g.officerIds.includes(id)))&&int(c.days)&&c.days>0&&validMapRoute(s,c.cityId,p.target,c.route)&& (c.departureDay===null||int(c.departureDay)&&c.departureDay>=p.createdDay)));
  if(p.columns){const columnIds=p.columns.flatMap(c=>c.officerIds);fail(columnIds.length===p.officerIds.length&&new Set(columnIds).size===columnIds.length&&p.columns.every(c=>(c.departureDay===null)===(p.columns[0].departureDay===null)));}
  fail(p.reserves&&Object.entries(p.reserves).every(([id,n])=>town(s,id)&&int(n)));
  fail([10,PLANNING.tempo.columnUnits].includes(p.columnUnits)&&Array.isArray(p.requirements)&&new Set(p.requirements.map(r=>r.cityId)).size===p.requirements.length&&p.requirements.every(r=>town(s,r.cityId)&&['gold','grain','manpower'].every(k=>int(r[k]))&&(r.defensePower===undefined||int(r.defensePower)&&r.defensePower>0)));
  validateCaptureTasks(p,s.campaign.day,fail);
  if(p.phase==='consolidate'){const key=p.faction+':'+p.target;fail(!consolidating.has(key));consolidating.add(key);}
  if(!['complete','cancelled','consolidate'].includes(p.phase)){const key=p.faction+':'+p.target;fail(!active.has(key)&&offensivePlans(s).filter(q=>q.faction===p.faction).length<=PLANNING.tempo.maxOperations);active.add(key);for(const id of p.officerIds){fail(!claimed.has(id));claimed.add(id);}}
 }
 const supportIds=new Set(),supportKeys=new Set();fail(int(ai.nextSupportId)&&ai.nextSupportId>0&&Array.isArray(ai.supports)&&ai.supports.length<=factions.length*(SUPPORT.maxMissions+s.cities.length));
 for(const p of ai.supports){const key=p.faction+':'+p.kind+':'+(p.battleId||p.target);fail(int(p.id)&&p.id>0&&p.id<ai.nextSupportId&&!supportIds.has(p.id)&&!supportKeys.has(key)&&factions.includes(p.faction)&&['guard','reinforce','city-relief'].includes(p.kind)&&town(s,p.target)&&int(p.createdDay,s.campaign.day)&&p.createdDay>0&&int(p.lastNeededDay,s.campaign.day)&&p.lastNeededDay>=p.createdDay&&int(p.deadline)&&p.deadline>=p.createdDay&&(p.kind==='city-relief'?p.battleId===null&&s.cities.some(c=>c.id===p.target):p.kind==='guard'?p.battleId===null&&isJunction(s,p.target):typeof p.battleId==='string'&&[...s.campaign.battles,...(s.campaign.archive||[])].some(r=>r.id===p.battleId)));
  supportKeys.add(key);
  if(p.front!==undefined)fail(p.kind==='guard'&&s.cities.some(c=>c.id===p.front));
  supportIds.add(p.id);fail(ai.supports.filter(q=>q.faction===p.faction&&q.kind!=='city-relief').length<=SUPPORT.maxMissions&&Array.isArray(p.officerIds)&&p.officerIds.length>0&&p.officerIds.length<=Object.keys(OFFICER_BY_ID).length&&new Set(p.officerIds).size===p.officerIds.length);
  for(const id of p.officerIds){fail(OFFICER_BY_ID[id]&&!claimed.has(id));claimed.add(id);}
 }
 validateConcentrations(s,fail,claimed);
 fail(ai.decisions.every(d=>int(d.day,s.campaign.day)&&d.day>0&&typeof d.armyId==='string'&&(/^a\d+$/.test(d.armyId)||d.armyId.startsWith('city-force:')&&s.cities.some(c=>'city-force:'+c.id===d.armyId))&&['attack','reinforce','guard','stage','hold','retreat','recover','transport','transfer'].includes(d.kind)&&(d.target===null||town(s,d.target))&&typeof d.reason==='string'&&d.reason.length<=120&&!/[<>]/.test(d.reason)));
}

export function manageStrategicEconomy(...args){return runDecisionModule('manageStrategicEconomy',args,()=>policy_manageStrategicEconomy(...args));}

export function planStrategicAI(...args){return runDecisionModule('planStrategicAI',args,()=>policy_planStrategicAI(...args));}

export function planStrategicPersonnel(...args){return runDecisionModule('planStrategicPersonnel',args,()=>policy_planStrategicPersonnel(...args));}
