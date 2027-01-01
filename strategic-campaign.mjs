import {withRoadMetricQueries} from './road-metrics.mjs';
import {calendar,campaignTurn,isCampaignTurnEnd} from './campaign-calendar.mjs';
import {validateSavedOfficer,validateSaveHeader} from './save-validation.mjs';
import {runFactionPlanning} from './ai-policy/action-runtime.mjs';
import {pendingArmyAppointments} from './postbattle-appointments.mjs';
import {planArrivalAppointmentsAI,appointBattleRoles} from './battle-appointments.mjs';
import {initializeBandits,advanceBanditCamps,validateBandits,banditCamp} from './bandit-state.mjs';
import {banditDefender} from './bandits.mjs';
import {validScoutLesson} from './opening-scout-lesson.mjs';
import {initializeScouting,advanceScouting,validateScouting,reconcileScouting} from './scouting.mjs';
import {initializeTreasures,finishTreasureTurn,manageTreasuresAI,validateTreasures,treasureRecord} from './treasures.mjs';
import {equippedTreasureIds,removeTreasureEquipment} from './treasure-equipment.mjs';
import {initializeVision,updateVision,validateVision,battleVisible,hasFullDayChronicle} from './strategic-vision.mjs';
import {armySupplyCapacity,foodConsumption,hungerPenalty,citySupplyCapacity,allocateSupply} from './army-supply.mjs';
import {plannedGrain} from './strategic-intent.mjs';
import {armyStrategicTrait,validMarch} from './strategic-traits.mjs';
import {armyFrontlineCapacity} from './army-trait-rules.mjs';
import {validArmyAppointmentChanges,ARMY_ROLES} from './army-appointments.mjs';
import {initializeRetreatDestinations,dispatchWithdrawn} from './strategic-retreat.mjs';
import {isJunction,mapNode as city} from './road-network.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {cityRecurringIncome,cityBaseIncome,cityIncomeBreakdown} from './city-income.mjs';
import {settleFieldHarvest} from './domestic.mjs';
import {grainAtRisk} from './city-events.mjs';
import {buildingLimit,canExpandBuilding,availableConstructionSites,constructionSiteAvailable,localBuildingLevel} from './metropolitan-areas.mjs';
import {cityMaintenance} from './economy.mjs';
import {retainPaidStaff} from './personnel-budget.mjs';
import {validateCityPayroll,validateStipends,initializeStipends,settleStipends} from './officer-salaries.mjs';
import {siegeDefensePlan} from './siege-defense.mjs';
import {planPrisoners} from './captive-affairs.mjs';
import {settleCourt,pendingCourt,validateCourt} from './succession.mjs';
import {playerFaction,isAIControlled,isPlayerControlled} from './player-faction.mjs';
import {isMainCity,factionHasMainCity,unifyingFaction} from './city-classification.mjs';
import {missionOfficer,residentOfficer} from './city-personnel.mjs';
import {validateOfficerMission} from './officer-missions.mjs';
import {updateCaptives,displaceCityOfficers} from './officer-fates.mjs';
import {validWoundedCapture,restoreReportedWounds} from './battle-aftermath.mjs';
import {admitCityWounded,receiveResidentWounded,cityWoundedRecovery,recoverCityWounded} from './city-wounded.mjs';
import {startPersonnelJourney,advancePersonnel,validatePersonnelJourney} from './personnel-movement.mjs';
import {cityForces,cityForce,preparedUnits} from './city-units.mjs';
import {resolveStrategicOrders,validateStrategicOrders} from './strategic-orders.mjs';
import {campaignRoads,chosenRoad,roadCost} from './strategic-movement.mjs';
import {travelPosition as armyPosition} from './road-geometry.mjs';
import {newRevolts,campaignFactions,validateRevolts} from './revolt-state.mjs';
import {settleRevolts} from './officer-revolt.mjs';
import {initializeStrategicAI,manageStrategicEconomy,planStrategicAI,validateStrategicAI} from './strategic-ai.mjs';
import {nationalScenario,campaignWorld as nationalWorld,nationalRoster,registerCustomScenario,hanOfficerLibrary,scenarioCityOverrides} from './national-scenarios.mjs';
import {FACTIONS,newGame,startBattle,combatUnit,stepBattle,planBattleCouncilAI,planBattleCouncilsAI,lockDeployment,armyCommanders,campaignSaveValidator,log,fillSlots} from './engine.mjs';
import {installTreasureCatalog} from './treasure-catalog.mjs';
import {makeOfficer} from './battle-roster.mjs';
import {armyTroops,troopCapacity} from './troop-capacity.mjs';
import {OFFICER_BY_ID,withOfficerLibrary,activateOfficerLibrary} from './officer-catalog.mjs';
import {configuredScenarioOfficer,applyScenarioCities,applyScenarioAppointments} from './scenario-opening.mjs';
import {scenarioStartDay} from './scenario-date.mjs';
import {isCampaignPlanningDay} from './ai-turn.mjs';
import {PROGRESSION} from './progression.mjs';
import {settleOfficerMerit,settleMeritCapacity} from './campaign-merit.mjs';
import {defaultTacticIds} from './tactics.mjs';
import {recordCampaignFrame,restoreRecordedUnit,validateCampaignRecording} from './campaign-recording.mjs';
import {domesticEffects,passiveList} from './passives.mjs';
import {BUILDINGS,TECHS,grainCapacity,cityFoodReserve,initializeDomestic,beginDomesticTurn,closeDomesticApproval,continueDomesticWork,finishDomesticDay,generateDomesticOpportunities,reconcileDomestic,cancelDomestic,assignmentFor,siegeOpening,validateDomestic,pendingDomesticProposals} from './domestic.mjs';
import {expandDomesticStaffing} from './domestic-staffing.mjs';
import {addCityGold} from './talent-core.mjs';
import {noteTalentCityCapture,talentArrived,processTalentDefeats,activateScheduledScenarioPeople} from './talent-lifecycle.mjs';
import {initializeOfficerActivities,recordOfficerActivities,validateOfficerActivities} from './officer-activity.mjs';
import {appendActivityNode} from './activity-nodes.mjs';
import {activitySinceDay} from './activity-query-index.mjs';
import {harvestStocks,beginHarvestTurn,finishHarvestTurn,cityHarvestReport} from './harvest-summary.mjs';
import {initializeDiplomacy,advanceDiplomacy,planDiplomaticAI,validateDiplomacy} from './diplomacy.mjs';
import {validCouncilRecord} from './council-policy.mjs';
import {factionsHostile,diplomaticPassage} from './diplomacy-relations.mjs';
import {gateDurability,buildingWorkMode,buildingWorkQuote,beginBuildingWork,buildingDurability,restoreBuilding,campaignBattleBuildings,validateBattleBuildingSources} from './building-durability.mjs';
import {completedWorkDurability} from './building-condition.mjs';
import {updateCityBudgetAlerts,validateCityBudget} from './city-budget.mjs';
import {applyWarDamage,watchOfficers,validCityWatch} from './war-recovery.mjs';
import {initializeCityResources,settleCityCaptureResources,unloadArmyGrain,harvestGrain,harvestReserves} from './city-resources.mjs';
import {PROJECTS} from './domestic-designs.mjs';
import {CAMPAIGN,campaignArmy,roundCampaignValue,battleRecord,activeBattles,isPlanning,armyBattle,roadLength,armyActionPoints,syncResources} from './campaign-state.mjs';
import {sameEdge,findCampaignRoute} from './campaign-routes.mjs';
import {campaignBattleTerrain,campaignBattleMapId,supportsFaction,canCommandCampaignBattle,campaignBattleSide} from './campaign-battlefield.mjs';
import {liveSoldiers,dailyConsumption,supplyConnection} from './campaign-supply.mjs';
import {prepareDepartureUnitsInPlace,prepareDepartureUnits} from './campaign-muster.mjs';
import {stationArmy,consolidateCityArmies,splitCampaignArmy,normalizeArmy} from './campaign-armies.mjs';
import {recordOccupation,settleEncounter} from './campaign-settlement.mjs';

export {calendar} from './campaign-calendar.mjs';
export {CAMPAIGN,battleRecord,activeBattles,isPlanning,armyBattle,canEditArmy,roadLength,armyActionPoints} from './campaign-state.mjs';
export {findCampaignRoute} from './campaign-routes.mjs';
export {campaignBattleTerrain,campaignBattleMapId,canCommandCampaignBattle,campaignBattleSide} from './campaign-battlefield.mjs';
export {liveSoldiers,dailyConsumption,supplyConnection} from './campaign-supply.mjs';
export {recruitCityUnits,createCampaignArmy,prepareCityUnits,changeCityTroop,equipCityUnit,recruitLocalUnits,disbandCityUnits,prepareDepartureUnits} from './campaign-muster.mjs';
export {consolidateCityArmies,expeditionError,splitCampaignArmy,mergeCampaignArmies,recruitCampaign,changeCampaignTroop,launchExpedition,holdCampaignArmy,orderCampaignArmy,setArmyMarchMode} from './campaign-armies.mjs';
export {transferOfficer,appointGovernor} from './campaign-personnel.mjs';
export {settleDiplomaticCeasefire} from './campaign-settlement.mjs';

export {pendingArmyAppointments,confirmPostbattleAppointments} from './postbattle-appointments.mjs';
export {cityMaintenance} from './economy.mjs';
export {assignDomestic,assignmentFor,cityMilitary} from './domestic.mjs';

export {PROJECTS};
const copy=x=>structuredClone(x);
export {armyPosition};
export {hungerPenalty} from './army-supply.mjs';
export function newCampaign(seed=521200,scenarioId=null,faction,{allAI=false,treasureDesigns=null}={}){
  const spec=nationalScenario(scenarioId),customDocument=spec?.customDocument;
  if(spec&&!spec.auditOnly)activateOfficerLibrary(customDocument?.officerLibrary??hanOfficerLibrary());
  if(faction===undefined)faction=spec?.factions[0]??'cao';
  if(customDocument)faction=nationalScenario(scenarioId).factionMap[faction]||faction;
  if(typeof allAI!=='boolean'||allAI&&!scenarioId)throw new Error('观战须选择天下剧本');
  const s=newGame(seed);if(treasureDesigns)installTreasureCatalog(s,treasureDesigns);s.cities.forEach(c=>{c.units=[];c.hunger=0;});
  s.campaign={version:CAMPAIGN.version,playerFaction:faction,allAI,day:1,phase:'planning',dayPrepared:false,stepInDay:0,battles:[],focusId:null,resumeId:null,idle:[],court:{rulers:{},losses:{},accessions:{}},personnelEvents:[],turnReports:[],lastNotice:'筹划中'};
  if(scenarioId){if(!nationalScenario(scenarioId)?.factions.includes(faction))throw new Error('剧本势力无效');return initializeNationalCampaign(s,scenarioId);}
  s.cities.forEach(c=>Object.assign(c,{grain:8000,manpower:6500,order:80,farm:1,commerce:1,barracks:1,walls:1,granary:1,governor:null,project:null,reliefTurn:0,drafted:0}));
  s.armies.forEach(a=>{
    Object.assign(a,{supply:1800,supplyCapacity:2400,hunger:0,travel:null,supplyLine:null,supplyIn:0,cooldownDay:0,homeCity:a.location});
    a.units.forEach(u=>u.homeCity=a.location);
  });
  // Two columns on each side make marching, meeting and supporting observable.
  splitCampaignArmy(s,'a1',['yuanxia','jin']);
  const own=s.armies.at(-1);own.name='陈留援军';own.location='chenliu';own.homeCity='chenliu';own.units.forEach(u=>u.homeCity='chenliu');
  const enemy=s.armies.find(a=>a.id==='a2');
  const reserves=enemy.units.splice(4);const eid=`a${s.nextId++}`;
  s.armies.push({...copy(enemy),id:eid,name:'河北后军',location:'baima',homeCity:'baima',units:reserves,leader:reserves[0].id,advisor:reserves[1].id,supply:600,supplyCapacity:800});
  enemy.supply=1200;enemy.supplyCapacity=1600;normalizeArmy(enemy);
  for(const [name,home,faction] of [['荀彧','xuchang','cao'],['程昱','xuchang','cao'],['满宠','chenliu','cao'],['陈群','chenliu','cao'],['审配','ye','yuan']]){
    const source=Object.values(OFFICER_BY_ID).find(u=>u.name===name);if(!source)continue;
    if(s.armies.some(a=>a.units.some(u=>u.id===source.id)))continue;
    s.campaign.idle.push({unit:{...makeOfficer(source.id,0,0,1,seed),homeCity:home},faction,location:home,destination:null,remainingDays:0});
  }
  initializeCityResources(s);s.armies.forEach(a=>a.detached=false);materializeGarrisons(s);consolidateCityArmies(s,{opening:true});initializeStipends(s);initializeDomestic(s);
  s.logs=[];log(s,'城内部队独立编制，出征时组建最多十队的军团，战场同时上阵六队。','event');syncResources(s);initializeDiplomacy(s);applyScenarioAppointments(s);initializeScouting(s);initializeOfficerActivities(s);initializeTreasures(s);initializeBandits(s);initializeVision(s);updateCityBudgetAlerts(s);s.campaign.planningStocks=harvestStocks(s);return s;
}
function initializeNationalCampaign(s,scenarioId){
  const spec=nationalScenario(scenarioId);Object.assign(s,nationalWorld(scenarioId));
  if(spec.customDocument||spec.month){s.campaign.day=scenarioStartDay(spec.customDocument??{month:spec.month,day:spec.day??1});s.campaign.startDay=s.campaign.day;s.turn=campaignTurn(s.campaign.day);}
  s.cities.forEach(c=>{c.units=[];c.hunger=0;});s.campaign.scenarioId=scenarioId;s.campaign.revolts=newRevolts(s.seed);s.campaign.archive=[];s.armies=[];s.nextId=3;
  if(spec.customDocument)s.campaign.scenarioDocument=copy(spec.customDocument);
  for(const c of s.cities)Object.assign(c,{order:80,farm:+isMainCity(c),commerce:+isMainCity(c),barracks:+isMainCity(c),walls:+isMainCity(c),granary:1,governor:null,project:null,reliefTurn:0,drafted:0});
  initializeCityResources(s);
  const roster=nationalRoster(scenarioId,s.cities),assigned=new Map(s.cities.map(c=>[c.id,[]]));
  if(spec.rosterDistribution==='reference')for(const o of roster)assigned.get(o.cityId).push(o);
  // Every force staffs its towns before using its remaining officers as reserves.
  else for(const faction of new Set(roster.map(o=>o.faction))){
    const pool=roster.filter(o=>o.faction===faction).sort((a,b)=>Number(OFFICER_BY_ID[b.id].sourceId===FACTIONS[faction]?.leaderSourceId)-Number(OFFICER_BY_ID[a.id].sourceId===FACTIONS[faction]?.leaderSourceId)),towns=s.cities.filter(c=>c.owner===faction).sort((a,b)=>Number(b.id===spec.capital)-Number(a.id===spec.capital)||Number(b.kind==='city')-Number(a.kind==='city')||a.sourceId-b.sourceId);
    for(const c of towns){const count=c.kind==='city'?6:1;for(let i=0;i<count&&pool.length;i++){let at=pool.findIndex(o=>o.cityId===c.id);if(at<0)at=0;assigned.get(c.id).push(pool.splice(at,1)[0]);}}
    for(const o of pool)assigned.get(o.cityId).push(o);
  }
  for(const c of s.cities){
    const entries=assigned.get(c.id).sort((a,b)=>Number(OFFICER_BY_ID[b.id].sourceId===FACTIONS[c.owner]?.leaderSourceId)-Number(OFFICER_BY_ID[a.id].sourceId===FACTIONS[c.owner]?.leaderSourceId)),admin=entries.length>=3?[...entries].sort((a,b)=>OFFICER_BY_ID[b.id].politics-OFFICER_BY_ID[a.id].politics).find(o=>o.id!=='cao'&&OFFICER_BY_ID[o.id].sourceId!==FACTIONS[c.owner]?.leaderSourceId):null;
    const defaults=entries.filter(o=>o!==admin&&o.troops===undefined&&o.wounded===undefined).slice(0,c.kind==='city'?Math.min(6,Math.max(1,entries.length-3)):2),combat=[...entries.filter(o=>(o.troops||0)+(o.wounded||0)>0),...defaults],combatIds=new Set(combat.map(o=>o.id));
    for(const o of entries.filter(o=>!combatIds.has(o.id)))s.campaign.idle.push({unit:{...configuredScenarioOfficer(o,0,0,spec.customDocument?.level||3,s.seed),homeCity:c.id},faction:c.owner,location:c.id,destination:null,remainingDays:0});
    if(admin&&isMainCity(c))c.governor=admin.id;
    if(!combat.length)continue;
    const units=combat.map((o,i)=>({...configuredScenarioOfficer(o,c.kind==='city'?2500:1800,i,spec.customDocument?.level||3,s.seed),homeCity:c.id}));
    const leader=units.find(u=>u.id==='cao'||OFFICER_BY_ID[u.id].sourceId===FACTIONS[c.owner]?.leaderSourceId)||units[0];
    s.armies.push({id:`a${s.nextId++}`,name:`${c.name}初始兵员`,faction:c.owner,location:c.id,homeCity:c.id,route:[],target:null,travel:null,task:'驻守',morale:80,tactic:'balanced',leader:leader.id,advisor:[...units].sort((a,b)=>b.intellect-a.intellect)[0].id,units,supply:units.length*600,supplyCapacity:armySupplyCapacity(units),hunger:0,supplyIn:0,supplyLine:null,cooldownDay:0,stationary:c.kind!=='city',detached:false});
  }
  consolidateCityArmies(s,{opening:true});
  for(const entry of scenarioCityOverrides(spec)){const c=s.cities.find(c=>c.id===entry.id);for(const key of ['gold','grain','manpower'])if(entry[key]!==undefined&&(isMainCity(c)||key==='grain'))c[key]=entry[key];}
  initializeStipends(s);initializeDomestic(s);applyScenarioCities(s);initializeStrategicAI(s);s.logs=[];s.campaign.lastNotice=s.campaign.allAI?`${spec.name} · 观战`:`${spec.name} · ${FACTIONS[playerFaction(s)].name}`;log(s,`${spec.era}，${spec.name}。占领全部 ${s.cities.filter(isMainCity).length} 座主城即可获胜。`,'event');syncResources(s);initializeDiplomacy(s);applyScenarioAppointments(s);initializeScouting(s);initializeOfficerActivities(s);initializeTreasures(s);initializeBandits(s);initializeVision(s);updateCityBudgetAlerts(s);s.campaign.planningStocks=harvestStocks(s);return s;
}
function materializeGarrisons(s){
  const used=new Set([...s.armies.flatMap(a=>a.units.map(u=>u.id)),...s.campaign.idle.map(o=>o.unit.id)]),pool=Object.keys(OFFICER_BY_ID).filter(id=>!used.has(id));let index=0;
  for(const c of s.cities){let remaining=c.garrison;if(!remaining)continue;const units=[];
    while(remaining>0){const u={...makeOfficer(pool[index++],0,0,1,s.seed),homeCity:c.id,type:'spear',first:units.length<6,cityGuard:true};u.tactics=defaultTacticIds(u);u.troops=Math.min(remaining,troopCapacity(u));remaining-=u.troops;units.push(u);}
    s.armies.push({id:`a${s.nextId++}`,name:`${c.name}守备军`,faction:c.owner,location:c.id,homeCity:c.id,route:[],target:null,travel:null,task:'驻守',morale:70,tactic:'defensive',leader:units[0].id,advisor:units[0].id,units,supply:units.length*300,supplyCapacity:units.length*600,hunger:0,supplyIn:0,supplyLine:null,cooldownDay:0,stationary:true});c.garrison=0;
  }
}
export function setObserverFaction(s,faction){
 if(!s.campaign.allAI||!campaignFactions(s.campaign).includes(faction))return '请选择本剧本的观战势力';
 s.campaign.playerFaction=faction;syncResources(s);
 // An observer switching factions has no opening stock record for the new side.
 delete s.campaign.planningStocks;return null;
}
export function prepareSiegeUnits(s,battleId,ids,types={},reinforce=false,troops={},disbandIds=[],equipment={}, {faction=playerFaction(s)}={}){
 const next=copy(s),r=battleRecord(next,battleId),c=r&&city(next,r.cityId);
 if(!r||r.kind!=='siege'||!r.awaiting||r.settled||r.battle.tick>0||c.owner!==faction)return {error:'只能在己方守城战开始前编制'};
 const attacker=next.armies.find(a=>a.id===r.armyIds[0]),defenders=r.armyIds.slice(1).map(id=>next.armies.find(a=>a.id===id)).filter(Boolean);
 for(const a of defenders.filter(a=>a.defense))stationArmy(c,a);
 next.armies=next.armies.filter(a=>!defenders.some(d=>d.defense&&d.id===a.id));next.campaign.battles=next.campaign.battles.filter(b=>b.id!==r.id);
 const error=prepareDepartureUnitsInPlace(next,c.id,ids,types,reinforce,troops,disbandIds,equipment,{scheduled:true,faction});if(error)return {error};
 const rebuilt=makeEncounter(next,attacker,defenders.filter(a=>!a.defense),c.id,'siege',r.point);rebuilt.id=r.id;rebuilt.battle.id=r.id;
 unloadArmyGrain(c);
 const original=city(s,c.id),grain=original.grain+(original.pendingArmyGrain||0)-c.grain-(c.pendingArmyGrain||0);
 syncResources(next);return {state:next,gold:original.gold-c.gold,grain,men:original.manpower-c.manpower};
}
export function prepareAutoSiegeDefense(s,battleId){
 const r=battleRecord(s,battleId),plan=r&&siegeDefensePlan(s,r.cityId);
 if(!plan?.officerIds.length)return {error:'本城暂无可用人员、金或预备兵，不能自动编制'};
 return prepareSiegeUnits(s,battleId,plan.officerIds,plan.types,false,plan.troops);
}

export function commissionProject(s,cityId,key){
  const c=city(s,cityId),p=PROJECTS[key];if(!isPlanning(s)||c?.owner!==playerFaction(s)||!p)return '只能在筹划阶段安排己方内政';
  const cost=projectCost(s,c,key);
  if(BUILDINGS[key].technology&&!c.domestic.techs.includes(BUILDINGS[key].technology)&&!availableConstructionSites(s,c,p.field).some(x=>buildingWorkMode(c,key,x.node.id)!=='build'))return '先研究'+TECHS[BUILDINGS[key].technology].name;
  if(c.project)return '该城已有建设任务';const siteId=availableConstructionSites(s,c,p.field).find(x=>!BUILDINGS[key].technology||c.domestic.techs.includes(BUILDINGS[key].technology)||buildingWorkMode(c,key,x.node.id)!=='build')?.node.id;if(!siteId)return '设施已达本城或建设地点上限';
  if(activeBattles(s).some(r=>r.kind==='siege'&&r.cityId===cityId))return '围城期间无法开工';
  const quote=buildingWorkQuote(c,key,siteId,cost,p.turns*10);if(c.gold<quote.cost)return '本城金不足';addCityGold(s,c,-quote.cost);beginBuildingWork(c,key,siteId,quote);return null;
}
export function relieveCity(s,cityId){
  return '城市民心已停用，请通过人才委任安抚本城武将';
}
export const cityGovernor=(s,c)=>{const o=residentOfficer(s,c.governor);return o&&o.location===c.id&&o.faction===c.owner?o:undefined;};
export const governorSkillList=(s,c)=>{const governor=cityGovernor(s,c);return governor?passiveList(governor.unit).filter(p=>p.effects&&p.unlocked):[];};
export const projectCost=(s,c,key)=>Math.ceil(PROJECTS[key].cost*(1-(domesticEffects(cityGovernor(s,c)?.unit).projectDiscount||0)));
export const reliefAmount=(s,c)=>15+(domesticEffects(cityGovernor(s,c)?.unit).relief||0);
export function cityIncome(s,c){
 return cityRecurringIncome(s,c);
}
// Shared by the actual turn settlement and controlled economic audits.
export function settleCityEconomy(s,c,{income:fixed}={}){
 const income=fixed??cityIncome(s,c);
 const upkeep=cityMaintenance(s,c),funds=c.gold+income.gold;
 const {paidSalary,salaryDue,salaryArrears}=settleStipends(s,c,funds);
 const paidTroops=Math.min(funds-paidSalary,upkeep.troopsGold),paidGold=paidSalary+paidTroops;
 addCityGold(s,c,income.gold-paidGold);
 // A fixed receipt (e.g. zero income under siege) is already specified.
 // Keep gross production for audits and report only actual additions as stock.
 const incoming=fixed?Math.max(0,Math.min(income.grain,grainCapacity(c)-c.grain)):harvestGrain(c.grain,income.grain,grainCapacity(c),c.budget.grainReserve);
 const grain=settleFieldHarvest(s,c,incoming);
 const manpower=fixed?Math.max(0,Math.min(income.manpower,ECONOMY_RULES.capacity.manpowerMax-c.manpower)):harvestReserves(c.manpower,income.manpower);
 c.grain+=grain;c.manpower+=manpower;
 return {income,upkeep,paidGold,paidSalary,paidTroops,salaryDue,salaryArrears,gold:income.gold-paidGold,grain,fieldLoss:incoming-grain,manpower};
}
function advanceCommissionedProjects(s){
 for(const c of s.cities){const besieged=activeBattles(s).some(r=>r.kind==='siege'&&r.cityId===c.id);
    if(!besieged&&c.project&&!c.project.domestic&&constructionSiteAvailable(s,c,c.project.siteId)&&(c.project.mode==='repair'||canExpandBuilding(s,c,c.project.key,c.project.siteId))){const record=buildingDurability(c,c.project.key,c.project.siteId);c.project.remaining=Math.max(c.project.remaining,(record.maxHp-record.hp)/c.project.hpPerDay/10);restoreBuilding(c,c.project.key,c.project.siteId,c.project.hpPerDay);c.project.remaining=Math.max(.01,(record.maxHp-record.hp)/c.project.hpPerDay/10);if(record.hp>=record.maxHp){const p=PROJECTS[c.project.key],siteId=c.project.siteId,level=localBuildingLevel(c,p.field,siteId),before=cityBaseIncome(s,c);if(c.project.mode==='build'){c[p.field]++;if(siteId!==c.id)c.domestic.buildingSites[p.field].push(siteId);}expandDomesticStaffing(c);const after=cityBaseIncome(s,c),text=`${c.name}完成${p.name}`;appendActivityNode(s,{sourceId:`project:${c.id}:${s.campaign.day}:${p.field}`,category:'domestic',phase:'complete',faction:c.owner,cityId:c.id,siteId,key:'build_'+p.field,text,result:{reward:{kind:'building',...completedWorkDurability(c,c.project),buildingKey:p.field,siteId,beforeLevel:level,afterLevel:localBuildingLevel(c,p.field,siteId),incomeDelta:Object.fromEntries(['gold','grain','manpower'].map(k=>[k,after[k]-before[k]]))}}});c.project=null;}}
 }
}
function finishTurn(s){
  finishTreasureTurn(s);
  const summary=activitySinceDay(s.campaign.activity.nodes,s.campaign.day-9).filter(n=>n.sourceId.startsWith('project:')&&n.faction===playerFaction(s)&&n.day<=s.campaign.day).map(n=>n.text),harvestCities=[],cityNotes=new Map();
  for(const c of s.cities){
    const besieged=activeBattles(s).some(r=>r.kind==='siege'&&r.cityId===c.id);

    c.drafted=0;
    const before={grain:c.grain,manpower:c.manpower};
    const field=c.domestic.opportunities.find(e=>e.kind==='disaster'&&e.expires===s.campaign.day);
    const result=settleCityEconomy(s,c,besieged?{income:{gold:0,grain:0,manpower:0}}:{}),income=result.income;
    if(c.owner===playerFaction(s)){
      const credited={gold:income.gold,grain:c.grain-before.grain,manpower:c.manpower-before.manpower};
      harvestCities.push({id:c.id,name:c.name,credited});
      cityNotes.set(c.id,{expenses:`${result.salaryDue?'，俸禄实发'+result.paidSalary+'金':''}${result.salaryArrears?'（欠俸'+result.salaryArrears+'金，后续补发）':''}${result.upkeep.troopsGold?'；军费'+result.paidTroops+'金':''}`});
    }
    if(besieged)continue;
    const governor=cityGovernor(s,c);
    if(governor&&c.owner===playerFaction(s)){
      // Compare the same buildings and effects with no governor. Anything
      // clipped by capacity would not have entered the warehouse either way.
      const without=cityIncomeBreakdown(s,c,null).recurring,actual=harvestCities.at(-1).credited;
      without.grain=harvestGrain(before.grain,without.grain,grainCapacity(c),c.budget.grainReserve);
      if(field)without.grain-=grainAtRisk(field,without.grain);
      const extra=Object.fromEntries(['gold','grain','manpower'].map(k=>[k,Math.max(0,actual[k]-without[k])]));
      if(Object.values(extra).some(Boolean))appendActivityNode(s,{sourceId:`governance:${s.turn}:${c.id}`,category:'domestic',phase:'governance',faction:c.owner,officerId:governor.unit.id,cityId:c.id,text:`${c.name}太守${governor.unit.name}常规增收${extra.gold}金、${extra.grain}粮、${extra.manpower}预备兵。`,result:{extra}});
    }
    if(governor&&c.owner===playerFaction(s)){const amount=activitySinceDay(s.campaign.activity.nodes,s.campaign.day-9).filter(n=>n.sourceId.startsWith(`merit:governor:${c.id}:`)&&n.officerId===governor.unit.id).reduce((n,x)=>n+x.result.growth.gained,0);if(amount)cityNotes.get(c.id).governorMerit=`${governor.unit.name}本旬治政功绩 +${amount}`;}
  }
  const harvest=finishHarvestTurn(s,harvestCities);
  for(const row of harvest.result.cities){
    const notes=cityNotes.get(row.id);
    summary.push(cityHarvestReport(row)+(notes?.expenses||''));
    if(notes?.governorMerit)summary.push(notes.governorMerit);
  }
  s.campaign.turnReports.unshift({turn:s.turn,items:summary});s.campaign.turnReports=s.campaign.turnReports.slice(0,12);
}
function desert(u,amount){u.hp-=amount;u.battleDamage+=amount;u.battleDeserted=(u.battleDeserted||0)+amount;if(!u.hp){u.status='defeated';u.action='断粮解散';}}
function disband(s,a){
  const r=armyBattle(s,a.id);
  const returning=[];
  if(r)for(const u of r.battle.sides.flatMap(x=>x.units).filter(u=>u.armyId===a.id&&!u.retreatDispatched))desert(u,u.hp);
  for(const unit of a.units){if(unit.generatedOfficer)continue;const home=s.cities.find(c=>c.id===unit.homeCity&&c.owner===a.faction)||s.cities.find(c=>c.owner===a.faction);returning.push({unit:{...copy(unit),troops:0,wounded:0,homeCity:home?.id||a.location},faction:a.faction,location:a.location,destination:home?.id||null,remainingDays:home?Math.max(1,Math.ceil(Math.hypot(city(s,a.location).x-home.x,city(s,a.location).y-home.y)/70)):0});}
  for(const o of returning)if(o.destination)startPersonnelJourney(s,o);
  if(r){a.disbanded=true;a.returningOfficers=returning;a.units.forEach(u=>{u.troops=0;u.wounded=0;});}else {s.campaign.idle.push(...returning);s.armies=s.armies.filter(x=>x!==a);}
  log(s,`第 ${s.campaign.day} 天：${a.name}缺粮五日，部队解散，武将返城。`,'war');
}
export function dailySupply(s){
 receiveResidentWounded(s);
 for(const c of s.cities)unloadArmyGrain(c);
 // A town with no mouths to feed recovers at the same rate as a zero-strength unit.
 for(const c of s.cities){
  if(!c.units.length&&!c.wounded&&!c.hunger)continue;
  const need=foodConsumption(c.units.reduce((n,u)=>n+u.troops,0),c.wounded||0),paid=Math.min(c.grain,need);c.grain=roundCampaignValue(c.grain-paid);c.hunger=roundCampaignValue(Math.max(0,Math.min(5,c.hunger+(need&&paid<need?1-paid/need:-1))));
  if(c.hunger>=5){s.campaign.idle.push(...c.units.map(unit=>({unit:{...unit,troops:0,wounded:0},faction:c.owner,location:c.id,destination:null,remainingDays:0})));c.units=[];c.wounded=0;continue;}
  if(c.hunger>=3)for(const u of c.units)u.troops=Math.floor(u.troops*.9);
  if(c.hunger===0&&!activeBattles(s).some(b=>b.kind==='siege'&&b.cityId===c.id))recoverCityWounded(c,cityWoundedRecovery(c,s));
 }
  const budgets=new Map(s.cities.map(c=>[c.id,citySupplyCapacity(c,s)])),edges=new Map();
  for(const a of [...s.armies].filter(a=>!a.disbanded).sort((a,b)=>a.supply/Math.max(1,dailyConsumption(s,a))-b.supply/Math.max(1,dailyConsumption(s,b))||a.id.localeCompare(b.id))){
    const need=dailyConsumption(s,a),link=supplyConnection(s,a);a.supplyLine=link;a.supplyIn=0;
    if(link){const source=city(s,link.source),amount=allocateSupply(a,link,source.grain,budgets,edges);
      a.supply=roundCampaignValue(a.supply+amount);source.grain=roundCampaignValue(source.grain-amount);a.supplyIn=roundCampaignValue(amount);
    }
    const paid=Math.min(need,a.supply);a.supply=roundCampaignValue(a.supply-paid);a.hunger=roundCampaignValue(Math.max(0,Math.min(5,a.hunger+(need&&paid<need?1-paid/need:-1))));
    if(a.hunger>=5){disband(s,a);continue;}
    const r=armyBattle(s,a.id);if(r){for(const u of r.battle.sides.flatMap(x=>x.units).filter(u=>u.armyId===a.id&&!u.retreatDispatched)){u.supplyPenalty=hungerPenalty(a);if(a.hunger>=3)desert(u,Math.ceil(u.hp*.1));}}
    else if(a.hunger>=3){for(const u of a.units)u.troops=Math.floor(u.troops*.9);}
    if(!r&&!a.travel&&!a.route.length&&city(s,a.location).owner===a.faction&&a.hunger===0){if(s.campaign.scenarioId)a.morale=Math.min(80,a.morale+2);}
  }
  syncResources(s);
}
function enemyOrders(s){
  if(s.campaign.scenarioId){manageStrategicEconomy(s);planStrategicAI(s);return;}
  for(const a of [...s.armies,...cityForces(s)].filter(a=>a.faction!==playerFaction(s)&&a.faction!=='neutral'&&!a.disbanded)){
    if(a.diplomaticTask||a.stationary||a.cooldownDay>s.campaign.day||a.units.filter(u=>u.troops>0).length>10||a.route.length||armyBattle(s,a.id)||!armyTroops(a))continue;
    const targets=s.cities.filter(c=>factionsHostile(s,a.faction,c.owner)&&(s.campaign.scenarioId?c.owner!==a.faction:c.owner===playerFaction(s))).map(c=>({c,route:findCampaignRoute(s,a.travel?.to||a.location,c.id,a.faction)})).filter(x=>x.route);
    targets.sort((x,y)=>x.route.length-y.route.length||x.c.id.localeCompare(y.c.id));
    if(targets[0]){if(a.cityForce){const c=city(s,a.location);a.units=c.units.slice(0,10);c.units=c.units.slice(10);a.id=`a${s.nextId++}`;a.name=a.units[0].name+'军';a.supplyCapacity=armySupplyCapacity(a.units);a.supply=Math.min(c.grain,a.supplyCapacity);c.grain-=a.supply;delete a.cityForce;normalizeArmy(a);s.armies.push(a);}a.route=a.travel?[a.travel.to,...targets[0].route]:targets[0].route;a.target=targets[0].c.id;a.task='出征';}
  }
}
export function beginExecution(s){
  if(!isPlanning(s))return '当前不在战略筹划阶段';
  settleCourt(s);
  if(pendingCourt(s))return '请先处理君主事宜';
  beginHarvestTurn(s);
  for(const a of s.armies)if(a.detached&&!a.route.length)a.detached=false;
  consolidateCityArmies(s);generateDomesticOpportunities(s);
  updateVision(s);
  // The planning draft changes orders and ownership, never the physical road geometry.
  // Drop the geometry index before executing the plan. No routes or permissions are shared.
  runFactionPlanning(s,draft=>withRoadMetricQueries(draft,()=>{
   planPrisoners(draft);
   retainPaidStaff(draft);
   manageTreasuresAI(draft);
   if(draft.campaign.scenarioId){manageStrategicEconomy(draft);planStrategicAI(draft);}
   planDiplomaticAI(draft);beginDomesticTurn(draft);enemyOrders(draft);
  }));
  reconcileDomestic(s);s.campaign.phase='executing';updateCityBudgetAlerts(s);recordOfficerActivities(s);
  const resume=battleRecord(s,s.campaign.resumeId);
  if(canCommandCampaignBattle(s,resume)){s.campaign.focusId=resume.id;s.battle=resume.battle;resume.control='manual';}
  else if(resume){if(!resume.settled)resume.control='auto';s.campaign.resumeId=null;}
  s.campaign.lastNotice=s.campaign.allAI?`第 ${s.campaign.day} 天：各势力由 AI 办理本旬军政，观战继续。`:`第 ${s.campaign.day} 天：正在执行本旬命令。`;syncResources(s);return null;
}
function makeEncounter(s,attacker,defenders,cityId,kind,point){
  const previous=armyBattle(s,attacker.id);if(previous)return previous;
  const campId=defenders.find(a=>a.banditCampId)?.banditCampId;
  const postBattle=!campId&&kind==='field'&&!attacker.travel&&city(s,cityId).citySize==='small'&&factionsHostile(s,city(s,cityId).owner,attacker.faction);
  const defendingFaction=kind==='siege'||postBattle?city(s,cityId).owner:defenders[0]?.faction;
  defenders=defenders.filter(a=>a.faction===defendingFaction||supportsFaction(s,a,defendingFaction,attacker.faction));
  const proxy=newGame(s.seed+s.nextId*997);if(s.treasureDesigns)proxy.treasureDesigns=copy(s.treasureDesigns);if(s.campaign.scenarioId)Object.assign(proxy,nationalWorld(s.campaign.scenarioId));proxy.campaign={playerFaction:s.campaign.allAI?attacker.faction:playerFaction(s)};proxy.relationshipScores=copy(s.relationshipScores);proxy.relationshipTypes=copy(s.relationshipTypes);
  // Mobilization moves the garrison out of c.units. Preserve the watch
  // that actually protected residents when the siege began.
  const cityWatch=kind==='siege'?watchOfficers(city(s,cityId),s).length:0;
  if((kind==='siege'||postBattle)&&city(s,cityId).units.some(u=>!u.mission&&u.troops>0)){const c=city(s,cityId),guard={...cityForce({...c,units:c.units.filter(u=>!u.mission&&u.troops>0)}),id:`a${s.nextId++}`,name:c.name+(postBattle?'驻军':'守城军'),defense:true};delete guard.cityForce;guard.units.forEach((u,i)=>u.first=i<armyFrontlineCapacity(guard));c.grain=roundCampaignValue(c.grain-guard.supply);c.units=c.units.filter(u=>!guard.units.includes(u));s.armies.push(guard);defenders.push(guard);}
  if(kind==='siege')for(const u of defenders.flatMap(a=>a.units).filter(u=>u.troops>0&&!u.mission)){
    const appointment=assignmentFor(s,u.id);cancelDomestic(s,u.id,'参加守城');
    if(appointment){appointment.action=null;appointment.waiting='守城结束后继续任职';s.campaign.domestic.assignments.push(appointment);}
  }
  const members=[attacker,...defenders],human=s.campaign.allAI?null:playerFaction(s);
  const humanDefends=defenders.some(a=>a.faction===human||supportsFaction(s,a,human,attacker.faction))||kind==='siege'&&city(s,cityId).owner===human;
  const attackSide=s.campaign.allAI||attacker.faction===human||!humanDefends&&supportsFaction(s,attacker,human,defendingFaction)?0:1;
  const attackFaction=s.campaign.allAI?attacker.faction:attackSide===0?human:attacker.faction,defenseFaction=humanDefends?human:defendingFaction;
  proxy.armies=members.map(a=>({...copy(a),faction:a===attacker?attackFaction:defenseFaction,location:cityId,route:[],target:null}));
  const c=city(proxy,cityId),real=city(s,cityId);if(isJunction(proxy,cityId))Object.assign(c,{garrison:0,units:[]});c.owner=kind==='siege'?real.owner:attacker.faction;c.garrison=kind==='siege'?real.garrison:0;
  proxy.pending={attackerId:attacker.id,defenderIds:defenders.map(a=>a.id),cityId,origin:attacker.location,defenderFaction:defenseFaction||real.owner};
  startBattle(proxy,{deferEnemyDeployment:true});const b=proxy.battle,id=`campaign-battle-${s.nextId++}`;b.id=id;b.reinforcementCouncil=null;
  b.maxTicks=CAMPAIGN.stepsPerDay*CAMPAIGN.maxBattleDays;
  if(!b.sides[0].units.length&&attacker.faction!==playerFaction(s)&&real.owner!==playerFaction(s)&&kind==='siege'){
    // Engine's garrison side defaults to enemy for non-player factions.
    const guards=b.sides[1].units.filter(u=>u.armyId.startsWith('city:'));b.sides[1].units=b.sides[1].units.filter(u=>!guards.includes(u));
    b.sides[0].units=guards.map(u=>({...u,side:0,status:'reserve',x:-1,y:-1}));
  }
  b.sides[attackSide].faction=attackFaction;b.sides[1-attackSide].faction=defenseFaction||real.owner;
  const encounterFrom=attacker.travel?.from||attacker.location,encounterTo=attacker.travel?.to||cityId,encounterSite=kind==='siege'||!attacker.travel?cityId:null;
  b.terrain=campaignBattleTerrain(s,encounterFrom,encounterTo,{siteId:encounterSite});
  b.mapId=campaignBattleMapId(s,encounterFrom,encounterTo,{siteId:encounterSite,terrain:b.terrain});
  // Rebuild legal positions after selecting the map-derived terrain.
  for(const side of b.sides)for(const u of side.units){u.status='reserve';u.x=-1;u.y=-1;u.supplyPenalty=hungerPenalty(members.find(a=>a.id===u.armyId)||{hunger:0});}
  if(kind==='siege'){
    const side=1-attackSide;b.siege={attackerSide:attackSide,gate:{id:'siege-gate',name:'城门',type:'gate',side,x:side===0?1:12,y:4,hp:gateDurability(real).hp,maxHp:gateDurability(real).maxHp,source:{cityId:real.id,siteId:real.id,key:'walls'},initialHp:gateDurability(real).hp}};
  }
  b.buildingSiteId=!campId&&(kind==='siege'||isJunction(s,cityId)&&!attacker.travel)?cityId:null;
  if(b.buildingSiteId)b.buildings=campaignBattleBuildings(s,cityId,1-attackSide,b.sides.map(side=>side.faction));
  initializeBattleSlots(b,{aiSides:b.sides.map((side,i)=>isAIControlled(s,side.faction)?i:null).filter(i=>i!==null)});
  if(kind==='siege')b.domesticOpening={...siegeOpening(real,s.campaign.day,s),applied:false,side:1-attackSide};
  const r={id,name:postBattle?real.name+'野战':kind==='siege'?`${real.name}攻守战`:isJunction(s,cityId)&&!attacker.travel?`${real.name}${real.kind==='port'?'港口战':real.kind==='gate'?'关卡战':'遭遇战'}`:`${city(s,attacker.travel?.from||attacker.location).name}道遭遇战`,cityId,kind,point:copy(point),attackSide,cityWatch,armyIds:members.map(a=>a.id),armies:copy(members),startedDay:s.campaign.day,endedDay:null,control:'auto',awaiting:false,settled:false,battle:b,templates:{},snapshots:[],report:null};
  r.awaiting=canCommandCampaignBattle(s,r);
  if(postBattle)r.postBattle=true;
  if(campId){r.banditCampId=campId;r.name=banditCamp(s,campId).name+'讨伐战';banditCamp(s,campId).battleId=r.id;}
  // armyBattle suspends movement. Keep each column's own route, including
  // the current road segment and any raid beyond this encounter.
  for(const a of members)a.task='交战';
  r.replay={version:2,frames:[]};
  s.campaign.battles.push(r);initializeRetreatDestinations(s,r);captureDay(s,r);if(!r.awaiting)lockDeployment(b,{validateCount:false});recordCampaignFrame(r);
  log(s,`第 ${s.campaign.day} 天：${needsSiegeDefense(r)?`${real.name}敌军抵城，等待编制守军或放弃守城。`:`${r.name}爆发。`}`,'war');return r;
}
// Reuse the engine's legal terrain/slot placement without advancing time or intent.
function initializeBattleSlots(b,{aiSides=[1]}={}){for(const side of [0,1])if(!aiSides.includes(side))fillSlots(b,side,{ai:false});planBattleCouncilsAI(b,aiSides);}
function joinBattle(s,r,a){
  if(r.battle.sides.flatMap(x=>x.units).some(u=>u.status==='withdrawn'&&a.units.some(v=>v.id===u.id))){delete a.banditTarget;a.route=[];a.target=null;a.task='已撤离本场，外围待命';return;}
  if(r.armyIds.includes(a.id)||r.settled)return;
  const side=campaignBattleSide(s,r,a);if(side<0)return;
  const leader=a.units.find(u=>u.id===a.leader&&u.troops>0),advisor=a.units.find(u=>u.id===a.advisor&&u.troops>0);
  r.armies.push(copy(a));r.armyIds.push(a.id);r.battle.context[side===r.attackSide?'attackingIds':'defenderIds'].push(a.id);
  r.battle.sides[side].commanders.push(...armyCommanders(a));r.battle.sides[side].organizationCommanders.push(...armyCommanders(a));
  for(const source of a.units.filter(u=>u.troops>0))r.battle.sides[side].units.push({...combatUnit(source,a.id,side,a.morale),commandBonus:(leader?.leadership||0)/1000,advisorBonus:(advisor?.intellect||0)/1000,supplyPenalty:hungerPenalty(a),arrivalTick:r.battle.tick,wave:r.armyIds.length});
  if(isAIControlled(s,a.faction)||side===0&&r.control==='auto'){planArrivalAppointmentsAI(r.battle,side);syncEncounterAppointments(s,r);}
  a.task='交战';log(s,`第 ${s.campaign.day} 天：${a.name}抵达${r.name}，进入预备序列。`,'war');
  if(r.battle.deploymentLocked&&side===0&&canCommandCampaignBattle(s,r)&&!r.battle.sides[side].retreat){
    r.battle.reinforcementCouncil='pending';
    s.campaign.lastNotice=`${a.name}抵达${r.name}，可进入军议调整后备。`;
  }
}
const missingShips=(army,road)=>road.terrain==='water'&&army.units.some(u=>u.troops>0&&!u.equipment.ship);

// A raid is fought outside the post. Never fall through to occupation or
// substitute another camp founded on the same site after the last sighting.
function resolveRaid(s,a){
 const id=a.banditTarget,node=a.location;
 const ongoing=activeBattles(s).find(r=>r.banditCampId===id);
 if(ongoing&&campaignBattleSide(s,ongoing,a)>=0){joinBattle(s,ongoing,a);return;}
 const defenders=banditDefender(s,node,id);
 if(defenders){makeEncounter(s,a,[defenders],node,'field',armyPosition(s,a));return;}
 delete a.banditTarget;
 const route=city(s,a.homeCity)?.owner===a.faction&&findCampaignRoute(s,node,a.homeCity,a.faction);
 a.route=route||[];a.target=a.route.length?a.homeCity:null;
 a.task=a.target?'讨贼返城':'原地待命';
 log(s,a.name+'抵达'+city(s,node).name+'，'+(ongoing?'贼寨已在交战':'原寨已不在')+'，'+a.task+'。','war');
}
function moveArmies(s){
  const movements=[];
  for(const a of [...s.armies]){
    if(a.disbanded||armyBattle(s,a.id)||a.cooldownDay>s.campaign.day||!armyTroops(a))continue;
    if(!a.route.length){
      if(a.banditTarget&&a.location===a.target)resolveRaid(s,a);
      continue;
    }
    const next=a.travel?.to||a.route[0],owner=city(s,next)?.owner,withdrawal=a.diplomaticWithdrawal?.route.includes(next);
    if(a.banditTarget&&a.route.length>1&&!isJunction(s,next)&&owner!==a.faction&&!diplomaticPassage(s,a.faction,next,'military',null,a)){a.task='讨伐路线受阻，等待改令';continue;}
    if(owner&&owner!==a.faction&&owner!=='neutral'&&!factionsHostile(s,a.faction,owner)&&!withdrawal&&!diplomaticPassage(s,a.faction,next,'military',null,a)){a.task='等待军事通行许可';continue;}
    const road=chosenRoad(s,a.location,next,a.travel?(a.travel.road||'main'):a.roadPolicy);
    if(missingShips(a,road)){a.task='缺少船只，等待整备';continue;}
    if(!a.travel)a.travel={from:a.location,to:next,progress:0,road:road.id};
    const t=a.travel;t.terrain=road.terrain;const length=roadLength(s,t.from,t.to),before=t.progress;t.progress=Math.min(length,roundCampaignValue(t.progress+armyActionPoints(a)*length/road.cost));movements.push({a,before,after:t.progress,length});
    if(t.progress>before&&a.marchMode==='forced'){const rule=armyStrategicTrait(a,'forcedMarch')?.strategic;if(rule&&a.morale>=rule.minimum&&a.hunger===0)a.morale=Math.max(0,a.morale-rule.morale);if(!rule||a.morale<(rule?.minimum||40)||a.hunger>0){a.marchMode='normal';a.marchRestUntil=s.campaign.day+(rule?.recovery||2);}}
  }
  // Swept intervals catch head-on crossings even if neither ends at a city.
  for(let i=0;i<movements.length;i++)for(let j=i+1;j<movements.length;j++){
    const x=movements[i],y=movements[j];if(!factionsHostile(s,x.a.faction,y.a.faction)||armyBattle(s,x.a.id)||armyBattle(s,y.a.id)||!sameEdge(y.a.travel,x.a.travel.from,x.a.travel.to,x.a.travel.road||'main'))continue;
    const same=x.a.travel.from===y.a.travel.from,y0=same?y.before:x.length-y.before,y1=same?y.after:x.length-y.after;
    if((x.before-y0)*(x.after-y1)>0)continue;
    const denom=(x.after-x.before)-(y1-y0),time=denom?Math.max(0,Math.min(1,(y0-x.before)/denom)):0;
    const p=roundCampaignValue(x.before+(x.after-x.before)*time);x.a.travel.progress=p;y.a.travel.progress=same?p:x.length-p;
    makeEncounter(s,x.a,[y.a],x.a.travel.to,'field',armyPosition(s,x.a));
  }
  for(const m of movements){const a=m.a;if(armyBattle(s,a.id))continue;
    // An army reaches an ongoing battle along the same road, rather than joining remotely.
    const r=activeBattles(s).find(r=>r.armyIds.some(id=>{const target=campaignArmy(s,id);if(!target?.travel||!sameEdge(target.travel,a.travel.from,a.travel.to,a.travel.road||'main'))return false;const p=target.travel.from===a.travel.from?target.travel.progress:m.length-target.travel.progress;return p>=m.before-.01&&p<=m.after+.01;}));
    if(r&&campaignBattleSide(s,r,a)>=0){const target=r.armyIds.map(id=>campaignArmy(s,id)).find(x=>sameEdge(x?.travel,a.travel.from,a.travel.to,a.travel.road||'main'));a.travel.progress=target.travel.from===a.travel.from?target.travel.progress:m.length-target.travel.progress;joinBattle(s,r,a);continue;}
    // Stationary armies may be waiting in the middle of a road after combat.
    const defender=s.armies.find(e=>factionsHostile(s,e.faction,a.faction)&&!e.disbanded&&!armyBattle(s,e.id)&&e.cooldownDay<=s.campaign.day&&sameEdge(e.travel,a.travel.from,a.travel.to,a.travel.road||'main')&&liveSoldiers(s,e)>0&&(()=>{const p=e.travel.from===a.travel.from?e.travel.progress:m.length-e.travel.progress;return p>=m.before-.01&&p<=m.after+.01;})());
    if(defender){a.travel.progress=defender.travel.from===a.travel.from?defender.travel.progress:m.length-defender.travel.progress;makeEncounter(s,a,[defender],a.travel.to,'field',armyPosition(s,a));continue;}
    if(a.travel.progress<m.length)continue;
    const destination=a.travel.to;
    if(a.banditTarget&&a.route.length===1){
      a.location=destination;a.travel=null;a.route.shift();resolveRaid(s,a);continue;
    }
    const existing=activeBattles(s).find(r=>!r.banditCampId&&r.cityId===destination&&(r.kind==='siege'||r.postBattle||isJunction(s,destination)&&r.kind==='field'&&r.armies.every(a=>!a.travel)));
    if(existing&&campaignBattleSide(s,existing,a)<0){a.travel.progress=Math.max(0,m.length-.01);a.task=isJunction(s,destination)?'路口交战，外围待命':'围城外待命';continue;}
    a.location=destination;a.travel=null;a.route.shift();
    const friendlyArrival=s.cities.find(c=>c.id===destination&&c.owner===a.faction);if(friendlyArrival)admitCityWounded(friendlyArrival,a.units);
    if(existing&&campaignBattleSide(s,existing,a)>=0){joinBattle(s,existing,a);continue;}
    const defenders=s.armies.filter(e=>e!==a&&!e.banditCampId&&!e.travel&&e.location===destination&&factionsHostile(s,e.faction,a.faction)&&!armyBattle(s,e.id)&&armyTroops(e)>0);
    const c=city(s,destination);
    if(isJunction(s,destination)){
      if(defenders.length){makeEncounter(s,a,defenders,destination,'field',armyPosition(s,a));continue;}
      if(!a.route.length){a.target=null;a.task=({gate:'关卡驻守',port:'港口驻守'}[c.kind]||'府驻守');}
      continue;
    }
    // Give both controllers a real muster opportunity before declaring a city empty.
    if(isMainCity(c)&&factionsHostile(s,c.owner,a.faction)){
      const plan=siegeDefensePlan(s,c.id);
      if(plan.officerIds.length&&isAIControlled(s,c.owner)){
        const error=prepareDepartureUnits(s,c.id,plan.officerIds,plan.types,false,plan.troops,[],{},{scheduled:true,faction:c.owner});
        if(!error)log(s,`第 ${s.campaign.day} 天：${c.name}临时编制守军，调用${plan.men}预备兵、支用${plan.gold}金。`,'war');
      }else if(plan.officerIds.length&&isPlayerControlled(s,c.owner)&&!defenders.length&&!c.garrison&&!c.units.some(u=>!u.mission&&u.troops>0)){
        makeEncounter(s,a,defenders,destination,'siege',armyPosition(s,a));continue;
      }
    }
    // Walls alone cannot defend a city after the muster opportunity.
    if(defenders.length||factionsHostile(s,c.owner,a.faction)&&(c.garrison>0||c.units.some(u=>!u.mission&&u.troops>0))){makeEncounter(s,a,defenders,destination,isMainCity(c)&&factionsHostile(s,c.owner,a.faction)?'siege':'field',armyPosition(s,a));continue;}
    if(factionsHostile(s,c.owner,a.faction))occupyEmptyCity(s,c,a);
    if(c.owner===a.faction)admitCityWounded(c,a.units);
    if(c.owner===a.faction&&armyStrategicTrait(a,'resupplyStop')){const amount=Math.max(0,Math.min(a.supplyCapacity-a.supply,c.grain-cityFoodReserve(s,c)-plannedGrain(s,c.id)));a.supply+=amount;c.grain-=amount;}
    if(!a.route.length){a.target=null;a.task='驻守';delete a.diplomaticWithdrawal;}
  }
}
function occupyEmptyCity(s,c,a){
 const previous=c.owner,eventId=`occupation:${a.id}:${c.id}:${s.campaign.day}`,resources=settleCityCaptureResources(c);
 if(previous!=='neutral')applyWarDamage(c,'unopposed');
 c.owner=a.faction;recordOccupation(s,c,previous,eventId,[a],resources);noteTalentCityCapture(s,previous,c.owner,eventId);displaceCityOfficers(s,c.id,previous,eventId);processTalentDefeats(s,cancelDomestic);c.governor=null;reconcileDomestic(s);
}
export function needsSiegeDefense(r){
 return !!r&&r.kind==='siege'&&r.awaiting&&!r.settled&&r.battle.tick===0&&!r.battle.sides[1-r.attackSide].units.some(u=>u.hp>0);
}
export function relinquishSiegeDefense(s,id){
 const r=battleRecord(s,id),c=r&&city(s,r.cityId),a=r&&campaignArmy(s,r.armyIds[0]);
 if(!needsSiegeDefense(r)||c?.owner!==playerFaction(s)||s.campaign.allAI||!a)return '只能放弃尚未编制守军的己方守城军议';
 s.campaign.battles=s.campaign.battles.filter(b=>b.id!==id);
 for(const record of Object.values(s.campaign.vision.factions))record.battles=record.battles.filter(b=>b!==id);
 occupyEmptyCity(s,c,a);
 if(a.route.length)a.task=r.armies[0].task;
 else{a.target=null;a.task='驻守';}
 if(s.campaign.focusId===id){s.campaign.focusId=null;s.battle=null;}if(s.campaign.resumeId===id)s.campaign.resumeId=null;
 reconcileScouting(s);syncResources(s);updateVision(s);recordOfficerActivities(s);
 log(s,`第 ${s.campaign.day} 天：${c.name}放弃编制守军，敌军直接占领。`,'war');return null;
}
function captureDay(s,r){
  for(const u of r.battle.sides.flatMap(x=>x.units))if(!r.templates[u.id])r.templates[u.id]=copy(u);
  const data=copy(r.battle);
  data.sides.forEach(side=>side.units=side.units.map(u=>Object.fromEntries(Object.entries(u).filter(([key,value])=>key==='id'||JSON.stringify(value)!==JSON.stringify(r.templates[u.id][key])))));
  const snapshot={day:s.campaign.day,tick:r.battle.tick,data};
  const index=r.snapshots.findIndex(x=>x.day===snapshot.day);if(index>=0)r.snapshots[index]=snapshot;else r.snapshots.push(snapshot);
}
function archiveCampaignBattles(s){
  if(!s.campaign.scenarioId)return;
  const c=s.campaign,completed=c.battles.filter(r=>r.settled).sort((a,b)=>b.endedDay-a.endedDay||b.startedDay-a.startedDay),old=completed.slice(20);
  if(!old.length)return;
  const ids=new Set(old.map(r=>r.id));
  c.archive.push(...old.map(r=>({id:r.id,name:r.name,startedDay:r.startedDay,endedDay:r.endedDay,reason:r.report.reason,winner:r.report.winner===null?null:r.battle.sides[r.report.winner].faction})));
  c.archive.sort((a,b)=>b.endedDay-a.endedDay||a.id.localeCompare(b.id));c.archive=c.archive.slice(0,100);
  c.battles=c.battles.filter(r=>!ids.has(r.id));if(ids.has(c.resumeId))c.resumeId=null;
}
export function readDailySnapshot(r,day){
 const snapshot=r.snapshots.find(x=>x.day===day);
 if(!snapshot)return null;
 const b=copy(snapshot.data);
 // A foreign observation contains the current visible units in full.
 if(snapshot.data!==r.battle)for(const side of b.sides)side.units=side.units.map(u=>restoreRecordedUnit(r.templates[u.id],u));
 return b;
}
export function chooseEncounter(s,id,manual){
  if(s.campaign.allAI&&manual)return '观战时无法指挥战斗';
  const r=battleRecord(s,id);if(!r||r.settled||!r.awaiting)return '该遭遇已处理';
  if(!canCommandCampaignBattle(s,r))return '该战场由其他势力指挥，只能观战';
  if(needsSiegeDefense(r))return '本城尚无守军，请先编制守城部队，或选择放弃守城';
  r.awaiting=false;r.control=manual?'manual':'auto';
  if(manual){delegateCurrent(s);s.campaign.focusId=id;s.campaign.resumeId=id;s.battle=r.battle;}
  else {planBattleCouncilAI(r.battle,0);lockDeployment(r.battle,{validateCount:false});}
  return null;
}
function syncEncounterAppointments(s,r){
 for(const side of r.battle.sides)for(const event of side.appointmentEvents){const a=campaignArmy(s,event.armyId);if(!a)continue;
  for(const role of ARMY_ROLES){const c=side.commanders.find(c=>c.armyId===a.id&&c.role===role);if(c&&a.units.some(u=>u.id===c.id))a[role]=c.id;}
 }
}
export function appointEncounterRoles(s,armyId,roles,side=0){
 const r=activeBattles(s).find(r=>r.armyIds.includes(armyId));if(!r)return '本军团没有进行中的战场';
 if(side!==0||!canCommandCampaignBattle(s,r)||r.id!==s.campaign.focusId)return '只能任命当前指挥战场的己方军团';
 const error=appointBattleRoles(r.battle,armyId,roles,side);if(error)return error;
 syncEncounterAppointments(s,r);updateVision(s);return null;
}
function delegateCurrent(s){const r=battleRecord(s,s.campaign.focusId);if(r&&!r.settled){r.control='auto';if(r.battle.reinforcementCouncil==='open')r.battle.reinforcementCouncil=null;lockDeployment(r.battle,{validateCount:false});}s.campaign.focusId=null;s.battle=null;}
export function viewCampaignMap(s){delegateCurrent(s);s.campaign.resumeId=null;}
export function takeOverBattle(s,id){
  if(s.campaign.allAI)return '观战时无法指挥战斗';
  const r=battleRecord(s,id);if(!r||r.settled)return '这场战斗已结束，可查看战报';
  if(!battleVisible(s,r))return '该战场不在当前视野内';
  if(!canCommandCampaignBattle(s,r))return '该战场由其他势力指挥，只能观战';
  if(isPlanning(s))return '请先完成本旬战略操作并点击进行';
  if(r.awaiting)return chooseEncounter(s,id,true);
  const reinforcement=!!r.battle.reinforcementCouncil;
  delegateCurrent(s);r.control='manual';s.campaign.focusId=id;s.campaign.resumeId=id;s.battle=r.battle;
  if(reinforcement)r.battle.reinforcementCouncil='open';return null;
}
function prepareDay(s){
  const c=s.campaign;if(c.dayPrepared)return;closeDomesticApproval(s);
  updateCityBudgetAlerts(s);recordOfficerActivities(s);advanceDiplomacy(s);updateCaptives(s);updateVision(s);resolveStrategicOrders(s,{timedOnly:true});dailySupply(s);updateVision(s);
  const before=s.armies.filter(a=>!a.disbanded&&liveSoldiers(s,a)>0).map(a=>({id:a.id,faction:a.faction,location:a.location,travel:a.travel?{...a.travel}:null,route:[...a.route],roadPolicy:a.roadPolicy,speed:armyActionPoints(a)}));
  moveArmies(s);
  const traffic=before.map(old=>{const a=campaignArmy(s,old.id),t=old.travel||((a?.travel||a?.location!==old.location)&&old.route.length?{from:old.location,to:old.route[0],progress:0,road:chosenRoad(s,old.location,old.route[0],old.roadPolicy).id}:null);if(!t)return {faction:old.faction,location:old.location};const length=roadLength(s,t.from,t.to),p0=t.progress/length,p1=a?.travel?a.travel.progress/length:a?.location===t.to?1:p0;return {faction:old.faction,location:old.location,edge:{from:t.from,to:t.to,road:t.road||'main',p0,p1,until:p1>p0?Math.min(1,(p1-p0)*roadCost(s,t.from,t.to,t.road)/old.speed):1}};});
  for(const o of [...c.idle])if(o.destination&&!o.retreating&&advancePersonnel(s,o,traffic))talentArrived(s,o.unit.id);
  consolidateCityArmies(s);reconcileDomestic(s);reconcileScouting(s);continueDomesticWork(s);syncResources(s);c.dayPrepared=true;recordOfficerActivities(s);updateVision(s);
  for(const r of activeBattles(s))captureDay(s,r);
}
export function advanceCampaignStep(s){
  return runCampaignStep(s,false);
}
function runCampaignStep(s,wholeDay){
  if(pendingCourt(s))return {paused:true,court:true};
  if(s.campaign.allAI&&isPlanning(s))beginExecution(s);
  if(pendingArmyAppointments(s).length)return {paused:true,appointments:true};
  const c=s.campaign;if(c.phase!=='executing'||s.finished)return {paused:true};
  if(pendingDomesticProposals(s).length)return {paused:true,proposals:true};
  if(c.stepInDay===CAMPAIGN.stepsPerDay)return finishPreparedDay(s);
  if(!c.dayPrepared){
   prepareDay(s);settleCourt(s);
   if(pendingCourt(s))return {paused:true,court:true};
  }
  const battles=activeBattles(s);
  if(battles.some(r=>r.awaiting))return {encounter:true};
  if(battles.some(r=>r.battle.reinforcementCouncil))return {reinforcement:true};
  if(battles.some(r=>r.control==='manual'&&!r.battle.deploymentLocked))return {deployment:true};
  for(const r of battles){
    recordCampaignFrame(r);
    if(r.battle.domesticOpening?.applied&&!r.openingConsumed){const c=city(s,r.cityId);for(const key of ['intent','shield'])if(c.domestic.preparation[key]?.actionId===r.battle.domesticOpening[key+'Id'])c.domestic.preparation[key]=null;r.openingConsumed=true;}
    const aiSides=r.battle.sides.map((side,i)=>isAIControlled(s,side.faction)||i===0&&r.control==='auto'?i:null).filter(i=>i!==null);
    stepBattle(r.battle,{aiSides,pauseForReinforcements:canCommandCampaignBattle(s,r)});syncEncounterAppointments(s,r);dispatchWithdrawn(s,r);if(r.battle.result)settleEncounter(s,r);recordCampaignFrame(r);
  }
  reconcileScouting(s);
  const retreating=c.idle.some(o=>o.retreating);
  if(retreating)for(const o of [...c.idle])if(o.retreating&&advancePersonnel(s,o,[],1/CAMPAIGN.stepsPerDay))talentArrived(s,o.unit.id);
  if(c.battles.some(r=>!r.settled)||c.idle.some(o=>o.retreating))recordOfficerActivities(s,{all:false});
  c.stepInDay++;
  if(retreating)settleCourt(s);
  if(pendingCourt(s)){updateVision(s);return {paused:true,court:true};}
  if(c.stepInDay<CAMPAIGN.stepsPerDay){
   updateVision(s);
   // Only battles and retreats advance within a prepared day. After either
   // changes, run the next step's pause checks before considering a shortcut.
   if(!wholeDay||battles.length||retreating||hasFullDayChronicle(s))return {stepped:true};
  }
  return finishPreparedDay(s);
}
// A ruler decision at the last battle tick precedes all day-end work. A save
// at this boundary resumes here without advancing any battle a second time.
function finishPreparedDay(s){
  const c=s.campaign;
  c.stepInDay=0;c.dayPrepared=false;
  finishDomesticDay(s);advanceCommissionedProjects(s);advanceScouting(s);resolveStrategicOrders(s);
  for(const town of s.cities){const governor=cityGovernor(s,town);if(!governor||activeBattles(s).some(r=>r.kind==='siege'&&r.cityId===town.id))continue;const daily=Math.round((PROGRESSION.governorMinimum+(PROGRESSION.governor-PROGRESSION.governorMinimum)*governor.unit.politics/100)/10);settleOfficerMerit(s,governor.unit,{sourceId:`governor:${town.id}:${c.day}`,amount:daily,faction:town.owner,cityId:town.id,category:'domestic',reason:'治理城务'});}
  settleMeritCapacity(s);const boundary=isCampaignTurnEnd(c.day);if(boundary){finishTurn(s);if(c.scenarioId)settleRevolts(s);}
  recordOfficerActivities(s);updateVision(s);c.day++;activateScheduledScenarioPeople(s);settleCourt(s);syncResources(s);updateCityBudgetAlerts(s);recordOfficerActivities(s);
  for(const r of c.battles.filter(r=>!r.settled||r.endedDay===c.day-1))captureDay(s,r);
  archiveCampaignBattles(s);
  if(boundary)advanceBanditCamps(s);
  updateVision(s);
  const focused=battleRecord(s,c.focusId);if(focused&&!battleVisible(s,focused)){delegateCurrent(s);c.resumeId=null;}
  if(s.campaign.allAI){if(unifyingFaction(s))s.finished='victory';}
  else if(unifyingFaction(s)===playerFaction(s))s.finished='victory';else if(!factionHasMainCity(s,playerFaction(s)))s.finished='defeat';
  if(boundary){c.planningStocks=harvestStocks(s);c.phase='planning';c.resumeId=c.focusId;c.focusId=null;s.battle=null;c.lastNotice=c.allAI?`第 ${c.day} 天：新旬开始。`:`第 ${c.day} 天：新旬筹划。所有战场暂停，请处理内政与军令后点击进行。`;}
  if(pendingCourt(s))return {paused:true,court:true,dayEnded:true};
  return {dayEnded:true,planning:boundary&&!s.campaign.allAI,finished:s.finished};
}
export function advanceCampaignDay(s){
 // A resumed simulation can share a process with another campaign or the editor.
 return withOfficerLibrary(s.officerLibrary,()=>{
  const day=s.campaign.day;
  for(let i=0;i<CAMPAIGN.stepsPerDay+1&&s.campaign.day===day;i++){
   const result=runCampaignStep(s,true);
   if(result.paused||result.encounter||result.deployment||result.reinforcement)return result;
  }
  return {dayEnded:true};
 });
}
export function serializeCampaign(s){return JSON.stringify({...s,battle:null});}

export function validateCampaign(value){
 validateSaveHeader(value);
 return withOfficerLibrary(value.officerLibrary,()=>validateCampaignInCatalog(value));
}
function validateCampaignInCatalog(value){
  const fail=(ok,message='战略存档数据无效')=>{if(!ok)throw new Error(message);};
  const num=(x,max=Number.MAX_SAFE_INTEGER)=>Number.isFinite(x)&&x>=0&&x<=max;
  const integer=(x,max)=>Number.isSafeInteger(x)&&num(x,max);
  const c=value?.campaign;
  fail(c?.version===CAMPAIGN.version,'战略存档版本不兼容，请重新开始');
  if(c.scenarioDocument){const id=registerCustomScenario(c.scenarioDocument);fail(c.scenarioId===id,'剧本快照与存档不匹配');}
  if(c?.scenarioDocument)fail(JSON.stringify(value.officerLibrary||{format:'sango-officer-library',version:1,officers:[]})===JSON.stringify(c.scenarioDocument.officerLibrary),'剧本人物快照与存档不匹配');
  fail(!c?.scenarioId?.startsWith('custom-play:')||!!c.scenarioDocument,'自建剧本缺少开局快照');
  fail(c?.scenarioId===undefined||!!nationalScenario(c.scenarioId),'天下剧本无效');
  fail(typeof c.allAI==='boolean'&&(!c.allAI||!!c.scenarioId),'全 AI 观战状态无效');
  fail(!c.allAI||value.finished===null||value.finished==='victory'&&!!unifyingFaction(value),'全 AI 观战结束状态无效');
  fail(!c.allAI||c.battles.every(r=>r.control==='auto'&&!r.awaiting&&!r.battle.reinforcementCouncil)&&c.focusId===null&&c.resumeId===null,'全 AI 观战不能接管战场');
  fail(value.testScenario===undefined&&value.pending===null&&value.report===null,'战略存档状态不一致');
  validateRevolts(value,fail);
  validateCourt(value,fail);
  fail(typeof c.playerFaction==='string'&&(c.scenarioId?(c.allAI?campaignFactions(c):nationalScenario(c.scenarioId).factions).includes(c.playerFaction):c.playerFaction==='cao'),'玩家势力无效');
  if(c.scenarioId){const allowed=new Set([...campaignFactions(c),'neutral']);fail(value.cities?.every(x=>allowed.has(x.owner))&&value.armies?.every(a=>allowed.has(a.faction))&&c.idle?.every(o=>allowed.has(o.faction)),'剧本势力不匹配');}
  if(c.planningStocks!==undefined)fail(['gold','grain','manpower'].every(k=>Number.isFinite(c.planningStocks?.[k])&&c.planningStocks[k]>=0),'旬初库存无效');
  fail(integer(c.day)&&c.day>=1&&['planning','executing'].includes(c.phase)&&typeof c.dayPrepared==='boolean'&&integer(c.stepInDay,CAMPAIGN.stepsPerDay));
  const opening=c.scenarioDocument??nationalScenario(c.scenarioId);
  const startDay=opening?.month?scenarioStartDay({month:opening.month,day:opening.day??1}):undefined;
  fail(c.startDay===startDay&&c.day>=(startDay??1),'开局日期无效');
  fail(c.phase!=='planning'||isCampaignPlanningDay(c.day,c.startDay)&&!c.dayPrepared&&c.stepInDay===0,'战略筹划日期无效');
  fail(c.dayPrepared||c.stepInDay===0);fail(value.turn===campaignTurn(c.day),'旬与日期不一致');
  fail(Array.isArray(c.battles)&&c.battles.length<=1000&&Array.isArray(c.idle)&&c.idle.length<=Object.keys(OFFICER_BY_ID).length&&Array.isArray(c.turnReports)&&c.turnReports.length<=12);
  if(c.scenarioId)fail(Array.isArray(c.archive)&&c.archive.length<=100&&new Set(c.archive.map(r=>r.id)).size===c.archive.length&&c.archive.every(r=>typeof r.id==='string'&&typeof r.name==='string'&&r.name.length<100&&!/[<>]/.test(r.name)&&integer(r.startedDay,c.day)&&r.startedDay>0&&integer(r.endedDay,c.day)&&r.endedDay>=r.startedDay&&['撤退','击溃','久战收兵','城门失守','坚守成功','停战退兵'].includes(r.reason)&&(r.winner===null||Object.hasOwn(FACTIONS,r.winner))&&!c.battles.some(b=>b.id===r.id)),'归档战报无效');
  fail(Array.isArray(c.personnelEvents)&&c.personnelEvents.length<=100&&c.personnelEvents.every(e=>typeof e.id==='string'&&integer(e.day,c.day)&&OFFICER_BY_ID[e.officerId]&&typeof e.type==='string'&&typeof e.text==='string'),'人员动向记录无效');
  fail(typeof c.lastNotice==='string'&&c.lastNotice.length<1000&&c.turnReports.every(r=>integer(r.turn)&&Array.isArray(r.items)&&r.items.length<=value.cities.length*3&&r.items.every(x=>typeof x==='string'&&x.length<1000)));
  fail(value.armies.every(a=>validMarch(a,c.day)),'行军方式存档无效');
  // Core officer, map and combat validation remains shared with the real engine.
  fail(value.cities.every(c=>Array.isArray(c.units)&&c.units.length<=Object.keys(OFFICER_BY_ID).length&&num(c.hunger,5)&&integer(c.wounded)),'城内部队或伤兵池数据无效');
  const scenarioValidation=campaignSaveValidator(c.scenarioId);
  scenarioValidation.validate({...value,battle:null});
  const officerIds=new Set(),ids=new Set(value.armies.map(a=>a.id));
  const checkOfficer=u=>{validateOfficerMission(value,u);fail(city(value,u.homeCity),'武将归属地无效');fail(!officerIds.has(u.id),'武将重复');officerIds.add(u.id);};
  for(const a of value.armies){fail(!Object.hasOwn(a,'deputy')&&ARMY_ROLES.every(role=>a.units.some(u=>u.id===a[role])||a[role]===null&&(!!armyBattle(value,a.id)||pendingArmyAppointments(value).some(p=>p.armyId===a.id))),'军团任职无效');fail(a.retreatGroup===undefined||typeof a.retreatGroup==='string'&&a.retreatGroup.length<=100,'撤退编组无效');fail(a.cityForce===undefined&&(a.defense===undefined||a.defense===true&&activeBattles(value).some(r=>(r.kind==='siege'||r.postBattle)&&r.cityId===a.location&&r.armyIds.includes(a.id)))&&(a.defense||a.units.filter(u=>u.troops>0).length<=10),'军团须为实际出征或临时守城编组');fail(a.roadPolicy===undefined||['auto','main'].includes(a.roadPolicy),'道路选择无效');fail((!a.travel&&!a.route.length||a.units.filter(u=>u.troops>0).length<=10)&&integer(a.supply)&&integer(a.supplyCapacity)&&a.supply<=a.supplyCapacity&&num(a.hunger,5)&&integer(a.supplyIn)&&integer(a.cooldownDay)&&city(value,a.homeCity),'军团编制或粮草无效');a.units.forEach(checkOfficer);
    const original=armyBattle(value,a.id)?.armies.find(source=>source.id===a.id)||a;
    fail(a.units.filter(u=>u.first).length<=armyFrontlineCapacity(original),'军团首发超出容量');
    if(a.travel){const t=a.travel,road=campaignRoads(value,t.from,t.to).find(r=>r.id===(t.road||'main'));fail(road&&!missingShips(a,road)&&t.from===a.location&&num(t.progress,roadLength(value,t.from,t.to)),'行军位置无效');}
    if(a.banditTarget!==undefined)fail(c.bandits.camps.some(camp=>camp.id===a.banditTarget&&camp.nodeId===a.target)&&(a.route.length?a.route.at(-1)===a.target:a.location===a.target),'讨伐目标与路线不符');
    if(a.route.length){let from=a.location;for(const to of a.route){fail(value.roads.some(([x,y])=>x===from&&y===to||x===to&&y===from),'军令路线无效');from=to;}fail(!a.travel||a.route[0]===a.travel.to,'行军路线与位置不一致');}
    if(a.supplyLine)fail(city(value,a.supplyLine.source)&&Array.isArray(a.supplyLine.path)&&a.supplyLine.path.every(id=>city(value,id))&&num(a.supplyLine.distance)&&num(a.supplyLine.rate),'粮道无效');
  }
  for(const u of preparedUnits(value)){checkOfficer(u);validateSavedOfficer(u);}
  for(const o of c.idle){validatePersonnelJourney(value,o);checkOfficer(o.unit);fail(Object.hasOwn(FACTIONS,o.faction)&&city(value,o.location)&&integer(o.remainingDays)&&(o.retreating?o.remainingDays>0&&(!o.destination||city(value,o.destination)):!o.destination?o.remainingDays===0:city(value,o.destination)&&o.remainingDays>0),'武将调任状态无效');
    validateSavedOfficer(o.unit);
  }
  for(const town of value.cities){validateCityBudget(town,fail);validateCityPayroll(town,fail);for(const key of ['gold','grain','manpower'])fail(integer(town[key]),'城池资源须为非负整数');fail(num(town.order),'城池治安无效');fail(town.order<=100&&town.grain<=grainCapacity(town)&&gateDurability(town).hp<=gateDurability(town).maxHp);
    for(const key of ['farm','commerce','barracks','walls','granary'])fail(integer(town[key],buildingLimit(value,town,key))&&(isMainCity(town)||key==='granary'?town[key]>=1:key!=='walls'||town[key]===0),'设施等级无效');
    fail(town.pendingArmyGrain===undefined||integer(town.pendingArmyGrain)&&Number.isSafeInteger(town.grain+town.pendingArmyGrain),'待入仓军粮无效');
    fail(integer(town.drafted)&&integer(town.reliefTurn));
    fail(!town.project||(Object.hasOwn(PROJECTS,town.project.key)||town.project.key==='watchtower'&&town.project.mode==='repair')&&num(town.project.remaining,50)&&town.project.remaining>0,'建设队列无效');
    fail(town.governor===null||cityGovernor(value,town)||missionOfficer(value,town.governor)?.location===town.id,'太守任命无效');
  }
  const battleIds=new Set(),engaged=new Set();
  function checkBattle(r,b){
   const base=newGame();if(b.treasureDesigns)base.treasureDesigns=b.treasureDesigns;
   if(scenarioValidation.map){Object.assign(base,scenarioValidation.map);base.campaign={scenarioId:c.scenarioId,playerFaction:c.playerFaction};}
   const units=b.sides.flatMap(side=>side.units);
   base.armies=copy(r.armies).map(a=>{
    // An extinct faction's equipped originals are confiscated even while its
    // other battle is still running. Older daily snapshots keep the old loadout.
    if(c.talent.defeats[a.faction]&&!factionHasMainCity(value,a.faction))for(const source of a.units){
     const live=units.find(u=>u.id===source.id&&u.armyId===a.id);
     if(live)for(const id of equippedTreasureIds(source))if(!equippedTreasureIds(live).includes(id)&&treasureRecord(value,id)?.factionId!==a.faction)removeTreasureEquipment(source,id);
    }
    return {...a,faction:b.sides.find(side=>side.units.some(u=>u.armyId===a.id))?.faction||a.faction,supply:Math.ceil(a.supply),route:[],target:null};
   });
   base.relationshipScores=copy(b.relationshipScores);base.relationshipTypes=copy(b.relationshipTypes);base.pendingAppointments=[];base.battle=copy(b);scenarioValidation.validate(base);
   for(const u of units)fail(u.supplyPenalty===undefined||[0,.1,.2,.35].includes(u.supplyPenalty),'缺粮效果无效');
  }
  for(const r of c.battles){fail(r&&typeof r.id==='string'&&!battleIds.has(r.id)&&typeof r.name==='string'&&r.name.length<100&&['field','siege'].includes(r.kind)&&city(value,r.cityId)&&num(r.point?.x,1024)&&num(r.point?.y,1024));battleIds.add(r.id);
    if(r.postBattle)fail(r.kind==='field'&&city(value,r.cityId).citySize==='small'&&r.armies[0].location===r.cityId&&!r.armies[0].travel,'府野战地点无效');
    if(r.banditCampId){const camp=banditCamp(value,r.banditCampId);fail(camp&&camp.nodeId===r.cityId&&r.kind==='field'&&r.armies.some(a=>a.banditCampId===camp.id&&a.faction==='neutral'),'贼寨战斗来源无效');if(r.settled)fail(r.report?.banditResolved===true&&(!r.report.banditLoot||camp.receipt?.battleId===r.id&&JSON.stringify(r.report.banditLoot)===JSON.stringify(camp.receipt)),'贼寨结算凭据无效');}
    fail(r.kind==='siege'?validCityWatch(r.cityWatch):r.cityWatch===0,'战前守备记录无效');
    fail(integer(r.startedDay,c.day)&&r.startedDay>=1&&typeof r.settled==='boolean'&&typeof r.awaiting==='boolean'&&['auto','manual'].includes(r.control)&&[0,1].includes(r.attackSide));
    fail(Array.isArray(r.armyIds)&&new Set(r.armyIds).size===r.armyIds.length&&Array.isArray(r.armies)&&r.armies.length===r.armyIds.length&&r.armies.every(a=>r.armyIds.includes(a.id)));
    fail(r.settled?integer(r.endedDay,c.day)&&r.endedDay>=r.startedDay&&!!r.battle.result:r.endedDay===null);
    fail(r.settled||r.battle.tick===(c.day-r.startedDay)*CAMPAIGN.stepsPerDay+c.stepInDay,'战场日期与世界日期不一致');
    if(!r.settled&&!canCommandCampaignBattle(value,r))fail(r.control==='auto'&&!r.awaiting&&!r.battle.reinforcementCouncil&&c.focusId!==r.id&&c.resumeId!==r.id,'无权指挥该战场');
    fail(r.control!=='manual'||r.settled||c.focusId===r.id||c.phase==='planning'&&c.resumeId===r.id,'亲自指挥状态不一致');
    if(r.settled)fail(validArmyAppointmentChanges(r.report?.appointments,r.armies,{units:r.battle.sides.flatMap(side=>side.units),originals:r.armies}),'战后任命记录无效');
    if(r.settled)fail(r.report&&r.report.winner===r.battle.result.winner&&r.report.reason===r.battle.result.reason&&Array.isArray(r.report.stats)&&r.report.stats.length===2&&r.report.stats.every(x=>Object.hasOwn(FACTIONS,x.faction)&&['initial','remaining','wounded','killed','escaped'].every(k=>integer(x[k]))&&(x.retainedWounded===undefined||integer(x.retainedWounded,x.wounded+(r.woundedCapture?.received||0)))&&x.initial===x.remaining+x.wounded+x.killed+x.escaped)&&Array.isArray(r.report.growth),'战果记录无效');
    if(r.settled)fail(validWoundedCapture(r)&&JSON.stringify(r.report.woundedCapture)===JSON.stringify(r.woundedCapture),'战后伤兵接收记录无效');
    if(!r.settled)fail(r.woundedCapture===undefined,'未结束战斗不能接收伤兵');
    if(!r.settled)for(const id of r.armyIds){fail((ids.has(id)||r.battle.sides.flatMap(x=>x.units).filter(u=>u.armyId===id).every(u=>u.retreatDispatched))&&!engaged.has(id),'军团重复参战或丢失');engaged.add(id);}
    fail(r.battle.id===r.id&&r.battle.cityId===r.cityId&&Array.isArray(r.snapshots)&&r.snapshots.length<=c.day+1&&r.templates&&typeof r.templates==='object');checkBattle(r,r.battle);validateBattleBuildingSources(value,r,fail);
    let day=0;for(const snap of r.snapshots){fail(integer(snap.day,c.day)&&snap.day>day&&snap.day>=r.startedDay&&snap.tick===snap.data?.tick,'每日快照日期无效');day=snap.day;checkBattle(r,readDailySnapshot(r,snap.day));}
    fail(!r.awaiting||r.battle.tick===0&&!r.battle.deploymentLocked,'已开战不能重新配置');
    validateCampaignRecording(r,fail);
    fail([null,'pending','open'].includes(r.battle.reinforcementCouncil),'援军军议状态无效');
    fail(!r.battle.reinforcementCouncil||!r.settled&&!r.awaiting&&r.battle.deploymentLocked&&r.battle.sides[0].faction===playerFaction(value)&&r.battle.sides[0].units.some(u=>u.arrivalTick!==undefined),'援军军议状态无效');
    fail(r.battle.reinforcementCouncil!=='open'||r.control==='manual'&&c.focusId===r.id,'援军军议接管状态无效');
  }
  fail(c.focusId===null||battleIds.has(c.focusId)&&!battleRecord(value,c.focusId).settled&&battleRecord(value,c.focusId).control==='manual'&&c.phase==='executing','接管状态无效');
  fail(c.resumeId===null||battleIds.has(c.resumeId));
  fail(value.gold===value.cities.filter(c=>c.owner===playerFaction(value)).reduce((n,c)=>n+c.gold,0),'金库汇总不一致');
  fail(value.grain===Math.floor(value.cities.filter(c=>c.owner===playerFaction(value)).reduce((n,c)=>n+c.grain,0)),'粮仓汇总不一致');
  validateTreasures(value,fail);validateDomestic(value);validateStipends(value,fail);validateDiplomacy(value);validateStrategicOrders(value);validateOfficerActivities(value);validateVision(value);validateBandits(value,fail);validateScouting(value);fail(validScoutLesson(c),'首旬侦察目标无效');if(c.scenarioId)validateStrategicAI(value);
  fail(validCouncilRecord(value),'议事厅方针无效');
  restoreReportedWounds(value);
  value.battle=c.focusId?battleRecord(value,c.focusId).battle:null;return value;
}
