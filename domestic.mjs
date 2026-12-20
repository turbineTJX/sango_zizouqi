import {runCoordinatedAction,runDecisionModule} from './ai-policy/action-runtime.mjs';
import {receiveResidentWounded,recoverCityWounded,cityWoundedRecovery} from './city-wounded.mjs';
import {integerText,progressText} from './number-rules.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {ensureWatchtowerPosition,watchtowerPositionValid} from './regional-watchtower.mjs';
import {recordTreasureWork} from './treasures.mjs';
import {buildingDurability,gateDurability,initializeBuildingDurability,buildingWorkQuote,buildingWorkMode,beginBuildingWork,restoreBuilding,transferBuildingDurability,validateBuildingDurability,completeTechnologyBuilding} from './building-durability.mjs';
import {cityGoldCommitment} from './city-budget.mjs';
import {grainCapacity,unloadArmyGrain} from './city-resources.mjs';
import {purchaseReceipt,saleReceipt} from './grain-trade-receipts.mjs';
import {governorApprover} from './city-governance.mjs';
import {activeGovernor,supervisionProfile,supervisionMode,supervisionRate,supervisedChance,superviseDay,recordSupervisedProgress,supervisionReceipt,validSupervision} from './governor-supervision.mjs';
import {localOpportunities,opportunityReady,opportunityEnd,clearLostOpportunities,availableOpportunity,createOpportunity,opportunityName,opportunityReceipt,useWorkOpportunity,validOpportunities,validOpportunityReceipt} from './city-opportunities.mjs';
import {chooseDomesticWork,chooseTalentContact} from './appointment-methods.mjs';
import {cityFoodRequirement,cityDailyFood,citySupplyBudgets,forecastArmySupply,localFoodUse,withCitySupplyQueries} from './city-logistics.mjs';
import {foodConsumption} from './army-supply.mjs';
import {withPlanningQueries} from './planning-queries.mjs';
import {BASE_TROOPS,cityHasWater,canEquip} from './troop-equipment.mjs';
import {TECHS,canResearch,localTechnologies,technologyAllowed,cityTroopUnlocked,technologyIncomeBonus,technologyConstructionDiscount,technologyMilitaryMultiplier} from './city-technology.mjs';
import {linkedTechnology,linkedAmount,technologyUseText} from './technology-opportunities.mjs';
import {technologyResearchStaff,technologyStaffTarget} from './technology-research-staff.mjs';
export {TECHS};
import {appendActivityNode,importantActivityNode} from './activity-nodes.mjs';
import {recordOfficerActivities} from './officer-activity.mjs';
import {initializeDomesticIncidents,planDomesticIncidents,validateDomesticIncidents,incidentModifiers,effectiveDomesticChance,incidentSupport,incidentFor} from './domestic-incidents.mjs';
import {availableConstructionSites,chooseConstructionSite,constructionSiteAvailable,constructionSites,buildingSiteName,buildingLimit,canExpandBuilding,localBuildingLimit,localBuildingLevel,productiveBuildingLevel} from './metropolitan-areas.mjs';
import {workProfile,workTraitIds,workChance,workFactor,workQuantity,workValue,workDuration,MAX_WORK_CAPACITY} from './work-traits.mjs';
import {strategicTraits,hasStrategicTrait,assignedTrait} from './strategic-traits.mjs';
import {mapNode,cityRoads,adjacentCityPath} from './road-network.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {reserveWorkScale,economicWorkScale,reserveRecruitmentTarget,cityWorkLimit,cityWorkRemaining,creditCityWork,sustainableRecruitment,cityBaseIncome,cityRecurringIncome,cityManagementBaseIncome,cityNeedsAgriculture,localDevelopment,foodInvestment,needsSupplyDepot} from './economy.mjs';
import {cityPayroll,officerSalary} from './officer-salaries.mjs';
import {trainingRate} from './troop-training.mjs';
import {PROGRESSION,meritChangeText} from './progression.mjs';
import {settleOfficerMerit} from './campaign-merit.mjs';
import {initializeWorkMerit,creditWorkMerit,ordinaryWorkMerit,validWorkMerit} from './domestic-merit.mjs';
import {playerFaction,isPlayerControlled,isAIControlled} from './player-faction.mjs';
import {observedHostileArmies} from './strategic-context.mjs';
import {strategicDomesticPriority,strategicDemand} from './strategic-policy.mjs';
import {plannedOfficer,plannedCargo,committedCityGrain} from './strategic-intent.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
import {staffingOfficer} from './strategic-staffing.mjs';
import {taskTraits,taskTraitBonus,WORK_TRAITS} from './officer-traits.mjs';
import {missionOfficer,beginOfficerMission,advanceOfficerMissions,returnOfficerMission,recallOfficerMission} from './officer-missions.mjs';
import {preparedUnits} from './city-units.mjs';
import {residentOfficer,cityPersonnel} from './city-personnel.mjs';
const isNationalCity=c=>!!c.kind;
import {log,TROOPS,FACTIONS} from './engine.mjs';
import {cityMilitary} from './city-military.mjs';
export {cityMilitary};
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {troopCapacity,armyReinforcementSlots} from './troop-capacity.mjs';
import {domesticEffects} from './passives.mjs';
import {relationshipInfo} from './relationships.mjs';
import {knownTalentWorld,introductionProgress,projectNeed,contactProgress,cityReserve,addCityGold,isLord,reassuranceCap,talentEligibility,talentKey,refreshTalentDemand,persuasionTargets,disaffectionCandidates,disaffectionAvailable} from './talent-core.mjs';
import {intelligenceWorld} from './strategic-vision.mjs';
import {initializeTalent,unknownTalent,discoverTalent,seekIntroductions,talentCandidates,startTalentProject,completeTalentProject,finishTalentDay,resolveTalentResignations,resolveTalentOffers,prepareEnemyDomestic,refreshTalentProjects,validateTalent} from './talent-lifecycle.mjs';
import {domesticAbility,cooperationProfile,growCooperationRelationship,cooperationFactor,constructionHelp,progressHelp,validCooperationRates} from './domestic-cooperation.mjs';

import {DIRECTIONS,BUILDINGS,ACTIONS} from './domestic-designs.mjs';
import {cityPriority,focusDirections,cityFocus,validCityFocus,manualDirection,domesticAssignmentError,expandDomesticStaffing,validDomesticStaffingExpansion,domesticStaffingLimit} from './domestic-staffing.mjs';
import {prepareCityAppointments} from './faction-affairs.mjs';
import {DOMESTIC_OUTCOME_RULES as OUTCOMES,CITY_DEVELOPMENT_RULES as DEVELOPMENT} from './data/design/domestic-actions.mjs';
export {DIRECTIONS,BUILDINGS,ACTIONS};
export const actionName=(c,key)=>ACTIONS[key].kind==='build'?(c.project?.key===ACTIONS[key].value&&c.project.mode==='repair'?'修复':c[ACTIONS[key].value]?'扩建':'新建')+BUILDINGS[ACTIONS[key].value].name:ACTIONS[key].name;
export function recruitmentPlanText(work){
 if(work?.recruitMode==='reserve')return `拟征集预备兵 ${integerText(work.amount)} 人`;
 if(work?.recruitMode==='replenish')return `拟整补部队 ${integerText(work.amount)} 人`;
 return '';
}
export const domesticPriority=(s,faction=playerFaction(s))=>s.campaign.domestic.priorities[faction]||[];
export function setDomesticPriority(s,priority,{faction=playerFaction(s),scheduled=false}={}){
 if(s.finished||!scheduled&&(s.campaign.allAI||s.campaign.phase!=='planning')||!s.campaign.domestic.priorities[faction])return '须在筹划阶段设置内政优先级';
 if(!Array.isArray(priority)||priority.length!==Object.keys(DIRECTIONS).length||new Set(priority).size!==priority.length||priority.some(d=>!DIRECTIONS[d]))return '每个内政方向须出现一次';
 s.campaign.domestic.priorities[faction]=[...priority];return null;
}
const town=mapNode;
const day=s=>s.campaign.day;
const turn=s=>Math.floor((day(s)-1)/10)+1;
export const besieged=(s,id)=>s.campaign.battles.some(r=>!r.settled&&r.kind==='siege'&&r.cityId===id);
const engaged=(s,id)=>s.campaign.battles.some(r=>!r.settled&&r.armyIds.includes(id));
export const localArmies=(s,c)=>s.armies.filter(a=>a.location===c.id&&a.faction===c.owner&&!a.travel&&!a.route.length&&!engaged(s,a.id)&&!a.disbanded);
export const domesticOfficer=(s,id)=>residentOfficer(s,id)||missionOfficer(s,id);
export const assignmentFor=(s,id)=>s.campaign.domestic.assignments.find(a=>a.officerId===id);
export {grainCapacity};
// Recruiters reserve food for existing soldiers and the new recruits, on both sides.
export const cityFoodReserve=(s,c,days=ECONOMY_RULES.ai.recruitReserveDays)=>{
 const m=cityMilitary(s,c);return Math.max(Math.ceil((m.troops/100+m.wounded/200)*days),cityFoodRequirement(s,c,days));
};
// Food is a future-support constraint for autonomous replenishment, not a fee.
const recruitGrainBudget=(s,c,reserved=0)=>Math.max(0,Math.floor(Math.min(sustainableRecruitment(s,c)-reserved,(c.grain-cityFoodReserve(s,c)-committedCityGrain(s,c.id)-reserved*ECONOMY_RULES.ai.recruitReserveDays/100)/(ECONOMY_RULES.ai.recruitReserveDays/100))));
export const reservedMen=c=>c.domestic.reserved;
export const effect=(c,key,t)=>c.domestic.effects.filter(e=>e.key===key&&e.untilTurn>=t).reduce((sum,e)=>sum+e.amount,0);
export const canRefill=(c,u)=>canTrain(c,u.type)&&['siege','ship'].every(slot=>!u.equipment?.[slot]||canEquip(c,u.equipment[slot]));
export const canTrain=(c,type)=>TROOPS[type]?.category==='troop'&&cityTroopUnlocked(c,type);
export function domesticRandom(s){const d=s.campaign.domestic;d.seed=(Math.imul(d.seed,1664525)+1013904223)>>>0;return d.seed/4294967296;}
export function initializeDomestic(s){
 s.campaign.domestic={version:28,approvalClosedTurn:0,autoApprove:false,priorities:Object.fromEntries([...new Set(s.cities.map(c=>c.owner))].filter(f=>f!=='neutral').map(f=>[f,Object.keys(DIRECTIONS)])),seed:(s.seed^0x51a9c72d)>>>0,nextId:1,assignments:[],events:[],orders:[],workHistory:{},people:[],loyalty:{},cooperation:{},cooperationGrowth:{},lastOpportunityTurn:0,lastFinishedDay:day(s)-1};
 initializeDomesticIncidents(s);
 const occupied=new Set([...preparedUnits(s).map(u=>u.id),...s.armies.flatMap(a=>a.units.map(u=>u.id)),...s.campaign.idle.map(o=>o.unit.id)]);
 for(const c of s.cities){
  Object.assign(c,{workshop:0,clinic:0,drill:0,hall:0,arrowTower:0,musicStage:0,aidCamp:0});
  c.domestic={owner:c.owner,approvalGovernor:null,techs:[],research:null,watchtowerPosition:null,staffingExpansion:{construction:0,technology:0},effects:[],opportunities:[],reserved:0,cooldowns:{},preparation:{intent:null,shield:null}};
  c.domestic.buildingSites=Object.fromEntries(Object.keys(BUILDINGS).map(key=>[key,[]]));
  c.domestic.production={turn:s.turn,gold:0,grain:0,manpower:0};
  initializeBuildingDurability(c);
  const lord=cityPersonnel(s,c.id).find(o=>isLord(s,o.unit.id,c.owner));
  if(lord)c.governor=lord.unit.id;
 }
 for(const id of occupied)s.campaign.domestic.loyalty[id]=85;
 initializeTalent(s);
}
function emit(s,a,phase,text,result={}){
 const d=s.campaign.domestic,e={id:d.nextId++,actionId:a?.action?.id??null,assignmentId:a?.id??null,cityId:a?.cityId??null,officerId:a?.officerId??null,faction:town(s,a?.cityId)?.domestic.owner??null,day:day(s),phase,text,result};
 if(a?.action&&a.officerId&&['cancel','complete','failure'].includes(phase)&&!(phase==='failure'&&ACTIONS[a.action.key].kind==='build')){
  const x=a.action,entry={actionId:x.id,cityId:a.cityId,siteId:x.siteId,key:x.key,targetId:x.targetId,startedDay:x.startedDay,endedDay:day(s),cost:x.cost,status:phase==='cancel'?'interrupted':phase==='complete'?'completed':'failed',text};
  const history=d.workHistory[a.officerId]||[];d.workHistory[a.officerId]=[entry,...history.filter(r=>r.actionId!==x.id)].slice(0,12);
 }
 e.important=!!importantActivityNode({category:'domestic',phase,key:a?.action?.key,result});e.read=false;
 appendActivityNode(s,{sourceId:'domestic:'+e.id,category:'domestic',phase,faction:e.faction,officerId:e.officerId,officerIds:a?.officerIds||[],cityId:e.cityId,siteId:a?.action?.siteId||result.siteId||e.cityId,key:a?.action?.key||null,text,result});
 d.events.unshift(e);d.events=d.events.slice(0,240);if(e.faction===playerFaction(s))log(s,`第${day(s)}天：${text}`,phase==='failure'?'event':'good');
}
const near=(s,c,id)=>id===c.id||cityRoads(s).some(([a,b])=>a===c.id&&b===id||b===c.id&&a===id);
const accessible=(s,c)=>!besieged(s,c.id)&&cityRoads(s).some(([a,b])=>{const n=a===c.id?b:b===c.id?a:null;return n&&town(s,n).owner===c.owner&&(()=>{let from=c.id;return adjacentCityPath(s,c.id,n).every(to=>{const clear=!s.armies.some(x=>x.faction!==c.owner&&x.units.some(u=>u.troops>0)&&(!x.travel&&x.location===to||x.travel&&[x.travel.from,x.travel.to].includes(from)&&[x.travel.from,x.travel.to].includes(to)));from=to;return clear;});})();});
const tradeAccessible=(s,c,def)=>def.value==='sell'?!besieged(s,c.id):accessible(s,c);
function grainReserve(s,c){
 const days=assignedTrait(s,c,'reserveGrain','agriculture')?Math.max(20,ECONOMY_RULES.ai.foodReserveDays):ECONOMY_RULES.ai.foodReserveDays;
 return Math.max(1500,c.budget.grainReserve+cityFoodReserve(s,c,days))+committedCityGrain(s,c.id);
}
function stats(s,c){const units=[...c.units,...localArmies(s,c).flatMap(a=>a.units)];return {units,need:units.filter(u=>canRefill(c,u)).reduce((n,u)=>n+Math.max(0,troopCapacity(u)-u.troops-u.wounded),0),wounded:(c.wounded||0)+units.reduce((n,u)=>n+u.wounded,0)};}
function foreignTargets(s,c){return persuasionTargets(s,c.owner).filter(o=>near(s,c,o.location)&&!s.cities.some(t=>t.id===o.location&&t.governor===o.unit.id));}
function ownTargets(s,c){return [...c.units,...s.campaign.idle.filter(o=>o.faction===c.owner&&o.location===c.id&&!o.destination&&!o.retreating).map(o=>o.unit),...localArmies(s,c).flatMap(a=>a.units)];}
export function actionChance(s,c,u,def,target=null,{traits=true}={}){
 const ability=domesticAbility(u,def),work=traits?workProfile(workTraitIds(u),def,typeof target==='string'?target:null):{};
 let p=OUTCOMES.baseChance+ability*OUTCOMES.abilityFactor+(traits?taskTraitBonus(u,def,'chance'):0)+workChance(work,def)-(def.risk||0)+(def.kind==='trial'?c.workshop*.035:0)+(['explore','hire'].includes(def.kind)?c.hall*.025:0);

 // Current sight and our own custody reveal loyalty. Missing sight uses a
 // common prior; browsing never reads or updates an old personnel report.
 if(['persuade','disaffect'].includes(def.kind)){const id=target?.unit?.id||target?.id;const loyalty=id?intelligenceWorld(s,c.owner).campaign.domestic.loyalty[id]:undefined;p-=(loyalty??85)/100*.25;}
 if(['hire','persuade','disaffect','reassure'].includes(def.kind)&&target){const id=target.unit?.id||target.id;if(id!==u.id&&!(def.kind==='hire'&&isLord(s,u.id,c.owner)))p+=(relationshipInfo(u.id,id,s.relationshipScores,s.relationshipTypes).score-50)*.003;}
 return Math.max(OUTCOMES.minChance,Math.min(OUTCOMES.maxChance,p));
}
export function buildCost(s,c,key,u){const g=residentOfficer(s,c.governor),discount=Math.max(domesticEffects(g?.location===c.id&&g?.faction===c.owner?g.unit:null).projectDiscount||0,domesticEffects(u).projectDiscount||0)+effect(c,'discount:'+BUILDINGS[key].direction,turn(s))+technologyConstructionDiscount(c);return Math.ceil(BUILDINGS[key].cost*(1-Math.min(.5,discount)));}
const pendingActions=(s,except=null)=>s.campaign.domestic.assignments.filter(a=>a!==except&&(a.action||a.proposal)).map(a=>a.action?a:{...a,action:{...a.proposal.pick,siteId:a.proposal.siteId,recipients:[]}});
const targetBusy=(s,id,faction)=>pendingActions(s).some(a=>town(s,a.cityId)?.owner===faction&&a.action.targetId===id&&['hire','persuade','disaffect','reassure'].includes(ACTIONS[a.action.key].kind));
// A local need can steer an unopened project. It never spends the lead,
// reserves a slot, or displaces a paid project or an acute supply shortage.
function researchDemand(s,c,actor,types,cash){
 if(!s.campaign.domestic.leads?.length)return;
 const leads=localOpportunities(s,c).filter(o=>o.people.at(-1)!==actor&&opportunityReady(o,day(s))&&
  types.includes(linkedTechnology(o.kind))&&TECHS[linkedTechnology(o.kind)].cost<=cash);
 if(!leads.length)return;
 if(types.includes('cultivation')&&c.grain<cityFoodReserve(s,c,20)||
    types.includes('militaryRegistry')&&c.manpower<reserveRecruitmentTarget(s,c)||
    types.includes('taxation')&&c.gold<3000)return;
 return leads.sort((a,b)=>a.day-b.day||a.kind.localeCompare(b.kind))[0];
}
function technologyPriority(s,c,id){const t=TECHS[id];let score=t.tier===1?60:45;if(t.income.gold)score+=c.gold<3000?25:10;if(t.income.grain)score+=c.grain<cityFoodReserve(s,c,20)?35:15;if(t.income.manpower)score+=c.manpower<reserveRecruitmentTarget(s,c)?25:10;if(t.troopId&&c.units.some(u=>TROOPS[u.type].family===TROOPS[t.troopId].family))score+=20;if(t.militaryDiscount)score+=c.units.length*3;if(Object.values(BUILDINGS).some(b=>b.technology===id)&&observedHostileArmies(s,c.owner).some(a=>near(s,c,a.travel?.to||a.location)))score+=20;return score;}
function planDomesticReinforcements(s,c,limit){
 const armies=localArmies(s,c),allocate=armyReinforcementSlots(armies),reserved=new Map();
 const units=[...c.units,...armies.flatMap(a=>a.units)].filter(u=>canRefill(c,u)).sort((a,b)=>a.troops-b.troops||a.id.localeCompare(b.id));
 for(const a of s.campaign.domestic.assignments){
  if(a.cityId!==c.id||a.action?.recruitMode!=='replenish')continue;
  for(const r of a.action.recipients)reserved.set(r.id,(reserved.get(r.id)||0)+r.amount);
 }
 for(const u of units)if(reserved.has(u.id))allocate(u,reserved.get(u.id));
 const plan=[];
 for(const u of units){
  if(limit<=0)break;
  const need=Math.max(0,troopCapacity(u)-u.troops-u.wounded-(reserved.get(u.id)||0));
  const amount=allocate(u,Math.min(limit,need));
  if(amount>0){plan.push({u,amount});limit-=amount;}
 }
 return plan;
}
let candidateQueryScope=null;
export function withDomesticCandidateQueries(evaluate){
 if(candidateQueryScope)return evaluate();candidateQueryScope=new WeakMap();
 try{return evaluate();}finally{candidateQueryScope=null;}
}
export function actionCandidates(s,assignment,options={}){
 if(!candidateQueryScope)return withPlanningQueries(s,()=>actionCandidates(s,assignment,options));
 let cache=candidateQueryScope.get(s);if(!cache){cache={actual:new Set(s.campaign.domestic.assignments),values:new Map()};candidateQueryScope.set(s,cache);}
 // Real assignments exclude their own pending action by identity. A synthetic
 // candidate with the same fields must not inherit that exclusion.
 const key=JSON.stringify([assignment,options,cache.actual.has(assignment)]);
 if(!cache.values.has(key))cache.values.set(key,withCitySupplyQueries(s,()=>domesticActionCandidates(s,assignment,options)));
 return cache.values.get(key).map(pick=>({...pick}));
}
export function domesticWorkBudget(s,c,assignment,{ignoreFunds=false,resourceConflicts=false}={}){
 if(ignoreFunds)return {gold:Infinity,grain:Infinity,manpower:Infinity};
 const committed=cityGoldCommitment(s,c),demand=isAIControlled(s,c.owner)?strategicDemand(s,c.id):null;
 const protectedGold=Math.max(cityReserve(s,c),committed.total),warGold=demand?.kind==='capture'?demand.requirements.find(r=>r.cityId===c.id)?.gold||0:0;
 const pending={gold:0,grain:0,manpower:0};
 for(const a of s.campaign.domestic.assignments.filter(a=>a!==assignment&&a.cityId===c.id&&a.proposal))for(const key of Object.keys(pending))pending[key]+=a.proposal.expenses[key];
 for(const a of s.campaign.domestic.assignments.filter(a=>a!==assignment&&a.cityId===c.id&&a.action?.key==='sell'))pending.grain+=a.action.amount;
 // A conflict may be presented only when the city physically holds the fee.
 // This preview does not release any reserve or permit an unfunded start.
 if(resourceConflicts)return {gold:Math.max(0,c.gold-pending.gold),grain:Math.max(0,c.grain-pending.grain),manpower:Math.max(0,c.manpower-c.domestic.reserved-pending.manpower)};
 return {
  gold:Math.max(0,Math.min(c.gold-warGold,c.gold-protectedGold-pending.gold)),
  grain:Math.max(0,c.grain-cityFoodRequirement(s,c)-committedCityGrain(s,c.id)-c.budget.grainReserve-pending.grain),
  manpower:Math.max(0,c.manpower-c.domestic.reserved-plannedCargo(s,c.id,'manpower')-pending.manpower)
 };
}
// Public normal-result estimates reserve scheduling capacity only. They never
// credit money, sample an outcome, or make unfinished work spendable.
function expectedCashWork(s,c,u,def,ids=taskTraits(u,def)){
 const p=workProfile(ids,def),quantity=ids.reduce((n,id)=>Math.max(n,WORK_TRAITS[id]?.quantity||0),0);
 const raw=Math.round(def.value*economicWorkScale(domesticAbility(u,def))*(1+technologyIncomeBonus(c,'gold')));
 return Math.min(cityWorkLimit(s,c,'gold',p.capacityMultiplier||1),Math.round(raw*(1+quantity)*workQuantity(1,p)));
}
function schedulableCashWork(s,c,assignment,def,capacity){
 const u=domesticOfficer(s,assignment.officerId).unit,days=workDuration(def.days,workProfile(taskTraits(u,def),def));
 const completionTurn=at=>Math.floor((day(s)+Math.ceil(at)-2)/10)+1,targetTurn=completionTurn(days);
 const used=c.domestic.production.turn===targetTurn?c.domestic.production.gold:0;
 const promised=pendingActions(s,assignment).filter(a=>a.cityId===c.id&&ACTIONS[a.action.key].kind==='cash'&&!a.action.paused&&completionTurn(a.proposal?.days||a.action.remaining)===targetTurn)
  .reduce((n,a)=>{const actor=domesticOfficer(s,a.officerId)?.unit;return n+(actor?expectedCashWork(s,c,actor,ACTIONS[a.action.key],a.action.traitIds||taskTraits(actor,ACTIONS[a.action.key])):0);},0);
 return Math.max(0,cityWorkLimit(s,c,'gold',capacity)-used-promised);
}
function untreatedByWorkday(s,c,wounded,duration){
 // Opportunity cost uses the city without this new medical order or its fee.
 const pool={wounded,manpower:c.manpower},untreated=Array(duration+1).fill(0);
 const room=()=>Math.max(0,Math.min(pool.wounded,ECONOMY_RULES.capacity.manpowerMax-pool.manpower));
 untreated[0]=room();if(!untreated[0])return untreated;
 const skipToday=s.campaign.phase==='executing'?1:0,days=duration-skipToday;
 const supplies=s.armies.some(a=>!a.disbanded&&a.faction===c.owner)?citySupplyBudgets(s):[];
 const shipments=supplies.some(x=>x.link?.source===c.id)?forecastArmySupply(s,{days,supplies}).cities[c.id].daily:[];
 const depot={grain:c.grain,granary:c.granary,pendingArmyGrain:c.pendingArmyGrain};
 const committed=committedCityGrain(s,c.id),rate=cityWoundedRecovery(c,s);
 let hunger=c.hunger,troops=c.units.map(u=>u.troops);
 for(let d=1;d<=duration;d++){
  if(d>skipToday){
   unloadArmyGrain(depot);
   const need=foodConsumption(troops.reduce((sum,n)=>sum+n,0),pool.wounded);
   const paid=Math.min(need,Math.max(0,depot.grain-committed));depot.grain-=paid;
   hunger=Math.round(1000*Math.min(5,Math.max(0,hunger+(paid<need?1-paid/need:-1))))/1000;
   if(hunger>=5)break;
   if(hunger>=3)troops=troops.map(n=>Math.floor(n*.9));
   if(!hunger)recoverCityWounded(pool,rate);
   // The garrison eats before the depot loads the day's outgoing armies.
   depot.grain-=Math.min(Math.max(0,depot.grain-committed),shipments[d-skipToday-1]||0);
  }
  untreated[d]=room();if(!untreated[d])break;
  if(d<duration&&(day(s)+d-1)%10===0){
   // Today's treatment completes before the harvest. Only later workdays
   // receive the recurring food and occupy the newly recruited reserve space.
   unloadArmyGrain(depot);
   const income=cityRecurringIncome(s,c);
   depot.grain=Math.min(grainCapacity(c),depot.grain+income.grain);
   pool.manpower=Math.min(ECONOMY_RULES.capacity.manpowerMax,pool.manpower+income.manpower);
  }
 }
 return untreated;
}
function canProvideTreatment(s,c,traits){
 return traits.some(id=>WORK_TRAITS[id].clinicIndependent)||productiveBuildingLevel(s,c,'clinic')>0;
}
function projectedTreatment(s,c,wounded,duration,pending){
 const untreated=untreatedByWorkday(s,c,wounded,duration),finalPool=untreated[duration];
 if(!finalPool)return 0;
 const due=a=>a.proposal?.days??a.action.remaining;
 const earlier=pending.filter(a=>ACTIONS[a.action.key].kind==='heal'&&!a.action.paused&&due(a)<=duration).sort((a,b)=>due(a)-due(b));
 let promised=0;
 for(const a of earlier){
  const x=a.action,def=ACTIONS[x.key];
  const actor=domesticOfficer(s,a.officerId)?.unit;if(!actor)continue;
  const ids=x.traitIds||taskTraits(actor,def);
  if(!canProvideTreatment(s,c,ids))continue;
  const profile=workProfile(ids,def);
  const quantity=def.value*economicWorkScale(domesticAbility(actor,def))*(1+taskTraitBonus(actor,def,'quantity'))*workQuantity(1,profile);
  const available=Math.max(0,untreated[Math.ceil(due(a))]-promised);
  const snapshot=hasStrategicTrait(actor,'healRemainder')?Infinity:x.poolWounded??wounded;
  // Reserve only the public chance of a normal outcome. The saved die roll
  // and potential critical, partial or cooperative gains never enter a quote.
  promised+=Math.min(quantity,available,snapshot)*(x.chance??actionChance(s,c,actor,def));
 }
 return Math.max(0,Math.floor(finalPool-promised));
}
function rescueCovers(unit,def,event){
 return def.kind==='rescue'&&(event.kind===def.value||hasStrategicTrait(unit,'reserveGrain')&&['disaster','mold'].includes(event.kind));
}
function rescueValue(s,c,unit,def,profile,pending,income){
 const today=day(s),finish=today+workDuration(def.days,profile)-1;
 const hazards=c.domestic.opportunities.filter(e=>['disaster','mold'].includes(e.kind)&&e.expires>=today&&e.saved<1&&e.amount>0);
 const covered=hazards.filter(e=>e.expires>=finish&&rescueCovers(unit,def,e)&&!pending.some(a=>{
  const other=ACTIONS[a.action.key];
  if(other.kind!=='rescue'||a.action.paused)return false;
  const days=a.proposal?.days??a.action.remaining;
  return today+Math.ceil(days)-1<=e.expires&&rescueCovers(domesticOfficer(s,a.officerId)?.unit,other,e);
 }));
 if(!covered.some(e=>e.kind===def.value))return 0;
 const last=Math.max(...covered.map(e=>e.expires)),firstSupply=today+(s.campaign.phase==='executing'?1:0);
 const supplies=s.armies.some(a=>!a.disbanded&&a.faction===c.owner)?citySupplyBudgets(s):[];
 const shipments=supplies.some(x=>x.link?.source===c.id)?forecastArmySupply(s,{days:last-firstSupply+1,supplies}).cities[c.id].daily:[];
 const garrison=localFoodUse(c),capacity=grainCapacity(c),reserve=grainReserve(s,c);
 const chance=actionChance(s,c,unit,def),partial=Math.min(OUTCOMES.partialChance,OUTCOMES.partialCeiling-chance);
 // Measure grain used for rations or retained inside the local food reserve.
 // Compare with the same hazards left untreated, including their expiry and
 // the actual order of daily food use, loss and end-of-turn income.
 function foodAvailable(factor){
  const depot={grain:c.grain,granary:c.granary,pendingArmyGrain:c.pendingArmyGrain};let fed=0;
  for(let date=today;date<=last;date++){
   if(date>=firstSupply){
    unloadArmyGrain(depot);
    const paid=Math.min(garrison+(shipments[date-firstSupply]||0),depot.grain);depot.grain-=paid;fed+=paid;
   }
   for(const e of hazards)if(e.expires===date){
    const saved=covered.includes(e)?Math.max(e.saved,factor):e.saved;
    depot.grain=Math.max(0,depot.grain-Math.floor(e.amount*(1-saved)));
   }
   if(date%10===0){unloadArmyGrain(depot);depot.grain=Math.min(capacity,depot.grain+income);}
  }
  return fed+Math.min(reserve,depot.grain);
 }
 const baseline=foodAvailable(0);
 const gain=factor=>foodAvailable(Math.min(1,workFactor(factor,profile)))-baseline;
 const grain=chance*gain(1)+partial*gain(OUTCOMES.partialFactor)+(1-chance-partial)*gain(0);
 return grain*ECONOMY_RULES.value.grain;
}
const managementPower=(u,def)=>(def.kind==='discount'?ECONOMY_RULES.work.managementDiscountBase:def.power)*economicWorkScale(domesticAbility(u,def));
const managementConstruction=(s,c,u,def)=>Object.entries(BUILDINGS).filter(([key,b])=>b.direction===def.value&&availableConstructionSites(s,c,key).some(x=>buildingWorkMode(c,key,x.node.id)==='build')).map(([key,b])=>({key,cost:b.cost,before:buildCost(s,c,key,u)})).sort((a,b)=>a.cost-b.cost)[0];
// Expected incremental value of one completed management task, excluding city
// base income. This uses public probabilities, never the saved random outcome.
export function domesticManagementEstimate(s,c,u,def){
 const ids=taskTraits(u,def),wp=workProfile(ids,def),quantity=taskTraitBonus(u,def,'quantity'),chance=actionChance(s,c,u,def),partial=Math.min(OUTCOMES.partialChance,Math.max(0,OUTCOMES.partialCeiling-chance));
 const outcomes=[[chance*OUTCOMES.criticalShare,OUTCOMES.criticalFactor],[chance*(1-OUTCOMES.criticalShare),1],[partial,OUTCOMES.partialFactor],[1-chance-partial,0]];
 const cycles=3+(wp.duration||0),basis=def.kind==='effect'?cityManagementBaseIncome(s,c)[def.value]:0;
 const construction=def.kind==='discount'?managementConstruction(s,c,u,def):null,before=construction?.before||0;
 const room=def.value==='grain'?Math.max(0,grainCapacity(c)-c.grain+cityDailyFood(s,c)*cycles*10-cityRecurringIncome(s,c).grain*cycles):Infinity;
 let gross=0;
 for(const [probability,result] of outcomes){const factor=workFactor(result,wp),amount=Math.min(def.kind==='discount'?.5:1,(managementPower(u,def)*factor+(def.kind==='discount'?(wp.discount||0):0))*(1+quantity)*workQuantity(factor,wp));
  const value=!factor||def.kind==='discount'&&!construction?0:construction?Math.max(0,before-Math.ceil(construction.cost*(1-Math.min(.5,1-before/construction.cost+amount)))):Math.min(room,basis*amount*cycles)*ECONOMY_RULES.value[def.value];
  gross+=probability*value;
 }
 const salary=officerSalary(u)*Math.ceil(workDuration(def.days,wp)/10);
 return {gross,cost:def.cost,salary,net:gross-def.cost,afterSalary:gross-def.cost-salary};
}
function domesticActionCandidates(s,assignment,{ignoreFunds=false,approving=false,resourceConflicts=false,preview=false}={}){
 const c=town(s,assignment.cityId),o=domesticOfficer(s,assignment.officerId);if(!c||!o||o.unit.mission||o.location!==c.id||o.faction!==c.owner||besieged(s,c.id))return [];
 if(researchTeamLeader(s,c,assignment))return [];
 const available=domesticWorkBudget(s,c,assignment,{ignoreFunds,resourceConflicts});
 const d=s.campaign.domestic,st=stats(s,c),cash=available.gold,wealth=c.gold>4000,threat=observedHostileArmies(s,c.owner).some(a=>near(s,c,a.travel?.to||a.location));
 const committedGrain=committedCityGrain(s,c.id),foodShort=c.grain<committedGrain+cityFoodReserve(s,c,ECONOMY_RULES.ai.foodReserveDays);
 const payroll=cityPayroll(s,c),income=cityRecurringIncome(s,c);
 // The opening stock includes returned marching provisions. Wait for an
 // actual payroll/harvest before treating a full store as recurring surplus.
 const automatic=c.payroll.lastTurn>0&&(assignment.automatic||isAIControlled(s,c.owner))&&!focusDirections(cityFocus(c)).includes(assignment.direction);
 const mobilizing=automatic&&isAIControlled(s,c.owner)&&strategicDemand(s,c.id)?.kind==='capture';
 const supply=automatic&&['commerce','agriculture'].includes(assignment.direction)
  ?foodInvestment(c,income.grain,cityFoodReserve(s,c,10),committedGrain):null;
 const investment=automatic&&!foodShort&&!mobilizing&&!c.project?localDevelopment(s,c,threat):null;
 const cashGrowth=payroll.gold+payroll.arrears>income.gold+cityWorkLimit(s,c,'gold')||c.gold<6*payroll.gold;
 const pending=pendingActions(s,assignment),local=pending.filter(a=>a.cityId===c.id),constructionClaims=pending.filter(a=>['build','repair'].includes(ACTIONS[a.action.key].kind));
 const candidates=[];let study;
 for(const [key,def]of Object.entries(ACTIONS)){
  if(def.direction!==assignment.direction||(c.domestic.cooldowns[key]||0)>day(s))continue;
  if(def.kind==='research'&&local.some(a=>ACTIONS[a.action.key].kind==='research'))continue;
  if(['effect','discount','prepare'].includes(def.kind)&&local.some(a=>ACTIONS[a.action.key].kind===def.kind&&ACTIONS[a.action.key].value===def.value))continue;
  if((def.opportunity||def.kind==='rescue')&&local.some(a=>{const other=ACTIONS[a.action.key];return (other.opportunity||other.kind==='rescue'&&other.value)===(def.opportunity||def.value);}))continue;
  const resourceProfile=workProfile(workTraitIds(o.unit),def),capacity=commandCapacity(s,c,o.unit,def,resourceProfile);
  let score=30,cost=def.cost,target=null,amount=0,recruitMode=null,cashShare=1;
  if(key==='sell')cost=0; // The actual commission is paid from sale proceeds.
  if(key==='buy')cost-=Math.floor(300*(resourceProfile.purchaseDiscount||0));
  if(def.opportunity&&!c.domestic.opportunities.some(e=>e.kind===def.opportunity&&e.expires>=day(s)))continue;
  // An expansion or rescue does not provide today's food. Keep enough actual
  // grain for its work and a normal partial-result extension before choosing it.
  if(def.direction==='agriculture'&&!['grain','trade'].includes(def.kind)&&c.grain<committedGrain+cityFoodReserve(s,c,Math.ceil(def.days*1.5)))continue;
  switch(def.kind){
   case 'build':{const field=def.value,claimed=constructionClaims,sites=availableConstructionSites(s,c,field).filter(x=>!claimed.some(a=>a.action.siteId===x.node.id)&&(!BUILDINGS[field].technology||c.domestic.techs.includes(BUILDINGS[field].technology)||buildingWorkMode(c,field,x.node.id)!=='build'));if(c.project||local.some(a=>['build','repair'].includes(ACTIONS[a.action.key].kind))||!sites.length)continue;const repairing=sites.find(x=>buildingWorkMode(c,field,x.node.id)!=='build');target=repairing?.node.id||null;cost=repairing?buildingWorkQuote(c,field,target,buildCost(s,c,field,o.unit),def.days).cost:buildCost(s,c,field,o.unit);score=repairing?95:(c[field]===0?62:wealth?46:12)-c[field]*3;
    if(!repairing&&['commerce','farm'].includes(field))score=82-c[field]*4;
    if(!repairing&&field==='commerce'&&cashGrowth)score+=60;
    const required=investment?.fields.includes(field);
    if(!repairing&&!required&&field==='farm'){
     // Protect the city's last farmer until fields can support replenishment.
     if((supply?!supply.farm:c.grain>=grainCapacity(c)*.9)&&!cityNeedsAgriculture(s,c))continue;
    }
    if(!repairing&&!required&&field==='granary'&&supply&&!supply.granary&&
       (c.grain<grainCapacity(c)*DEVELOPMENT.storageShare||!needsSupplyDepot(s,c)))continue;
    if(!repairing&&automatic&&field==='barracks'&&c.barracks>0&&c.manpower>=reserveRecruitmentTarget(s,c)&&!threat)continue;
    if(!repairing&&investment&&field==='commerce'&&!required&&!cashGrowth&&cash>=investment.cost)continue;
    if(!repairing&&mobilizing&&['workshop','clinic','drill','hall'].includes(field))continue;
    if(!repairing&&field==='barracks')score=64-c[field]*4;
    if(field==='granary')score+=c.grain>grainCapacity(c)*.8?35:0;if(field==='farm')score+=c.grain<grainReserve(s,c)?30:0;
    if(field==='clinic')score+=st.wounded>300?30:-15;if(field==='barracks')score+=c.manpower<reserveRecruitmentTarget(s,c)?18:0;
    if(['walls','drill'].includes(field))score+=threat?20:0;
    if(BUILDINGS[field].combat&&!repairing)score=(threat?82:38)-c[field]*5+(field==='aidCamp'&&st.wounded>300?15:0);
    if(!repairing&&field==='workshop'&&localTechnologies(c).every(t=>c.domestic.techs.includes(t)))continue;
    if(!repairing&&field==='hall'){
     if(cash<cost+360)continue;
     const firstHall=c.hall===0&&(preview||unknownTalent(s,c.id,c.owner).length>0);
     if(!firstHall&&!talentCandidates(s,c,'hire').length)continue;
     score=20+(c.hall===0?10:0)-5*c.hall;
    }
    if(!repairing&&required)score=DEVELOPMENT.prerequisiteScore;
    break;}
   case 'cash':{const left=schedulableCashWork(s,c,assignment,def,capacity);if(!left)continue;cashShare=Math.min(1,left/Math.max(1,expectedCashWork(s,c,o.unit,def)));score=wealth?28:60;break;}
   case 'effect':{if(def.value==='gold'&&!c.commerce||def.value==='grain'&&!c.farm||c.domestic.effects.some(e=>e.key===def.value&&e.untilTurn>=turn(s))||def.value==='grain'&&c.grain>=grainCapacity(c)*.9&&!cityNeedsAgriculture(s,c))continue;const value=domesticManagementEstimate(s,c,o.unit,def);if(value.net<=0)continue;score=42+Math.max(-20,Math.min(20,value.afterSalary/10));break;}
   case 'discount':{if(c.domestic.effects.some(e=>e.key==='discount:'+def.value&&e.untilTurn>=turn(s)))continue;const value=domesticManagementEstimate(s,c,o.unit,def);if(value.net<=0)continue;score=(wealth?28:38)+Math.max(-20,Math.min(20,value.afterSalary/10));break;}
   case 'trade':if(!tradeAccessible(s,c,def))continue;if(def.value==='sell'){const promised=local.filter(a=>a.action.key==='sell').reduce((n,a)=>n+a.action.amount,0);amount=Math.min(1200,Math.floor(c.grain-grainReserve(s,c)-promised));if(amount<300)continue;score=wealth?20:55;}else {amount=Math.min(1200,Math.floor(grainCapacity(c)-c.grain));if(amount<300||c.grain>=grainReserve(s,c)&&!(hasStrategicTrait(o.unit,'provision')&&c.grain-committedGrain<cityFoodReserve(s,c)))continue;score=80;}break;
   case 'grain':if(c.grain>=grainCapacity(c)*.9||!cityWorkRemaining(s,c,'grain',capacity)||supply&&!supply.cultivate&&!mobilizing&&!foodShort&&c.grain>=grainReserve(s,c))continue;score=foodShort?120:c.grain<grainReserve(s,c)?75:26;break;
   case 'rescue':{
    const net=rescueValue(s,c,o.unit,def,resourceProfile,local,income.grain)-cost;
    if(net<=0)continue;
    score=30+net/workDuration(def.days,resourceProfile);break;}
   case 'research':{
    if(!study){
     const researchers=technologyResearchStaff(s,c,assignment.officerId);
     const types=localTechnologies(c).filter(t=>TECHS[t].cost<=cash&&canResearch(c,t,{researchers}));
     const demand=!c.domestic.research&&researchDemand(s,c,o.unit.id,types,cash);
     const priority=id=>technologyPriority(s,c,id)+(TECHS[id].tier===2?DEVELOPMENT.advancedPriority:0);
     const type=c.domestic.research?.type||(demand?linkedTechnology(demand.kind):types.sort((a,b)=>priority(b)-priority(a)||a.localeCompare(b))[0]);
     study={type,demand};
    }
    target=study.type;if(!target)continue;
    cost=c.domestic.research?0:TECHS[target].cost;
    score=(def.opportunity?75:key==='research'?58:50)+(study.demand?17:0);
    if(TECHS[target].tier===2||c.domestic.research)score+=DEVELOPMENT.advancedResearch-58;
    break;}
   case 'recruit':{
    const reserve=ECONOMY_RULES.recruitment,target=reserveRecruitmentTarget(s,c),pending=local.filter(a=>a.action.recruitMode==='reserve').reduce((n,a)=>n+a.action.amount,0);
    if(c.manpower<target){
     recruitMode='reserve';amount=Math.floor(Math.min(def.reserveValue*reserveWorkScale(domesticAbility(o.unit,def))*(1+technologyIncomeBonus(c,'manpower'))*workQuantity(1,resourceProfile),cityWorkRemaining(s,c,'manpower',capacity),ECONOMY_RULES.capacity.manpowerMax-c.manpower-pending));
     if(amount<=0)continue;cost=reserve.reserveCost+(key==='urgent'?def.cost:0);score=60+(threat?20:0)+Math.max(0,1-c.manpower/target)*25;
    }else{
     recruitMode='replenish';
     const limit=Math.floor(Math.min(def.value,c.manpower-c.domestic.reserved-plannedCargo(s,c.id,'manpower'),recruitGrainBudget(s,c,c.domestic.reserved)));
     const plan=planDomesticReinforcements(s,c,limit);amount=plan.reduce((sum,r)=>sum+r.amount,0);if(!amount)continue;
     const equipment=plan.reduce((sum,r)=>sum+r.amount*trainingRate(r.u,c),0);
     cost=Math.ceil(cost*technologyMilitaryMultiplier(c))+Math.ceil(equipment*(key==='urgent'?1.6:1)*(1-taskTraitBonus(o.unit,def,'recruitDiscount')));score=60+(threat?20:0);
    }
    // The fast, costly order is an emergency choice; ordinary source work
    // should not randomly pay its surcharge while the city is safe.
    if(key==='urgent')score+=threat?10:-25;
    break;}
   case 'heal':{
    if(!st.wounded||c.grain<200||!canProvideTreatment(s,c,taskTraits(o.unit,def)))continue;
    const ration=availableOpportunity(s,c,o.unit.id,'heal');
    const duration=workDuration(def.days,resourceProfile);
    const remaining=projectedTreatment(s,c,st.wounded,Math.max(1,duration-(ration?linkedAmount(ration):0)),local);
    if(remaining<=0)continue;
    score=65+Math.min(20,remaining/100);break;}
   case 'repair':{
    if(c.project||local.some(a=>['build','repair'].includes(ACTIONS[a.action.key].kind))||constructionClaims.some(a=>a.action.siteId===c.id))continue;
    const gate=gateDurability(c),tower=buildingDurability(c,'watchtower');
    target=gate.hp<gate.maxHp?'walls':tower.hp<tower.maxHp?'watchtower':null;
    if(!target||!constructionSiteAvailable(s,c,c.id,{busy:true}))continue;
    score=100+(threat?20:0);break;
   }
   case 'prepare':if(!canPrepareDefense(s,c,def)||c.domestic.preparation[def.value]?.until>=day(s))continue;score=threat?78:22;break;
   case 'explore':if(!preview&&!unknownTalent(s,c.id,c.owner).length)continue;score=40;break;
   case 'hire':case 'persuade':{
    const candidate=chooseTalentContact(talentCandidates(s,c,def.kind),id=>relationshipInfo(o.unit.id,id,s.relationshipScores,s.relationshipTypes).score);
    if(!candidate)continue;
    target=def.kind==='hire'?d.people.find(p=>p.id===candidate.id):foreignTargets(s,c).find(o=>o.unit.id===candidate.id);
    if(!target)continue;
    score=candidate.score;break;}
   case 'disaffect':{target=disaffectionCandidates(s,c)[0];if(!target)continue;score=target.score;break;}
   case 'reassure':target=ownTargets(s,c).filter(u=>(d.loyalty[u.id]??85)<85&&!targetBusy(s,u.id,c.owner)).sort((a,b)=>(d.loyalty[a.id]??85)-(d.loyalty[b.id]??85)||a.id.localeCompare(b.id))[0];if(!target)continue;score=60+Math.max(0,85-(d.loyalty[target.id]??85));break;
  }
  if(cost>Math.max(0,cash))continue;
  if(key==='sell'&&supply?.sell&&!mobilizing&&!threat&&!cashGrowth&&cash>=BUILDINGS.commerce.cost&&
     !local.some(a=>a.action.key==='sell'))score=DEVELOPMENT.surplusSale;
  if(key==='irrigate'&&supply&&!supply.farm&&!foodShort)continue;
  const expenses=proposalExpenses({key,cost,amount,recruitMode});
  if(expenses.grain>available.grain||expenses.manpower>available.manpower)continue;
  if(o.unit.personality===2)score+=(def.kind==='build'?10:0)-(def.risk||0)*30;
  if(o.unit.personality===4)score+=(def.risk||0)*30+(def.kind==='cash'?8:0);
  score+=taskTraitBonus(o.unit,def,'quantity')*30+taskTraitBonus(o.unit,def,'chance')*100+taskTraitBonus(o.unit,def,'recruitDiscount')*30;
  if(def.kind==='grain'){const rule=strategicTraits(o.unit,'farmTroops')[0]?.strategic;if(rule)score*=1+rule.bonus*Math.min(1,farmTroops(s,c,o.unit).reduce((n,v)=>n+v.troops,0)/rule.requiredTroops);}
  if(['explore','hire','persuade'].includes(def.kind)){const rule=strategicTraits(o.unit,'referral')[0]?.strategic;if(rule){const n=d.people.filter(p=>p.status==='FREE'&&!p.travel&&!s.campaign.talent.knowledge[c.owner]?.[p.id]?.locationConfirmed&&p.id!==o.unit.id&&relationshipInfo(o.unit.id,p.id,s.relationshipScores,s.relationshipTypes).score>=rule.relation).length;score+=Math.min(n,rule.count)*8;}}
  const wp=workProfile(workTraitIds(o.unit),def,typeof target==='string'?target:null);
  const collaborators=d.assignments.filter(a=>a.cityId===c.id&&a.direction===def.direction&&a.officerId!==o.unit.id&&!pendingDomesticOrder(s,a.officerId)&&!plannedOfficer(s,a.officerId)).map(a=>domesticOfficer(s,a.officerId)?.unit).filter(u=>u&&!u.mission);
  const cooperation=Math.max(0,...collaborators.map(u=>{const p=cooperationProfile(s,o.unit,u,def);return p.chance*p.gain;}));
  const secondary=def.kind==='reassure'?ownTargets(s,c).filter(u=>u.id!==target?.id&&!targetBusy(s,u.id,c.owner)&&(d.loyalty[u.id]??85)<Math.min(85,reassuranceCap(s,u.id))).length:0;
  score*=workValue(wp,{chance:actionChance(s,c,o.unit,def,target),baseChance:actionChance(s,c,o.unit,def,target,{traits:false}),cooperation,secondary,team:!!researchTeamHelper(s,c,assignment)});
  // A short-lived market draws merchants. Other opportunities help with the
  // city's normal priorities without displacing urgent work.
  if(def.kind==='cash'&&availableOpportunity(s,c,o.unit.id,'cash'))score+=60;
  if(assignment.lastKey===key)score-=assignment.failures*12;
  if(!approving&&isAIControlled(s,c.owner))score*=Math.max(1,strategicDomesticPriority(s,c.id,def));
  candidates.push({key,cost,amount,recruitMode,...(def.kind==='research'&&study.demand?{demand:study.demand.kind}:{}),targetId:typeof target==='string'?target:target?.unit?.id||target?.id||null,score:score*cashShare,chance:actionChance(s,c,o.unit,def,target)});
 }
 return candidates.sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
}
function release(s,c,a){if(a.key&&ACTIONS[a.key].kind==='recruit'&&a.recruitMode==='replenish')c.domestic.reserved=Math.max(0,c.domestic.reserved-a.amount);}
export const pendingDomesticOrder=(s,id)=>s.campaign.domestic.orders.find(q=>q.officerIds.includes(id));
export function removeDomesticOrder(s,id,reason){
 const d=s.campaign.domestic,q=d.orders.find(q=>q.id===id);if(!q||!reason)return false;
 d.orders=d.orders.filter(x=>x!==q);emit(s,{cityId:q.cityId,officerIds:q.officerIds},'order-cancel',`待执行命令已取消：${reason}。`,{orderId:id});
 return true;
}
export function cancelOrdersFor(s,officerIds,reason){for(const q of [...s.campaign.domestic.orders])if(q.officerIds.some(id=>officerIds.includes(id)))removeDomesticOrder(s,q.id,reason);}
export function recordDomesticOrder(s,q,phase,text){emit(s,{cityId:q.cityId,officerIds:q.officerIds},phase,text,{orderId:q.id});}
export function cancelDomestic(s,officerId,reason='接到新的命令'){
 const traveler=missionOfficer(s,officerId);if(traveler&&traveler.unit.mission.type!=='diplomacy')recallOfficerMission(s,traveler.unit);
 cancelOrdersFor(s,[officerId],reason);
 const d=s.campaign.domestic,a=d.assignments.find(a=>a.officerId===officerId);if(!a)return;
 const c=town(s,a.cityId),x=a.action;
 if(a.proposal){emit(s,a,'proposal-withdrawn',`${OFFICER_BY_ID[officerId].name}${reason}，提案已撤回，未扣钱粮。`,{proposalId:a.proposal.id,siteId:a.proposal.siteId});a.proposal=null;}
 if(x){release(s,c,x);if(['build','repair'].includes(ACTIONS[x.key].kind)&&c.project?.actionId===x.id){c.domestic.suspended=structuredClone(x);c.project.actionId=null;}
  const unused=ACTIONS[x.key].kind==='recruit'&&x.recruitMode==='replenish'?x.cost-x.baseCost:x.key==='buy'?Math.max(0,x.cost-ACTIONS[x.key].cost+300):0;
  const refund=c.owner===c.domestic.owner?unused:0;
  if(c.owner===c.domestic.owner)addCityGold(s,c,refund);
  const trade=x.key==='buy'?purchaseReceipt(0,x.cost,refund):x.key==='sell'?saleReceipt(0,0,0):{};
  emit(s,a,'cancel',`${domesticOfficer(s,officerId)?.unit.name||'执行人'}${reason}，${ACTIONS[x.key].name}中止${['build','research'].includes(ACTIONS[x.key].kind)?'，保留已完成进度':''}${refund?'，退回未使用费用'+refund+'金':''}。`,{spent:x.cost-refund,refund,...trade});}
 d.assignments=d.assignments.filter(x=>x!==a);
}
// A manual appointment takes over the direction without silently cancelling
// paid work, outstanding proposals, or an officer's next explicit order.
export function prioritizeManualAppointment(s,a){
 delete a.automatic;
 const c=town(s,a.cityId);
 if(!c.domestic.focus)return;
 c.domestic.focus.excluded=c.domestic.focus.excluded.filter(id=>id!==a.officerId);
 for(const old of [...s.campaign.domestic.assignments]){
  if(old.cityId===a.cityId&&old.direction===a.direction&&old.automatic&&!old.action&&!old.proposal&&!pendingDomesticOrder(s,old.officerId)&&!plannedOfficer(s,old.officerId))cancelDomestic(s,old.officerId,'手动委任优先');
 }
}
function shared_assignDomestic(s,cityId,direction,officerId,{scheduled=false,automatic=false,faction=playerFaction(s)}={}){
 const c=town(s,cityId);if(!scheduled&&s.campaign.phase!=='planning'||s.finished||c?.owner!==faction||!DIRECTIONS[direction])return '须在筹划阶段委任己方城市';
 if(!officerId)return '请选择要加入该方向的武将';
 const o=residentOfficer(s,officerId);if(!o||o.location!==cityId||o.faction!==c.owner)return '请选择仍在本城的武将';
 if(o.unit.scouting)return '该武将正在负责侦察，请先停止侦察';
 const existing=assignmentFor(s,officerId);if(existing?.cityId===cityId&&existing.direction===direction){
  if(!automatic)prioritizeManualAppointment(s,existing);
  return null;
 }
 if(automatic&&(existing&&(!existing.automatic||existing.action||existing.proposal)||pendingDomesticOrder(s,officerId)||plannedOfficer(s,officerId)))return '已有手动委任、事务或命令';
 const capacityError=domesticAssignmentError(s,cityId,direction,[officerId]);if(capacityError)return capacityError;
 expandDomesticStaffing(c);
 cancelDomestic(s,officerId);
 if(s.campaign.diplomacy)s.campaign.diplomacy.assignments=s.campaign.diplomacy.assignments.filter(a=>a.officerId!==officerId);
 const a={id:s.campaign.domestic.nextId++,cityId,direction,officerId,action:null,proposal:null,routineDay:0,lastTurn:0,lastKey:null,failures:0,waiting:'待命'};
 if(automatic)a.automatic=true;
 else prioritizeManualAppointment(s,a);
 s.campaign.domestic.assignments.push(a);emit(s,a,'assignment',`${o.unit.name}持续负责${c.name}${DIRECTIONS[direction]}，直到收到新的命令。`);return null;
}
function shared_dismissDomestic(s,officerId,{scheduled=false,manual=!scheduled,faction=playerFaction(s)}={}){
 const a=assignmentFor(s,officerId);if(!scheduled&&s.campaign.phase!=='planning'||s.finished||!a||town(s,a.cityId)?.owner!==faction)return '须在筹划阶段解除己方武将的委任';
 const focus=town(s,a.cityId).domestic.focus;
 if(manual&&focus&&!focus.excluded.includes(officerId))focus.excluded.push(officerId);
 cancelDomestic(s,officerId,'解除委任');return null;
}
export const domesticConfidence=chance=>chance>=.85?'很高':chance>=.7?'较高':chance>=.5?'一般':chance>=.3?'较低':'很低';
export const domesticApprovalPhase=s=>!!s.campaign&&!s.finished&&((day(s)-1)%10===0||day(s)===s.campaign.startDay)&&!s.campaign.dayPrepared&&s.campaign.stepInDay===0&&s.campaign.domestic.approvalClosedTurn<turn(s)&&s.campaign.domestic.lastFinishedDay<day(s);
export function closeDomesticApproval(s){s.campaign.domestic.approvalClosedTurn=turn(s);}
export const pendingDomesticProposals=s=>s.campaign.domestic.assignments.filter(a=>a.proposal&&isPlayerControlled(s,town(s,a.cityId)?.owner));
const proposalExpenses=pick=>({gold:pick.cost,grain:ACTIONS[pick.key].kind==='heal'?200:ACTIONS[pick.key].kind==='trade'&&ACTIONS[pick.key].value==='sell'?pick.amount:0,manpower:pick.recruitMode==='replenish'?pick.amount:0});
const saleGold=(amount,work,factor=1,quantity=1)=>Math.floor(amount*.18*(factor>1?1.1:1)*(1+(work.price||0))*quantity);
function proposalEffect(c,u,p,def){
 const work=workProfile(taskTraits(u,def),def,p.pick.targetId);
 switch(def.kind){
  case 'build':return buildingWorkMode(c,def.value,p.siteId)==='repair'?'修复设施耐久，恢复设施效用':BUILDINGS[def.value].description;
  case 'research':return TECHS[p.pick.targetId].description+technologyUseText(p.pick.targetId);
  case 'effect':{
   const amount=Math.max(0,Math.min(1,Math.round(managementPower(u,def)*(1+taskTraitBonus(u,def,'quantity'))*workQuantity(1,work)*10000)/10000));
   return `普通成功预计${def.value==='gold'?'金':'粮'}产出加成${integerText(amount*100)}%，持续${3+(work.duration||0)}次旬末；覆盖同类加成，不叠加。预估不含事件与协作影响`;
  }
  case 'recruit':return p.pick.recruitMode==='reserve'?`${recruitmentPlanText(p.pick)}，编入部队时另付整补费用`:`用预备兵整补现有部队，计划补充${p.pick.amount.toLocaleString('zh-CN')}人；未使用费用退回`;
  case 'rescue':return def.value==='mold'?'减少本次仓储霉变造成的粮食损失':'减少本次灾情造成的粮食损失';
  case 'prepare':return `成功后为${work.durationDays||30}天内下一场本城守城战增加${def.value==='intent'?'初始战意':'防护'}，仅生效一次`;
  case 'heal':return '救治城市伤兵池，恢复后进入本城预备兵';
  case 'repair':return `恢复${p.pick.targetId==='walls'?'城防':'瞭望台'}耐久`;
  case 'discount':return `成功后获得一次${DIRECTIONS[def.value]}建设优惠，限完成当旬及随后两旬内开工使用`;
  case 'trade':return def.value==='sell'?`全额普通成交预计实收${Math.max(0,saleGold(p.pick.amount,work)-def.cost).toLocaleString('zh-CN')}金（已扣手续费）；成交量与加成可能改变收益`:`计划购入${p.pick.amount.toLocaleString('zh-CN')}粮，未成交货款退回`;
  case 'cash':return '增加本城收入';
  case 'grain':return '增加本城入仓粮食，受仓储容量限制';
  case 'explore':return '寻访尚未发现的人才，发现后可另行招揽';
  case 'hire':case 'persuade':return '争取目标武将加入本势力';
  case 'disaffect':return `赴访成功后降低对方忠诚，通常降低${def.value}点；招揽须另行劝说`;
  case 'reassure':return '提高目标武将的忠诚';
  default:return '';
 }
}
export function domesticProposalSummary(s,a){
 const p=a.proposal,c=town(s,a.cityId),u=domesticOfficer(s,a.officerId)?.unit,def=ACTIONS[p.pick.key],name=def.kind==='build'?(buildingWorkMode(c,def.value,p.siteId)==='repair'?'修缮':localBuildingLevel(c,def.value,p.siteId)?'扩建':'兴建')+BUILDINGS[def.value].name:def.kind==='research'?TECHS[p.pick.targetId].name:def.name;
 const effect=proposalEffect(c,u,p,def),profile=supervisionProfile(s,c,a.officerId,p.pick);
 const chance=supervisedChance(p.pick,p.pick.chance,(profile?.points||0)/100);
 return {name,effect,method:def.kind==='research'?def.name:'',officer:u?.name||OFFICER_BY_ID[a.officerId].name,site:buildingSiteName(s,p.siteId),target:['hire','persuade','disaffect','reassure'].includes(def.kind)?OFFICER_BY_ID[p.pick.targetId].name:'',expenses:p.expenses,days:p.days,confidence:domesticConfidence(chance),saleFee:p.pick.key==='sell'?def.cost:0};
}
export function domesticProposalText(s,a){
 const p=domesticProposalSummary(s,a),target=p.target?'（'+p.target+'）':'';
 const expenses=Object.entries(p.expenses).filter(([,n])=>n>0).map(([key,n])=>n+({gold:'金',grain:'粮',manpower:'预备兵'})[key]).join('、');
 return `${p.officer} · ${p.site} · ${p.name}${target}${p.method?'；办理方式 '+p.method:''}；费用 ${expenses||'无'}${p.saleFee?'，成交后扣除'+p.saleFee+'金手续费':''}；耗时 ${p.days}天；成功率 ${p.confidence}。`;
}
export function domesticProposalApprovalError(s,a,conflicts=domesticProposalConflicts(s,a)){
 if(!a.proposal||s.finished)return '此案已撤回或不属本方';
 if(!domesticApprovalPhase(s))return '内政提案须在旬初统一批准或暂缓';
 const p=a.proposal,c=town(s,a.cityId),u=residentOfficer(s,a.officerId)?.unit;
 if(!u||u.mission||u.scouting||pendingDomesticOrder(s,a.officerId)||plannedOfficer(s,a.officerId)||besieged(s,c.id))return '执行人或城中情势已变，此案暂不能开办';
 const def=ACTIONS[p.pick.key],failure=reason=>`${c.name}·${u.name}的${def.name}：${reason}；未扣费用`;
 if(conflicts.length){
  const shortages=conflicts.map(({key,needed,available})=>`${({gold:'金',grain:'粮',manpower:'预备兵'})[key]}需${needed}，可用${Math.floor(available)}`);
  return failure('钱粮或兵源不足：'+shortages.join('、'));
 }
 // The applicant's own unpaid reservation must not block its original target.
 const applicant={...a,proposal:null},domestic=s.campaign.domestic;
 const assignments=domestic.assignments.map(assignment=>assignment===a?applicant:assignment);
 const preview={...s,campaign:{...s.campaign,domestic:{...domestic,assignments}}};
 const candidate=actionCandidates(preview,applicant,{approving:true}).some(x=>x.key===p.pick.key&&(def.kind==='build'||x.targetId===p.pick.targetId)&&x.recruitMode===p.pick.recruitMode&&x.amount===p.pick.amount&&x.cost===p.pick.cost&&x.chance===p.pick.chance);
 if(def.kind==='build'){
  const siteOk=availableConstructionSites(s,c,def.value).some(x=>x.node.id===p.siteId)&&!pendingActions(s,a).some(other=>['build','repair'].includes(ACTIONS[other.action.key].kind)&&other.action.siteId===p.siteId);
  if(!siteOk)return failure('原定施工地点已不可用');
  const quote=buildingWorkQuote(c,def.value,p.siteId,buildCost(s,c,def.value,u),def.days);
  if(quote.cost!==p.expenses.gold)return failure(`建设费用已由${p.expenses.gold}金变为${quote.cost}金`);
 }
 if(candidate)return null;
 if(def.kind==='discount'){
  if(c.domestic.effects.some(e=>e.key==='discount:'+def.value&&e.untilTurn>=turn(s)))return failure('本城已有同类建设优惠');
  if(c.project&&!managementConstruction(s,c,u,def))return failure(`本城有工程在建，当前没有可承接优惠的${DIRECTIONS[def.value]}项目`);
  if(domesticManagementEstimate(s,c,u,def).net<=0)return failure('当前可建项目的预计优惠已不足以抵扣办理费用');
 }
 return failure('目标或办理条件已变');
}
export function decideDomesticProposal(s,id,approve){
 if(typeof approve!=='boolean')return '请选择同意或暂缓';
 const a=pendingDomesticProposals(s).find(a=>a.proposal.id===id);if(!a||s.finished)return '此案已撤回或不属本方';
 if(!domesticApprovalPhase(s))return '内政提案须在旬初统一批准或暂缓';
 const p=a.proposal;
 if(!approve){emit(s,a,'proposal-rejected',`${OFFICER_BY_ID[a.officerId].name}的${ACTIONS[p.pick.key].name}提案已暂缓，未扣钱粮。`,{proposalId:p.id,siteId:p.siteId});a.proposal=null;a.waiting='提案暂缓，下旬再提交';a.lastTurn=turn(s);recordOfficerActivities(s);return null;}
 const error=domesticProposalApprovalError(s,a);if(error)return error;
 const c=town(s,a.cityId),u=residentOfficer(s,a.officerId).unit;
 a.proposal=null;
 emit(s,a,'proposal-approved',`${u.name}的${ACTIONS[p.pick.key].name}提案已同意。`,{proposalId:p.id,siteId:p.siteId});
 start(s,a,c,p.pick,{approved:true,siteId:p.siteId});recordOfficerActivities(s);return null;
}
export function setDomesticAutoApprove(s,enabled,{approvePending=true}={}){
 if(!domesticApprovalPhase(s)||typeof enabled!=='boolean')return '须在旬初更改审批方式';
 s.campaign.domestic.autoApprove=enabled;
 if(enabled&&approvePending)for(const a of [...pendingDomesticProposals(s)]){const error=decideDomesticProposal(s,a.proposal.id,true);if(error){decideDomesticProposal(s,a.proposal.id,false);a.waiting=error;}}
 return null;
}
export function domesticProposalConflicts(s,a){
 if(!a.proposal)return [];
 const available=domesticWorkBudget(s,town(s,a.cityId),a);
 return Object.entries(a.proposal.expenses).filter(([key,n])=>n>available[key]).map(([key,needed])=>({key,needed,available:available[key],shortage:needed-available[key]}));
}
export function setGovernorApproval(s,cityId,enabled){
 const c=town(s,cityId);
 if(!domesticApprovalPhase(s)||s.campaign.allAI||!c||!isPlayerControlled(s,c.owner)||typeof enabled!=='boolean')return '须在旬初更改太守审批';
 const o=residentOfficer(s,c.governor);
 if(enabled&&(!o||o.location!==c.id||o.faction!==c.owner||o.unit.mission||o.unit.scouting))return '须先任命驻城太守';
 c.domestic.approvalGovernor=enabled?c.governor:null;
 if(enabled)for(const a of [...pendingDomesticProposals(s)].filter(a=>a.cityId===cityId)){
  const id=a.proposal.id,error=decideDomesticProposal(s,id,true);
  if(error){decideDomesticProposal(s,id,false);a.waiting='太守缓办：资源或办理条件不足';}
 }
 return null;
}
function workDays(u,pick,quote){
 const def=ACTIONS[pick.key];
 return workDuration(quote?.days||(def.kind==='research'?TECHS[pick.targetId].days:def.days),workProfile(taskTraits(u,def),def,pick.targetId));
}
function matchedTraits(u,def,pick){
 return taskTraits(u,def).filter(id=>{
  const targets=WORK_TRAITS[id].work?.targets;
  return !targets||targets.includes(pick.targetId);
 });
}
function preferredWork(s,c,u,options,draw=0){
 const governor=activeGovernor(s,c);
 return chooseDomesticWork(options,ACTIONS,u,governor,(def,pick)=>matchedTraits(u,def,pick).length>0,draw);
}
function mayPropose(s,c){
 return isPlayerControlled(s,c.owner)&&!s.campaign.domestic.autoApprove&&!governorApprover(s,c);
}
// A single appointment, evaluated against the current city. Do not reserve
// targets, draw construction sites, roll outcomes or reveal hidden talent.
export function domesticOutlook(s,c,u,direction){
 if(besieged(s,c.id))return {label:'围城停办'};
 if(u.mission||pendingDomesticOrder(s,u.id)||plannedOfficer(s,u.id))return {label:'另有安排'};
 const current=assignmentFor(s,u.id);
 const a=current?.cityId===c.id&&current.direction===direction?current:{cityId:c.id,direction,officerId:u.id,lastKey:null,failures:0};
 if(a.action||a.proposal)return {label:a.action?'正在办理':'待裁决'};
 const suspended=c.domestic.suspended;
 if(suspended&&ACTIONS[suspended.key].direction===direction)return {label:'接续'+actionName(c,suspended.key),key:suspended.key,cost:0,days:suspended.remaining};
 if(researchTeamLeader(s,c,a))return {label:'协助研究'};
 const estimate=direction==='talent'||direction==='technology'?knownTalentWorld(s,c.owner):s;
 const pick=preferredWork(s,c,u,actionCandidates(estimate,a,{resourceConflicts:mayPropose(s,c),preview:true}));
 if(!pick){
  const visiting=direction==='talent'&&hasStrategicTrait(u,'seekPeers');
  return {label:direction==='talent'?'本城访贤':'暂待时机',benefit:visiting?'最多举荐两人':undefined,traits:visiting?['headhunter']:[]};
 }
 const def=ACTIONS[pick.key],target=pick.targetId;
 const quote=def.kind==='build'&&target?buildingWorkQuote(c,def.value,target,buildCost(s,c,def.value,u),def.days):null;
 let label=actionName(c,pick.key),progress,benefit;
 if(def.kind==='research')label=TECHS[target].name;
 if(['hire','persuade','reassure','disaffect'].includes(def.kind))label=({hire:'登用',persuade:'劝说',reassure:'安抚',disaffect:'离间'})[def.kind]+(OFFICER_BY_ID[target]?.name||'');
 if(def.kind==='hire'||def.kind==='persuade'){
  const extra=def.kind==='hire'?introductionProgress(estimate,target,c.owner,u.id):0;
  const project=s.campaign.talent.projects[talentKey(target,c.owner)];
  const room=projectNeed(target,def.kind)-((project?.state!=='CLOSED'&&project?.progress)||0);
  const effort=contactProgress(u,1,workQuantity(1,workProfile(taskTraits(u,def),def)));
  progress=Math.min(room,effort.base+effort.extra+extra);
 }
 if(def.kind==='explore')label='寻访人才';
 const needsClue=def.kind==='explore'||pick.key==='build_hall'&&!c.hall;
 if(def.kind==='recruit')label=pick.recruitMode==='reserve'?'征集预备兵':'整补部队';
 const expenses=proposalExpenses(pick),budget=domesticWorkBudget(s,c,a);
 const approval=Object.entries(expenses).some(([k,n])=>n>budget[k]);
 const days=workDays(u,pick,quote),base=quote?.days||(def.kind==='research'?TECHS[target].days:def.days);
 const supervision=supervisionProfile(s,c,u.id,pick);
 const chance=supervisedChance(pick,pick.chance,(supervision?.points||0)/100);
 if(pick.key==='fair'||pick.key==='merchants'&&hasStrategicTrait(u,'marketNetwork'))benefit='办成可获商人引荐';
 if(pick.key==='cultivate')benefit='办成可备军粮';
 if(pick.key==='buy'&&hasStrategicTrait(u,'provision'))benefit='购足可备军粮';
 const opportunity=availableOpportunity(s,c,u.id,def.kind);
 const cause=pick.demand&&localOpportunities(s,c).find(o=>o.kind===pick.demand);
 const research=def.kind==='research'?{effect:TECHS[target].description,link:technologyUseText(target),
  cause:cause?{name:opportunityName(cause),officer:OFFICER_BY_ID[cause.people.at(-1)].name,days:opportunityEnd(cause)-day(s)+1}:null}:undefined;
 return {label,key:pick.key,progress,needsClue,benefit,opportunity,research,days,savedDays:Math.max(0,base-days),cost:pick.cost,approval,traits:matchedTraits(u,def,pick),chance,supervision,work:pick,amount:pick.amount};
}
function shared_start(s,a,c,pick,{approved=false,siteId:approvedSite=null,allowProposal=true}={}){
 const def=ACTIONS[pick.key],o=domesticOfficer(s,a.officerId);
 const subversionTarget=def.kind==='disaffect'?disaffectionCandidates(s,c).find(t=>t.unit.id===pick.targetId):null;
 if(def.kind==='disaffect'&&!subversionTarget){a.waiting='离间目标或当前视野已失效';return;}
 const sites=def.kind==='build'?availableConstructionSites(s,c,def.value).filter(x=>!pendingActions(s,a).some(a=>['build','repair'].includes(ACTIONS[a.action.key].kind)&&a.action.siteId===x.node.id)):[];
 const siteId=approvedSite||(def.kind==='build'?(pick.targetId|| (sites.length===1?sites[0].node.id:sites.length?chooseConstructionSite(s,c,def.value,domesticRandom(s)):null)):c.id);
 if(!siteId){a.waiting='都市圈暂无可用工地';return;}
 const quote=def.kind==='build'?buildingWorkQuote(c,def.value,siteId,buildCost(s,c,def.value,o.unit),def.days):null;
 const duration=workDays(o.unit,pick,quote);
 pick={...pick,cost:quote?.cost??pick.cost};
 const expenses=proposalExpenses(pick);
 const available=domesticWorkBudget(s,c,a);
 const conflicts=Object.entries(expenses).filter(([key,n])=>n>available[key]);
 const manual=mayPropose(s,c);
 if(conflicts.length&&(!manual||approved||Object.entries(expenses).some(([key,n])=>n>domesticWorkBudget(s,c,a,{resourceConflicts:true})[key]))){a.waiting='本城预算不足，暂缓办理';return;}
 if(!approved&&manual&&conflicts.length&&Object.values(expenses).some(n=>n>0)){
  if(!allowProposal||!domesticApprovalPhase(s)){a.waiting='暂无无需批准的事务，空闲至下一旬';return;}
  a.routineDay=0;a.proposal={id:s.campaign.domestic.nextId++,pick:structuredClone(pick),siteId,days:duration,createdDay:day(s),expenses};a.waiting='资源冲突，待裁决';
  emit(s,a,'proposal',domesticProposalText(s,a),{proposalId:a.proposal.id,siteId});return;
 }
 const action={id:s.campaign.domestic.nextId++,key:pick.key,cost:pick.cost,amount:pick.amount,targetId:pick.targetId,chance:pick.chance,incidentId:null,traitIds:taskTraits(o.unit,def),unitCost:def.kind==='recruit'?(pick.key==='urgent'?.4:.25)*(1-taskTraitBonus(o.unit,def,'recruitDiscount')):0,farmDays:0,farmContribution:0,farmSource:null,farmRate:0,remaining:duration,startedDay:day(s),recipients:[],paused:false};
 if(def.kind==='recruit'){
  action.recruitMode=pick.recruitMode;action.militaryMultiplier=pick.recruitMode==='replenish'?technologyMilitaryMultiplier(c):1;action.baseCost=Math.ceil(def.cost*action.militaryMultiplier);if(pick.recruitMode==='reserve')action.unitCost=0;
  else {action.recipients=planDomesticReinforcements(s,c,pick.amount).map(({u,amount})=>({id:u.id,amount,type:u.type}));c.domestic.reserved+=pick.amount;}
 }
 if(def.kind==='heal'){receiveResidentWounded(s);action.poolWounded=c.wounded;}
 if(def.kind==='research'){
  if(pick.targetId==='watchtower'&&s.campaign.scenarioId&&!ensureWatchtowerPosition(s,c,()=>domesticRandom(s))){a.waiting='所属区域暂无可用的瞭望塔工地';return;}
  if(!c.domestic.research)c.domestic.research={type:pick.targetId,progress:0,spent:pick.cost,workedDays:0};
  action.researchRoll=domesticRandom(s);action.researchActual=0;
 }
 action.siteId=siteId;
 action.meritDays=duration;
 if(def.kind==='build'){beginBuildingWork(c,def.value,siteId,quote,{actionId:action.id,domestic:true});c.domestic.effects=c.domestic.effects.filter(e=>e.key!=='discount:'+def.direction);}
 if(def.kind==='repair'){action.buildingKey=pick.targetId;c.project={key:action.buildingKey,siteId,mode:'repair',hpPerDay:def.value/duration,remaining:duration/10,actionId:action.id,domestic:true};action.repairActual=0;action.repairCarry=0;action.repairRoll=domesticRandom(s);}
 if(['build','repair'].includes(def.kind)){const p=c.project,hp=buildingDurability(c,p.key,p.siteId).hp,required=Math.max(1,buildingDurability(c,p.key,p.siteId).maxHp-hp);initializeWorkMerit(p,{required,budget:required/p.hpPerDay*PROGRESSION.domestic/PROGRESSION.workDays});p.meritOriginHp??=hp;}
 if(def.kind==='research')initializeWorkMerit(c.domestic.research,{required:TECHS[pick.targetId].requiredProgress,budget:TECHS[pick.targetId].days*PROGRESSION.domestic/PROGRESSION.workDays,progress:c.domestic.research.progress});
 addCityGold(s,c,-pick.cost);a.routineDay=0;a.action=action;a.waiting='';
 if(['hire','persuade'].includes(def.kind)){startTalentProject(s,a,c);const target=s.campaign.domestic.people.find(p=>p.id===pick.targetId),other=s.campaign.idle.find(o=>o.unit.id===pick.targetId);beginOfficerMission(s,a,o.unit,target?.cityId||other?.location);}
 if(def.kind==='disaffect'){action.targetFaction=subversionTarget.faction;beginOfficerMission(s,a,o.unit,subversionTarget.location);}
 emit(s,a,'start',`${o.unit.name}开始在${buildingSiteName(s,siteId)}${actionName(c,pick.key)}${pick.targetId?'（'+(TECHS[pick.targetId]?.name||OFFICER_BY_ID[pick.targetId]?.name||'')+'）':''}，本轮至多${duration}天，${pick.key==='sell'?'成交后从货款扣除'+def.cost+'金手续费':'支出'+pick.cost+'金'}。`,{cost:pick.cost,chance:pick.chance,traits:action.traitIds,siteId});
}
function policy_beginDomesticTurn(s){
 if(!domesticApprovalPhase(s))return;
 reconcileDomestic(s);refreshTalentDemand(s);refreshTalentProjects(s);prepareEnemyDomestic(s);prepareCityAppointments(s);
 startAssignedDomesticWork(s,s.campaign.domestic.assignments,{newTurn:true,allowProposals:true});
}
// Only authors whose actual work has ended may continue once on the next day.
// No new appointment, proposal, approval, or retry of idle workers occurs here.
export function continueDomesticWork(s){
 const ready=s.campaign.domestic.assignments.filter(a=>a.routineDay>0&&a.routineDay<=day(s));
 for(const a of ready)a.routineDay=0;
 if(s.finished||(day(s)-1)%10===0)return;
 startAssignedDomesticWork(s,ready,{newTurn:false,allowProposals:false});
}
// The first worker can occupy the city's only construction slot. At the
// planning boundary only, let an idle automatic appointee cover an actual
// opening. Never claim a paid job, draw a site or choose a partner here.
function coverVacancy(s,c,a){
 const u=domesticOfficer(s,a.officerId)?.unit;
 if(!a.automatic||a.direction==='talent'||a.direction==='technology'||!u||u.mission||u.scouting||
    staffingOfficer(s,u.id)||diplomaticAssignment(s,u.id)||focusDirections(cityFocus(c)).includes(a.direction))return;
 const staff=s.campaign.domestic.assignments.filter(x=>x.cityId===c.id);
 if(staff.some(x=>x!==a&&x.direction===a.direction&&(x.action||x.proposal)))return;
 if(a.direction==='agriculture'&&c.grain<grainReserve(s,c))return;
 if(c.domestic.focus?.excluded.includes(u.id))return;
 const priority=cityPriority(c,domesticPriority(s,c.owner));
 for(const direction of priority){
  if(direction===a.direction||manualDirection(s,c.id,direction))continue;
  const occupied=staff.filter(x=>x.direction===direction).length;
  if(occupied&&(direction!=='technology'||occupied>=technologyStaffTarget(c,domesticWorkBudget(s,c).gold)))continue;
  if(domesticAssignmentError(s,c.id,direction,[u.id]))continue;
  const world=['technology','talent'].includes(direction)?knownTalentWorld(s,c.owner):s;
  const preview={cityId:c.id,officerId:u.id,direction,automatic:true,lastKey:null,failures:0};
  const options=actionCandidates(world,preview,{preview:true});
  if(!options.some(p=>!['explore','discount','prepare'].includes(ACTIONS[p.key].kind)))continue;
  if(assignDomestic(s,c.id,direction,u.id,{scheduled:true,automatic:true,faction:c.owner}))continue;
  return assignmentFor(s,u.id);
 }
}
function startAssignedDomesticWork(s,assignments,{newTurn,allowProposals}){
 for(const a of [...assignments].sort((a,b)=>{const rank=x=>{const c=town(s,x.cityId);return cityPriority(c,domesticPriority(s,c?.owner)).indexOf(x.direction);},team=x=>x.direction==='technology'&&workTraitIds(domesticOfficer(s,x.officerId)?.unit).some(id=>WORK_TRAITS[id]?.work?.teamMultiplier>1);return rank(a)-rank(b)||Number(team(b))-Number(team(a))||a.id-b.id;})){
  const c=town(s,a.cityId);if(a.action||a.proposal||pendingDomesticOrder(s,a.officerId)||plannedOfficer(s,a.officerId)||newTurn&&a.lastTurn===turn(s))continue;a.lastTurn=turn(s);a.routineDay=0;
  if(a.automatic&&c.domestic.focus&&manualDirection(s,c.id,a.direction)){a.waiting='手动委任优先';continue;}
  if(besieged(s,c.id)){a.waiting='围城期间暂停';continue;}
  const lead=researchTeamLeader(s,c,a);if(lead){a.waiting=`协助${domesticOfficer(s,lead.officerId).unit.name}研究${lead.proposal?'，待提案获准后共同办理':''}`;continue;}
  if(c.domestic.suspended&&ACTIONS[c.domestic.suspended.key].direction===a.direction){a.action=c.domestic.suspended;const u=domesticOfficer(s,a.officerId).unit,def=ACTIONS[a.action.key];a.action.traitIds=taskTraits(u,def);a.action.chance=actionChance(s,c,u,def,a.action.targetId);if(a.action.incidentId!==null&&!s.campaign.domestic.incidents.events.find(r=>r.id===a.action.incidentId)?.officerIds.includes(a.officerId))a.action.incidentId=null;delete c.domestic.suspended;c.project.actionId=a.action.id;emit(s,a,'resume',`${c.name}${def.name}接续，保留原进度且不重复收费。`);continue;}
  const resourceConflicts=allowProposals&&mayPropose(s,c);
  let options=actionCandidates(s,a,{resourceConflicts});
  let worker=a;
  if(newTurn&&!options.length){
   const replacement=coverVacancy(s,c,a);
   if(replacement){
    worker=replacement;worker.lastTurn=turn(s);
    options=actionCandidates(s,worker,{resourceConflicts});
   }
  }
  if(!options.length&&newTurn&&worker.direction==='talent'){
   worker.inquiryDay=day(s);worker.waiting='本城访贤';continue;
  }
  if(!options.length){worker.waiting=newTurn?'资源、条件不足或暂无值得执行的行动':'暂无无需批准的事务，空闲至下一旬';continue;}
  // Keep a single selection draw per start. Only equal preferences use it.
  const pick=preferredWork(s,c,domesticOfficer(s,worker.officerId).unit,options,domesticRandom(s));
  start(s,worker,c,pick,{allowProposal:allowProposals});
 }
}
function addEffect(c,key,amount,t,extra=0){c.domestic.effects=c.domestic.effects.filter(e=>e.key!==key);c.domestic.effects.push({key,amount,untilTurn:t+2+extra});}
function completionAvailable(s,c,x){
 const def=ACTIONS[x.key],d=s.campaign.domestic;
 if(def.opportunity&&!c.domestic.opportunities.some(e=>e.kind===def.opportunity&&e.expires>=day(s)))return false;
 switch(def.kind){
  case 'build':return c.project?.actionId===x.id&&(c.project.mode==='repair'||canExpandBuilding(s,c,def.value,x.siteId))&&constructionSiteAvailable(s,c,x.siteId);
  case 'repair':return c.project?.actionId===x.id;
  case 'heal':return canProvideTreatment(s,c,x.traitIds);
  case 'prepare':return canPrepareDefense(s,c,def);
  case 'research':return c.domestic.research?.type===x.targetId&&!c.domestic.techs.includes(x.targetId);
    case 'hire':case 'persuade':return talentEligibility(s,x.targetId,c.owner,c.id,def.kind).ok;
  case 'disaffect':return disaffectionAvailable(s,c,x,domesticOfficer(s,s.campaign.domestic.assignments.find(a=>a.action===x)?.officerId)?.unit);
  case 'reassure':return ownTargets(s,c).some(u=>u.id===x.targetId&&(d.loyalty[u.id]??85)<reassuranceCap(s,u.id));
  case 'explore':return unknownTalent(s,c.id,c.owner).length>0;
  case 'rescue':return c.domestic.opportunities.some(e=>e.kind===def.value&&e.expires>=day(s));
  case 'trade':return tradeAccessible(s,c,def);
  default:return true;
 }
}
function planCooperation(s){
 const used=new Set();
 const d=s.campaign.domestic,groups=new Map();
 for(const a of d.assignments){if(besieged(s,a.cityId)||missionOfficer(s,a.officerId)||pendingDomesticOrder(s,a.officerId)||plannedOfficer(s,a.officerId))continue;const key=a.cityId+':'+a.direction;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(a);}
 for(const [key,group]of [...groups].sort(([a],[b])=>a.localeCompare(b))){
  if(d.cooperation[key]?.turn===turn(s))continue;
  const helpers=d.assignments.filter(a=>a.cityId===group[0].cityId&&!missionOfficer(s,a.officerId)&&!pendingDomesticOrder(s,a.officerId)&&!plannedOfficer(s,a.officerId)&&(hasStrategicTrait(domesticOfficer(s,a.officerId)?.unit,'crossCooperate')||group.some(g=>hasStrategicTrait(domesticOfficer(s,g.officerId)?.unit,'crossCooperate'))));
  const all=[...new Set([...group,...helpers])].filter(a=>!used.has(a.officerId));if(all.length<2)continue;
  group.sort((a,b)=>a.officerId.localeCompare(b.officerId));
  const actors=group.filter(a=>!used.has(a.officerId)&&a.action&&(['build','research'].includes(ACTIONS[a.action.key].kind)||a.action.remaining<=1)&&completionAvailable(s,town(s,a.cityId),a.action));
  if(!actors.length)continue;
  // Each eligible ordered pair has the same weight without allocating N² pairs.
  const pairs=actors.flatMap(a=>all.filter(h=>h!==a&&(h.direction===a.direction||hasStrategicTrait(domesticOfficer(s,h.officerId)?.unit,'crossCooperate')||hasStrategicTrait(domesticOfficer(s,a.officerId)?.unit,'crossCooperate'))).map(helper=>({a,helper})));if(!pairs.length)continue;const {a,helper}=pairs[Math.floor(domesticRandom(s)*pairs.length)];used.add(a.officerId);used.add(helper.officerId);
  const profile=cooperationProfile(s,domesticOfficer(s,a.officerId).unit,domesticOfficer(s,helper.officerId).unit,ACTIONS[a.action.key]),def=ACTIONS[a.action.key];
  d.cooperation[key]={turn:turn(s),day:day(s),cityId:a.cityId,direction:a.direction,actionId:a.action.id,actionKey:a.action.key,officerId:a.officerId,helperId:helper.officerId,...profile,success:domesticRandom(s)<profile.chance,mode:def.cooperation,before:0,after:0,actual:0,relationGain:0,applied:false};
 }
}
function cooperationFor(s,a){const r=s.campaign.domestic.cooperation[a.cityId+':'+a.direction];return r?.actionId===a.action.id&&r.day===day(s)&&!r.applied?r:null;}
function settleCooperation(s,a,c,r,before,after,metric,productive=after>before){
 if(!r)return;
 r.applied=true;r.before=before;r.after=after;r.actual=Math.max(0,Math.round((after-before)*10000)/10000);
 const actor=domesticOfficer(s,r.officerId)?.unit,helper=domesticOfficer(s,r.helperId)?.unit;
 if(r.success&&r.actual>0&&productive&&actor&&helper)r.relationGain=growCooperationRelationship(s,actor,helper,turn(s));
 const names=`${actor?.name||OFFICER_BY_ID[r.officerId].name}与${helper?.name||OFFICER_BY_ID[r.helperId].name}`;
 const effect=!r.success?'本次未触发协作':r.actual>0?`${metric}额外提高${integerText(r.actual)}${r.mode==='chance'?'个百分点':''}${!productive?'，本次未增加实际成果':''}`:'本次协作未增加实际成果（行动结果或可用上限限制）';
 emit(s,a,'cooperation',`${c.name}${DIRECTIONS[a.direction]}：${names}协作判定，${effect}${r.relationGain?'，双方关系+'+r.relationGain:''}。`,{...structuredClone(r),productive});
}
const outcome=(roll,chance)=>roll<chance*OUTCOMES.criticalShare?OUTCOMES.criticalFactor:roll<chance?1:roll<Math.min(OUTCOMES.partialCeiling,chance+OUTCOMES.partialChance)?OUTCOMES.partialFactor:0;
export function researchDailyRate(s,c,a,supervision=null){
 const x=a?.action,u=a&&domesticOfficer(s,a.officerId)?.unit,def=ACTIONS[x?.key];if(!u||def?.kind!=='research'||!TECHS[x.targetId]||!completionAvailable(s,c,x))return 0;
 const work=workProfile(x.traitIds,def,x.targetId),factor=workFactor(outcome(x.researchRoll,effectiveDomesticChance(s,a)),work),quantity=x.traitIds.reduce((n,id)=>Math.max(n,WORK_TRAITS[id].quantity||0),0);
 const workshop=productiveBuildingLevel(s,c,'workshop');
 const rate=supervision??(supervisionProfile(s,c,a.officerId,x)?.points||0)/100;
 return (1+rate)*TECHS[x.targetId].requiredProgress/TECHS[x.targetId].days*(.75+domesticAbility(u,def)/200)*(1+workshop*.1)*def.value/100*factor*(1+quantity)*workQuantity(factor,work)/(work.durationFactor??1)*(researchTeamHelper(s,c,a)?work.teamMultiplier||1:1)*incidentModifiers(s,a).progress;
}
function advanceResearch(s,a,c,supervision){
 const x=a.action,r=c.domestic.research;if(r?.type!==x.targetId)return;
 const before=r.progress,coop=cooperationFor(s,a),rate=researchDailyRate(s,c,a,0),work=workProfile(x.traitIds,ACTIONS[x.key],x.targetId);
 const normal=Math.min(TECHS[r.type].requiredProgress-before,rate),extra=1+progressHelp(coop)*(work.cooperationMultiplier||1);
 // Compare equally rounded outcomes. Storage precision is not cooperation.
 const normalProgress=Math.min(TECHS[r.type].requiredProgress,Math.round((before+normal)*10000)/10000);
 const guided=normal*(1+(supervision?.rate||0));
 const assisted=Math.min(TECHS[r.type].requiredProgress,Math.round((before+guided)*10000)/10000);
 r.progress=Math.min(TECHS[r.type].requiredProgress,Math.round((before+guided*extra)*10000)/10000);r.workedDays++;
 recordSupervisedProgress(supervision,normalProgress,assisted);
 if(coop&&!coop.applied)settleCooperation(s,a,c,coop,assisted-before,r.progress-before,'研究进度');
 if(r.progress>before){
  const gain=useWorkOpportunity(s,a,availableOpportunity(s,c,a.officerId,'research'),TECHS[r.type].requiredProgress-r.progress,'research');
  if(gain)r.progress=Math.round((r.progress+gain)*10000)/10000;
 }
 x.researchActual=Math.round((x.researchActual+r.progress-before)*10000)/10000;
 if(r.progress>=TECHS[r.type].requiredProgress)x.remaining=0;
}
function assistedOutcome(roll,baseChance,chance){
 // Keep the share of partial outcomes when cooperation improves the chance.
 if(chance<=baseChance||roll<chance)return outcome(roll,chance);
 return outcome(baseChance+(roll-chance)*(1-baseChance)/(1-chance),baseChance);
}
function complete(s,a,c){
 const x=a.action,def=ACTIONS[x.key],o=domesticOfficer(s,a.officerId),coop=cooperationFor(s,a),valid=!o.unit.mission?.cancelled&&completionAvailable(s,c,x),unsupervised=effectiveDomesticChance(s,a),baseChance=supervisedChance(x,unsupervised),incidentId=incidentFor(s,a)?.id??null,roll=def.kind==='research'?x.researchRoll:def.kind==='repair'?x.repairRoll:domesticRandom(s),baseFactor=valid?outcome(roll,baseChance):0;
 const withHelper=p=>valid&&coop?.success&&coop.mode==='chance'&&p>0?Math.min(OUTCOMES.maxChance,p+coop.chanceGain):p;
 const chance=withHelper(baseChance),rawFactor=valid?assistedOutcome(roll,baseChance,chance):0;
 const factor=valid?Math.max(def.kind==='research'&&c.domestic.research.progress>=TECHS[x.targetId].requiredProgress?1:0,workFactor(rawFactor,workProfile(x.traitIds,def,x.targetId))):0;
 const work=workProfile(x.traitIds,def,x.targetId),baseCapacity=Math.min(MAX_WORK_CAPACITY,(work.capacityMultiplier||1)*(1+farmContribution(x)));
 const productionCapacity=Math.min(MAX_WORK_CAPACITY,baseCapacity*cooperationFactor(coop));
 let coopBefore=0,coopAfter=0,changed=false,extraQuantity=0;
 const supervised=supervisionMode(def,x)==='quantity'?supervisionRate(x):0;
 const traitQuantity=x.traitIds.reduce((n,id)=>Math.max(n,WORK_TRAITS[id].quantity||0),0);
 // Compare supervision at the unassisted limit. Only the final stage can
 // credit headroom from a successful pairing. Never reserve it in advance.
 const boost=(raw,cap=Infinity,round=Math.round,resource=null)=>{raw*=(1+traitQuantity)*workQuantity(factor,work)*incidentModifiers(s,a).quantity;if(def.kind==='grain'&&x.farmDays)raw*=1+farmContribution(x);const limit=(value,capacity=baseCapacity)=>Math.max(0,Math.min(cap,resource?cityWorkRemaining(s,c,resource,capacity):Infinity,round(value)));
  const guided=raw*(1+supervised);
  const before=limit(guided),total=limit(guided*(coop?.success&&coop.mode==='quantity'?1+coop.gain*(work.cooperationMultiplier||1):1),productionCapacity);
  extraQuantity+=before-limit(raw);coopBefore+=before;coopAfter+=total;return total;
 };
 let result=factor>=1?'成功':factor>0?'部分达成':'失败',details='',effectiveTrade=false,actual=0,refund=0,saleGross=0,saleFee=0,reward=null;
 if(!valid){details=['hire','persuade'].includes(def.kind)?completeTalentProject(s,a,c,0).details:'目标或执行条件已失效，没有新增成果';if(def.kind==='research'&&c.domestic.research?.type===x.targetId){actual=x.researchActual;details=`研究目标或机会已失效，本轮停止；累计已完成${progressText(c.domestic.research.progress)}%，保留实际进度与已付费用，下轮接续不重复收费`;}if(def.kind==='recruit'){release(s,c,x);if(x.recruitMode==='replenish')refund=x.cost-x.baseCost;}else if(x.key==='buy')refund=Math.max(0,x.cost-def.cost+300);addCityGold(s,c,refund);}
 else switch(def.kind){
  case 'build':if(factor>=1){const before=cityBaseIncome(s,c),level=localBuildingLevel(c,def.value,x.siteId),mode=c.project.mode,beforeHp=c.project.startedHp;restoreBuilding(c,def.value,x.siteId,1);creditWorkMerit(s,a,c,c.project,buildingDurability(c,def.value,x.siteId).hp-c.project.meritOriginHp);if(mode==='build'){c[def.value]++;if(x.siteId!==c.id)c.domestic.buildingSites[def.value].push(x.siteId);}c.project=null;expandDomesticStaffing(c);const after=cityBaseIncome(s,c);reward={kind:'building',mode,beforeHp,afterHp:buildingDurability(c,def.value,x.siteId).hp,maxHp:buildingDurability(c,def.value,x.siteId).maxHp,buildingKey:def.value,siteId:x.siteId,beforeLevel:level,afterLevel:localBuildingLevel(c,def.value,x.siteId),incomeDelta:Object.fromEntries(['gold','grain','manpower'].map(k=>[k,after[k]-before[k]]))};refund=Math.floor(x.cost*(factor>1?(work.criticalRefund??.15):(work.completionRefund||0)));if(refund)addCityGold(s,c,refund);details=`${buildingSiteName(s,x.siteId)}的${BUILDINGS[def.value].name}${mode==='repair'?'已修复':'已建成'}，${c.name}设施合计${c[def.value]}级，实际花费${x.cost-refund}金${refund?'，节省'+refund+'金':''}`;}
   else {x.remaining=work.setbackDays??Math.ceil(def.days*ECONOMY_RULES.work.constructionSetbackShare);c.project.remaining=x.remaining/10;details=`工程受阻，保留进度，延长${x.remaining}天，不追加费用`; }break;
  case 'cash':{const raw=Math.round(def.value*factor*economicWorkScale(domesticAbility(o.unit,def))*(1+technologyIncomeBonus(c,'gold')));actual=creditCityWork(s,c,'gold',raw>x.cost?boost(raw,Infinity,Math.round,'gold'):raw,productionCapacity);addCityGold(s,c,actual);details=`收入${actual}金，净${actual>=x.cost?'收益':'亏损'}${Math.abs(actual-x.cost)}金`;break;}
  case 'effect':if(factor){const amount=boost(managementPower(o.unit,def)*factor,1,n=>Math.round(n*10000)/10000);addEffect(c,def.value,amount,turn(s),work.duration||0);effectiveTrade=x.key==='merchants'&&amount>0&&hasStrategicTrait(o.unit,'marketNetwork');details=`未来${3+(work.duration||0)}次旬末的${def.value==='gold'?'金':'粮'}产出加成${integerText(amount*100)}%（已覆盖同类加成）`;}else details='未获得额外产出加成';break;
  case 'discount':{
   if(factor){
    addEffect(c,'discount:'+def.value,boost(managementPower(o.unit,def)*factor+(work.discount||0),.5,n=>Math.round(n*10000)/10000),turn(s));
    const saved=c.domestic.effects.find(e=>e.key==='discount:'+def.value);
    details=`${DIRECTIONS[def.value]}建设优惠${integerText(saved.amount*100)}%（与其他优惠合计上限50%），限开工抵扣一次；有效至${campaignDate(s,{day:saved.untilTurn*10})}，逾期失效`;
   }else details='未达成合作';
   break;
  }
  case 'grain':actual=creditCityWork(s,c,'grain',boost(def.value*factor*economicWorkScale(domesticAbility(o.unit,def))*(1+technologyIncomeBonus(c,'grain')),grainCapacity(c)-c.grain,Math.round,'grain'),productionCapacity);c.grain+=actual;details=`额外入仓${actual}粮`;break;
  case 'trade':{
   if(def.value==='sell'){
    actual=factor?Math.max(0,Math.min(x.amount,Math.floor(c.grain-grainReserve(s,c)))):0;
    c.grain-=actual;
    saleGross=saleGold(actual,work,factor,incidentModifiers(s,a).quantity);
    saleFee=Math.min(def.cost,saleGross);
    addCityGold(s,c,saleGross-saleFee);
    details=actual?`售粮${actual}，货款${saleGross}金，扣除手续费${saleFee}金，实收${saleGross-saleFee}金`:'未成交，未收取手续费';
   }else{
    actual=Math.max(0,Math.min(Math.floor(grainCapacity(c)-c.grain),Math.floor(x.amount*Math.min(1,factor*incidentModifiers(s,a).quantity))));
    c.grain+=actual;
    refund=Math.floor((x.cost-def.cost+300)*(1-actual/1200));
    addCityGold(s,c,refund);
    details=`购入${actual}粮，退还未成交货款${refund}金`;
   }
   break;
  }
  case 'rescue':{const events=c.domestic.opportunities.filter(e=>rescueCovers(o.unit,def,e)&&e.expires>=day(s));if(events.length&&factor){const effects=[];for(const e of events){const before=Math.floor(e.amount*(1-(e.saved||0)));changed||=Math.min(1,factor)>(e.saved||0);e.saved=Math.max(e.saved||0,Math.min(1,factor));const after=Math.floor(e.amount*(1-e.saved));effects.push(`${e.kind==='mold'?'仓储霉变':'灾情'}预计损失上限${before}→${after}粮`);}details=effects.join('；')+'；结束时按实际库存结算';}else details='未挽回额外损失';break;}
  case 'research':actual=x.researchActual;if(c.domestic.research?.type===x.targetId&&c.domestic.research.progress>=TECHS[x.targetId].requiredProgress){c.domestic.techs.push(x.targetId);expandDomesticStaffing(c);completeTechnologyBuilding(c,x.targetId,s);c.domestic.research=null;changed=true;reward={kind:'technology',technologyId:x.targetId};details=`掌握${TECHS[x.targetId].name}：${TECHS[x.targetId].description}${technologyUseText(x.targetId)}`.replace(/。$/,'');}else details=`${actual>0?'本轮研制有所进展，增加'+integerText(actual):'本轮研制未成，未有进展'}，已完成${progressText(c.domestic.research.progress)}%，下轮接续不重复收费`;break;
    case 'recruit':{
   if(x.recruitMode==='reserve'){
    actual=creditCityWork(s,c,'manpower',boost(def.reserveValue*reserveWorkScale(domesticAbility(o.unit,def))*factor*(1+technologyIncomeBonus(c,'manpower')),ECONOMY_RULES.capacity.manpowerMax-c.manpower,Math.floor,'manpower'),productionCapacity);
    c.manpower+=actual;details=`征集${actual}名预备兵；编制与整补另付金并消耗兵源`;break;
   }
   const units=stats(s,c).units,allocate=armyReinforcementSlots(localArmies(s,c)),recipients=[];
   let capacity=0;
   for(const r of x.recipients){
    const u=units.find(u=>u.id===r.id);if(!u||u.type!==r.type||!canRefill(c,u))continue;
    const amount=allocate(u,Math.min(r.amount,Math.max(0,troopCapacity(u)-u.troops-u.wounded)));
    if(amount>0){recipients.push({u,amount});capacity+=amount;}
   }
   const replenished=[];let equipmentSpent=0;let remaining=boost(x.amount*Math.min(1,factor),Math.min(x.amount,capacity,c.manpower,recruitGrainBudget(s,c)),Math.floor);
   for(const {u,amount} of recipients){const n=Math.min(remaining,amount);u.troops+=n;actual+=n;remaining-=n;if(n>0)replenished.push(`${u.name}部队+${n}人`);equipmentSpent+=n*trainingRate(u)*x.unitCost/.25*x.militaryMultiplier;}
   c.manpower-=actual;c.drafted+=actual;refreshTalentDemand(s,true);release(s,c,x);refund=Math.max(0,x.cost-x.baseCost-Math.ceil(equipmentSpent));addCityGold(s,c,refund);details=actual?`补入${actual}人（${replenished.join('、')}），消耗${actual}名预备兵；退回未使用费用${refund}金`:`未补入兵员，预备兵未消耗；退回未使用费用${refund}金`;break;}
  case 'heal':{
   receiveResidentWounded(s);
   const cap=Math.min(c.wounded,hasStrategicTrait(o.unit,'healRemainder')?c.wounded:x.poolWounded,Math.max(0,ECONOMY_RULES.capacity.manpowerMax-c.manpower));
   if(c.grain>=200&&cap>0){c.grain-=200;actual=recoverCityWounded(c,boost(def.value*factor*economicWorkScale(domesticAbility(o.unit,def)),cap,Math.floor));}
   details=`实际恢复${actual}名伤兵，转入本城预备兵`;break;}
  case 'repair':actual=x.repairActual;c.project=null;details=`恢复建筑耐久${actual}，当前${buildingDurability(c,x.buildingKey).hp}/${buildingDurability(c,x.buildingKey).maxHp}`;break;
  case 'prepare':if(factor){const old=c.domestic.preparation[def.value],previous=old?.until>=day(s)?old.amount:0,raw=def.power*Math.min(1,factor),cap=Math.max(0,(def.value==='intent'?(work.effect?ECONOMY_RULES.work.preparationIntentMax:30)-drillOpeningIntent(c,s):(work.effect?ECONOMY_RULES.work.preparationShieldMax:.35)-.13-c.walls*.02));const amount=boost(raw,cap,n=>Math.round(n*10000)/10000);extraQuantity=Math.max(0,coopBefore-Math.max(previous,coopBefore-extraQuantity));coopBefore=Math.max(previous,coopBefore);coopAfter=Math.max(previous,coopAfter);c.domestic.preparation[def.value]={amount:Math.max(previous,amount),until:day(s)+(work.durationDays||30),actionId:x.id};}details=factor?`取得${work.durationDays||30}天内下一场本城守城战的一次准备加成`:'准备未奏效';break;
  case 'explore':{const pool=unknownTalent(s,c.id,c.owner);if(factor&&pool.length){const found=seekIntroductions(s,pool,o.unit,c.owner,domesticRandom(s),factor>=1);changed=!!found.length;details=`发现${found.map(p=>OFFICER_BY_ID[p.id].name).join('、')}，可查看求仕态度`;}else details='未发现新人';break;}
  case 'hire':case 'persuade':{const result=completeTalentProject(s,a,c,factor);actual=result.actual;changed=actual>0;details=result.details;break;}
  case 'disaffect':{const before=s.campaign.domestic.loyalty[x.targetId]??85;actual=Math.min(before,Math.max(0,Math.floor(def.value*factor*workQuantity(factor,work)*incidentModifiers(s,a).quantity)));s.campaign.domestic.loyalty[x.targetId]=before-actual;details=`${OFFICER_BY_ID[x.targetId].name}忠诚降低${actual}，未改变所属势力`;break;}
  case 'reassure':{const d=s.campaign.domestic,u=ownTargets(s,c).find(u=>u.id===x.targetId);if(u){const d=s.campaign.domestic,g=residentOfficer(s,c.governor),bonus=Math.max(domesticEffects(g?.location===c.id&&g?.faction===c.owner?g.unit:null).relief||0,domesticEffects(o.unit).relief||0);actual=Math.max(0,Math.min(reassuranceCap(s,u.id)-(d.loyalty[u.id]??85),Math.floor((def.value+bonus)*factor*workQuantity(factor,work)*incidentModifiers(s,a).quantity)));d.loyalty[u.id]=(d.loyalty[u.id]??85)+actual;}const primary=actual;let others=0;if(primary>0&&factor>=1&&work.secondaryTargets){const targets=ownTargets(s,c).filter(v=>v.id!==x.targetId&&!targetBusy(s,v.id,c.owner)&&(d.loyalty[v.id]??85)<85&&reassuranceCap(s,v.id)>(d.loyalty[v.id]??85)).sort((a,b)=>(d.loyalty[a.id]??85)-(d.loyalty[b.id]??85)||a.id.localeCompare(b.id)).slice(0,work.secondaryTargets);for(const v of targets){const n=Math.max(0,Math.min(reassuranceCap(s,v.id)-(d.loyalty[v.id]??85),Math.floor(primary*work.secondaryFraction)));d.loyalty[v.id]=(d.loyalty[v.id]??85)+n;others+=n;}}actual+=others;details=`原目标忠诚提高${primary}${others?'；其他本城目标合计提高'+others:''}`;break;}
 }
 if(coop&&!['research','repair'].includes(def.kind)){
  const metric=({cash:'金收入',grain:'入仓粮食',research:'研究进度',recruit:'征募人数',heal:'恢复人数',repair:'城防耐久',effect:'临时产出倍率',discount:'建设折扣',prepare:'守城准备'})[def.kind]||'成功把握';
  if(coop.mode==='chance'){changed||=actual>0||valid&&factor>=1&&['hire','persuade'].includes(def.kind);settleCooperation(s,a,c,coop,baseChance*100,chance*100,metric,changed&&factor>baseFactor);}
  else settleCooperation(s,a,c,coop,coopBefore,coopAfter,metric);
 }
 if(def.opportunity&&def.kind!=='build'){const i=c.domestic.opportunities.findIndex(e=>e.kind===def.opportunity);if(i>=0)c.domestic.opportunities.splice(i,1);}
 const productive=valid&&(actual>0||changed||coopAfter>0||def.kind==='build'&&factor>=1);
 const progressWork=['build','repair','research'].includes(def.kind),earned=progressWork?0:ordinaryWorkMerit(def,x,{actual,factor,productive,netCost:x.cost-refund+saleFee,scale:def.kind==='recruit'&&x.recruitMode==='reserve'?reserveWorkScale(domesticAbility(o.unit,def)):economicWorkScale(domesticAbility(o.unit,def))});
 let penalty=0;
 if(valid&&def.kind==='build'&&factor<1){const m=c.project.merit;penalty=Math.min(PROGRESSION.failures.construction,PROGRESSION.failures.constructionMaximum-m.penalty);m.penalty+=penalty;}
 else if(valid&&(!productive&&factor===0||def.kind==='cash'&&actual<x.cost-refund))penalty=['hire','persuade'].includes(def.kind)?PROGRESSION.failures.talent:PROGRESSION.failures.domestic;
 // Co-operative extra output shares this reward; it is not another full reward.
 const helper=coop?.success&&coop.actual>0?domesticOfficer(s,coop.helperId):null,share=earned&&helper?.faction===c.owner?Math.floor(earned*Math.min(.25,coop.actual/Math.max(coop.after,coop.actual))):0;
 const growth=earned||penalty?settleOfficerMerit(s,o.unit,{sourceId:`domestic:${x.id}:${day(s)}`,amount:earned-share-penalty,faction:c.owner,cityId:c.id,category:'domestic',reason:def.name+'结算'}):null;
 if(penalty&&['hire','persuade'].includes(def.kind)){const p=s.campaign.talent.projects[talentKey(x.targetId,c.owner)];if(p)p.meritPenalty+=penalty;}
 if(share)settleOfficerMerit(s,helper.unit,{sourceId:`domestic-cooperation:${x.id}:${day(s)}`,amount:share,faction:c.owner,cityId:c.id,category:'domestic',reason:'协作增益'});
 if(growth)details+='；'+(earned-share&&penalty?`奖励${earned-share}，扣罚${penalty}；`:'')+meritChangeText(growth)+(growth.unlocked.length?'，习得'+growth.unlocked.join('、'):'');
 if(valid&&factor>=1)referralAfterWork(s,c,o.unit,x);
 a.lastKey=x.key;a.failures=factor>=1?0:a.failures+1;
 const creditKey=valid?(def.kind==='cash'?'gold':def.kind==='grain'?'grain':def.kind==='recruit'&&x.recruitMode==='reserve'?'manpower':null):null;
 const trade=x.key==='buy'?purchaseReceipt(actual,x.cost,refund):x.key==='sell'?saleReceipt(actual,saleGross,saleFee):{};
 const reportSite=['hire','persuade','disaffect'].includes(def.kind)&&o.unit.mission?o.unit.mission.location:x.siteId;
 const reportTask=['hire','persuade'].includes(def.kind)?`与${OFFICER_BY_ID[x.targetId].name}的接洽${actual>0?'取得进展':'未推进'}`:`${def.name}${result}`;
 const supplied=x.key==='buy'&&actual===1200&&hasStrategicTrait(o.unit,'provision');
 const opportunityKind=supplied||def.kind==='grain'&&actual>0?'grain':effectiveTrade||def.kind==='cash'&&actual>x.cost?'merchant':null;
 const earnedLead=valid&&factor>=1&&opportunityKind?createOpportunity(s,c,opportunityKind,a.officerId,{source:x.assistance}):null;
 if(x.assistance)details+='。'+opportunityReceipt(x.assistance);
 if(x.assistance?.kind==='market'&&!earnedLead&&factor<1)details+='。'+(factor?'集市只办成一部分':'集市未能办成')+'，未获商人引荐';
 if(earnedLead)details+='。'+(effectiveTrade?'通商促成':supplied?'筹粮促成':'')+opportunityName(earnedLead)+'，下旬起可用';
 const supervision=valid?supervisionReceipt(x,extraQuantity,withHelper(unsupervised),chance):null;
 if(supervision?.points){
  // Replay no actions. Compare only this same roll, with the same helper and
  // trait floors. A change in grade does not promise space for more goods.
  const prior=workFactor(assistedOutcome(roll,unsupervised,withHelper(unsupervised)),work);
  const grade=f=>f>1?'出色':f>=1?'成功':f>0?'部分达成':'失败';
  if(factor>prior&&grade(factor)!==grade(prior))supervision.grade={before:grade(prior),after:grade(factor)};
 }
 emit(s,a,factor>=1?'complete':'failure',`${o.unit.name}在${buildingSiteName(s,reportSite)}${reportTask}：${details}。`,{result,incidentId,...(x.assistance?{assistance:x.assistance}:{}),...(earnedLead?{opportunity:earnedLead.kind}:{}),...(supervision?{supervision}:{}),spent:x.cost-refund+saleFee,actual,factor,traits:x.traitIds,...(x.meritDays<def.days&&def.kind==='trade'?{workDays:x.meritDays}:{}),changed,leveled:!!growth&&growth.after!==growth.before,growth,...(growth?{meritSourceId:`merit:domestic:${x.id}:${day(s)}:${a.officerId}`} : {}),earned:earned-share,penalty,siteId:x.siteId,...(reward?{reward}:{}),...(creditKey?{resourceCredit:{gold:0,grain:0,manpower:0,[creditKey]:actual}}:{}),...trade});
 recordTreasureWork(s,{id:'work:'+x.id,key:x.key,officerId:a.officerId,faction:c.owner,cityId:c.id,siteId:x.siteId,factor,productive,finished:!(def.kind==='build'&&factor<1)});
 if(def.kind==='build'&&factor<1){delete x.supervision;delete x.assistance;return;}
 c.domestic.cooldowns[x.key]=day(s)+(def.kind==='disaffect'?30:def.kind==='prepare'?10:1);a.action=null;a.routineDay=day(s)+1;a.waiting='本次行动结束，待接续无需批准的事务';
 if(valid&&!o.unit.mission&&!pendingDomesticOrder(s,a.officerId)&&!plannedOfficer(s,a.officerId)&&strategicTraits(o.unit,'chain').some(t=>t.kinds.includes(def.kind))){if(factor>=1)c.domestic.cooldowns[x.key]=day(s);const follow=actionCandidates(s,a).find(p=>def.kind==='reassure'?ACTIONS[p.key].kind==='reassure'&&p.targetId!==x.targetId:ACTIONS[p.key].kind==='research');if(follow&&factor>=1)start(s,a,c,follow);}
}
export function completeBattleBuildingWork(s,cityIds){
 for(const c of s.cities.filter(c=>cityIds.includes(c.id))){
  const p=c.project;if(!p||p.mode!=='build')continue;
  const durability=buildingDurability(c,p.key,p.siteId);if(durability.hp!==durability.maxHp)continue;
  const before=cityBaseIncome(s,c),level=localBuildingLevel(c,p.key,p.siteId),a=s.campaign.domestic.assignments.find(a=>a.action?.id===p.actionId);
  c[p.key]++;if(p.siteId!==c.id)c.domestic.buildingSites[p.key].push(p.siteId);expandDomesticStaffing(c);
  const after=cityBaseIncome(s,c),reward={kind:'building',mode:'build',buildingKey:p.key,siteId:p.siteId,beforeLevel:level,afterLevel:localBuildingLevel(c,p.key,p.siteId),beforeHp:p.startedHp,afterHp:durability.hp,maxHp:durability.maxHp,incomeDelta:Object.fromEntries(['gold','grain','manpower'].map(k=>[k,after[k]-before[k]]))};
  emit(s,a||{cityId:c.id},'complete',`${buildingSiteName(s,p.siteId)}的${BUILDINGS[p.key].name}在战场修缮后达到完整耐久，工程完成。`,{siteId:p.siteId,reward});
  if(a){a.lastKey=a.action.key;a.action=null;a.routineDay=day(s)+1;a.waiting='工程已完成，待接续无需批准的事务';}
  delete c.domestic.suspended;c.project=null;
 }
}
export function reconcileDomestic(s){
 clearLostOpportunities(s);
 for(const c of s.cities)expandDomesticStaffing(c);
 // Completed facilities in a captured small city remain there and change administrator.
 for(const c of s.cities)for(const [key,sites] of Object.entries(c.domestic.buildingSites)){
  c.domestic.buildingSites[key]=sites.filter(id=>{const host=s.cities.find(n=>n.id===id);if(!host||host.owner===c.owner)return true;
   transferBuildingDurability(c,host,key,id);c[key]=Math.max(0,c[key]-1);host[key]++;expandDomesticStaffing(host);
   const lostGrain=Math.max(0,c.grain-grainCapacity(c));c.grain=Math.min(c.grain,grainCapacity(c));
   emit(s,{cityId:c.id},'event',`${host.name}的${BUILDINGS[key].name}随城池失守移交当地，${c.name}设施总等级减少1${lostGrain?'，仓储容量减少，损失'+lostGrain+'粮':''}。`,{siteId:id,building:key,lostGrain});return false;
  });
 }
 for(const c of s.cities)if(c.governor){const o=domesticOfficer(s,c.governor);if(!o||o.location!==c.id||o.faction!==c.owner)c.governor=null;}
 for(const c of s.cities)if(c.domestic.approvalGovernor&&!governorApprover(s,c))c.domestic.approvalGovernor=null;
 for(const c of s.cities)if(c.domestic.owner!==c.owner){
  for(const a of [...s.campaign.domestic.assignments].filter(a=>a.cityId===c.id))cancelDomestic(s,a.officerId,'因城池失守结束委任');
  if(c.domestic.suspended)delete c.domestic.suspended.assistance;
  delete c.domestic.focus;c.domestic.owner=c.owner;c.domestic.approvalGovernor=null;c.domestic.preparation={intent:null,shield:null};c.domestic.reserved=0;c.domestic.effects=[];
 }
 for(const a of [...s.campaign.domestic.assignments]){const o=domesticOfficer(s,a.officerId),c=town(s,a.cityId);if(!o||o.location!==c.id||o.faction!==c.owner)cancelDomestic(s,a.officerId,'离开岗位');}
}
// A full idle talent appointment can ask around the city. It never
// displaces a paid engagement, and a preview never samples hidden people.
function finishLocalInquiries(s){
 const visited=new Set();
 for(const a of s.campaign.domestic.assignments){
  if(!a.inquiryDay)continue;
  const c=town(s,a.cityId),u=domesticOfficer(s,a.officerId)?.unit;
  if(a.action||a.proposal||a.direction!=='talent'||!u||u.mission||u.scouting||pendingDomesticOrder(s,a.officerId)||plannedOfficer(s,a.officerId)||besieged(s,c.id)){
   delete a.inquiryDay;continue;
  }
  if(day(s)%10)continue;
  const full=day(s)-a.inquiryDay===9;
  delete a.inquiryDay;
  if(!full||visited.has(c.id))continue;
  visited.add(c.id);
  const found=seekIntroductions(s,s.campaign.domestic.people.filter(p=>p.cityId===c.id),u,c.owner);
  if(found.length)emit(s,a,'inquiry',`${u.name}走访${c.name}，${hasStrategicTrait(u,'seekPeers')?'识才':''}举荐${found.map(p=>OFFICER_BY_ID[p.id].name).join('、')}。`,{personId:found[0].id,personIds:found.map(p=>p.id)});
 }
}
export function finishDomesticDay(s){
 if(s.campaign.domestic.lastFinishedDay===day(s))return;
 closeDomesticApproval(s);
 advanceOfficerMissions(s);reconcileDomestic(s);
 finishTalentDay(s,cancelDomestic,{deferResignations:true});
 planDomesticIncidents(s,{available:completionAvailable,emit});planCooperation(s);
 for(const a of [...s.campaign.domestic.assignments]){if(!s.campaign.domestic.assignments.includes(a)||!a.action)continue;const c=town(s,a.cityId),x=a.action,u=domesticOfficer(s,a.officerId)?.unit,m=u?.mission;
  if(m){
   if(m.phase==='return'){if(m.route.length||m.location!==m.homeCity)continue;if(!m.workDone)complete(s,a,c);a.action=null;a.routineDay=day(s)+1;a.waiting='已返城，待接续无需批准的事务';delete u.mission;continue;}
   if(m.phase==='outbound'||m.phase==='work'&&s.campaign.day<m.workStartDay)continue;
  }
  const kind=ACTIONS[x.key].kind,siteBlocked=['build','repair'].includes(kind)&&!constructionSiteAvailable(s,c,x.siteId)||kind==='research'&&x.targetId==='watchtower'&&c.domestic.watchtowerPosition&&!constructionSiteAvailable(s,c,c.domestic.watchtowerPosition.siteId);
  if(kind==='build'){
   const record=buildingDurability(c,ACTIONS[x.key].value,x.siteId),missing=Math.max(0,record.maxHp-record.hp-1);
   // Preserve fractional work already completed. Only fresh damage can
   // require more days than the remaining planned work covers.
   if(missing>Math.round(x.remaining*c.project.hpPerDay))x.remaining=Math.ceil(missing/c.project.hpPerDay);
  }
  if(besieged(s,c.id)||siteBlocked){if(!x.paused){x.paused=true;emit(s,a,'pause',`${buildingSiteName(s,x.siteId)}工地或道路受阻，${ACTIONS[x.key].name}暂停。`,{siteId:x.siteId});}continue;}
  if(x.paused){x.paused=false;emit(s,a,'resume',`${buildingSiteName(s,x.siteId)}恢复通行，继续${ACTIONS[x.key].name}。`,{siteId:x.siteId});}
  // Expired research sources cannot produce progress or merit. Settle before
  // advancing so a failed opportunity never leaves a complete, locked project.
  if(kind==='research'&&!completionAvailable(s,c,x)){complete(s,a,c);continue;}
  if(ACTIONS[x.key].kind==='grain'&&hasStrategicTrait(u,'farmTroops')){const troopUnits=farmTroops(s,c,u),rule=strategicTraits(u,'farmTroops')[0].strategic;x.farmSource=u.id;x.farmRate=rule.bonus;x.farmDays++;x.farmContribution+=Math.min(1,troopUnits.reduce((n,v)=>n+v.troops,0)/rule.requiredTroops);}
  const lead=!x.assistance&&availableOpportunity(s,c,a.officerId,kind);
  if(lead&&!['research','build','repair'].includes(kind)&&x.remaining>1&&completionAvailable(s,c,x)&&
     (kind!=='heal'||c.wounded>0&&c.manpower<ECONOMY_RULES.capacity.manpowerMax)){
   // Keep at least one real working day and the original settlement roll.
   const saved=useWorkOpportunity(s,a,lead,x.remaining-1,'days');
   x.remaining-=saved;x.meritDays-=saved;
  }
  const supervision=superviseDay(s,c,a);
  const coop=cooperationFor(s,a),beforeRemaining=x.remaining,modifier=incidentModifiers(s,a),beforeHp=['build','repair'].includes(kind)?buildingDurability(c,c.project.key,c.project.siteId).hp:0,beforeResearch=c.domestic.research?.progress||0;
  if(kind==='build'){
   const normal=Math.min(x.remaining,modifier.progress),guided=Math.min(x.remaining,normal*(1+(supervision?.rate||0)));
   const progress=Math.min(x.remaining,guided+constructionHelp(coop,x.remaining));
   recordSupervisedProgress(supervision,normal,guided);
   if(coop)settleCooperation(s,a,c,coop,guided,progress,'施工进度（天）');
   const additional=progress>0?useWorkOpportunity(s,a,lead,x.remaining-progress,'work'):0;
   x.remaining=Math.max(0,Math.round((x.remaining-progress-additional)*10000)/10000);
  }else x.remaining=Math.max(0,x.remaining-1);
  if(kind==='build')restoreBuilding(c,ACTIONS[x.key].value,x.siteId,Math.round(c.project.hpPerDay*beforeRemaining)-Math.round(c.project.hpPerDay*x.remaining),{finish:false});
  if(kind==='repair'){const def=ACTIONS[x.key],work=workProfile(x.traitIds,def,x.targetId),factor=workFactor(outcome(x.repairRoll,effectiveDomesticChance(s,a)),work),quantity=x.traitIds.reduce((n,id)=>Math.max(n,WORK_TRAITS[id].quantity||0),0),record=buildingDurability(c,x.buildingKey),normal=Math.min(record.maxHp-record.hp,c.project.hpPerDay*factor*(1+quantity)*workQuantity(factor,work)*modifier.progress),extra=1+progressHelp(coop)*(work.cooperationMultiplier||1),baseline=Math.min(record.maxHp-record.hp,Math.max(0,Math.round(normal+x.repairCarry))),guided=normal*(1+(supervision?.rate||0)),assisted=Math.max(0,Math.min(record.maxHp-record.hp,Math.round(guided+x.repairCarry))),raw=guided*extra+x.repairCarry,rounded=Math.round(raw),actual=restoreBuilding(c,x.buildingKey,c.id,rounded);recordSupervisedProgress(supervision,baseline,assisted);x.repairCarry=actual<rounded?0:Math.round((raw-rounded)*10000)/10000;x.repairActual+=actual;if(coop&&!coop.applied)settleCooperation(s,a,c,coop,assisted,actual,'建筑耐久');
   if(actual>0&&lead){
    const gain=useWorkOpportunity(s,a,lead,record.maxHp-record.hp,'durability');
    if(gain)x.repairActual+=restoreBuilding(c,x.buildingKey,c.id,gain);
   }
   if(record.hp===record.maxHp)x.remaining=0;
  }
  if(kind==='research')advanceResearch(s,a,c,supervision);
  if(['build','repair'].includes(kind)){const hp=buildingDurability(c,c.project.key,c.project.siteId).hp;creditWorkMerit(s,a,c,c.project,hp-c.project.meritOriginHp,coop?.success&&coop.actual>0?coop:incidentSupport(s,a,(hp-beforeHp)/modifier.progress,hp-beforeHp));}
  if(kind==='research'){const progress=c.domestic.research.progress-beforeResearch;creditWorkMerit(s,a,c,c.domestic.research,c.domestic.research.progress,coop?.success&&coop.actual>0?coop:incidentSupport(s,a,progress/modifier.progress,progress));}
  if(ACTIONS[x.key].kind==='build'&&c.project)c.project.remaining=Math.max(.01,x.remaining/10);
  if(x.remaining<=0){complete(s,a,c);if(m){returnOfficerMission(s,u);a.action=x;a.routineDay=0;x.remaining=1;}}
 }
 for(const c of s.cities){
  for(const e of c.domestic.opportunities.filter(e=>e.expires===day(s))){if(['disaster','mold'].includes(e.kind)){const loss=Math.min(c.grain,Math.floor(e.amount*(1-(e.saved||0))));c.grain-=loss;emit(s,{cityId:c.id},'event',`${c.name}${e.kind==='mold'?'仓储霉变':'灾情'}结束，${loss?'损失'+loss+'粮':'未造成粮食损失'}。`,{loss});}}
  c.domestic.opportunities=c.domestic.opportunities.filter(e=>e.expires>day(s));
 }
 for(const r of Object.values(s.campaign.domestic.cooperation))if(r.day===day(s)&&!r.applied)settleCooperation(s,{cityId:r.cityId,direction:r.direction,officerId:r.officerId,action:{id:r.actionId}},town(s,r.cityId),r,0,0,'行动成果');
 // Use today's actual loyalty after completed reassurance when checking
 // spontaneous resignation risk. There is no scheduled departure date.
 resolveTalentResignations(s,cancelDomestic);
 if(day(s)%10===0)resolveTalentOffers(s,cancelDomestic);
 finishLocalInquiries(s);
 clearLostOpportunities(s,true);
 s.campaign.domestic.lastFinishedDay=day(s);
}
export function generateDomesticOpportunities(s){
 const d=s.campaign.domestic;if(d.lastOpportunityTurn===turn(s))return;d.lastOpportunityTurn=turn(s);
 for(const c of s.cities){c.domestic.effects=c.domestic.effects.filter(e=>e.untilTurn>=turn(s));if(besieged(s,c.id)||c.domestic.opportunities.length>=3)continue;
  const r=domesticRandom(s);if(r>.28)continue;const kind=r<.1?'master':r<.18?'disaster':'mold';if(c.domestic.opportunities.some(e=>e.kind===kind))continue;
  c.domestic.opportunities.push({kind,expires:day(s)+19,amount:kind==='master'?0:Math.min(600,Math.floor(c.grain*.08)),saved:0});
  emit(s,{cityId:c.id},'event',`${c.name}${kind==='master'?'有名匠来访，可考虑聘请':kind==='disaster'?'出现田间灾情，可抢收保粮':'出现仓储霉变隐患，可整理仓储'}。`,{opportunity:kind});
 }
}
const drillOpeningIntent=(c,s,access)=>Math.min(15,productiveBuildingLevel(s,c,'drill',access)*3);
function canPrepareDefense(s,c,def){return c.walls>0&&(def.value!=='intent'||drillOpeningIntent(c,s)>0);}
// The besieging army has reached the gate. Other occupied sites and roads still interrupt the drills.
export function siegeOpening(c,currentDay,s){return {intent:Math.min(ECONOMY_RULES.work.preparationIntentMax,drillOpeningIntent(c,s,{allowOccupiedOrigin:true})+(c.domestic.preparation.intent?.until>=currentDay?c.domestic.preparation.intent.amount:0)),shield:Math.min(ECONOMY_RULES.work.preparationShieldMax,.13+c.walls*.02+(c.domestic.preparation.shield?.until>=currentDay?c.domestic.preparation.shield.amount:0)),intentId:c.domestic.preparation.intent?.until>=currentDay?c.domestic.preparation.intent.actionId:null,shieldId:c.domestic.preparation.shield?.until>=currentDay?c.domestic.preparation.shield.actionId:null};}

export function validateDomestic(s){
 const fail=(ok,msg='内政存档无效')=>{if(!ok)throw new Error(msg);},int=(v,max=1e9)=>Number.isSafeInteger(v)&&v>=0&&v<=max,num=(v,max=1e9)=>Number.isFinite(v)&&v>=0&&v<=max;
 validateTalent(s);
 validateBuildingDurability(s,fail);validateDomesticIncidents(s,fail);
 fail(validOpportunities(s),'城中机会无效');
 const d=s.campaign.domestic;fail(d?.version===28&&int(d.approvalClosedTurn,turn(s))&&typeof d.autoApprove==='boolean','内政存档版本不兼容，请重新开始');fail(d.priorities&&typeof d.priorities==='object'&&!Array.isArray(d.priorities)&&Object.keys(d.priorities).every(f=>FACTIONS[f])&&s.cities.filter(c=>c.owner!=='neutral').every(c=>Array.isArray(d.priorities[c.owner])),'内政势力优先级无效');for(const priority of Object.values(d.priorities))fail(Array.isArray(priority)&&priority.length===Object.keys(DIRECTIONS).length&&new Set(priority).size===priority.length&&priority.every(x=>DIRECTIONS[x]),'内政优先级无效');fail(int(d.seed,0xffffffff)&&int(d.nextId)&&int(d.lastOpportunityTurn,turn(s))&&d.lastFinishedDay===day(s)-1,'内政日期或随机状态无效');
 const map=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const occupiedSites=new Set();
 for(const c of s.cities){
  fail(validDomesticStaffingExpansion(c),'内政扩容记录无效');
  for(const direction of Object.keys(DIRECTIONS))fail(d.assignments.filter(a=>a.cityId===c.id&&a.direction===direction).length<=domesticStaffingLimit(c),'内政委任超过人数上限');
  if(c.domestic.research)fail(validWorkMerit(c.domestic.research),'研究功绩记录无效');
  const sites=constructionSites(s,c),validSite=id=>typeof id==='string'&&sites.some(n=>n.id===id);
  fail(c.domestic.watchtowerPosition===null||s.campaign.scenarioId&&watchtowerPositionValid(s,c,c.domestic.watchtowerPosition),'区域瞭望塔位置无效');
  if(s.campaign.scenarioId&&(c.domestic.techs.includes('watchtower')||c.domestic.research?.type==='watchtower'))fail(c.domestic.watchtowerPosition!==null,'区域瞭望塔缺少实际位置');
  fail(map(c.domestic?.buildingSites)&&Object.keys(c.domestic.buildingSites).length===Object.keys(BUILDINGS).length,'都市圈设施地点无效');
  for(const key of Object.keys(BUILDINGS)){const records=c.domestic.buildingSites[key];fail(Array.isArray(records)&&records.length<=c[key]&&records.every(id=>id!==c.id&&validSite(id))&&(key!=='walls'||records.length===0),'都市圈设施记录无效');
   for(const site of constructionSites(s,c)){
    const own=site.id===c.id?c[key]-records.length:records.filter(id=>id===site.id).length;
    fail(own<=localBuildingLimit(s,c,key,site.id),'所属设施超过地点上限');
    const local=s.cities.find(t=>t.id===site.id),limit=localBuildingLimit(s,local||c,key,site.id);
    fail(s.cities.reduce((n,source)=>n+(source.id===site.id?Math.max(0,source[key]-source.domestic.buildingSites[key].length):source.domestic.buildingSites[key].filter(id=>id===site.id).length),0)<=limit,'建设地点设施超过上限');}}
  if(c.project?.domestic){fail(validWorkMerit(c.project),'工程功绩记录无效');fail(validSite(c.project.siteId)&&!occupiedSites.has(c.project.siteId),'都市圈工地无效或重复');occupiedSites.add(c.project.siteId);}
  for(const x of [...d.assignments.filter(a=>a.cityId===c.id&&a.action).map(a=>a.action),...(c.domestic.suspended?[c.domestic.suspended]:[])]){
   fail(['build','repair'].includes(ACTIONS[x.key]?.kind)?validSite(x.siteId)&&x.siteId===c.project?.siteId:x.siteId===c.id,'事务地点与工地不符');
   if(ACTIONS[x.key]?.kind==='build'&&ACTIONS[x.key].value==='walls')fail(x.siteId===c.id,'城墙须建设在主城');
  }
 }
 fail(Array.isArray(d.assignments)&&d.assignments.length<=Object.keys(OFFICER_BY_ID).length&&Array.isArray(d.events)&&d.events.length<=240&&Array.isArray(d.people)&&d.people.length<=Object.keys(OFFICER_BY_ID).length&&map(d.loyalty)&&map(d.cooperation)&&map(d.cooperationGrowth)&&Array.isArray(d.orders)&&d.orders.length<=Object.keys(OFFICER_BY_ID).length&&map(d.workHistory));
 for(const [id,history]of Object.entries(d.workHistory)){fail(OFFICER_BY_ID[id]&&Array.isArray(history)&&history.length<=12);for(const x of history)fail(int(x.actionId)&&x.actionId<d.nextId&&town(s,x.cityId)&&ACTIONS[x.key]&&int(x.startedDay,day(s))&&int(x.endedDay,day(s))&&x.endedDay>=x.startedDay&&int(x.cost)&&['interrupted','completed','failed'].includes(x.status)&&typeof x.text==='string'&&x.text.length<1000&&(x.targetId===null||typeof x.targetId==='string'));}
 const people=new Set([...preparedUnits(s).map(u=>u.id),...s.armies.flatMap(a=>a.units.map(u=>u.id)),...s.campaign.idle.map(o=>o.unit.id)]),actors=new Set(),ids=new Set(),constructionSlots=new Set(),researchSlots=new Set(),targetSlots=new Set(),effectSlots=new Set(),opportunitySlots=new Set();
 for(const [id,v]of Object.entries(d.loyalty))fail(Object.hasOwn(OFFICER_BY_ID,id)&&int(v,100),'武将忠诚无效');
 for(const p of d.people){fail(OFFICER_BY_ID[p.id]&&!people.has(p.id)&&town(s,p.cityId),'候选人物重复或无效');people.add(p.id);}
 function checkAction(x){const def=ACTIONS[x?.key];fail(x&&validSupervision(x,OFFICER_BY_ID,day(s)),'内政督办记录无效');if(def?.kind==='heal')fail(int(x.poolWounded)&&x.recipients?.length===0,'城市救治人数无效');fail(Number.isFinite(x.meritDays)&&x.meritDays>0&&x.meritDays<=500,'事务功绩工期无效');fail(def&&int(x.id)&&!ids.has(x.id)&&x.id<d.nextId&&int(x.cost)&&int(x.amount)&&num(x.chance,1)&&num(x.remaining,['build','repair'].includes(def?.kind)?500:30)&&x.remaining>0&&int(x.startedDay,day(s))&&typeof x.paused==='boolean'&&int(x.farmDays,day(s))&&num(x.farmContribution,x.farmDays)&&num(x.farmRate,1.5)&&(x.farmSource===null?x.farmDays===0:hasStrategicTrait({id:x.farmSource},'farmTroops'))&&Array.isArray(x.recipients),'内政行动无效');ids.add(x.id);fail(Array.isArray(x.traitIds)&&new Set(x.traitIds).size===x.traitIds.length&&x.traitIds.every(id=>(!WORK_TRAITS[id]?.work||WORK_TRAITS[id].work.actions.includes(def.id))&&WORK_TRAITS[id]?.kinds?.includes(def.kind)&&(!WORK_TRAITS[id].direction||WORK_TRAITS[id].direction===def.direction)&&(!WORK_TRAITS[id].value||WORK_TRAITS[id].value===def.value))&&num(x.unitCost,1),'内政特性快照无效');fail(x.targetId===null||typeof x.targetId==='string');const seen=new Set();for(const r of x.recipients){fail(OFFICER_BY_ID[r.id]&&!seen.has(r.id)&&int(r.amount));seen.add(r.id);}if(def.kind==='disaffect')fail(OFFICER_BY_ID[x.targetId]&&Object.hasOwn(FACTIONS,x.targetFaction),'离间目标与原势力无效');if(def.kind==='repair')fail(['walls','watchtower'].includes(x.buildingKey)&&num(x.repairRoll,1)&&int(x.repairActual)&&Number.isFinite(x.repairCarry)&&Math.abs(x.repairCarry)<=.5,'修复事务无效');if(def.kind==='research')fail(TECHS[x.targetId]&&num(x.researchRoll,1)&&num(x.researchActual,100),'研究事务无效');if(def.kind==='recruit')fail(num(x.militaryMultiplier,1)&&x.militaryMultiplier>=.75&&int(x.baseCost)&&x.baseCost===Math.ceil(def.cost*x.militaryMultiplier)&&['reserve','replenish'].includes(x.recruitMode)&&(x.recruitMode==='reserve'?x.recipients.length===0&&x.unitCost===0&&x.cost===ECONOMY_RULES.recruitment.reserveCost+(x.key==='urgent'?def.cost:0)&&x.amount<=Math.ceil(def.reserveValue*reserveWorkScale(100)*1.5*MAX_WORK_CAPACITY):x.recipients.every(r=>TROOPS[r.type])&&x.amount===x.recipients.reduce((n,r)=>n+r.amount,0)));}
 const claim=(set,key)=>{fail(!set.has(key),'内政行动重复占用目标或队列');set.add(key);};
 for(const a of d.assignments){const c=town(s,a.cityId),o=domesticOfficer(s,a.officerId);fail(a.inquiryDay===undefined||a.direction==='talent'&&int(a.inquiryDay,day(s))&&a.inquiryDay>0&&day(s)-a.inquiryDay<10,'访贤时间无效');fail((a.automatic===undefined||a.automatic===true)&&c&&o&&o.location===c.id&&o.faction===c.owner&&DIRECTIONS[a.direction]&&!actors.has(a.officerId)&&int(a.id)&&!ids.has(a.id)&&a.id<d.nextId&&int(a.lastTurn,turn(s))&&int(a.routineDay,day(s)+1)&&(!a.routineDay||!a.action&&!a.proposal)&&int(a.failures)&&typeof a.waiting==='string'&&a.waiting.length<300);actors.add(a.officerId);ids.add(a.id);fail(a.lastKey===null||ACTIONS[a.lastKey]);if(a.action){const x=a.action,def=ACTIONS[x.key];checkAction(x);fail(validOpportunityReceipt(s,x.assistance,def.kind,def.kind==='build'?null:a.officerId,c.id,c.owner),'事务机会记录无效');fail(JSON.stringify(x.traitIds)===JSON.stringify(taskTraits(o.unit,def))&&x.unitCost===(def.kind==='recruit'&&x.recruitMode==='replenish'?(x.key==='urgent'?.4:.25)*(1-taskTraitBonus(o.unit,def,'recruitDiscount')):0),'内政特性与执行人不符');fail(def.direction===a.direction);if(['build','repair'].includes(def.kind)){claim(constructionSlots,c.id);fail(c.project?.actionId===x.id&&c.project.key===(def.kind==='repair'?x.buildingKey:def.value));}if(['build','repair'].includes(def.kind))fail(validWorkMerit(c.project),'工程功绩记录无效');if(def.kind==='research'){fail(validWorkMerit(c.domestic.research),'研究功绩记录无效');claim(researchSlots,c.id);}if(['hire','persuade','disaffect','reassure'].includes(def.kind))claim(targetSlots,def.kind==='reassure'?x.targetId:talentKey(x.targetId,c.owner));if(['effect','discount','prepare'].includes(def.kind))claim(effectSlots,c.id+':'+def.kind+':'+def.value);if(def.opportunity||def.kind==='rescue')claim(opportunitySlots,c.id+':'+(def.opportunity||def.value));}}
 for(const a of d.assignments){
  fail(a.proposal===null||a.proposal&&typeof a.proposal==='object','提案状态无效');if(!a.proposal)continue;
  fail(domesticApprovalPhase(s),'内政提案仅可保留在旬初审批窗口');
  const p=a.proposal,x=p.pick,c=town(s,a.cityId),def=ACTIONS[x?.key];
  fail(!a.action&&isPlayerControlled(s,c.owner)&&def?.direction===a.direction&&int(p.id)&&p.id<d.nextId&&!ids.has(p.id)&&p.createdDay===day(s)&&num(p.days,500)&&p.days>0&&typeof p.siteId==='string'&&constructionSites(s,c).some(n=>n.id===p.siteId),'内政提案无效');ids.add(p.id);
  fail(int(x.cost)&&int(x.amount)&&num(x.chance,OUTCOMES.maxChance)&&x.chance>=OUTCOMES.minChance&&Number.isFinite(x.score)&&(x.targetId===null||typeof x.targetId==='string')&&(def.kind==='recruit'?['reserve','replenish'].includes(x.recruitMode):x.recruitMode===null),'提案事务无效');
  fail(p.expenses&&Object.keys(p.expenses).sort().join(',')==='gold,grain,manpower'&&Object.keys(proposalExpenses(x)).every(k=>int(p.expenses[k])&&p.expenses[k]===proposalExpenses(x)[k])&&Object.values(p.expenses).some(n=>n>0),'提案用度无效');
  if(['build','repair'].includes(def.kind)){claim(constructionSlots,c.id);fail(!c.project&&!occupiedSites.has(p.siteId)&&constructionSites(s,c).some(n=>n.id===p.siteId),'提案工地重复或无效');occupiedSites.add(p.siteId);if(def.value==='walls')fail(p.siteId===c.id,'城墙须建设在主城');}
  else fail(p.siteId===c.id,'提案地点无效');
  if(def.kind==='research'){fail(TECHS[x.targetId]&&technologyAllowed(c,x.targetId)&&!c.domestic.research,'提案研究目标无效');claim(researchSlots,c.id);}
  if(['hire','persuade','disaffect','reassure'].includes(def.kind)){fail(OFFICER_BY_ID[x.targetId],'提案人选无效');claim(targetSlots,def.kind==='reassure'?x.targetId:talentKey(x.targetId,c.owner));}
  if(def.kind==='repair')fail(['walls','watchtower'].includes(x.targetId),'提案修缮目标无效');
  if(['effect','discount','prepare'].includes(def.kind))claim(effectSlots,c.id+':'+def.kind+':'+def.value);
  if(def.opportunity||def.kind==='rescue')claim(opportunitySlots,c.id+':'+(def.opportunity||def.value));
 }
 fail(Object.keys(d.cooperation).length<=s.cities.length*6);
 for(const [key,r]of Object.entries(d.cooperation)){
  fail(r&&town(s,r.cityId)&&DIRECTIONS[r.direction]&&key===r.cityId+':'+r.direction&&int(r.turn,turn(s))&&r.turn>0&&int(r.day,day(s))&&r.day>0&&r.turn===Math.floor((r.day-1)/10)+1&&int(r.actionId)&&r.actionId<d.nextId&&ACTIONS[r.actionKey]?.direction===r.direction&&r.mode===ACTIONS[r.actionKey].cooperation,'协作记录无效');
  fail(OFFICER_BY_ID[r.officerId]&&OFFICER_BY_ID[r.helperId]&&r.officerId!==r.helperId&&num(r.chance,.95)&&r.chance>=.05&&validCooperationRates(r)&&int(r.relation,100)&&['未载','很合拍','合拍','一般','不太合拍','难合拍'].includes(r.affinity)&&typeof r.success==='boolean'&&typeof r.applied==='boolean'&&num(r.before)&&num(r.after)&&num(r.actual)&&Math.abs(r.actual-Math.max(0,r.after-r.before))<.00011&&int(r.relationGain,3),'协作数值无效');
  fail(r.success||r.actual===0&&r.relationGain===0);fail(!r.relationGain||r.applied&&r.actual>0);
 }
 for(const [key,t]of Object.entries(d.cooperationGrowth)){const pair=key.split('|');fail(pair.length===2&&pair[0]!==pair[1]&&pair.every(id=>OFFICER_BY_ID[id])&&[...pair].sort().join('|')===key&&int(t,turn(s))&&t>0,'协作关系成长记录无效');}
 for(const c of s.cities){const x=c.domestic;fail(x&&validCityFocus(c,OFFICER_BY_ID),'城市内政重心无效');fail(x&&(x.approvalGovernor===null||governorApprover(s,c)===x.approvalGovernor),'太守审批委托无效');fail(x&&x.owner===c.owner&&Array.isArray(x.techs)&&new Set(x.techs).size===x.techs.length&&x.techs.every(t=>TECHS[t]&&technologyAllowed(c,t)&&TECHS[t].prerequisites.every(p=>x.techs.includes(p)))&&Array.isArray(x.effects)&&Array.isArray(x.opportunities)&&int(x.reserved)&&x.reserved<=c.manpower&&x.cooldowns&&x.preparation);for(const field of Object.keys(BUILDINGS))fail(int(c[field],buildingLimit(s,c,field)));
  fail(x.production&&Object.keys(x.production).sort().join(',')==='gold,grain,manpower,turn'&&int(x.production.turn,turn(s))&&x.production.turn>0&&['gold','grain','manpower'].every(key=>int(x.production[key],Math.ceil((ECONOMY_RULES.development.workValueBase+ECONOMY_RULES.development.metropolitanMax*ECONOMY_RULES.development.workValuePerLevel)/ECONOMY_RULES.value[key]*(key==='manpower'?ECONOMY_RULES.recruitment.workCapacityMultiplier:1)*(1+technologyIncomeBonus(c,key))*MAX_WORK_CAPACITY))),'内政产出额度无效');
  fail(!x.research||TECHS[x.research.type]&&!x.techs.includes(x.research.type)&&num(x.research.progress,TECHS[x.research.type].requiredProgress)&&x.research.progress<TECHS[x.research.type].requiredProgress&&technologyAllowed(c,x.research.type)&&TECHS[x.research.type].prerequisites.every(p=>x.techs.includes(p))&&int(x.research.spent)&&x.research.spent===TECHS[x.research.type].cost&&int(x.research.workedDays));
  const reserved=d.assignments.filter(a=>a.cityId===c.id&&a.action?.recruitMode==='replenish').reduce((n,a)=>n+a.action.amount,0);fail(x.reserved===reserved,'预备兵预留不一致');
  for(const e of x.effects)fail(['gold','grain',...Object.keys(DIRECTIONS).map(k=>'discount:'+k)].includes(e.key)&&num(e.amount,1)&&int(e.untilTurn));
  for(const e of x.opportunities)fail(['master','capture','disaster','mold'].includes(e.kind)&&int(e.expires)&&int(e.amount)&&num(e.saved,1));
  for(const v of Object.values(x.cooldowns))fail(int(v));
  for(const key of ['intent','shield']){const p=x.preparation[key];fail(p===null||num(p.amount,key==='intent'?ECONOMY_RULES.work.preparationIntentMax:ECONOMY_RULES.work.preparationShieldMax)&&int(p.until)&&int(p.actionId));}
  if(x.suspended){checkAction(x.suspended);fail(validOpportunityReceipt(s,x.suspended.assistance,ACTIONS[x.suspended.key].kind,null,c.id,c.owner),'暂停工程机会记录无效');fail(['build','repair'].includes(ACTIONS[x.suspended.key].kind)&&c.project?.domestic&&c.project.actionId===null);}
  if(c.project?.domestic)fail(x.suspended||d.assignments.some(a=>a.cityId===c.id&&a.action?.id===c.project.actionId));
 }
 for(const e of d.events)fail(int(e.id)&&e.id<d.nextId&&int(e.day,day(s))&&typeof e.text==='string'&&e.text.length<1000&&['assignment','start','complete','failure','cancel','pause','resume','event','cooperation','order-wait','order-done','order-cancel','proposal','proposal-approved','proposal-rejected','proposal-withdrawn','incident','inquiry'].includes(e.phase));
}

const farmContribution=x=>Math.min(1.5,x.farmContribution/Math.max(1,x.meritDays)*x.farmRate);
function commandCapacity(s,c,u,def,work){
 const rule=def.kind==='grain'?strategicTraits(u,'farmTroops')[0]?.strategic:null;
 const contribution=rule?Math.min(1,farmTroops(s,c,u).reduce((n,v)=>n+v.troops,0)/rule.requiredTroops)*rule.bonus:0;
 return Math.min(MAX_WORK_CAPACITY,(work.capacityMultiplier||1)*(1+contribution));
}
function researchTeamHelper(s,c,a){
 if(a.direction!=='technology'||a.action?.siteId&&a.action.siteId!==c.id||besieged(s,c.id))return null;
 return s.campaign.domestic.assignments.filter(h=>h!==a&&h.officerId!==a.officerId&&h.cityId===c.id&&h.direction==='technology'&&!h.action&&!h.proposal&&!pendingDomesticOrder(s,h.officerId)&&!plannedOfficer(s,h.officerId)).sort((a,b)=>a.officerId.localeCompare(b.officerId)).find(h=>{const o=domesticOfficer(s,h.officerId);return o?.location===c.id&&o.faction===c.owner&&!o.unit.mission&&!o.unit.scouting;})||null;
}
function researchTeamLeader(s,c,helper){
 if(helper.direction!=='technology')return null;
 return s.campaign.domestic.assignments.find(a=>{
  const x=a.action||a.proposal?.pick,def=ACTIONS[x?.key];
  if(a.cityId!==c.id||def?.kind!=='research'||!a.action&&(pendingDomesticOrder(s,a.officerId)||plannedOfficer(s,a.officerId)))return false;
  const u=domesticOfficer(s,a.officerId)?.unit;
  return u&&!u.mission&&workProfile(taskTraits(u,def),def,x.targetId).teamMultiplier>1&&researchTeamHelper(s,c,a)?.officerId===helper.officerId;
 })||null;
}
function farmTroops(s,c,u){
 const busy=id=>id!==u.id&&(assignmentFor(s,id)?.action||assignmentFor(s,id)?.proposal||pendingDomesticOrder(s,id)||plannedOfficer(s,id));
 if(besieged(s,c.id))return [];
 return c.units.filter(v=>v.troops>0&&!v.mission&&!v.scouting&&!busy(v.id)&&(strategicTraits(u,'farmTroops').some(t=>t.strategic.garrison)||v.id===u.id));
}
function referralAfterWork(s,c,u,x){
 const traits=strategicTraits(u,'referral').filter(t=>t.kinds.includes(ACTIONS[x.key].kind));if(!traits.length)return;
 const count=Math.max(...traits.map(t=>t.strategic.count)),threshold=Math.min(...traits.map(t=>t.strategic.relation));const sources=[u.id];if(count>1&&x.targetId&&OFFICER_BY_ID[x.targetId])sources.push(x.targetId);
 for(let n=0;n<count;n++){const p=s.campaign.domestic.people.filter(p=>p.status==='FREE'&&!p.travel&&!s.campaign.talent.knowledge[c.owner]?.[p.id]?.locationConfirmed&&sources.some(id=>id!==p.id&&relationshipInfo(id,p.id,s.relationshipScores,s.relationshipTypes).score>=threshold)).sort((a,b)=>a.id.localeCompare(b.id))[0];if(!p)break;discoverTalent(s,p.id,c.owner,u.id);sources.push(p.id);}
}

export function assignDomestic(...args){return runCoordinatedAction('assignDomestic',args,()=>shared_assignDomestic(...args));}

export function dismissDomestic(...args){return runCoordinatedAction('dismissDomestic',args,()=>shared_dismissDomestic(...args));}

export function beginDomesticTurn(...args){return runDecisionModule('beginDomesticTurn',args,()=>policy_beginDomesticTurn(...args));}

function start(...args){return runCoordinatedAction('startDomesticAction',args,()=>shared_start(...args));}
