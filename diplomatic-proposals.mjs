import {envoyIntroduction,envoyPromise,opportunityReceipt,opportunitySource,useOpportunity} from './city-opportunities.mjs';
import {runCoordinatedAction} from './ai-policy/action-runtime.mjs';
import {balanceOfPower,levyPartner,recentTruce} from './diplomatic-balance.mjs';
import {BALANCE_TERMS as B} from './data/design/diplomacy-rules.mjs';
import {isMainCity} from './city-classification.mjs';
import {isCampaignPlanning,nextCampaignPlanningDay} from './ai-turn.mjs';
import {diplomaticActionUnlocked,diplomaticTradeMultiplier,diplomaticAccessError,isPeaceCession,mutualPortDefense} from './diplomatic-access.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {diplomaticProposalLabel,negotiatorName} from './diplomatic-labels.mjs';
import {diplomaticRate,diplomaticFee,envoyMethod,proposedGift,purchaseLot} from './diplomatic-traits.mjs';
import {ENVOY_TERMS,DIPLOMACY_RULES as R,DIPLOMACY_AI as AI,DIPLOMACY_CITY_EXCHANGE as EXCHANGE,DIPLOMACY_WORK as WORK,DIPLOMACY_DIRECTIONS as DIRECTIONS,DIPLOMACY_GOALS as GOALS,DIPLOMACY_ACTIONS as ACTIONS} from './data/design/diplomacy-rules.mjs';
import {armySupplyCapacity} from './army-supply.mjs';
import {availableForDiplomaticMission} from './ai-policy/diplomatic-handoff.mjs';
import {PROGRESSION} from './progression.mjs';
import {settleOfficerMerit} from './campaign-merit.mjs';
import {withPlanningQueries} from './planning-queries.mjs';
import {diplomaticAssignment,diplomaticPair,passageContract,diplomaticClauses,activeDiplomaticClause,factionsHostile,clausePreventsWar,diplomaticProtection,militaryAidRestricted,diplomaticAssetReserve} from './diplomacy-relations.mjs';
import {FACTIONS} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {playerFaction,isAIControlled,isPlayerControlled} from './player-faction.mjs';
import {servingPeople} from './serving-people.mjs';
import {factionLord} from './talent-core.mjs';
import {addCityGold,grainCapacity} from './city-resources.mjs';
import {isJunction,cityRoads,mapNode as town} from './road-network.mjs';
import {assignmentFor,pendingDomesticOrder,cityFoodReserve,reservedMen} from './domestic-state.mjs';
import {cancelDomestic} from './domestic-appointments.mjs';
import {plannedOfficer,plannedGrain,plannedCargo} from './strategic-intent.mjs';
import {armyBattle} from './campaign-state.mjs';
import {ransomCost} from './officer-fates.mjs';
import {recordOfficerActivities} from './officer-activity.mjs';
import {factionStrategicProfile} from './ai-policy/faction-assessment.mjs';
import {strategicTravelDays} from './ai-policy/force-assessment.mjs';
import {cityForce} from './city-units.mjs';
import {staffingOfficer} from './strategic-staffing.mjs';
import {cachedRead} from './read-query-scope.mjs';
import {intelligenceWorld,cityIntelligence,dispatchOffers} from './strategic-vision.mjs';
import {STRATEGIC_PLANNING_RULES as PLANNING} from './data/design/strategic-planning-rules.mjs';
import {diplomaticRoute,routeDays,beginMission,beginReturn} from './diplomatic-travel.mjs';
import {emit,closePendingReports} from './diplomatic-operations.mjs';

import {submissionOutlook,submissionClauses,confirmSubmission,validSubmission,submissionError,assessSubmission} from './diplomatic-submission.mjs';
import {settleSubmission} from './submission-settlement.mjs';

// Envoy assignment, candidate evaluation and bilateral approval use the same legal proposal rules.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const factions=s=>Object.keys(s.campaign.diplomacy.policies).filter(f=>s.cities.some(c=>c.owner===f));
const awayOnOrders=o=>!!(o.army||o.destination||o.unit.mission);
export function lordCity(s,faction){const id=factionLord(s,faction),o=servingPeople(s).get(id);return o&&!awayOnOrders(o)?s.cities.find(c=>c.id===o.location&&c.owner===faction):null;}
export function diplomaticResources(s,faction,cityId=null,excludeDiplomacyId=null){const c=cityId?town(s,cityId):lordCity(s,faction),p=s.campaign.diplomacy.policies[faction];return {city:c?.owner===faction?c:null,gold:c?.owner===faction?Math.max(0,c.gold-Math.max(c.budget.goldReserve,p?.goldReserve||0)-diplomaticAssetReserve(s,faction,'gold',c.id,excludeDiplomacyId)):0,grain:c?.owner===faction?Math.max(0,Math.floor(c.grain-Math.max(p.grainReserve,cityFoodReserve(s,c,20))-plannedGrain(s,c.id,{excludeDiplomacyId}))):0,manpower:c?.owner===faction?Math.max(0,Math.floor(c.manpower-reservedMen(c)-p.manpowerReserve-plannedCargo(s,c.id,'manpower',{excludeDiplomacyId}))):0};}
export function setDiplomaticBudget(s,values,{faction=playerFaction(s),scheduled=false}={}){if(s.finished||!scheduled&&(s.campaign.allAI||s.campaign.phase!=='planning')||!s.campaign.diplomacy.policies[faction])return '须在筹划阶段调整预算';const limits={feeBudget:10000,goldReserve:1000000,grainReserve:100000,manpowerReserve:30000};if(!values||Object.keys(values).some(k=>!Object.hasOwn(limits,k)||!Number.isSafeInteger(values[k])||values[k]<0||values[k]>limits[k]))return '外交预算无效';Object.assign(s.campaign.diplomacy.policies[faction],values);return null;}

function shared_setDiplomaticGoal(s,goal,target=null,{faction=playerFaction(s),scheduled=false}={}){if(!GOALS[goal]||!s.campaign.diplomacy.policies[faction]||target&&(target===faction||!factions(s).includes(target)))return '外交目标无效';if(s.finished||!scheduled&&(s.campaign.allAI||s.campaign.phase!=='planning'))return '须在筹划阶段调整方向';if(target&&goal!=='auto'){const error=diplomaticAccessError(s,{factions:[faction,target],goal,clauses:[]});if(error)return error;}Object.assign(s.campaign.diplomacy.policies[faction],{goal,target});return null;}
export function diplomaticOfficerCandidates(s,faction,direction){
 const def=DIRECTIONS[direction];if(!def)return [];
 return [...servingPeople(s).values()].filter(o=>o.faction===faction&&!o.army&&!o.destination&&availableForDiplomaticMission(s,o.unit)&&o.unit.id!==factionLord(s,faction)&&!s.cities.some(c=>c.governor===o.unit.id)&&!pendingDomesticOrder(s,o.unit.id)&&!plannedOfficer(s,o.unit.id)).map(o=>({...o,score:diplomaticRate(o.unit,direction)*50-(assignmentFor(s,o.unit.id)?.action?AI.activeWorkCost:assignmentFor(s,o.unit.id)?AI.occupationCost:0),work:assignmentFor(s,o.unit.id)})).sort((a,b)=>b.score-a.score||a.unit.id.localeCompare(b.unit.id));
}
function shared_assignDiplomat(s,officerId,direction,{faction=playerFaction(s),choice=null,scheduled=false}={}){
 if(choice!==null&&!['now','after'].includes(choice))return {error:'执行时机无效'};
 if(!scheduled&&s.campaign.phase!=='planning')return {error:'须在筹划阶段委任'};
 const o=diplomaticOfficerCandidates(s,faction,direction).find(o=>o.unit.id===officerId);if(!o)return {error:'请选择没有军团任务的驻城武将'};
 if(o.work?.action&&choice===null)return {confirmation:{officerId,direction,name:o.unit.name,work:o.work.action.key}};
 const d=s.campaign.diplomacy;let a=diplomaticAssignment(s,officerId);
 if(a?.projectId)return {error:'已有外交项目，须先完成或召回'};
 const wait=choice==='after'&&o.work?.action?o.work.action.id:null;
 if(a?.direction===direction&&a.waitAction===wait)return {applied:true,changed:false};
 const previousDirection=a?.direction??null;
 if(!wait)cancelDomestic(s,officerId,'改任外交');
 if(!a){
  a={id:d.nextId++,version:1,officerId,faction,direction,homeCity:o.location,projectId:null,waiting:'等待评估',nextDay:s.campaign.day,waitAction:wait,waitChoice:choice||'after'};
  d.assignments.push(a);
 }else{
  // Saves from before appointment revisions used version 1 for the original receipt.
  Object.assign(a,{version:(a.version??1)+1,direction,waitAction:wait,waitChoice:choice||'after',nextDay:s.campaign.day});
 }
 const role=previousDirection&&previousDirection!==direction?`由${DIRECTIONS[previousDirection].name}改任`:'负责';
 const timing=wait?'，完成当前事务后赴任':previousDirection===direction?'，立即赴任':'';
 emit(s,{id:`appointment-${a.id}`,version:a.version,factions:[faction],sites:{[faction]:o.location},officerId},'appointment',
  `${o.unit.name}${role}${DIRECTIONS[direction].name}${timing}。`,{result:{previousDirection,direction,waitAction:wait}});
 recordOfficerActivities(s);return {applied:true,changed:true};
}

function knownFactionTroops(view,cities,faction){
 let troops=0;
 const dated=new Map();
 for(const c of cities){
  for(const u of c.units)troops+=u.troops;
  if(!c.observedArmies?.length)continue;
  const {day}=cityIntelligence(view,c.id);
  for(const a of c.observedArmies){
   const prior=dated.get(a.id);
   if(!prior||day>prior.day)dated.set(a.id,{day,troops:a.troops});
  }
 }
 // A column can appear in several dated city reports and later be seen on the road.
 for(const a of view.armies){
  if(a.faction!==faction||a.disbanded)continue;
  troops+=a.units.reduce((sum,u)=>sum+u.troops,0);
  dated.delete(a.id);
 }
 for(const a of dated.values())troops+=a.troops;
 return troops;
}
export function context(s,f,observer=f,settlementId=null,exclude=null){
 const view=intelligenceWorld(s,observer),known=observer===f?lordCity(s,f):view.cities.find(c=>c.owner===f&&c.units.some(u=>u.id===factionLord(s,f)));
 // A signed agreement discloses its settlement cities to its participants.
 // Keep that factual contact without revealing another faction's agreements
 // or looking up the ruler's current hidden position.
 const confirmed=s.campaign.diplomacy.contracts.filter(p=>p.factions.includes(observer)&&p.factions.includes(f)&&Number.isInteger(p.signedDay)&&p.signedDay<=s.campaign.day).reduce((latest,p)=>!latest||p.signedDay>latest.signedDay||p.signedDay===latest.signedDay&&p.id>latest.id?p:latest,null);
 const seat=confirmed?.sites[f]||s.campaign.diplomacy.contacts[f],contact=view.cities.find(c=>c.id===seat&&c.owner===f),c=known||contact;
 // Foreign reserves and internal commitments are private, even when its city
 // stocks have been observed. Offers use observed inventory; signing rechecks
 // the actual participants' resources through the common contract rules.
 const unknown=!!c&&!cityIntelligence(s,c.id,observer).data;
 // Unknown quantities are bounded requests to negotiate, never claims that
 // inventory exists. Only an actual meeting can validate the foreign offer.
 const r=observer===f?diplomaticResources(s,f,settlementId,exclude):{city:c,gold:c?(unknown?R.loanAmount:Math.max(0,c.gold-R.goldReserve)):0,grain:c?(unknown?R.grainBatch:Math.max(0,c.grain-R.grainReserve)):0,manpower:c?(unknown?R.manpowerReserve:Math.max(0,c.manpower-R.manpowerReserve)):0};
 const cities=view.cities.filter(c=>c.owner===f);
 const garrisons=cities.filter(c=>(c.observedOwner??c.owner)===f);
 const threats=view.armies.filter(a=>a.faction!==f&&!a.disbanded&&factionsHostile(s,f,a.faction)&&cities.some(c=>a.travel?.to===c.id||a.location===c.id||view.roads.some(([x,y])=>x===c.id&&y===(a.travel?.to||a.location)||y===c.id&&x===(a.travel?.to||a.location))));
 return {...r,faction:f,cities,militaryComplete:observer===f||garrisons.length===cities.length&&garrisons.every(c=>!!cityIntelligence(s,c.id,observer).data),power:knownFactionTroops(view,garrisons,f),pressure:threats.reduce((n,a)=>n+a.units.reduce((t,u)=>t+u.troops,0),0),threats,shortGrain:r.city?Math.max(0,Math.max(R.grainReserve,cityFoodReserve(view,r.city,30))+(observer===f?plannedGrain(s,r.city.id):0)-r.city.grain):0};
}
export const leg=(kind,from,to,details={})=>({kind,from,to,...details});
export function mutual(kind,a,b,duration){return [leg(kind,a,b,{duration}),leg(kind,b,a,{duration})];}
function deployOptions(s,f,enemy,recipient,defendCity=null,home=null){
 if(militaryAidRestricted(s,f,recipient))return [];
 const options=[];for(const c of s.cities.filter(c=>c.owner===f)){
  const own=!!home,orders=home||s;
  if(!own&&!cityIntelligence(s,c.id,s.campaign.playerFaction).visible)continue;
  const units=c.units.filter(u=>u.troops>0&&(!own||u.id!==c.governor&&!u.mission&&!u.scouting&&!envoyMethod(u,'negotiation').relief
    &&!staffingOfficer(orders,u.id)&&!diplomaticAssignment(orders,u.id)&&!assignmentFor(orders,u.id)?.action&&!pendingDomesticOrder(orders,u.id)&&!plannedOfficer(orders,u.id))&&u.id!==factionLord(orders,f));
  // Retain a real defender and never advertise more than one legal army.
  const guard=own?c.units.filter(u=>u.troops>0&&!u.mission&&!u.scouting&&!plannedOfficer(orders,u.id)).length:units.length;
  const usable=units.sort((a,b)=>b.leadership-a.leadership||a.id.localeCompare(b.id)).slice(0,Math.min(own?2:4,Math.max(0,guard-1)));
  if(!usable.length||c.grain<(own?plannedGrain(orders,c.id):0)+armySupplyCapacity(usable)+cityFoodReserve(orders,c))continue;
  const target=(defendCity?[defendCity]:s.cities.filter(t=>t.owner===enemy)).map(t=>({t,path:diplomaticRoute(s,c.id,t.id,f,recipient,'military')})).filter(x=>x.path).sort((a,b)=>routeDays(s,c.id,a.path)-routeDays(s,c.id,b.path)||a.t.id.localeCompare(b.t.id))[0];if(!target)continue;
  const days=strategicTravelDays(s,{...cityForce(c),units:usable,leader:usable[0].id},target.path);if(days*2+R.militaryServiceDays+R.militaryGraceDays>R.maximumDuration)continue;
  options.push({cityId:c.id,targetId:target.t.id,enemy,officerIds:usable.map(u=>u.id),troops:usable.reduce((n,u)=>n+u.troops,0),days,route:target.path,task:defendCity?'defend':'attack'});
 }return options.sort((a,b)=>a.days-b.days||b.troops-a.troops);
}
const hasRenewal=(s,old,c,exclude=null)=>s.campaign.diplomacy.contracts.some(p=>p.id!==exclude&&p.status==='signed'&&!p.failure&&p.clauses.some(x=>x.renews===old&&x.kind===c.kind&&x.from===c.from&&x.to===c.to&&['waiting','active'].includes(x.status)));
function cityExchange(view,ours,theirs){
 // Only public roads and this faction's dated ownership projection are used.
 // Each side must gain actual connections to its retained territory.
 if([ours,theirs].some(x=>x.cities.filter(isMainCity).length<EXCHANGE.minimumMainCities))return null;
 const edges=cityRoads(view),neighbors=id=>edges.flatMap(([a,b])=>a===id?[b]:b===id?[a]:[]);
 const available=x=>x.cities.filter(c=>c.id!==x.city.id&&!c.units.some(u=>u.mission)&&!view.campaign.battles.some(b=>!b.settled&&b.cityId===c.id));
 const pairs=[];
 for(const c of available(ours))for(const t of available(theirs)){
  if(!cityIntelligence(view,t.id,ours.faction).visible)continue;
  const links=(id,owner)=>neighbors(id).filter(n=>n!==c.id&&n!==t.id&&town(view,n)?.owner===owner).length;
  const ownGain=links(t.id,ours.faction)-links(c.id,ours.faction),otherGain=links(c.id,theirs.faction)-links(t.id,theirs.faction);
  if(ownGain>=EXCHANGE.minimumConnectionGain&&otherGain>=EXCHANGE.minimumConnectionGain)pairs.push({c,t,ownGain,otherGain,gain:ownGain+otherGain});
 }
 return pairs.sort((a,b)=>b.gain-a.gain||a.c.id.localeCompare(b.c.id)||a.t.id.localeCompare(b.t.id))[0]||null;
}
const cityValue=(city,seat=null)=>(isMainCity(city)?AI.cityBaseValue:AI.smallCityBaseValue)+(city?.commerce||0)*500+(city?.farm||0)*300+(city?.walls||0)*200+(city?.gold||0)+(city?.grain||0)*R.grainPrice+(city?.manpower||0)*R.manpowerPrice+(city?.id===seat?3000:0);
function cityConnectionGain(view,p,f){
 const incoming=p.clauses.filter(c=>c.kind==='city'&&c.to===f),outgoing=p.clauses.filter(c=>c.kind==='city'&&c.from===f),traded=new Set(p.clauses.filter(c=>c.kind==='city').map(c=>c.cityId));
 if(!incoming.length&&!outgoing.length)return 0;
 const edges=cityRoads(view),links=id=>edges.filter(([a,b])=>a===id&&!traded.has(b)&&town(view,b)?.owner===f||b===id&&!traded.has(a)&&town(view,a)?.owner===f).length;
 return incoming.reduce((n,c)=>n+links(c.cityId),0)-outgoing.reduce((n,c)=>n+links(c.cityId),0);
}
function cityExchangeTerms(ours,theirs,pair,multiplier){
 const ownValue=cityValue(pair.c),otherValue=cityValue(pair.t),ownGain=pair.ownGain*AI.cityConnectionValue,otherGain=pair.otherGain*AI.cityConnectionValue;
 const clauses=[leg('city',ours.faction,theirs.faction,{cityId:pair.c.id}),leg('city',theirs.faction,ours.faction,{cityId:pair.t.id})];
 const ask=Math.ceil(Math.max(0,otherValue*multiplier-ownValue-otherGain)/100)*100;
 if(ask>0){if(ask>ours.gold||otherValue+ownGain<ownValue+ask)return null;clauses.push(leg('gold',ours.faction,theirs.faction,{amount:ask}));}
 else {const demand=Math.ceil(Math.max(0,ownValue-otherValue-ownGain)/100)*100;if(demand>0){if(demand>theirs.gold||ownValue+otherGain<(otherValue+demand)*multiplier)return null;clauses.push(leg('gold',theirs.faction,ours.faction,{amount:demand}));}}
 return clauses;
}
const enemyPressure=(x,other)=>x.threats.filter(a=>a.faction===other).reduce((n,a)=>n+a.units.reduce((t,u)=>t+u.troops,0),0);
function peaceCessionCity(view,ours,theirs){
 // Land is considered only against the actual enemy applying severe pressure.
 // A quiet opening or a distant third-party war never supplies this reason.
 if(enemyPressure(ours,theirs.faction)<Math.max(1,ours.power)*AI.cessionPressureRatio||ours.cities.filter(isMainCity).length<EXCHANGE.minimumMainCities)return null;
 const edges=cityRoads(view),neighbors=id=>edges.flatMap(([a,b])=>a===id?[b]:b===id?[a]:[]);
 return ours.cities.filter(c=>c.id!==ours.city.id&&!c.units.some(u=>u.mission)&&!view.campaign.battles.some(b=>!b.settled&&b.cityId===c.id)&&ours.cities.some(t=>t.id!==c.id&&isMainCity(t))&&neighbors(c.id).some(id=>town(view,id)?.owner===theirs.faction)).sort((a,b)=>cityValue(a)-cityValue(b)||a.id.localeCompare(b.id))[0]||null;
}
// The goal picker and the envoy planner must agree on who can pursue each goal.
export const diplomaticGoalsByDirection=Object.freeze({
 friendship:Object.freeze(['friendship','intelligence']),
 commerce:Object.freeze(['buyGrain','sellGrain','manpower','trade','funding']),
 negotiation:Object.freeze(['renew','prisoners','peace','submission','contain','balance','alliance','aid','border','withdraw','terminate'])
});
export function diplomaticCandidates(s,a){
 return withPlanningQueries(s,()=>readDiplomaticCandidates(s,a));
}
// One table render can share the public candidate shortlist, but fee, travel
// and work time belong to the individual. Do not run bilateral acceptance here.
function visitPlan(s,c,u,direction,work){
 return envoyIntroduction(s,c,u,work.days,diplomaticFee(work.fee,u,direction),diplomaticRate(u,direction));
}
export function envoyOutlook(s,a,u,cache=new Map()){
 const promise=envoyPromise(u,a.direction),method=envoyMethod(u,a.direction),key=JSON.stringify([a.faction,a.homeCity,a.direction,method]);
 if(!cache.has(key))cache.set(key,diplomaticCandidates(s,a)[0]);
 const pick=cache.get(key);
 if(!pick){
  const work=a.direction==='negotiation'?WORK.peace:WORK.resource;
  return {method:method.label,style:method.short,promise,reference:true,days:Math.ceil(work.days/diplomaticRate(u,a.direction)),fee:diplomaticFee(work.fee,u,a.direction)};
 }
 const work=visitPlan(s,town(s,a.homeCity),u,a.direction,diplomaticWork(pick.clauses)),fee=work.fee;
 const introSource=work.lead&&opportunitySource(work.lead),routeIntro=work.lead?.viaTech==='taxation';
 const introEffect=work.lead&&((routeIntro?'借助商税法可':'')+(work.unit==='gold'?'省'+work.amount+'金':'洽谈省'+work.amount+'天'));
 const days=Math.ceil(work.days/diplomaticRate(u,a.direction)),travel=routeDays(s,a.homeCity,pick.path);
 const date=nextCampaignPlanningDay(s.campaign.day+travel+days);
 const gift=pick.clauses.find(c=>c.gift),grain=pick.clauses.find(c=>c.kind==='grain');
 const terms=gift?`拟赠${gift.amount}金`:pick.goal==='buyGrain'&&grain?`拟购${grain.amount}粮`:GOALS[pick.goal];
 const introduction=work.lead&&{people:work.lead.people,unit:work.unit,amount:work.amount};
 return {method:method.label,style:method.short,promise,introduction,introEffect,introSource,routeIntro,terms,other:FACTIONS[pick.other].name,days,travel,fee,date};
}
// All ownership here comes from one ruler's political map. Re-evaluate
// independently at the other court, including loss of a common frontier.
export function commonFront(s,faction,other){
 return cachedRead(s,'common-front',faction+':'+other,()=>{
  const view=intelligenceWorld(s,faction),cities=new Map(view.cities.map(c=>[c.id,c])),size=new Map(),near=new Map();
  for(const c of view.cities)if(isMainCity(c))size.set(c.owner,(size.get(c.owner)||0)+1);
  function border(a,b){
   if(!a||!b||a.owner===b.owner||![faction,other].includes(a.owner)||b.owner==='neutral')return;
   if(!near.has(a.owner))near.set(a.owner,new Set());
   near.get(a.owner).add(b.owner);
  }
  for(const [a,b] of cityRoads(view)){border(cities.get(a),cities.get(b));border(cities.get(b),cities.get(a));}
  const danger=context(s,faction).threats;
  return [...(near.get(faction)||[])].filter(enemy=>enemy!==other&&near.get(other)?.has(enemy)&&
   factionsHostile(s,faction,enemy)&&factionsHostile(s,other,enemy)&&size.has(enemy))
   .map(enemy=>({enemy,weight:size.get(enemy),urgent:danger.some(a=>a.faction===enemy)}))
   .filter(x=>x.urgent||x.weight>=Math.max(2,size.get(faction)||1))
   .sort((a,b)=>Number(b.urgent)-Number(a.urgent)||b.weight-a.weight||a.enemy.localeCompare(b.enemy));
 });
}
// An exposed partner can accept a voluntary contingent without disclosing
// its garrison. Only the donor's officers and food enter the estimate.
function alliedRelief(s,view,ours,theirs,shared,travel){
 const f=ours.faction,other=theirs.faction,enemy=shared.enemy;
 if(factionsHostile(s,f,other)||ours.shortGrain||ours.threats.length)return null;
 const own=ours.cities.filter(isMainCity).length,ally=theirs.cities.filter(isMainCity).length;
 if(own<=ally||shared.weight<Math.max(4,own+ally))return null;
 const border=new Set();
 for(const [x,y] of cityRoads(view)){
  if(town(view,x)?.owner===enemy)border.add(y);
  if(town(view,y)?.owner===enemy)border.add(x);
 }
 const [force]=theirs.cities.filter(t=>border.has(t.id)).flatMap(t=>deployOptions(view,f,enemy,other,t,s))
  .filter(a=>a.days+R.militaryServiceDays+R.militaryGraceDays<=180)
  .sort((a,b)=>a.days-b.days||b.troops-a.troops);
 if(!force)return null;
 const duration=Math.min(R.alliedServiceDays,180-force.days-R.militaryGraceDays);
 const permit={officerIds:force.officerIds,troopCap:force.troops,duration:force.days*2+duration+R.militaryGraceDays};
 const deadline=s.campaign.day+travel+WORK.alliance.days+force.days+R.militaryGraceDays;
 return [leg('militaryPass',other,f,{...permit,route:force.route}),leg('station',other,f,{...permit,cityId:force.targetId}),
  leg('deploy',f,other,{...force,deadline,duration})];
}
function readDiplomaticCandidates(s,a){
 const view=intelligenceWorld(s,a.faction),strategy=s.campaign.ai?.factions[a.faction]?.strategy;
 const f=a.faction,ours=context(s,f),policy=s.campaign.diplomacy.policies[f],domain=diplomaticGoalsByDirection[a.direction],goals=domain.includes(policy.goal)?[policy.goal]:domain,options=[];
 if(!ours.city)return options;
 const balance=balanceOfPower(s,f);
 const method=envoyMethod(servingPeople(s).get(a.officerId)?.unit,a.direction);
 for(const other of factions(view).filter(t=>t!==f&&(!policy.target||policy.target===t))){const theirs=context(s,other,f);if(!theirs.city)continue;const path=diplomaticRoute(view,a.homeCity,theirs.city.id,f,other);if(!path)continue;
  if(s.campaign.diplomacy.proposals.some(p=>p.factions.includes(f)&&p.factions.includes(other)&&['outbound','negotiating','pending','approved'].includes(p.status)))continue;
  const recent=(goal,days)=>[...s.campaign.diplomacy.proposals,...s.campaign.diplomacy.contracts].some(p=>
   p.goal===goal&&p.factions.includes(f)&&p.factions.includes(other)&&(p.signedDay??p.createdDay)>s.campaign.day-days);
  for(const goal of goals){if(!diplomaticActionUnlocked(s,f,other,goal))continue;let clauses=[],priority=0;const grain=Math.floor(Math.min(R.grainBatch,goal==='buyGrain'?theirs.grain:ours.grain,goal==='buyGrain'?grainCapacity(ours.city)-ours.city.grain:grainCapacity(theirs.city)-theirs.city.grain)/100)*100;
   if(goal==='buyGrain'&&(policy.goal!=='auto'||ours.shortGrain>0)){
    const lot=purchaseLot(method,grain,ours.gold,diplomaticTradeMultiplier(s,f,other)),gold=Math.ceil(lot*R.grainPrice);
    if(lot>=ENVOY_TERMS.minimumGrain&&ours.gold>=gold){clauses=[leg('gold',f,other,{amount:gold}),leg('grain',other,f,{amount:lot})];priority=30+ours.shortGrain/100;}
   }
   if(goal==='sellGrain'&&grain>=500&&(policy.goal!=='auto'||ours.gold<R.goldReserve*2||theirs.shortGrain>0)){const gold=Math.ceil(grain*R.grainPrice);if(theirs.gold>=gold){clauses=[leg('grain',f,other,{amount:grain}),leg('gold',other,f,{amount:gold})];priority=30+(theirs.shortGrain>0?15:0);}}
   if(goal==='manpower'&&theirs.manpower>=1000&&ours.gold>=300&&(policy.goal!=='auto'||ours.manpower<1500)){clauses=[leg('gold',f,other,{amount:300}),leg('manpower',other,f,{amount:1000})];priority=35;}
   if(goal==='friendship'&&ours.gold>=R.gift&&(s.campaign.diplomacy.relations[diplomaticPair(f,other)]||0)<95){clauses=[leg('gold',f,other,{amount:proposedGift(method,s.campaign.diplomacy.relations[diplomaticPair(f,other)]||0,ours.gold),gift:true})];priority=25-(s.campaign.diplomacy.relations[diplomaticPair(f,other)]||0)/10;}
   if(goal==='prisoners'){const captive=s.campaign.domestic.people.find(p=>p.status==='CAPTIVE'&&p.fate?.originalFaction===f&&p.fate.captor===other&&!p.diplomaticLock);if(captive){const counterpart=s.campaign.domestic.people.find(p=>p.status==='CAPTIVE'&&p.fate?.originalFaction===other&&p.fate.captor===f&&!p.diplomaticLock);clauses=[leg('prisoner',other,f,{officerId:captive.id})];if(counterpart&&diplomaticActionUnlocked(s,f,other,'exchange'))clauses.push(leg('prisoner',f,other,{officerId:counterpart.id}));else if(ours.gold>=ransomCost(captive))clauses.push(leg('gold',f,other,{amount:ransomCost(captive)}));else clauses=[];priority=70;}}
   if(goal==='submission'){
    const offer=submissionOutlook(s,view,ours,theirs);
    if(offer.error)continue;
    clauses=submissionClauses(s,f,other,theirs.cities);priority=95;
   }
   if(goal==='balance'&&balance.leader){
    const pair=levyPartner(s,f,other);
    if(!pair||pair.payer===f&&ours.gold<B.subsidy+B.reserveAfterGrant)continue;
    const duration=B.pledgeDays;
    clauses=[leg('gold',pair.payer,pair.recipient,{amount:B.subsidy}),
     ...(factionsHostile(s,f,other)?[leg('peace',f,other,{duration})]:[]),...mutual('nonaggression',f,other,duration),
     ...mutual('restrictAid',f,other,duration).map(c=>({...c,enemy:pair.leader}))];
    // A signed promise is effective only after the real payment has cleared.
    for(const c of clauses.slice(1))c.after=[1];
    priority=74;
   }
   if(goal==='peace'&&balance.duel&&!peaceCessionCity(view,ours,theirs)){
    if(!balance.counts.has(other)||!factionsHostile(s,f,other)||recentTruce(s,f,other)||recent(goal,40)||ours.gold<B.indemnity)continue;
    if(policy.goal==='auto'&&!ours.pressure&&!ours.shortGrain&&strategy?.goal?.kind!=='recover')continue;
    const duration=B.armisticeDays;
    clauses=[leg('gold',f,other,{amount:B.indemnity}),leg('peace',f,other,{duration,after:[1]}),
     ...mutual('nonaggression',f,other,duration).map(c=>({...c,after:[1]}))];
    priority=62;
   }else if(goal==='peace'&&factionsHostile(s,f,other)&&(policy.goal!=='auto'||ours.pressure>ours.power*.3)){
    clauses=[leg('peace',f,other,{duration:method.days}),...mutual('nonaggression',f,other,method.days)];
    const city=peaceCessionCity(view,ours,theirs),cession=city&&[leg('city',f,other,{cityId:city.id}),...clauses.map(c=>({...c,after:[1]}))];
    if(cession&&evaluateDiplomaticProposal(s,{factions:[f,other],goal,clauses:cession},f).approve)clauses=cession;
    else if(ours.power<theirs.power&&ours.gold>=300)clauses.push(leg('gold',f,other,{amount:300}));
    priority=50+ours.pressure/Math.max(1,ours.power)*25;
   }
   if(goal==='trade'&&!factionsHostile(s,f,other)&&!diplomaticClauses(s).some(({p,c})=>c.kind==='trade'&&p.factions.includes(f)&&p.factions.includes(other)&&activeDiplomaticClause(s,p,c))){clauses=[leg('trade',f,other,{duration:90,resource:'grain',quota:R.grainBatch*3,unitPrice:R.grainPrice}),...mutual('tradePass',f,other,90)];priority=20;}
   if(goal==='funding'&&theirs.gold>=R.loanAmount&&(policy.goal==='funding'||ours.gold<R.loanAmount)&&!s.campaign.diplomacy.contracts.some(p=>p.factions.includes(f)&&p.clauses.some(c=>c.kind==='gold'&&c.from===f&&c.deferred&&c.status==='waiting'))){clauses=[leg('gold',other,f,{amount:R.loanAmount}),leg('gold',f,other,{amount:Math.ceil(R.loanAmount*(1+R.loanFee)),deferred:true,dueOffset:R.loanDays})];priority=35;}
   if(goal==='intelligence'&&!recent(goal,40)&&(policy.goal==='intelligence'||!factionsHostile(s,f,other))){
    const foe=factions(view).filter(e=>e!==f&&e!==other&&factionsHostile(s,f,e)&&factionsHostile(s,other,e))
     .map(enemy=>({enemy,report:dispatchOffers(s,f,enemy)[0]})).filter(x=>x.report)
     .sort((a,b)=>b.report.day-a.report.day||b.report.troops-a.report.troops)[0];
    if(foe){clauses=[leg(goal,f,other,{enemy:foe.enemy}),leg(goal,other,f,{enemy:foe.enemy})];priority=42;}
   }
   if(goal==='renew'){const old=s.campaign.diplomacy.contracts.find(p=>p.status==='signed'&&p.goal!=='balance'&&(!balance.duel||p.clauses.some(c=>c.kind==='trade')&&!p.clauses.some(c=>c.kind==='nonaggression'))&&p.factions.includes(f)&&p.factions.includes(other)&&p.clauses.some(c=>['nonaggression','alliance','trade'].includes(c.kind)&&c.status==='active'&&!hasRenewal(s,p.id,c)&&c.untilDay-s.campaign.day<=R.renewalLeadDays+routeDays(s,a.homeCity,path)));if(old){clauses=old.clauses.filter(c=>['peace','nonaggression','alliance','trade','envoyPass','tradePass','militaryPass','station','restrictAid'].includes(c.kind)&&c.status==='active'&&!hasRenewal(s,old.id,c)).map(c=>{const {id,after,...approved}=JSON.parse(old.signedTerms).clauses.find(x=>x.id===c.id);return {...approved,startDay:Math.max(s.campaign.day+1,c.untilDay+1),renews:old.id};});priority=65;}}
   if(goal==='terminate'&&policy.goal==='terminate'){const old=s.campaign.diplomacy.contracts.find(p=>p.status==='signed'&&p.factions.includes(f)&&p.factions.includes(other));if(old){clauses=[leg('terminate',f,other,{contractId:old.id})];priority=30;}}
   if(goal==='withdraw'&&policy.goal==='withdraw'){const foreign=view.armies.find(a=>a.faction===other&&!a.travel&&ours.cities.some(c=>c.id===a.location)&&!armyBattle(view,a.id)),home=foreign&&theirs.cities.map(c=>({c,path:diplomaticRoute(view,foreign.location,c.id,other,f,'military')})).find(x=>x.path);if(home){clauses=[leg('withdraw',other,f,{armyId:foreign.id,targetId:home.c.id,deadline:s.campaign.day+strategicTravelDays(view,foreign,home.path)+30}),leg('militaryPass',f,other,{route:[foreign.location,...home.path],duration:60,armyIds:[foreign.id]})];priority=40;}}
   const enemy=[...new Set(ours.threats.map(a=>a.faction))].find(e=>e!==other&&factionsHostile(s,other,e));
   if((goal==='alliance'||goal==='contain')&&!recent(goal,60)&&!diplomaticProtection(s,f,other)){
    const shared=commonFront(s,f,other)[0];
    if(!shared||goal==='contain'&&policy.goal==='auto'&&diplomaticActionUnlocked(s,f,other,'alliance'))continue;
    const duration=goal==='contain'?60:180,foe=shared.enemy;
    clauses=[...mutual('nonaggression',f,other,duration),...mutual('restrictAid',f,other,duration).map(c=>({...c,enemy:foe}))];
    if(factionsHostile(s,f,other))clauses.unshift(leg('peace',f,other,{duration}));
    if(goal==='alliance')clauses.push(leg('alliance',f,other,{duration,enemy:foe}));
    priority=(goal==='alliance'?55:38)+(shared.urgent?15:0);
   }
   if(goal==='aid'&&(enemy||policy.goal!=='auto')){const foe=enemy||factions(view).find(e=>![f,other].includes(e)&&factionsHostile(s,f,e)&&factionsHostile(s,other,e));if(foe){const defend=goal==='aid'&&ours.threats.length?ours.cities.find(c=>ours.threats.some(a=>a.travel?.to===c.id||a.location===c.id)):null,force=deployOptions(view,other,foe,f,defend)[0];if(force){const permissionDays=Math.max(R.militaryBaseDuration,force.days*2+R.militaryServiceDays+R.militaryGraceDays);clauses=[...mutual('nonaggression',f,other,permissionDays),leg('militaryPass',f,other,{route:force.route,duration:permissionDays,officerIds:force.officerIds,troopCap:force.troops}),leg('deploy',other,f,{...force,deadline:s.campaign.day+routeDays(s,a.homeCity,path)+WORK.military.days+force.days+R.militaryGraceDays,duration:R.militaryServiceDays}),leg('restrictAid',other,f,{enemy:foe,duration:permissionDays})];if(defend)clauses.push(leg('station',f,other,{cityId:defend.id,officerIds:force.officerIds,troopCap:force.troops,duration:permissionDays}));else clauses.push(leg('spoils',other,f,{enemy:foe,cityId:force.targetId}));if(factionsHostile(s,f,other))clauses.unshift(leg('peace',f,other,{duration:90}));if(!factionsHostile(s,other,foe))clauses.push(leg('declare',other,f,{enemy:foe}));if(ours.gold>=500)clauses.push(leg('gold',f,other,{amount:500,milestone:'arrival'}));if(ours.grain>=2000&&grainCapacity(theirs.city)-theirs.city.grain>=2000)clauses.push(leg('grain',f,other,{amount:2000}));priority=45+ours.pressure/Math.max(1,ours.power)*20;}}}
   if(goal==='border'&&policy.goal==='border'){const pair=cityExchange(view,ours,theirs);if(pair){clauses=cityExchangeTerms(ours,theirs,pair,diplomaticTradeMultiplier(s,f,other))||[];priority=30;}}
   if(!clauses.length)continue;
   const multiplier=diplomaticTradeMultiplier(s,f,other);
   if(['buyGrain','sellGrain','manpower','prisoners','funding'].includes(goal))for(const c of clauses)if(c.kind==='gold'&&!c.gift)c.amount=c.from===f?Math.ceil(c.amount*multiplier):goal==='sellGrain'?Math.floor(c.amount/multiplier):c.amount;
   if(diplomaticAccessError(s,{factions:[f,other],goal,clauses}))continue;
   // Peace serves recovery or another front. A safe unification direction
   // should not be locked forever by automatic protective renewals.
   const focus=strategy?.victory?.focus,focusOwner=focus&&town(view,focus.targetCity)?.owner;
   if(isAIControlled(s,f)&&policy.goal==='auto'&&goal==='renew'&&strategy?.victory?.status==='active'&&focusOwner===other&&ours.pressure===0&&ours.shortGrain===0&&strategy.goal?.kind!=='recover'&&clauses.some(c=>['peace','nonaggression','alliance'].includes(c.kind)))continue;
   const deployment=clauses.find(c=>c.kind==='deploy');if(deployment){for(const c of clauses)if(['gold','grain'].includes(c.kind))c.aid=true;const available=ours.grain-clauses.filter(c=>c.kind==='grain'&&c.from===f).reduce((n,c)=>n+c.amount,0);if(deployment.task==='defend'&&deployment.targetId===ours.city.id&&available>=1000)clauses.push(leg('supply',f,other,{amount:1000,deploymentId:'proposed',duration:60}));}
   const preference=isAIControlled(s,f)&&strategy?.neighbors[other]?.mode==='peace'&&['peace','renew'].includes(goal)?PLANNING.peacePriority:0;
   const score=priority+preference-routeDays(s,a.homeCity,path)*AI.routeDayCost;options.push({goal,other,clauses,path,targetCity:theirs.city.id,priority,score,reason:goal==='submission'?'趁强弱悬殊，遣使劝降':GOALS[goal]});
   if(goal==='alliance'&&method.relief){
    const relief=alliedRelief(s,view,ours,theirs,commonFront(s,f,other)[0],routeDays(s,a.homeCity,path));
    if(relief)options.push({goal,other,clauses:[...clauses,...relief],path,targetCity:theirs.city.id,priority:priority+1,score:score+1,reason:'结盟并派兵协防共同战线'});
   }
  }
 }return options.sort((a,b)=>b.score-a.score||a.other.localeCompare(b.other)||a.goal.localeCompare(b.goal));
}

export function evaluateDiplomaticProposal(s,p,faction){
 const x=context(s,faction,faction,p.sites?.[faction]),other=p.factions.find(f=>f!==faction),y=context(s,other,faction),view=intelligenceWorld(s,faction);let benefit=0,cost=0;const reasons=[];
 if(p.goal==='submission'){
  if(p.factions[0]===faction)x.gold=diplomaticResources(s,faction,p.sites[faction],p.id).gold;
  return assessSubmission(s,p,x,y);
 }
 const profile=factionStrategicProfile(s,faction),grainValue=R.grainPrice*clamp((x.shortGrain+R.grainReserve)/Math.max(R.grainReserve,x.grain),AI.grainLowValue,AI.grainHighValue),goldValue=x.gold<AI.scarceGoldThreshold?AI.scarceGoldValue:1;
 // Peace, alliance and mutual pledges can all cover the same pair of factions.
 if(p.clauses.some(c=>clausePreventsWar(c,other,faction))){
  const styleWeight=profile.style==='cautious'?AI.cautiousPeaceWeight:profile.style==='bold'?AI.boldPeaceWeight:1;
  benefit+=(AI.peaceBaseValue+x.pressure/Math.max(1,x.power)*AI.pressurePeaceValue)*styleWeight;
 }
 if(x.pressure===0&&p.clauses.some(c=>clausePreventsWar(c,faction,other))){
  const goal=s.campaign.ai?.factions[faction]?.strategy.goal;
  if(y.militaryComplete&&x.power>y.power*AI.superiorityRatio||goal?.kind==='capture'&&goal.targetFaction===other)cost+=AI.peaceOpportunityCost;
 }
 for(const c of p.clauses){const incoming=c.to===faction,outgoing=c.from===faction;if(!incoming&&!outgoing)continue;let value=0;
  if(c.kind==='gold')value=c.amount*(c.deferred?1:goldValue)*(c.deferred&&incoming?1/(1+c.dueOffset/AI.loanDiscountDays):1);
  if(c.kind==='grain')value=c.amount*grainValue;
  if(c.kind==='manpower')value=c.amount*R.manpowerPrice*(x.manpower<1500?1.5:.8);
  if(c.kind==='city')value=cityValue(town(view,c.cityId),x.city?.id);
  if(c.kind==='prisoner'){const prisoner=s.campaign.domestic.people.find(t=>t.id===c.officerId);value=prisoner?ransomCost(prisoner)*(incoming?1.4:1):0;}
  if(c.kind==='intelligence')value=incoming?120:65;
  if(['gold','grain','manpower','city','prisoner','intelligence'].includes(c.kind)){if(incoming)benefit+=value;if(outgoing)cost+=value;continue;}
  if(c.kind==='alliance')benefit+=c.enemy&&factionsHostile(s,faction,c.enemy)?AI.allianceEnemyValue:AI.allianceOtherValue;
  if(c.kind==='trade')benefit+=80;
  if(c.kind==='deploy'){
   if(incoming)benefit+=c.troops*AI.aidValuePerTroop;
   if(outgoing){
    const forward=c.task==='defend'&&p.clauses.some(x=>x.kind==='alliance'&&x.enemy===c.enemy)&&commonFront(s,faction,other).some(x=>x.enemy===c.enemy);
    cost+=c.troops*AI.aidCostPerTroop+c.days*(forward?AI.alliedDayCost:AI.aidDayCost);
    benefit+=factionsHostile(s,faction,c.enemy)?c.troops*AI.sharedEnemyPerTroop:0;
   }
  }
  if(c.kind==='declare'&&outgoing)cost+=200;
  if(c.kind==='restrictAid'&&outgoing)cost+=120;
 }
 const pledge=p.clauses.find(c=>c.kind==='restrictAid'&&c.from===faction);
 if(pledge&&(p.goal==='alliance'||!p.clauses.some(c=>c.kind==='deploy'))){
  const relevant=commonFront(s,faction,other).some(x=>x.enemy===pledge.enemy);
  if(p.goal==='balance'){
   const pair=levyPartner(s,faction,other,p.id);
   if(!pair||pair.leader!==pledge.enemy||pair.payer===faction&&(x.gold<B.subsidy+B.reserveAfterGrant||x.shortGrain>0))
    return {score:-1,benefit:0,cost,approve:false,reason:'均势已变或本方粮饷不足'};
   if(pair.payer===faction){
    // Keeping a second hostile border open is worth more than a short personal truce.
    benefit+=B.subsidy*2;reasons.push('助饷保住牵制强敌的另一条战线');
   }
  }
  if(!relevant)return {score:-1,benefit:0,cost,approve:false,reason:'本方已无共同受威胁的边境'};
  benefit+=110;reasons.push('合力防备'+FACTIONS[pledge.enemy].name);
 }
 if(p.goal==='peace'&&balanceOfPower(s,faction).duel&&p.factions[0]===faction&&
  (x.pressure||x.shortGrain||s.campaign.ai?.factions[faction]?.strategy?.goal?.kind==='recover')){
  benefit+=B.indemnity;reasons.push('用军费换取短期休整');
 }
 const connection=cityConnectionGain(view,p,faction)*AI.cityConnectionValue;if(connection>0)benefit+=connection;else cost-=connection;
 if(isPeaceCession(p)&&p.clauses.some(c=>c.kind==='city'&&c.from===faction))benefit+=enemyPressure(x,other)*AI.cessionPeaceValuePerTroop;
 if(p.goal==='friendship'&&p.factions[0]===faction)benefit+=p.clauses.filter(c=>c.gift&&c.from===faction).reduce((sum,c)=>sum+c.amount,0)*AI.giftBenefit*goldValue;
 const credit=s.campaign.diplomacy.credit[other]??100;let hash=2166136261;for(const ch of `${profile.lordId}:${p.goal}:${other}`)hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;
 const multiplier=faction!==p.factions[0]?diplomaticTradeMultiplier(s,faction,other):1;
 const uncertainty=(hash/4294967295*2-1)*(1-profile.judgment/100)*AI.judgmentError,score=Math.round(benefit*(1+uncertainty)*clamp(credit/100,AI.creditFloor,1)-cost*multiplier);
 reasons.push(x.shortGrain>0?'君主城口粮不足':x.pressure>0?'边境受敌军威胁':'维持资源与合作条件');
 return {score,benefit:Math.round(benefit),cost:Math.round(cost),reason:reasons.join('；'),style:profile.style,judgment:profile.judgment,approve:score>=R.aiMinimumScore};
}
export const terms=p=>JSON.stringify({version:p.version,sites:p.sites,clauses:p.clauses});

export function cityTransferError(s,p,requester=null){
 const spoils=new Set(p.signedTerms?JSON.parse(p.signedTerms).clauses.filter(c=>c.kind==='spoils').map(c=>c.id):[]);
 const clauses=p.clauses.filter(c=>c.kind==='city'&&!spoils.has(c.id)&&!['done','failed'].includes(c.status));if(!clauses.length)return null;
 for(const f of p.factions){const outgoing=clauses.filter(c=>c.from===f);
  const foreign=requester&&f!==requester,world=foreign?intelligenceWorld(s,requester):s,main=world.cities.filter(c=>c.owner===f&&isMainCity(c));
  const minimum=isPeaceCession(p)&&!outgoing.length?1:EXCHANGE.minimumMainCities;
  if(main.length<minimum||!main.some(c=>!outgoing.some(x=>x.cityId===c.id)))return '交城方须至少两座主城，且双方须保留原有主城';
  const seat=foreign?p.sites[f]:lordCity(s,f)?.id;
  if(outgoing.some(c=>c.cityId===p.sites[f]||c.cityId===seat))return '君主驻城不能用于换城';
 }
 return null;
}
export function clauseError(s,p,{signing=false,inherited=false,requester=null}={}){
 if(!Array.isArray(p.clauses)||!p.clauses.length||p.clauses.length>60)return '外交条款无效';
 if(!validSubmission(s,p))return '劝降须单独议定全境及安置费';
 if(p.goal==='submission'){
  const [f,g]=p.factions;
  if(p.status==='outbound'&&!s.campaign.diplomacy.proposals.includes(p)){
   const ours=context(s,f),theirs=context(s,g,f);
   const {error}=submissionOutlook(s,intelligenceWorld(s,f),ours,theirs);
   if(error)return error;
   if(theirs.cities.length!==p.clauses[1].territory.length||theirs.cities.some(t=>!p.clauses[1].territory.includes(t.id)))return '须按已知全境出使';
  }
  const problem=submissionError(s,p,requester,context(s,g,requester||g),context(s,f,requester||f));
  if(problem)return problem;
 }
 if(!inherited){const accessError=diplomaticAccessError(s,p);if(accessError)return accessError;}
 if(p.clauses.some(c=>c.kind==='city')&&p.goal!=='border'&&!isPeaceCession(p))return '只有调整边境或割地停战方案可以主动交城';
 if(isPeaceCession(p)){const cities=p.clauses.filter(c=>c.kind==='city');if(p.clauses.some(c=>['peace','nonaggression'].includes(c.kind)&&cities.some(t=>!c.after?.includes(t.id))))return '割地停战须先完成城池交付，再生效停战承诺';}
 if(!inherited&&p.goal==='balance'){
  for(const f of requester?[requester]:p.factions){
   const pair=levyPartner(s,f,p.factions.find(x=>x!==f),p.id),payment=p.clauses[0];
   if(!pair||payment.kind!=='gold'||payment.from!==pair.payer||payment.to!==pair.recipient||payment.amount!==B.subsidy||
      payment.gift||payment.deferred||!p.clauses.slice(1).every(c=>c.duration===B.pledgeDays&&c.after?.includes(payment.id))||
      !p.factions.every(a=>p.clauses.some(c=>c.kind==='restrictAid'&&c.enemy===pair.leader&&c.from===a)&&p.clauses.some(c=>c.kind==='nonaggression'&&c.from===a)))return '合纵形势或助饷条件已变';
   if(f===pair.payer&&diplomaticResources(s,f,p.sites[f],p.id).gold<B.subsidy+B.reserveAfterGrant)return '助饷后君主城余金不足';
  }
 }
 if(!inherited&&!isPeaceCession(p)&&['renew','peace'].includes(p.goal)&&p.clauses.some(c=>['peace','alliance','nonaggression'].includes(c.kind))){
  for(const f of requester?[requester]:p.factions){
   if(!balanceOfPower(s,f).duel)continue;
   if(p.goal==='renew'||recentTruce(s,...p.factions))return '两强休兵不可续约或连续签订';
   if(!p.clauses.some(c=>c.kind==='gold'&&c.from===p.factions[0]&&c.amount===B.indemnity)||p.clauses.some(c=>c.duration>B.armisticeDays))return '两强休兵须重议军费与期限';
  }
 }
 const cityError=cityTransferError(s,p,requester);if(cityError)return cityError;
 const view=requester?intelligenceWorld(s,requester):s,sums={},objects=new Set();
 for(const f of p.factions){
  const city=s.cities.find(c=>c.id===p.sites[f]);
  if(!city)return '收支城不存在，需要重新交涉';
  if(!requester||f===requester){
   if(city.owner!==f)return '收支城已易主，需要重新交涉';
   // Approval is a faction decision. A ruler away on orders still uses the
   // quoted treasury. A new permanent seat requires a new agreement.
   if(!inherited){
    const ruler=servingPeople(s).get(factionLord(s,f));
    if(ruler?.faction!==f||!awayOnOrders(ruler)&&ruler.location!==city.id)return '君主驻城已变化，需要重新交涉';
   }
  }
  sums[f]={gold:0,grain:0,manpower:0};
 }
 for(const c of p.clauses){const foreign=requester&&c.from!==requester,world=foreign?view:s;if(!ACTIONS[c.kind]||!p.factions.includes(c.from)||!p.factions.includes(c.to)||c.from===c.to)return '条款对象无效';
  if(['gold','grain','manpower','supply'].includes(c.kind)){if(!Number.isSafeInteger(c.amount)||c.amount<=0)return '交易数量无效';if(!c.deferred)sums[c.from][c.kind==='supply'?'grain':c.kind]+=c.amount;if(c.deferred&&(c.kind!=='gold'||!Number.isSafeInteger(c.dueOffset)||c.dueOffset<10||c.dueOffset>360))return '分期付款期限无效';if((c.aid||c.kind==='supply')&&militaryAidRestricted(s,c.from,c.to))return '已有不援助承诺限制这笔军事支持';}
  if(c.duration!==undefined&&(!Number.isSafeInteger(c.duration)||c.duration<1||c.duration>R.maximumDuration))return '条约期限无效';
  if(c.startDay!==undefined&&(!Number.isSafeInteger(c.startDay)||c.startDay<1||c.startDay>s.campaign.day+R.maximumDuration))return '条款起始日无效';
  if(c.renews!==undefined&&hasRenewal(s,c.renews,c,p.id))return '原条款已签署续约，请使用后继契约';
  if(c.kind==='city'){const t=town(world,c.cityId);if(!t||isJunction(world,t.id)||t.owner!==c.from||world.campaign.battles.some(r=>!r.settled&&r.cityId===t.id))return '城市归属或安全条件已变化';if(objects.has('city:'+t.id))return '同一城市不能重复交付';objects.add('city:'+t.id);if(!foreign&&s.campaign.diplomacy.contracts.some(q=>q.status==='signed'&&q.clauses.some(x=>x.kind==='city'&&x.cityId===t.id&&x.status==='waiting')))return '城池已被另一份契约预留';}
  if(c.kind==='prisoner'){const t=world.campaign.domestic.people.find(t=>t.id===c.officerId);if(!t||t.status!=='CAPTIVE'||t.fate?.captor!==c.from||t.fate.originalFaction!==c.to||!foreign&&t.diplomaticLock&&t.diplomaticLock!==p.id)return '俘虏拘押权已变化';if(objects.has('person:'+t.id))return '同一俘虏不能重复交付';objects.add('person:'+t.id);}
  if(c.kind==='deploy'){const t=town(world,c.cityId),units=c.officerIds?.map(id=>t?.units.find(u=>u.id===id));
   if(p.goal==='alliance'&&(c.task!=='defend'||!mutualPortDefense(s,p)&&town(world,c.targetId)?.owner!==c.to||!factionsHostile(s,c.to,c.enemy)))return '协防目标或共同战线已变化';
   const shape=t&&Array.isArray(c.officerIds)&&c.officerIds.length>0&&c.officerIds.length<=10&&new Set(c.officerIds).size===c.officerIds.length&&c.officerIds.every(id=>OFFICER_BY_ID[id])&&Number.isSafeInteger(c.troops)&&c.troops>0&&town(s,c.targetId)&&FACTIONS[c.enemy]&&Number.isSafeInteger(c.deadline)&&c.deadline>s.campaign.day;
   if(!shape||!foreign&&(t.owner!==c.from||units.some(u=>!u||u.mission||u.scouting||staffingOfficer(s,u.id)||assignmentFor(s,u.id)?.action||pendingDomesticOrder(s,u.id)||plannedOfficer(s,u.id,{excludeDiplomacyId:p.id}))||units.reduce((n,u)=>n+u.troops,0)<c.troops||t.grain<armySupplyCapacity(units)+cityFoodReserve(s,t)))return '援军编制、兵粮或到达期限不可履行';
   for(const id of c.officerIds){if(objects.has('person:'+id))return '武将不能同时承担两项承诺';objects.add('person:'+id);}}
  // A new exclusion must not repudiate a relief column already promised
  // (including the day after signing, before either promise is active).
  if(!foreign&&['restrictAid','deploy'].includes(c.kind)&&s.campaign.diplomacy.contracts.some(q=>
   q.status==='signed'&&q.clauses.some(x=>x.from===c.from&&['waiting','active'].includes(x.status)&&
   (c.kind==='restrictAid'?x.kind==='deploy'&&x.to===c.enemy:x.kind==='restrictAid'&&x.enemy===c.to))))return '与既有援军或限援承诺冲突';
  if(c.kind==='deploy'&&(militaryAidRestricted(s,c.from,c.to)||diplomaticProtection(s,c.from,c.enemy)||!factionsHostile(s,c.from,c.enemy)&&!p.clauses.some(x=>x.kind==='declare'&&x.from===c.from&&x.enemy===c.enemy)))return '军事承诺违反现有条约或缺少明确宣战条款';
  if(c.kind==='trade'&&(c.resource!=='grain'||!Number.isSafeInteger(c.quota)||c.quota<=0||!Number.isFinite(c.unitPrice)||c.unitPrice<=0))return '经贸框架必须明确粮、数量和固定价格';
  if(c.after!==undefined&&(!Array.isArray(c.after)||c.after.some(id=>!p.clauses.some(x=>x.id===id&&x.id<c.id))))return '前置条款必须引用前面已明确的履约节点';
  if(c.kind==='alliance'&&!p.factions.every(f=>p.clauses.some(x=>x.kind==='nonaggression'&&x.from===f)))return '同盟须附双方互不侵犯承诺';
  if(['militaryPass','station','envoyPass','tradePass','supply'].includes(c.kind)&&c.route?.some(id=>!town(s,id)))return '路权地点无效';
  if(['declare','restrictAid','spoils'].includes(c.kind)&&!FACTIONS[c.enemy])return '军事对象无效';
  if(c.kind==='withdraw'&&!world.armies.some(a=>a.id===c.armyId&&a.faction===c.from))return '约定军团已不存在';
  if(c.kind==='terminate'&&!s.campaign.diplomacy.contracts.some(q=>q.id===c.contractId&&q.status==='signed'))return '待解除契约已失效';
  if(c.kind==='intelligence'){
   if(p.clauses.length!==2||!FACTIONS[c.enemy]||p.factions.includes(c.enemy)||!p.clauses.some(x=>x.kind===c.kind&&x.to===c.from&&x.enemy===c.enemy))return '须互换同一敌方的军报';
   if(!foreign&&(!factionsHostile(s,c.from,c.enemy)||!dispatchOffers(s,c.from,c.enemy).length))return '缺少可交付的近期亲察军报';
  }
 }
 for(const f of p.factions){if(requester&&f!==requester)continue;const r=diplomaticResources(s,f,p.sites[f],p.id);
  const mainOut=p.clauses.filter(c=>c.kind==='city'&&c.from===f&&isMainCity(town(s,c.cityId))).length,mainIncoming=p.clauses.filter(c=>c.kind==='city'&&c.to===f&&isMainCity(town(s,c.cityId))).length;
  if(s.cities.filter(c=>c.owner===f&&isMainCity(c)).length-mainOut+mainIncoming<1)return '交接后必须保留至少一座主城';
  for(const k of ['gold','grain','manpower'])if(sums[f][k]>r[k])return '君主城可用'+({gold:'金',grain:'粮',manpower:'预备兵'})[k]+'不足';
  for(const k of ['grain','manpower']){const n=p.clauses.filter(c=>c.kind===k&&c.to===f).reduce((n,c)=>n+c.amount,0),cap=k==='grain'?grainCapacity(r.city):30000;if(n>sums[f][k]&&n-sums[f][k]+r.city[k]>cap)return '君主城接收容量不足';}
 }
 if(signing&&p.factions.some(f=>p.approvals[f]?.version!==p.version||p.approvals[f]?.terms!==terms(p)))return '最终方案尚未获双方批准或条款已变化';return null;
}

export function diplomaticWork(clauses){return clauses.map(c=>WORK[c.kind]||WORK[['deploy','declare','withdraw'].includes(c.kind)?'military':['city','spoils'].includes(c.kind)?'city':'resource']).reduce((a,b)=>({days:Math.max(a.days,b.days),fee:Math.max(a.fee,b.fee)}),WORK.resource);}
// Preview uses the same officer, current-turn fees and known terms as departure.
export function diplomaticOpening(s,a,candidate){
 const d=s.campaign.diplomacy,f=a.faction,other=candidate.other,actor=servingPeople(s).get(a.officerId),seat=lordCity(s,f);
 if(!actor||!availableForDiplomaticMission(s,actor.unit)||!seat||!candidate.targetCity)return {};
 const policy=d.policies[f],turn=Math.floor((s.campaign.day-1)/10),fees=policy.feeTurn===turn?policy.fees:0;
 const home=town(s,actor.location),work=visitPlan(s,home,actor.unit,a.direction,diplomaticWork(candidate.clauses)),fee=work.fee;
 if(fees+fee>policy.feeBudget||home.gold<fee+Math.max(home.budget.goldReserve,policy.goldReserve))return {turn,fees,error:'办事经费不足'};
 if(candidate.goal==='submission'&&home.id===seat.id&&diplomaticResources(s,f).gold<fee+candidate.clauses[0]?.amount)return {turn,fees,error:'君主城须同时负担接洽费与安置费'};
 const p={id:d.nextId,version:1,factions:[f,other],officerId:a.officerId,direction:a.direction,goal:candidate.goal,sites:{[f]:seat.id,[other]:candidate.targetCity},clauses:structuredClone(candidate.clauses),status:'outbound',approvals:{},createdDay:s.campaign.day,expiresDay:s.campaign.day+routeDays(s,a.homeCity,candidate.path)+Math.ceil(work.days/diplomaticRate(actor.unit,a.direction))+R.offerDays,progress:0,workDays:work.days,expenses:{[f]:fee},attempts:0,reason:candidate.reason,score:candidate.score,escrow:[],receivers:{},meetingCity:candidate.targetCity};
 if(p.clauses.some(c=>['grain','manpower','prisoner','city'].includes(c.kind)))p.clauses.push(...mutual('tradePass',f,other,90),...mutual('envoyPass',f,other,90));
 p.visitPermit={officerId:a.officerId,untilDay:p.expiresDay+routeDays(s,a.homeCity,candidate.path)+30};
 p.clauses=p.clauses.map((c,i)=>({...c,id:i+1}));for(const c of p.clauses)if(c.deploymentId==='proposed')c.deploymentId=p.clauses.find(x=>x.kind==='deploy').id;const error=clauseError(s,p,{requester:f});
 return {proposal:p,error,actor,home,turn,fees,fee,work};
}
export function prepareDiplomaticProposal(s,a,candidate){
 const d=s.campaign.diplomacy,f=a.faction,other=candidate.other,policy=d.policies[f];
 const {proposal:p,error,actor,home,turn,fees,fee,work}=diplomaticOpening(s,a,candidate);
 if(turn===undefined)return null;
 policy.feeTurn=turn;policy.fees=fees;
 // A funded draft reaching clause review consumes one proposal ID, including on refusal.
 if(p)d.nextId++;
 if(error){a.waiting=error;return null;}
 if(!beginMission(s,actor.unit,{faction:f,homeCity:a.homeCity,targetCity:candidate.targetCity,other,projectId:p.id,route:candidate.path}))return null;
 p.originCity=home.id;
 if(work.lead)p.introduction=useOpportunity(s,work.lead,work.amount,work.unit);
 addCityGold(s,home,-fee);policy.fees+=fee;a.projectId=p.id;a.waiting='实际出使';d.proposals.push(p);emit(s,p,'departure',`${actor.unit.name}出使${negotiatorName(p,other)}，争取${diplomaticProposalLabel(p,f)}，已用接洽费${fee}金。${p.introduction?opportunityReceipt(p.introduction)+'。':''}`,{cityId:home.id,result:p.introduction?{ownEnvoy:true,introduction:p.introduction}:{}});return p;
}

export function diplomaticReplyError(s,p,{faction=playerFaction(s),automatic=false}={}){
 if(s.finished||!(automatic?isAIControlled(s,faction):isPlayerControlled(s,faction))||!p||p.status!=='pending'||!p.factions.includes(faction))return '方案已失效，请重新核阅';
 if(p.expiresDay<s.campaign.day)return '方案已到期';
 if(!isCampaignPlanning(s))return `请在${campaignDate(s,{day:nextCampaignPlanningDay(s.campaign.day)})}旬初筹划时答复`;
 return null;
}
export function diplomaticApprovalError(s,id,version,{faction=playerFaction(s),automatic=false}={}){
 const p=s.campaign.diplomacy.proposals.find(p=>p.id===id),error=diplomaticReplyError(s,p,{faction,automatic});
 if(error)return error;
 if(p.version!==Number(version))return '方案版本已失效，请重新核阅';
 if(p.approvals[faction]?.version===p.version)return '本方已批准，正等待对方答复';
 return clauseError(s,p,{requester:faction});
}
function shared_approveDiplomaticProposal(s,id,version,{faction=playerFaction(s),automatic=false}={}){const error=diplomaticApprovalError(s,id,version,{faction,automatic});if(error)return error;const p=s.campaign.diplomacy.proposals.find(p=>p.id===id),f=faction;p.approvals[f]={version:p.version,day:s.campaign.day,controller:automatic?'ai':'player',terms:terms(p)};if(!automatic)closePendingReports(s,p);emit(s,p,'approved',`${automatic?negotiatorName(p,f):'玩家'}批准${diplomaticProposalLabel(p,f)}最终方案。`,{faction:f});if(p.factions.every(f=>p.approvals[f]?.version===p.version))p.status='approved';return null;}
export function decideDiplomaticProposal(s,id,decision,{faction=playerFaction(s),automatic=false}={}){const p=s.campaign.diplomacy.proposals.find(p=>p.id===id),f=faction,error=diplomaticReplyError(s,p,{faction,automatic});if(error)return error;const u=servingPeople(s).get(p.officerId)?.unit;
 if(!['renegotiate','reject'].includes(decision))return '方案处理方式无效';
 // A party can disclose its own changed seat when requesting fresh terms.
 // The envoy must still travel there; never discover the other ruler's location.
 const seat=decision==='renegotiate'?lordCity(s,f):null,m=u?.mission;
 let route=null;
 if(decision==='renegotiate'&&p.sites[f]!==seat?.id){
  if(!seat)return '本方君主尚未驻己方城市，暂不能重新交涉';
  if(f===p.factions[1]){
   if(!m||m.projectId!==p.id||m.purpose!=='envoy'||m.phase!=='work')return '使臣尚未抵达接洽地点，暂不能改赴新驻城';
   route=diplomaticRoute(s,m.location,seat.id,m.faction,f,'envoy',passageContract(m));
   if(!route)return '通往新驻城的道路已断，暂时无法交涉';
  }
 }
 if(!automatic||p.goal==='submission')closePendingReports(s,p);
 if(decision==='renegotiate'){
  p.sites[f]=seat.id;
  if(route){p.meetingCity=seat.id;m.targetCity=seat.id;m.route=route;m.progress=0;m.phase=route.length?'outbound':'work';m.workStartDay=s.campaign.day+1;delete m.blocked;}
  p.version++;p.approvals={};p.status=route?.length?'outbound':'negotiating';p.progress=0;p.attempts++;
  p.expiresDay=s.campaign.day+(route?routeDays(s,m.location,route):0)+Math.ceil(p.workDays/diplomaticRate(u,p.direction))+R.offerDays;
  emit(s,p,'returned',route?.length?'使臣将前往新驻城继续交涉。':'使臣将继续交涉。',{faction:f});
 }
 else {p.status='rejected';if(p.goal==='submission'){
   for(const side of p.factions)emit(s,p,'failed',f===p.factions[1]?`${negotiatorName(p,f)}拒绝归附，原有城池和盟约不变。`:'劝降方撤回招抚条件。',{faction:side});
  }else emit(s,p,'rejected',`${FACTIONS[f].name}否决了提案。`,{faction:f});if(u)beginReturn(s,u);}recordOfficerActivities(s);return null;
}
// After contact, the host can offer its own contingent at a river entrance.
// Neither side binds the other until the revised roster is approved by both.
function offerPortGuard(s,p){
 if(p.goal!=='alliance'||p.attempts||p.clauses.filter(c=>c.kind==='deploy').length!==1)return;
 const [donor,host]=p.factions,aid=p.clauses.find(c=>c.kind==='deploy'),pass=p.clauses.find(c=>c.kind==='militaryPass');
 if(!p.clauses.some(c=>c.kind==='station')||aid.from!==donor||!pass||aid.task!=='defend'||!envoyMethod({id:p.officerId},p.direction).relief)return;
 const origin=town(s,aid.cityId),units=aid.officerIds.map(id=>origin?.units.find(u=>u.id===id));
 if(!units.every(u=>u?.equipment.ship))return;
 const view=intelligenceWorld(s,host),donorView=intelligenceWorld(s,donor);
 const near=id=>view.roads.flatMap(([a,b])=>a===id?[b]:b===id?[a]:[]);
 const port=id=>town(view,id)?.kind==='port';
 const stations=[];
 for(const city of view.cities.filter(t=>t.owner===host&&isMainCity(t))){
  for(const id of near(city.id).filter(port)){
   if(!near(id).filter(port).some(next=>near(next).some(n=>town(view,n)?.owner===aid.enemy)))continue;
   const path=diplomaticRoute(donorView,origin.id,id,donor,host,'military');
   if(!path||!path.slice(0,-1).some(port))continue;
   const days=strategicTravelDays(donorView,{...cityForce(origin),units,leader:units[0].id},path);
   if(days+aid.duration+R.militaryGraceDays>180)continue;
   const local=deployOptions(view,host,aid.enemy,donor,town(view,id),s).find(c=>c.cityId===city.id&&c.route.length===1);
   if(!local||local.days+aid.duration+R.militaryGraceDays>180||local.days>days+R.militaryGraceDays)continue;
   stations.push({city,local,id,path,days});
  }
 }
 const station=stations.sort((a,b)=>a.days-b.days||b.local.troops-a.local.troops)[0];
 if(!station)return;
 const {city,local,id,path,days}=station,deadline=s.campaign.day+R.offerDays+Math.max(days,local.days)+R.militaryGraceDays;
 const draft=structuredClone(p),column=draft.clauses.find(c=>c.kind==='deploy');
 Object.assign(column,{route:path,days,targetId:id,deadline});
 const permit=draft.clauses.find(c=>c.kind==='militaryPass');
 permit.route=path;permit.duration=days*2+column.duration+R.militaryGraceDays;
 const garrison=draft.clauses.find(c=>c.kind==='station');
 garrison.cityId=city.id;garrison.duration=permit.duration;
 draft.clauses.push(leg('deploy',host,donor,{...local,deadline,duration:column.duration,id:Math.max(...p.clauses.map(c=>c.id))+1}));
 if(clauseError(s,draft)||!evaluateDiplomaticProposal(s,draft,host).approve)return;
 p.clauses=draft.clauses;p.version++;p.approvals={};
}
export function reviewFinalProposal(s,p,{planning=false}={}){
 if(!planning){
  if(p.goal==='submission')confirmSubmission(s,p);
  offerPortGuard(s,p);
  p.status='pending';p.expiresDay=s.campaign.day+R.offerDays;
  for(const f of p.factions)emit(s,p,'pending',`${diplomaticProposalLabel(p,f)}方案已谈妥，等待${isPlayerControlled(s,f)?'玩家':'君主'}旬初答复。`,{faction:f});
  return;
 }
 for(const f of p.factions){if(p.approvals[f]?.version===p.version)continue;const assessment=evaluateDiplomaticProposal(s,p,f);if(isAIControlled(s,f)){
   if(p.goal==='submission'&&assessment.approve&&p.attempts<2){
    const seat=lordCity(s,f);
    // Only the ruler who moved can disclose a different treasury. Reopen the
    // audience through the same action offered to the player and travel again.
    if(seat&&seat.id!==p.sites[f]&&!decideDiplomaticProposal(s,p.id,'renegotiate',{faction:f,automatic:true}))return;
   }
   if(!assessment.approve&&p.goal==='submission'){
    decideDiplomaticProposal(s,p.id,'reject',{faction:f,automatic:true});
    return;
   }
   if(!assessment.approve){p.status='negotiating';p.progress=Math.max(0,p.workDays-2);p.attempts++;const money=p.clauses.find(c=>c.kind==='gold'&&c.to===f&&!c.gift);if(money&&p.attempts<=2&&p.goal!=='balance'&&!(p.goal==='peace'&&balanceOfPower(s,f).duel)){money.amount=Math.ceil(money.amount*1.15/10)*10;p.version++;p.approvals={};emit(s,p,'counteroffer',`${FACTIONS[f].name}提出反报价：${money.amount}金。`);return;}p.status='rejected';emit(s,p,'rejected',`${FACTIONS[f].name}认为代价或军事责任不合适，未同意。`);const u=servingPeople(s).get(p.officerId)?.unit;if(u){settleOfficerMerit(s,u,{sourceId:`diplomacy-refused:${p.id}`,amount:-PROGRESSION.diplomacy.refused,faction:p.factions[0],cityId:p.sites[p.factions[0]],category:'diplomacy',reason:'外交交涉未成'});beginReturn(s,u);}return;}
   const error=approveDiplomaticProposal(s,p.id,p.version,{faction:f,automatic:true});
   if(error){cancelFinalProposal(s,p,error,f);return;}
  }
  emit(s,p,'pending',`${diplomaticProposalLabel(p,f)}方案已谈妥，待${negotiatorName(p,f)}批准。${assessment.reason}`,{faction:f,result:{assessment}});
 }
 if(p.factions.every(f=>p.approvals[f]?.version===p.version))p.status='approved';
}
function cancelFinalProposal(s,p,error,owner){
 p.status='cancelled';
 if(p.goal==='submission'){
  closePendingReports(s,p);
  const notice=error.includes('须达到对方')?'复核时双方实力差距不足，未能签署。':'劝降条件已变，未能签署。';
  for(const faction of p.factions)emit(s,p,'failed',owner===faction?error:notice+'城池和安置费均未交割。',{faction});
 }else emit(s,p,'failed',error,{faction:owner||p.factions[0]});
 const u=servingPeople(s).get(p.officerId)?.unit;
 if(u?.mission?.projectId===p.id)beginReturn(s,u);
}
export function signProposal(s,p){
 if(p.goal==='submission'&&(p.status!=='approved'||!s.campaign.diplomacy.proposals.includes(p)))return;
 const error=clauseError(s,p,{signing:true,inherited:!!p.parentId});if(error){cancelFinalProposal(s,p,`未签署：${error}`);return;}
 p.signedTerms=terms(p);p.status='signed';p.signedDay=s.campaign.day;p.deadline=s.campaign.day+Math.max(R.contractGraceDays,...p.clauses.map(c=>c.dueOffset?c.dueOffset+R.contractGraceDays:c.deadline?c.deadline-s.campaign.day+30:0));p.meritAwards={effective:null,fulfilled:null};
 for(const c of p.clauses){
  const first=['gold','grain','manpower','prisoner','city','submission'].includes(c.kind)?s.campaign.day:s.campaign.day+1;
  const effectiveDay=Math.max(first,c.startDay||0);
  Object.assign(c,{status:'waiting',delivered:0,effectiveDay,untilDay:c.duration?effectiveDay+c.duration-1:null,remaining:c.amount||0});
  if(['gold','grain','manpower','supply'].includes(c.kind)){const resource=c.kind==='supply'?'grain':c.kind;if(c.deferred){c.dueDay=s.campaign.day+c.dueOffset;p.escrow.push({clauseId:c.id,kind:resource,faction:c.from,cityId:p.sites[c.from],amount:0});}else{if(resource==='gold')addCityGold(s,town(s,p.sites[c.from]),-c.amount);else town(s,p.sites[c.from])[resource]-=c.amount;p.escrow.push({clauseId:c.id,kind:resource,faction:c.from,cityId:p.sites[c.from],amount:c.amount});}}
  if(c.kind==='prisoner')s.campaign.domestic.people.find(t=>t.id===c.officerId).diplomaticLock=p.id;
 }
 for(const c of p.clauses.filter(c=>c.kind==='gold'))if(p.clauses.some(x=>['peace','nonaggression','alliance'].includes(x.kind)&&x.after?.includes(c.id)))c.effectiveDay=s.campaign.day+1;
 s.campaign.diplomacy.contracts.push(p);s.campaign.diplomacy.proposals=s.campaign.diplomacy.proposals.filter(x=>x!==p);
 if(p.goal==='submission')settleSubmission(s,p);
 for(const f of p.factions)emit(s,p,'signed',`${diplomaticProposalLabel(p,f)}正式签署，逐项履约。`,{faction:f});const u=servingPeople(s).get(p.officerId)?.unit;if(u?.mission?.projectId===p.id)beginReturn(s,u);
}

export function prepareDiplomaticAssignment(s,a){
 const d=s.campaign.diplomacy,o=servingPeople(s).get(a.officerId);
 if(!o||o.faction!==a.faction&&!o.unit.mission){d.assignments=d.assignments.filter(x=>x!==a);return;}
 if(a.dismissed||a.projectId)return;
 if(a.waitAction){
  const work=assignmentFor(s,a.officerId);
  if(work?.action?.id===a.waitAction){a.waiting='等待内政结束';return;}
  const history=s.campaign.domestic.workHistory[a.officerId]?.find(x=>x.actionId===a.waitAction);
  if(!history||history.status==='interrupted'){a.waiting='原事务中止，重新评估';a.nextDay=s.campaign.day;}
  cancelDomestic(s,a.officerId,'赴任外交');a.waitAction=null;
 }
 if(o.unit.mission||o.destination||o.army||d.orders.some(q=>q.officerIds.includes(a.officerId)))return;
 const candidates=diplomaticCandidates(s,a);
 if(!candidates.length){a.waiting=lordCity(s,a.faction)?'暂无可履行且值得办理的方案':'君主未驻己方城市';return;}
 for(const candidate of candidates){
  a.waiting='';
  if(prepareDiplomaticProposal(s,a,candidate))return;
 }
 a.waiting||='资源、路线或对象不满足条件';
}

export function assignDiplomat(...args){return runCoordinatedAction('assignDiplomat',args,()=>shared_assignDiplomat(...args));}

export function setDiplomaticGoal(...args){return runCoordinatedAction('setDiplomaticGoal',args,()=>shared_setDiplomaticGoal(...args));}

export function approveDiplomaticProposal(...args){return runCoordinatedAction('approveDiplomaticProposal',args,()=>shared_approveDiplomaticProposal(...args));}
