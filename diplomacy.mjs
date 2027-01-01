import {settleSubmission} from './submission-settlement.mjs';
import {isMainCity} from './city-classification.mjs';
import {validSubmission} from './diplomatic-submission.mjs';
import {createOpportunity,envoyReturns,opportunityName,opportunityUse,validOpportunityReceipt} from './city-opportunities.mjs';
import {runDecisionModule} from './ai-policy/action-runtime.mjs';
import {isAITurnStart} from './ai-turn.mjs';
import {isPeaceCession} from './diplomatic-access.mjs';
import {nationalScenario} from './national-scenarios.mjs';
import {diplomaticProposalLabel} from './diplomatic-labels.mjs';
import {diplomaticRate,relationAfterGift} from './diplomatic-traits.mjs';
import {reviewDiplomaticAppointments} from './ai-policy/diplomatic-appointments.mjs';
import {availableForDiplomaticMission} from './ai-policy/diplomatic-handoff.mjs';
import {PROGRESSION} from './progression.mjs';
import {settleOfficerMerit,transportMerit} from './campaign-merit.mjs';
import {DIPLOMACY_RULES as R,DIPLOMACY_DIRECTIONS as DIRECTIONS,DIPLOMACY_GOALS as GOALS,DIPLOMACY_ACTIONS as ACTIONS} from './data/design/diplomacy-rules.mjs';
import {diplomaticAssignment,diplomaticPair,factionsHostile,diplomaticPassage,passageContract,militaryAidRestricted} from './diplomacy-relations.mjs';
import {FACTIONS} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {isAIControlled,isPlayerControlled} from './player-faction.mjs';
import {servingPeople} from './serving-people.mjs';
import {factionLord} from './talent-core.mjs';
import {addCityGold,grainCapacity} from './city-resources.mjs';
import {roadCost} from './road-metrics.mjs';
import {cityPersonnel} from './city-personnel.mjs';
import {assignmentFor,pendingDomesticOrder,cityFoodReserve} from './domestic-state.mjs';
import {cancelDomestic,reconcileDomestic} from './domestic-appointments.mjs';
import {plannedOfficer} from './strategic-intent.mjs';
import {launchExpedition,orderCampaignArmy} from './campaign-armies.mjs';
import {transferOfficer} from './campaign-personnel.mjs';
import {armyBattle,roadLength} from './campaign-state.mjs';
import {settleDiplomaticCeasefire} from './campaign-settlement.mjs';
import {interceptCaptive,releaseCaptive,resolveOfficerLoss} from './officer-fates.mjs';
import {transportEnemy} from './personnel-movement.mjs';
import {recordOfficerActivities} from './officer-activity.mjs';
import {requestFactionOrder} from './strategic-orders.mjs';
import {diplomaticRetreat,applyDiplomaticWithdrawal} from './strategic-retreat.mjs';
import {diplomaticRoute,beginMission,beginReturn,escortedCaptive,updateEscortedPosition,validateDiplomaticMission} from './diplomatic-travel.mjs';
import {emit,closePendingReports,cancelUnsignedProposal,declareDiplomaticWar,clearDiplomaticAppointments} from './diplomatic-operations.mjs';
import {factions,lordCity,diplomaticResources,context,leg,mutual,terms,cityTransferError,clauseError,reviewFinalProposal,cancelFinalProposal,prepareDiplomaticAssignment} from './diplomatic-proposals.mjs';
import {mapNode as town} from './road-network.mjs';

export {diplomaticRoute,withDiplomaticRouteQueries,validateDiplomaticMission} from './diplomatic-travel.mjs';
export {clearDiplomaticAppointments,cancelDiplomaticOrder,requestDiplomaticInterruption,dismissDiplomat,declareDiplomaticWar} from './diplomatic-operations.mjs';
export {lordCity,diplomaticResources,setDiplomaticBudget,diplomaticOfficerCandidates,diplomaticGoalsByDirection,diplomaticCandidates,envoyOutlook,evaluateDiplomaticProposal,diplomaticWork,diplomaticOpening,prepareDiplomaticProposal,diplomaticReplyError,diplomaticApprovalError,decideDiplomaticProposal,prepareDiplomaticAssignment,assignDiplomat,setDiplomaticGoal,approveDiplomaticProposal} from './diplomatic-proposals.mjs';
export {relationAfterGift} from './diplomatic-traits.mjs';
export {diplomaticAIPlan} from './ai-policy/diplomatic-appointments.mjs';

import {exchangeDispatches,dispatchText} from './strategic-vision.mjs';
import {openingDiplomacy} from './data/design/diplomacy-rules.mjs';
import {HAN_COURT,HAN_MANDATE,YELLOW_TURBANS} from './data/design/han-commands.mjs';

// Only this layer coordinates turn planning, contract execution and deferred orders.
const newDiplomaticPolicy=()=>({goal:'auto',target:null,goldReserve:R.goldReserve,grainReserve:R.grainReserve,manpowerReserve:R.manpowerReserve,feeBudget:R.feeBudget,fees:0,feeTurn:0});
export function registerIndependentDiplomacy(s,faction,city,parent,hostile=true){
 const d=s.campaign.diplomacy;
 for(const other of Object.keys(d.policies)){
  const pair=diplomaticPair(faction,other),war=hostile&&other===parent;
  d.wars[pair]={active:war,day:s.campaign.day};
  d.relations[pair]=war?5:40;
 }
 d.contacts[faction]=city;
 d.policies[faction]=newDiplomaticPolicy();
}
export function initializeDiplomacy(s){
 const factions=[...new Set(s.cities.map(c=>c.owner))].filter(f=>f!=='neutral');
 const wars={};for(let i=0;i<factions.length;i++)for(let j=i+1;j<factions.length;j++)wars[diplomaticPair(factions[i],factions[j])]={active:true,day:1};
 s.campaign.diplomacy={version:R.version,nextId:1,lastDay:0,lastAIReview:0,contacts:Object.fromEntries(factions.map(f=>[f,lordCity(s,f)?.id||s.cities.find(c=>c.owner===f).id])),assignments:[],orders:[],proposals:[],contracts:[],wars,relations:{},credit:{},policies:Object.fromEntries(factions.map(f=>[f,newDiplomaticPolicy()]))};
 const spec=nationalScenario(s.campaign.scenarioId),d=s.campaign.diplomacy;
 const rows=spec?.customDocument?.diplomacy??openingDiplomacy(s.campaign.scenarioId);
 for(const row of rows){
  const a=spec.factionMap?.[row.a]??row.a,b=spec.factionMap?.[row.b]??row.b,pair=diplomaticPair(a,b);
  d.wars[pair]={active:row.state==='war',day:s.campaign.day};d.relations[pair]=row.relation;
  if(row.state==='war'||row.state==='neutrality')continue;
  foundingTreaty(s,a,b,row.state,row.days,'剧本初始外交');
 }
}
function foundingTreaty(s,a,b,state,days,reason){
 const {day,diplomacy:d}=s.campaign;
 const sites=Object.fromEntries([a,b].map(f=>[f,lordCity(s,f)?.id??s.cities.find(c=>c.owner===f).id]));
 const clauses=mutual(state,a,b,days).map((c,i)=>({...c,id:i+1,status:'active',effectiveDay:day,untilDay:day+days-1}));
 const p={id:d.nextId++,version:1,initial:true,factions:[a,b],officerId:factionLord(s,a),direction:'negotiation',goal:'auto',sites,clauses,status:'signed',approvals:{},createdDay:day,expiresDay:day+days,workDays:0,progress:0,expenses:{},attempts:0,reason,escrow:[],receivers:{},signedDay:day,deadline:day+days,meritAwards:{effective:null,fulfilled:null}};
 p.signedTerms=terms({...p,clauses:p.clauses.map(({status,effectiveDay,untilDay,...c})=>c)});
 for(const f of p.factions)p.approvals[f]={version:1,day,controller:isPlayerControlled(s,f)?'player':'ai',terms:p.signedTerms};
 d.contracts.push(p);
}

// A delegated command inherits only the court's ongoing rebellion, never
// its other wars. A regular, expiring pact can be broken or renewed normally.
export function registerHanCommandDiplomacy(s,faction){
 const {day,diplomacy:d,revolts}=s.campaign;
 const rebels=diplomaticPair(faction,YELLOW_TURBANS);
 if(factionsHostile(s,HAN_COURT,YELLOW_TURBANS)){
  d.wars[rebels]={active:true,day};d.relations[rebels]=0;
 }
 const peers=revolts.foundings.filter(r=>r.kind==='mandate'&&r.id!==faction).map(r=>r.id);
 for(const f of [HAN_COURT,...peers]){
  if(!s.cities.some(c=>c.owner===f))continue;
  d.relations[diplomaticPair(faction,f)]=f===HAN_COURT?75:55;
  foundingTreaty(s,faction,f,'nonaggression',HAN_MANDATE.truceEnd-day+1,'奉诏分镇，协力平乱');
 }
}

function resolveDiplomaticOrders(s){const d=s.campaign.diplomacy,people=servingPeople(s);for(const q of [...d.orders]){
 const missing=q.officerIds.some(id=>!people.get(id));if(!missing&&q.officerIds.some(id=>people.get(id).unit.mission?.type==='diplomacy'))continue;
 d.orders=d.orders.filter(x=>x!==q);if(!missing)d.assignments=d.assignments.filter(a=>!q.officerIds.includes(a.officerId));
 const result=missing?{error:'执行武将已不在职'}:requestFactionOrder(s,q.faction,q.command,q.choice,true),text=result.error?'外交后续命令取消：'+result.error:'已返城，开始执行新命令。';
 emit(s,{id:`order-${q.id}`,version:1,factions:[q.faction],sites:{},officerId:q.officerIds[0]},result.error?'order-cancel':'order-done',text,{faction:q.faction});
 }}

const holding=(p,c)=>p.escrow.find(e=>e.clauseId===c.id);
const strategicClause=(p,c)=>['peace','alliance','trade','deploy'].includes(c.kind)||c.kind==='nonaggression'&&c.from===p.factions[0]&&!p.clauses.some(x=>['peace','alliance'].includes(x.kind));
function completeClause(s,p,c,text,phase='delivery'){c.status='done';emit(s,p,phase,text,{faction:c.to,officerId:null,result:{clauseId:c.id,actual:c.delivered}});emit(s,p,phase,text,{faction:c.from,officerId:null,result:{clauseId:c.id,actual:c.delivered}});}
function carrier(s,p,c,location,purpose='cargo',target=p.sites[c.to]){
 const choices=[...servingPeople(s).values()].filter(o=>o.faction===c.from&&!o.army&&!o.destination&&availableForDiplomaticMission(s,o.unit)&&!assignmentFor(s,o.unit.id)&&!pendingDomesticOrder(s,o.unit.id)&&!plannedOfficer(s,o.unit.id)&&!s.cities.some(c=>c.governor===o.unit.id)&&o.unit.id!==factionLord(s,c.from)).sort((a,b)=>Number(b.location===location)-Number(a.location===location)||a.unit.id.localeCompare(b.unit.id));
 const o=choices.find(o=>isMainCity(town(s,o.location))&&diplomaticRoute(s,o.location,location,c.from,c.to,'envoy',p.id));if(!o)return null;
 if(!beginMission(s,o.unit,{faction:c.from,homeCity:o.location,targetCity:o.location===location?target:location,other:c.to,projectId:p.id,purpose:o.location===location?purpose:'collect-'+purpose,clauseId:c.id}))return null;
 const m=o.unit.mission;m.sourceCity=location;m.deliveryCity=target;
 if(o.location===location&&purpose==='cargo'){const h=holding(p,c);m.cargo={kind:c.kind,amount:h.amount};h.amount=0;}
 c.carrierId=o.unit.id;return o.unit;
}
function dispatchClause(s,p,c){
 if(c.carrierId||c.status!=='waiting')return;
 if(['grain','manpower'].includes(c.kind)){carrier(s,p,c,p.sites[c.from]);return;}
 if(c.kind==='prisoner'){const prisoner=s.campaign.domestic.people.find(t=>t.id===c.officerId&&t.status==='CAPTIVE'&&t.fate?.captor===c.from);if(!prisoner){failContract(s,p,'俘虏已失去拘押权');return;}if(prisoner.custody)return;const u=carrier(s,p,c,prisoner.cityId,'prisoner',p.meetingCity);if(u&&u.mission.purpose==='prisoner')startPrisonerEscort(s,p,c,u,prisoner);}
}
function startPrisonerEscort(s,p,c,u,prisoner){
 const m=u.mission;m.purpose='prisoner';m.targetCity=p.meetingCity;m.route=diplomaticRoute(s,m.location,p.meetingCity,c.from,c.to,'envoy',p.id)||[];m.progress=0;m.phase=m.route.length?'outbound':'work';m.captiveId=prisoner.id;prisoner.diplomaticEscort=u.id;
 updateEscortedPosition(prisoner,m);
}

function failContract(s,p,reason,{fault=null,terminate=false}={}){
 if(p.status!=='signed'||p.failure&&!terminate)return;
 const preserveProtection=!fault&&!terminate&&p.clauses.some(c=>['peace','nonaggression','alliance'].includes(c.kind)&&(!isPeaceCession(p)||['active','done'].includes(c.status))),hasDebt=p.clauses.some(c=>c.deferred&&c.status==='waiting');
 p.status=preserveProtection||hasDebt?'signed':'failed';p.failure=reason;
 for(const c of p.clauses)if(!c.deferred&&(!preserveProtection||!['peace','nonaggression','alliance','envoyPass','tradePass','militaryPass','station'].includes(c.kind)))if(!['done','expired'].includes(c.status))c.status='failed';
 for(const e of p.escrow){if(e.kind==='gold'){const home=town(s,e.cityId);if(home?.owner===e.faction){addCityGold(s,home,e.amount);e.amount=0;}}else if(e.amount){const c=town(s,e.cityId),cap=e.kind==='grain'?grainCapacity(c):30000,n=Math.min(e.amount,Math.max(0,cap-c[e.kind]));c[e.kind]+=n;e.amount-=n;}}
 for(const t of s.campaign.domestic.people.filter(t=>t.diplomaticLock===p.id)){if(![...servingPeople(s).values()].some(o=>o.unit.mission?.captiveId===t.id)){delete t.diplomaticLock;delete t.diplomaticEscort;}}
 for(const o of servingPeople(s).values())if(o.unit.mission?.type==='diplomacy'&&o.unit.mission.projectId===p.id)beginReturn(s,o.unit);
 if(fault&&p.factions.includes(fault))s.campaign.diplomacy.credit[fault]=Math.max(0,(s.campaign.diplomacy.credit[fault]??100)-15);
 for(const f of p.factions)emit(s,p,'failed',`外交履约中止：${reason}，未付款项解除预留，物资原路退回，已有债务仍须偿还。`,{faction:f});
}
function advanceMission(s,u){
 const m=u.mission;if(!m||m.type!=='diplomacy'||m.lastDay===s.campaign.day)return;m.lastDay=s.campaign.day;
 const p=[...s.campaign.diplomacy.proposals,...s.campaign.diplomacy.contracts].find(p=>p.id===m.projectId),c=p?.clauses.find(c=>c.id===m.clauseId),other=p?.factions.find(f=>f!==m.faction);
 if(m.cancelled&&m.purpose==='envoy')cancelUnsignedProposal(s,m.projectId);
 const home=town(s,m.homeCity);
 if(home?.owner!==m.faction){
  const index=home?.units.indexOf(u);
  if(index>=0){home.manpower+=u.troops+u.wounded;u.troops=0;u.wounded=0;home.units.splice(index,1);s.campaign.idle.push({unit:u,faction:m.faction,location:m.location,destination:null,remainingDays:0});}
  beginReturn(s,u,{lostHome:true,partner:other});
  if(town(s,m.homeCity)?.owner!==m.faction)return;
 }else if(m.cancelled||!p)beginReturn(s,u);
 if(!p)return;
 const policy=s.campaign.diplomacy.policies[m.faction],turn=Math.floor((s.campaign.day-1)/10);if(policy.feeTurn!==turn){policy.feeTurn=turn;policy.fees=0;}
 if(policy.fees+R.dailyFare>policy.feeBudget||town(s,m.homeCity)?.owner!==m.faction||town(s,m.homeCity).gold<R.dailyFare+Math.max(town(s,m.homeCity).budget.goldReserve,policy.goldReserve)){m.blocked='外交行资不足，等待经费';return;}
 addCityGold(s,town(s,m.homeCity),-R.dailyFare);policy.fees+=R.dailyFare;p.expenses??={};p.expenses[m.faction]=(p.expenses[m.faction]||0)+R.dailyFare;
 emit(s,p,'fare-'+s.campaign.day,`${u.name}今日用去${R.dailyFare}金行资。`,{faction:m.faction,cityId:m.homeCity,officerId:u.id,siteId:m.location,result:{clauseId:m.clauseId,fare:R.dailyFare}});
 if(m.blocked==='外交行资不足，等待经费')delete m.blocked;
 if(m.phase==='work'&&m.location!==m.targetCity&&m.purpose!=='envoy'){const path=diplomaticRoute(s,m.location,m.targetCity,m.faction,other,m.cargo?'trade':'envoy',p.id);if(path){m.route=path;m.phase=path.length?'outbound':'work';}else m.blocked='等待运送道路恢复';}
 if(m.phase==='work')return;
 const captive=escortedCaptive(s,u);
 // Older returning carriers can still name a prisoner already handed over.
 if(!captive)delete m.captiveId;
 const speed=m.purpose==='prisoner'?R.captiveSpeed:m.cargo?R.cargoSpeed:R.lightSpeed;let budget=speed;
 while(m.route.length&&budget>0){const from=m.location,to=m.route[0],cost=roadCost(s,from,to),used=Math.min(budget,cost-m.progress);
  const destination=town(s,to),allowed=!destination.owner||[m.faction,other,'neutral'].includes(destination.owner)||diplomaticPassage(s,m.faction,to,m.cargo?'trade':'envoy',passageContract(m)),blocked=s.campaign.battles.some(r=>!r.settled&&r.cityId===to)||s.armies.some(a=>!a.travel&&a.location===to&&a.units.some(u=>u.troops>0)&&![m.faction,other].includes(a.faction)&&factionsHostile(s,m.faction,a.faction));
  if(!allowed||blocked){m.blocked='通行路线受阻';if(m.progress===0){const alternative=diplomaticRoute(s,from,m.phase==='return'?m.homeCity:m.targetCity,m.faction,other,m.cargo?'trade':'envoy',passageContract(m));if(alternative&&alternative[0]!==to){m.route=alternative;continue;}}emit(s,p,'blocked',`${u.name}在${town(s,from).name}附近受阻，等待通行或返城。`,{faction:m.faction,officerId:u.id,siteId:from,result:{clauseId:m.clauseId}});break;}
  {
   const hit=transportEnemy(s,{unit:u,faction:m.faction,location:from,diplomaticContract:p.id,diplomaticEnvoy:m.cargo||m.captiveId?null:u.id},to,m.progress/cost,(m.progress+used)/cost,0,1);
   if(hit){
    const edge={from,to,fraction:hit.fraction??m.progress/cost},eventId=`diplomatic-loss:${p.id}:${u.id}`;
    if(m.cargo?.amount)transportMerit(s,u,m.faction,m.sourceCity||m.homeCity,m.deliveryCity||m.targetCity,{[m.cargo.kind]:m.cargo.amount},{sourceId:`diplomacy-loss:${p.id}:${u.id}`,failed:true,reason:'外交押运遇敌损失'});
    else if(m.purpose==='envoy')settleOfficerMerit(s,u,{sourceId:`diplomacy-loss:${p.id}:${u.id}`,amount:-PROGRESSION.failures.transportMinimum,faction:m.faction,cityId:m.homeCity,category:'diplomacy',reason:'出使遭敌截获'});
    if(m.cargo)m.cargo.amount=0;
    if(captive)interceptCaptive(s,captive,hit.faction,edge,`${eventId}:captive:${captive.id}`);
    const saved=s.cities.find(t=>t.units.includes(u));
    if(saved)saved.manpower+=u.troops+u.wounded;
    u.troops=0;u.wounded=0;delete u.mission;
    // The envoy lost this posting, even if he escapes to a friendly city.
    // A carrier may have a separate, suspended posting which must survive.
    if(m.purpose==='envoy'&&diplomaticAssignment(s,u.id)?.projectId===m.projectId)clearDiplomaticAppointments(s,[u.id]);
    resolveOfficerLoss(s,{unit:u,faction:m.faction,location:from,enemy:hit.faction,eventId,edge,reason:m.cargo||captive?'外交押运遇敌':'使臣出行遇敌'});
    if(p.signedDay!==undefined)failContract(s,p,p.factions.includes(hit.faction)?'外交人员遭对方截获':'外交人员遭第三方截获');
    else if(['outbound','negotiating','pending','approved'].includes(p.status)){
     p.status='cancelled';closePendingReports(s,p);emit(s,p,'failed','实际使臣出行遭截获，未签方案中止。');
    }
    return;
   }
  }
  m.progress+=used;budget-=used;if(m.progress>=cost){m.location=to;m.route.shift();m.progress=0;}
  if(captive)updateEscortedPosition(captive,m);
 }
 if(m.route.length)return;delete m.blocked;
 if(m.purpose==='evacuation'&&m.phase!=='return'){if(captive){delete captive.diplomaticLock;delete captive.diplomaticEscort;delete captive.custody;}delete m.captiveId;beginReturn(s,u);return;}
 if(m.phase==='return'){
  if(captive){delete captive.diplomaticLock;delete captive.diplomaticEscort;delete captive.custody;delete m.captiveId;}
  if(m.cargo?.amount){const city=town(s,m.location),cap=m.cargo.kind==='grain'?grainCapacity(city):30000,n=Math.min(m.cargo.amount,Math.max(0,cap-city[m.cargo.kind]));city[m.cargo.kind]+=n;m.cargo.amount-=n;if(m.cargo.amount){m.blocked='返城仓储不足';return;}}
  const a=diplomaticAssignment(s,u.id);if(a){a.projectId=null;a.homeCity=m.location;a.nextDay=s.campaign.day;a.waiting='已返城';if(a.dismissed||u.id===factionLord(s,m.faction))s.campaign.diplomacy.assignments=s.campaign.diplomacy.assignments.filter(x=>x!==a);}
  const source=s.cities.find(t=>t.units.includes(u));if(source&&source.id!==m.location){source.manpower+=u.troops+u.wounded;u.troops=0;u.wounded=0;source.units=source.units.filter(x=>x!==u);s.campaign.idle.push({unit:u,faction:m.faction,location:m.location,destination:null,remainingDays:0});}
  const idle=s.campaign.idle.find(o=>o.unit===u);if(idle)idle.location=m.location;u.homeCity=m.location;delete u.mission;emit(s,p,'returned-home',`${u.name}已返城。`,{faction:m.faction,cityId:m.location,officerId:u.id,result:{clauseId:m.clauseId}});return;
 }
 if(m.purpose.startsWith('collect-')){
  const purpose=m.purpose.slice(8);m.purpose=purpose;m.targetCity=m.deliveryCity;m.route=diplomaticRoute(s,m.location,m.targetCity,m.faction,other,purpose==='cargo'?'trade':'envoy',p.id)||[];m.phase=m.route.length?'outbound':'work';
  if(purpose==='cargo'){const h=holding(p,c);m.cargo={kind:c.kind,amount:h.amount};h.amount=0;}
  if(purpose==='prisoner'){const prisoner=s.campaign.domestic.people.find(t=>t.id===c.officerId);if(prisoner)startPrisonerEscort(s,p,c,u,prisoner);}
  if(purpose==='evacuation'){const prisoner=s.campaign.domestic.people.find(t=>t.id===m.evacuationId);if(prisoner&&prisoner.cityId===m.location){m.captiveId=prisoner.id;if(m.route.length)prisoner.custody={destination:m.targetCity,route:[...m.route],progress:0};}}return;
 }
 m.phase='work';m.workStartDay=s.campaign.day+1;if(m.purpose==='envoy'&&p.status==='outbound')p.status='negotiating';
}
function unloadCargo(s,p,c){const u=servingPeople(s).get(c.carrierId)?.unit,m=u?.mission;if(c.status!=='waiting'||!m||m.projectId!==p.id||m.clauseId!==c.id||m.purpose!=='cargo'||m.phase!=='work'||m.cargo?.kind!==c.kind||m.location!==p.sites[c.to])return;const city=town(s,m.location);if(city.owner!==c.to){failContract(s,p,'君主城交付地点失守');return;}
 const cap=c.kind==='grain'?grainCapacity(city):30000,n=Math.min(m.cargo.amount,c.amount-c.delivered,Math.max(0,Math.floor(cap-city[c.kind])));city[c.kind]+=n;m.cargo.amount-=n;c.delivered+=n;c.remaining-=n;
 if(n>0)transportMerit(s,u,c.from,p.sites[c.from],city.id,{[c.kind]:n},{sourceId:`diplomacy-cargo:${p.id}:${c.id}:${c.delivered}`,reason:'完成外交押运'});
 if(n>0)emit(s,p,`unload-${c.delivered}`,`${u.name}向${city.name}交付${n}${c.kind==='grain'?'粮':'预备兵'}。`,{faction:c.to,officerId:u.id,cityId:city.id,result:{clauseId:c.id,actual:n}});
 if(!m.cargo.amount){completeClause(s,p,c,`${ACTIONS[c.kind]}完成：${c.delivered}。`);m.cargo=null;beginReturn(s,u);}else m.blocked='收货君主城仓储不足';
}
function releasePrisoners(s,p){
 const clauses=p.clauses.filter(c=>c.kind==='prisoner'&&c.status==='waiting');
 if(!clauses.length)return;
 const people=servingPeople(s),handoffs=[];
 for(const clause of clauses){
  const carrier=people.get(clause.carrierId)?.unit,m=carrier?.mission;
  if(m?.projectId!==p.id||m.captiveId!==clause.officerId||m.phase!=='work'||m.location!==p.meetingCity)return;
  const prisoner=escortedCaptive(s,carrier);
  if(!prisoner||prisoner.fate.captor!==clause.from||prisoner.cityId!==p.meetingCity||prisoner.custody)return;
  handoffs.push({clause,prisoner,carrier});
 }
 for(const {clause,prisoner,carrier} of handoffs){
  const error=releaseCaptive(s,prisoner.id,{automatic:true,diplomatic:true});
  if(error){failContract(s,p,error);return;}
  delete carrier.mission.captiveId;
  clause.delivered=1;
  completeClause(s,p,clause,`${prisoner.unit.name}完成真实交接并获释返城。`,'prisoner');
  beginReturn(s,carrier);
 }
}
function transferCities(s,p){const clauses=p.clauses.filter(c=>c.kind==='city'&&c.status==='waiting');if(!clauses.length)return;
 const error=cityTransferError(s,p);if(error){failContract(s,p,error);return;}
 if(clauses.some(c=>c.effectiveDay>s.campaign.day||c.after?.some(id=>!['done','active'].includes(p.clauses.find(x=>x.id===id)?.status))))return;
 for(const c of clauses){const city=town(s,c.cityId);if(city.owner!==c.from||s.campaign.battles.some(r=>!r.settled&&r.cityId===c.cityId)){failContract(s,p,'交接城市归属或战场条件改变');return;}
  const homes=s.cities.filter(t=>t.owner===c.from&&!clauses.some(x=>x.cityId===t.id)).sort((a,b)=>a.id.localeCompare(b.id));if(!homes.length){failContract(s,p,'原方缺少可撤离城市');return;}
  const prisoners=s.campaign.domestic.people.filter(t=>t.status==='CAPTIVE'&&t.cityId===city.id);
  for(const prisoner of prisoners){if(prisoner.custody||prisoner.diplomaticLock)continue;const escort=carrier(s,p,{...c,from:c.from,to:c.from},city.id,'evacuation',homes[0].id);if(escort){const m=escort.mission;m.evacuationId=prisoner.id;prisoner.diplomaticLock=p.id;prisoner.diplomaticEscort=escort.id;if(m.purpose==='evacuation'){m.captiveId=prisoner.id;if(m.route.length)prisoner.custody={destination:homes[0].id,route:[...m.route],progress:0};}}}
  if(prisoners.length)continue;
  for(const o of cityPersonnel(s,city.id)){if(o.unit.mission)return;cancelDomestic(s,o.unit.id,'和平交接城池');if(city.governor===o.unit.id){city.governor=null;city.domestic.approvalGovernor=null;}const error=transferOfficer(s,o.unit.id,homes[0].id,{scheduled:true,faction:c.from});if(error)return;}
  for(const a of s.armies.filter(a=>a.faction===c.from&&!a.travel&&a.location===city.id)){if(armyBattle(s,a.id))return;orderCampaignArmy(s,a.id,homes[0].id,'auto',{scheduled:true,faction:c.from});}
  if(!p.receivers[c.id]){const receive={...c,from:c.to,to:c.from};const u=carrier(s,p,receive,p.sites[c.to],'handover',city.id);if(u)p.receivers[c.id]=u.id;}
 }
 if(clauses.some(c=>s.campaign.domestic.people.some(t=>t.status==='CAPTIVE'&&t.cityId===c.cityId)||cityPersonnel(s,c.cityId).length||s.armies.some(a=>a.location===c.cityId&&!a.travel&&a.faction===c.from)||servingPeople(s).get(p.receivers[c.id])?.unit.mission?.location!==c.cityId))return;
 for(const c of clauses){const city=town(s,c.cityId);delete city.domestic.focus;city.owner=c.to;city.domestic.owner=c.to;city.domestic.reserved=0;city.domestic.preparation={intent:null,shield:null};city.governor=null;city.domestic.approvalGovernor=null;c.delivered=1;}
 reconcileDomestic(s);
 for(const c of clauses){completeClause(s,p,c,`${town(s,c.cityId).name}和平交接至${FACTIONS[c.to].name}，未触发战斗伤亡。`,'city');const u=servingPeople(s).get(p.receivers[c.id])?.unit;if(u)beginReturn(s,u);}
}
function settleGold(s,p,c){const e=holding(p,c);if(c.status!=='waiting'||!e||c.effectiveDay>s.campaign.day||c.after?.some(id=>!['done','active'].includes(p.clauses.find(x=>x.id===id)?.status)))return;
 if(c.deferred){if(s.campaign.day<c.dueDay)return;const n=Math.min(Math.max(0,c.amount-c.delivered-e.amount),Math.floor(Math.max(0,town(s,p.sites[c.from]).owner===c.from?town(s,p.sites[c.from]).gold-Math.max(town(s,p.sites[c.from]).budget.goldReserve,s.campaign.diplomacy.policies[c.from].goldReserve):0)));if(n){addCityGold(s,town(s,p.sites[c.from]),-n);e.amount+=n;}if(s.campaign.day>c.dueDay+10&&!c.overdue){c.overdue=true;s.campaign.diplomacy.credit[c.from]=Math.max(0,(s.campaign.diplomacy.credit[c.from]??100)-15);for(const f of p.factions)emit(s,p,'failed','约定债务逾期，未清余额继续保留。',{faction:f,result:{clauseId:c.id}});}}
 if(!e.amount||town(s,p.sites[c.to])?.owner!==c.to)return;
 const exchanges=p.clauses.filter(x=>x.from===c.to&&x.to===c.from&&['grain','manpower','prisoner','city','deploy'].includes(x.kind));let fraction=1;
 if(exchanges.length)fraction=Math.min(...exchanges.map(x=>x.kind==='deploy'?(x.arrivedDay?1:0):x.delivered/(x.amount||1)));
 const amount=Math.min(e.amount,Math.max(0,Math.floor(c.amount*fraction)-c.delivered));if(!amount)return;e.amount-=amount;c.delivered+=amount;c.remaining-=amount;addCityGold(s,town(s,p.sites[c.to]),amount);
 emit(s,p,`payment-${c.delivered}`,`君主城收支：向${FACTIONS[c.to].name}支付${amount}金。`,{faction:c.from,officerId:null,result:{clauseId:c.id,actual:amount}});
 if(c.delivered===c.amount){completeClause(s,p,c,`约定${c.amount}金已全部结算。`);if(c.gift){const key=diplomaticPair(c.from,c.to),relation=s.campaign.diplomacy.relations[key]||0;s.campaign.diplomacy.relations[key]=relationAfterGift(relation,c.amount);
  emit(s,p,'gift-settled',`赠礼${c.amount}金，${FACTIONS[c.to].name}与我方交情由${relation}升至${s.campaign.diplomacy.relations[key]}。`,{faction:c.from,result:{clauseId:c.id}});}}
}

function executeClause(s,p,c){
 if(c.status!=='waiting'||c.effectiveDay>s.campaign.day)return;
 if(c.after?.some(id=>!['done','active'].includes(p.clauses.find(x=>x.id===id)?.status)))return;
 if(c.startDay&&c.startDay>s.campaign.day)return;
 if(isPeaceCession(p)&&['peace','nonaggression'].includes(c.kind)&&c.duration)c.untilDay=s.campaign.day+c.duration-1;
 if(c.kind==='peace'){s.campaign.diplomacy.wars[diplomaticPair(c.from,c.to)]={active:false,day:s.campaign.day};settleDiplomaticCeasefire(s,c.from,c.to);c.status='active';}
 else if(['nonaggression','alliance','trade','restrictAid','envoyPass','tradePass','militaryPass','station'].includes(c.kind))c.status='active';
 else if(c.kind==='declare'){const error=declareDiplomaticWar(s,c.from,c.enemy,{approved:true});if(error){failContract(s,p,error);return;}c.status='done';}
 else if(c.kind==='deploy'){
  if(!factionsHostile(s,c.from,c.enemy)&&p.clauses.some(x=>x.kind==='declare'&&x.from===c.from&&x.enemy===c.enemy&&x.status!=='done'))return;
  if(!c.armyId){if(militaryAidRestricted(s,c.from,c.to)){failContract(s,p,'现有不援助承诺禁止这次出兵');return;}const units=c.officerIds.map(id=>town(s,c.cityId)?.units.find(u=>u.id===id));if(units.some(u=>!u||u.mission)){failContract(s,p,'援军人员已变化');return;}const q={cityId:c.cityId,officerIds:c.officerIds,leader:units.slice().sort((a,b)=>b.leadership-a.leadership)[0].id,advisor:units.slice().sort((a,b)=>b.intellect-a.intellect)[0].id,target:c.targetId,policy:'auto',route:c.route};const error=launchExpedition(s,q,{scheduled:true,faction:c.from});if(error){failContract(s,p,error);return;}c.armyId=s.armies.at(-1).id;s.armies.at(-1).diplomaticTask={contractId:p.id,clauseId:c.id,recipient:c.to,enemy:c.enemy,untilDay:c.deadline+c.duration};emit(s,p,'army-departure',`约定援军${s.armies.at(-1).name}已出发。`,{faction:c.to,result:{clauseId:c.id,armyId:c.armyId}});}
  const army=s.armies.find(a=>a.id===c.armyId);if(army?.location===c.targetId&&!army.travel||armyBattle(s,c.armyId)?.cityId===c.targetId){c.delivered=1;c.arrivedDay=s.campaign.day;c.untilDay=s.campaign.day+c.duration-1;c.status='active';army.diplomaticTask.untilDay=c.untilDay;for(const f of p.factions)emit(s,p,'aid','援军已抵达约定地点。',{faction:f,result:{clauseId:c.id,armyId:c.armyId}});}else if(s.campaign.day>c.deadline)failContract(s,p,'援军未能在约定时间抵达');
 }
 else if(c.kind==='withdraw'){const a=s.armies.find(a=>a.id===c.armyId);if(!a){failContract(s,p,'撤离军团已不存在');return;}if(a.location===c.targetId&&!a.travel)c.status='done';else if(!a.route.length&&!armyBattle(s,a.id))orderCampaignArmy(s,a.id,c.targetId,'auto',{scheduled:true,faction:c.from});}
 else if(c.kind==='spoils'){const city=town(s,c.cityId);if(city?.owner===c.from){c.kind='city';c.effectiveDay=s.campaign.day;}else if(city&&![c.enemy,c.from].includes(city.owner))c.status='failed';}
 else if(c.kind==='terminate'){const old=s.campaign.diplomacy.contracts.find(x=>x.id===c.contractId);if(old)failContract(s,old,'双方批准提前解约',{terminate:true});c.status='done';}
 else if(c.kind==='intelligence'){
  const deliveries=exchangeDispatches(s,p.clauses);
  if(!deliveries){failContract(s,p,'双方没有可互换的更新军报');return;}
  for(const {to,notes} of deliveries){
   const term=p.clauses.find(x=>x.to===to);
   term.status='done';term.delivered=notes.length;
   emit(s,p,'intelligence',notes.map(n=>dispatchText(s,n)).join('。')+'。军报仅记原观察日，不提供当前视野。',{faction:to,result:{clauseId:term.id}});
  }
 }
 else if(c.kind==='supply'){
  const a=s.armies.find(a=>a.id===(c.armyId||p.clauses.find(x=>x.id===c.deploymentId)?.armyId)&&a.faction===c.to),source=town(s,p.sites[c.from]),e=holding(p,c);if(!a||a.travel||a.location!==source.id||source.owner!==c.from||!e)return;const n=Math.floor(Math.min(c.amount-c.delivered,e.amount,a.supplyCapacity-a.supply));if(n<=0)return;e.amount-=n;a.supply+=n;c.delivered+=n;c.remaining-=n;emit(s,p,'supply-'+c.delivered,`从${source.name}的预留粮中为${a.name}补给${n}粮。`,{faction:c.from,result:{clauseId:c.id,armyId:a.id,actual:n}});if(c.delivered>=c.amount)completeClause(s,p,c,'约定的补给已用完。','aid');
 }
 if(c.status==='active'){c.effectiveDay=s.campaign.day;if(c.duration)c.untilDay=s.campaign.day+c.duration-1;for(const f of p.factions)emit(s,p,'effective',`${ACTIONS[c.kind]}生效${c.untilDay?'，至第'+c.untilDay+'天':''}。`,{faction:f,result:{clauseId:c.id,important:strategicClause(p,c)}});}
}
function militaryTasks(s,p){
 for(const c of p.clauses.filter(c=>c.kind==='deploy'&&c.armyId&&['waiting','active','failed'].includes(c.status))){
  const a=s.armies.find(a=>a.id===c.armyId);if(!a||a.disbanded){failContract(s,p,'援军已覆没或解散');continue;}if(a.diplomaticTask?.contractId!==p.id)continue;
  const battle=armyBattle(s,a.id),node=a.travel?.to||a.location,owner=town(s,node)?.owner,foreign=owner&&owner!==a.faction&&owner!=='neutral'&&!factionsHostile(s,a.faction,owner),passageEnded=foreign&&!diplomaticPassage(s,a.faction,node,'military',null,a),stationEnded=c.status==='active'&&c.task==='defend'&&!a.travel&&!a.route.length&&foreign&&!diplomaticPassage(s,a.faction,node,'station',null,a);
  if(c.status==='waiting'&&passageEnded)failContract(s,p,'援军通行许可已到期，援军撤回');
  const ended=c.status==='failed'||c.status==='active'&&s.campaign.day>c.untilDay||!factionsHostile(s,c.from,c.enemy)||c.task==='attack'&&town(s,c.targetId)?.owner!==c.enemy||passageEnded||stationEnded;
  if(!ended)continue;if(battle){a.diplomaticTask.ending=true;continue;}
  const path=diplomaticRetreat(s,a.faction,a.location,a.travel?{from:a.travel.from,to:a.travel.to,fraction:a.travel.progress/roadLength(s,a.travel.from,a.travel.to)}:null,p.factions);if(!path)continue;
  applyDiplomaticWithdrawal(s,a,path,p.factions);delete a.diplomaticTask;if(c.status!=='failed')c.status='done';for(const f of p.factions)emit(s,p,'aid-end','任务结束，援军正在返城。',{faction:f,result:{clauseId:c.id,armyId:a.id}});
 }
}

function withdrawUnpermittedGuests(s){
 for(const a of s.armies){
  const node=a.travel?.to||a.location,owner=town(s,node)?.owner;
  if(a.disbanded||a.diplomaticTask||a.diplomaticWithdrawal||armyBattle(s,a.id)||!owner||owner===a.faction||owner==='neutral'||factionsHostile(s,a.faction,owner)||diplomaticPassage(s,a.faction,node,'station',null,a)||a.route.length&&diplomaticPassage(s,a.faction,node,'military',null,a))continue;
  const edge=a.travel?{from:a.travel.from,to:a.travel.to,fraction:a.travel.progress/roadLength(s,a.travel.from,a.travel.to)}:null,best=diplomaticRetreat(s,a.faction,a.location,edge,[a.faction,owner]);
  if(best){applyDiplomaticWithdrawal(s,a,best,[a.faction,owner]);emit(s,{id:`guest-${a.id}`,version:1,factions:[a.faction,owner],sites:{[owner]:node}},'withdrawal','通行许可已到期，军团正在返城。',{faction:owner,officerId:null,result:{armyId:a.id}});}else a.task='等待退路恢复';
 }
}
// Signing commits resources and can transfer a whole faction. Keep it out of planning imports.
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

function processTradeFramework(s,p,c){
 if(c.status!=='active'||p.failure||c.batchId&&s.campaign.diplomacy.contracts.some(b=>b.id===c.batchId&&b.status==='signed'))return;
 if(c.batchId){const previous=s.campaign.diplomacy.contracts.find(b=>b.id===c.batchId);c.used=(c.used||0)+(previous?.clauses.find(x=>x.kind==='grain')?.delivered||0);delete c.batchId;}
 const quota=c.quota-(c.used||0);if(quota<500)return;
 const parties=p.factions.map(f=>({f,r:diplomaticResources(s,f,p.sites[f])}));if(parties.some(x=>!x.r.city))return;
 const buyer=parties.slice().sort((a,b)=>a.r.city.grain-b.r.city.grain)[0],seller=parties.find(x=>x!==buyer),need=Math.max(0,Math.max(s.campaign.diplomacy.policies[buyer.f].grainReserve,cityFoodReserve(s,buyer.r.city,30))-buyer.r.city.grain);
 const amount=Math.floor(Math.min(quota,R.grainBatch,seller.r.grain,need,grainCapacity(buyer.r.city)-buyer.r.city.grain,buyer.r.gold/c.unitPrice)/100)*100;if(amount<500)return;
 const id=s.campaign.diplomacy.nextId++,clauses=[leg('grain',seller.f,buyer.f,{amount}),leg('gold',buyer.f,seller.f,{amount:Math.ceil(amount*c.unitPrice)}),...mutual('tradePass',seller.f,buyer.f,90),...mutual('envoyPass',seller.f,buyer.f,90)].map((x,i)=>({...x,id:i+1})),batch={id,version:p.version,parentId:p.id,frameClauseId:c.id,factions:[...p.factions],officerId:p.officerId,direction:'commerce',goal:'buyGrain',sites:structuredClone(p.sites),clauses,status:'approved',approvals:{},createdDay:s.campaign.day,expiresDay:s.campaign.day+R.offerDays,workDays:0,progress:0,expenses:{},attempts:0,reason:'按约定价格成交',escrow:[],receivers:{},meetingCity:p.meetingCity};
 if(clauseError(s,batch,{inherited:true}))return;
 for(const f of p.factions)batch.approvals[f]={version:batch.version,controller:p.approvals[f].controller,day:p.approvals[f].day,terms:terms(batch),sourceContractId:p.id};
 signProposal(s,batch);if(batch.status==='signed'){c.batchId=id;emit(s,p,'batch-'+id,`本次交易 ${amount} 粮，约定价${c.unitPrice}金／粮。`,{faction:buyer.f,result:{clauseId:c.id,batchId:id}});}
}
function processContract(s,p){
 if(p.status!=='signed')return;
 for(const c of p.clauses){if(c.kind!=='deploy'&&c.untilDay!==null&&c.untilDay<s.campaign.day&&c.status==='active'){c.status='expired';for(const f of p.factions)emit(s,p,'expired',`${ACTIONS[c.kind]}按期到期。`,{faction:f,result:{clauseId:c.id,important:strategicClause(p,c)}});}else if(c.untilDay===s.campaign.day+5&&c.status==='active')for(const f of p.factions)emit(s,p,'expiring',`${ACTIONS[c.kind]}还有5天到期。`,{faction:f,result:{clauseId:c.id,important:strategicClause(p,c)}});executeClause(s,p,c);if(p.status!=='signed')return;dispatchClause(s,p,c);if(['grain','manpower'].includes(c.kind))unloadCargo(s,p,c);if(c.kind==='trade')processTradeFramework(s,p,c);}
 militaryTasks(s,p);
 releasePrisoners(s,p);transferCities(s,p);if(isPeaceCession(p)&&!p.failure)for(const c of p.clauses.filter(c=>['peace','nonaggression'].includes(c.kind)))executeClause(s,p,c);for(const c of p.clauses.filter(c=>c.kind==='gold'))settleGold(s,p,c);
 settleDiplomaticMerit(s,p);
 const deliveries=p.clauses.filter(c=>['gold','grain','manpower','city','prisoner','deploy','intelligence','withdraw'].includes(c.kind));if(!p.fulfilledDay&&deliveries.length&&deliveries.every(c=>c.status==='done')){p.fulfilledDay=s.campaign.day;const continuing=[...new Set(p.clauses.filter(c=>c.status==='active').map(c=>ACTIONS[c.kind]))];for(const f of p.factions)emit(s,p,'fulfilled',`${diplomaticProposalLabel(p,f)}已完成全部交付。${continuing.length?`仍生效：${continuing.join('、')}。`:''}`,{faction:f,officerId:null});}
 if(s.campaign.day>p.deadline&&p.clauses.some(c=>c.status==='waiting'&&!c.deferred))failContract(s,p,'剩余交付已超过约定宽限');
 if(p.status==='signed'&&p.clauses.every(c=>['done','expired','failed'].includes(c.status))&&!p.escrow.some(e=>e.amount)){
  p.status=p.clauses.some(c=>c.status==='failed')?'failed':'completed';
  if(p.status==='completed'&&!p.initial&&!p.failure&&!p.parentId){
   // Credit only a real exchange or the full term of a joint pledge.
   const gain=p.clauses.some(c=>c.kind==='deploy')?12:p.clauses.some(c=>['grain','prisoner','manpower','withdraw'].includes(c.kind))?6:
    p.clauses.some(c=>c.kind==='intelligence'&&c.enemy)?4:p.clauses.filter(c=>c.kind==='restrictAid').length===2?(p.clauses.some(c=>c.kind==='alliance')?10:6):0;
   if(gain){
    const key=diplomaticPair(...p.factions),relations=s.campaign.diplomacy.relations,before=relations[key]||0;
    relations[key]=Math.min(100,before+gain);
    if(relations[key]>before)for(const f of p.factions)emit(s,p,'trust','如约履行，双方交情由'+before+'升至'+relations[key]+'。',{faction:f});
   }
  }
 }
}
function settleDiplomaticMerit(s,p){
 if(p.initial)return;
 if(p.parentId||p.failure)return;
 const actor=servingPeople(s).get(p.officerId),f=p.factions[0];if(!actor||actor.faction!==f)return;
 const meaningful=p.clauses.filter(c=>!['envoyPass','tradePass','militaryPass','station','restrictAid'].includes(c.kind));
 // Activity is a rolling report, not a lifetime idempotency ledger. Keep the
 // two independently earned milestones with the contract across compaction.
 const award=(kind,amount,reason)=>{if(p.meritAwards[kind]!==null)return;settleOfficerMerit(s,actor.unit,{sourceId:`diplomacy-${kind}:${p.id}`,amount,faction:f,cityId:p.sites[f],category:'diplomacy',reason});p.meritAwards[kind]=s.campaign.day;};
 if(meaningful.some(c=>['active','done'].includes(c.status)))award('effective',PROGRESSION.diplomacy.effective,'促成外交方案实际生效');
 // Conditions already met are credited once, independently of later expiry.
 if(meaningful.length&&meaningful.every(c=>c.kind==='deploy'?c.status==='done':['done','active'].includes(c.status))){const major=meaningful.some(c=>['city','prisoner','deploy','alliance','submission'].includes(c.kind));
  if(p.meritAwards.fulfilled===null&&p.originCity&&p.goal!=='terminate'){
   const city=town(s,p.originCity);
   if(city?.owner===f){
    const kinds=envoyReturns(actor.unit,p.direction);
    const leads=kinds.map(kind=>createOpportunity(s,city,kind,actor.unit.id,{source:p.introduction})).filter(Boolean);
    if(leads.length)emit(s,p,'homecoming',`${diplomaticProposalLabel(p,f)}已兑现，${actor.unit.name}${kinds.length>1?'折冲有功，':''}为${city.name}带来${leads.map(opportunityName).join('、')}，下旬起可用于${leads.map(opportunityUse).join('、')}。`,{cityId:city.id,result:{ownEnvoy:true,opportunity:leads[0].kind,opportunities:leads.map(o=>o.kind)}});
   }
  }
  award('fulfilled',major?PROGRESSION.diplomacy.majorFulfilled:PROGRESSION.diplomacy.fulfilled,'完成外交目标实际履约');}
}
function refundStoredAssets(s,p){if(!p.failure&&p.status==='signed')return;for(const e of p.escrow){if(!e.amount)continue;if(e.kind==='gold'){const home=town(s,e.cityId);if(home?.owner===e.faction){addCityGold(s,home,e.amount);e.amount=0;}continue;}const c=town(s,e.cityId);if(!c)continue;const cap=e.kind==='grain'?grainCapacity(c):30000,n=Math.max(0,Math.floor(Math.min(e.amount,cap-c[e.kind])));c[e.kind]+=n;e.amount-=n;}}

function policy_planDiplomaticAI(s){
 if(!isAITurnStart(s))return;
 const d=s.campaign.diplomacy;if(d.lastAIReview===s.campaign.day)return;d.lastAIReview=s.campaign.day;
 for(const p of [...d.proposals].filter(p=>p.status==='pending'&&p.expiresDay>=s.campaign.day))reviewFinalProposal(s,p,{planning:true});
 reviewDiplomaticAppointments(s,factions(s).filter(f=>isAIControlled(s,f)),f=>{
  const x=context(s,f);return x.city&&x.cities.reduce((n,c)=>n+cityPersonnel(s,c.id).length,0)>=3;
 });
}

export function advanceDiplomacy(s){
 const d=s.campaign.diplomacy;if(d.lastDay===s.campaign.day)return;d.lastDay=s.campaign.day;
 // Today’s rights and peace take effect before today’s journeys or military AI.
 for(const p of d.contracts.filter(p=>p.status==='signed')){for(const c of p.clauses.filter(c=>c.kind==='gold'))settleGold(s,p,c);for(const c of p.clauses.filter(c=>['peace','nonaggression','alliance','trade','restrictAid','envoyPass','tradePass','militaryPass','station','declare','intelligence','terminate'].includes(c.kind)))executeClause(s,p,c);}
 for(const o of [...servingPeople(s).values()])advanceMission(s,o.unit);
 for(const a of [...d.assignments])if(!isAIControlled(s,a.faction))prepareDiplomaticAssignment(s,a);
 for(const p of [...d.proposals]){if(['pending','outbound','negotiating','approved'].includes(p.status)&&p.expiresDay<s.campaign.day){p.status='expired';emit(s,p,'expired','最终方案超期，未自动接受。');const u=servingPeople(s).get(p.officerId)?.unit;if(u)beginReturn(s,u);}
  if(p.status==='negotiating'){const u=servingPeople(s).get(p.officerId)?.unit;if(u?.mission?.phase==='work'&&!u.mission.blocked&&u.mission.workStartDay<=s.campaign.day){p.progress+=diplomaticRate(u,p.direction);if(p.progress>=p.workDays)reviewFinalProposal(s,p);}}
  if(p.status==='approved')signProposal(s,p);
 }
 for(const p of [...d.contracts]){processContract(s,p);militaryTasks(s,p);refundStoredAssets(s,p);}withdrawUnpermittedGuests(s);resolveDiplomaticOrders(s);recordOfficerActivities(s);
}

export function validateDiplomacy(s){
 const d=s.campaign.diplomacy,fail=ok=>{if(!ok)throw Error('外交存档无效');},int=n=>Number.isSafeInteger(n)&&n>=0,ids=new Set();fail(d?.version===R.version&&int(d.nextId)&&d.nextId>0&&int(d.lastDay)&&d.lastDay<=s.campaign.day&&Array.isArray(d.assignments)&&Array.isArray(d.orders)&&Array.isArray(d.proposals)&&Array.isArray(d.contracts)&&d.wars&&d.policies);
 fail(d.contacts&&Object.keys(d.contacts).length===Object.keys(d.policies).length&&Object.entries(d.contacts).every(([f,id])=>Object.hasOwn(d.policies,f)&&s.cities.some(c=>c.id===id)));
 const queued=new Set();for(const q of d.orders){fail(int(q.id)&&q.id>0&&q.id<d.nextId&&FACTIONS[q.faction]&&['now','after'].includes(q.choice)&&int(q.requestedDay)&&q.requestedDay<=s.campaign.day&&q.command&&['assign','march','expedition','transfer','dismiss'].includes(q.command.kind)&&Array.isArray(q.officerIds)&&q.officerIds.length>0);for(const id of q.officerIds){fail(OFFICER_BY_ID[id]&&!queued.has(id));queued.add(id);}}
 const actors=new Set();for(const a of d.assignments){fail(int(a.id)&&a.id<d.nextId&&(a.version===undefined||int(a.version)&&a.version>0)&&OFFICER_BY_ID[a.officerId]&&!actors.has(a.officerId)&&FACTIONS[a.faction]&&DIRECTIONS[a.direction]&&town(s,a.homeCity)&&int(a.nextDay)&&(a.waitAction===null||int(a.waitAction)));actors.add(a.officerId);}
 for(const p of [...d.proposals,...d.contracts]){fail(int(p.id)&&p.id>0&&p.id<d.nextId&&!ids.has(p.id)&&int(p.version)&&p.version>0&&p.factions.length===2&&p.factions[0]!==p.factions[1]&&p.factions.every(f=>FACTIONS[f]&&town(s,p.sites[f]))&&OFFICER_BY_ID[p.officerId]&&DIRECTIONS[p.direction]&&GOALS[p.goal]&&['outbound','negotiating','pending','approved','signed','completed','rejected','expired','cancelled','failed'].includes(p.status)&&Array.isArray(p.clauses)&&p.clauses.length>0&&p.clauses.length<=60&&int(p.createdDay)&&p.createdDay<=s.campaign.day&&int(p.expiresDay)&&p.approvals);ids.add(p.id);
  fail(validSubmission(s,p));
  if(p.goal==='submission'){
   const completed=p.signedDay!==undefined,both=p.factions.every(f=>p.approvals[f]?.version===p.version);
   fail(Array.isArray(p.escrow)&&completed===d.contracts.includes(p)&&int(p.attempts));
   if(completed)fail(p.status==='completed'&&p.clauses.every(c=>c.status==='done'&&c.delivered===(c.amount||1)&&c.remaining===0)&&
     p.escrow.length===1&&p.escrow[0].amount===0&&s.campaign.talent.processedEvents.includes('submission:'+p.id)&&!s.cities.some(c=>c.owner===p.factions[1]));
   else fail(!p.escrow.length&&p.signedTerms===undefined&&(p.status!=='approved'||both)&&(p.status!=='pending'||!both)&&
     (!['outbound','negotiating'].includes(p.status)||!Object.keys(p.approvals).length));
  }
  const seen=new Set();for(const c of p.clauses){fail(int(c.id)&&c.id>0&&!seen.has(c.id)&&ACTIONS[c.kind]&&p.factions.includes(c.from)&&p.factions.includes(c.to)&&c.from!==c.to);seen.add(c.id);if(c.amount!==undefined)fail(int(c.amount)&&c.amount>0);if(c.kind==='intelligence'){
   fail(FACTIONS[c.enemy]&&!p.factions.includes(c.enemy)&&p.clauses.length===2&&p.clauses.some(x=>x.kind==='intelligence'&&x.to===c.from&&x.enemy===c.enemy));
   if(c.delivered!==undefined)fail(int(c.delivered)&&(c.status==='done'?c.delivered>=1&&c.delivered<=3:c.delivered===0));
  }else if(c.delivered!==undefined)fail(Number.isFinite(c.delivered)&&c.delivered>=0&&c.delivered<=(c.amount||1));}
  if(p.originCity!==undefined)fail(!!town(s,p.originCity)&&!p.initial&&!p.parentId);
  fail(validOpportunityReceipt(s,p.introduction,'envoy',p.officerId,p.originCity,p.factions[0]));
  if(p.introduction)fail(p.introduction.usedDay===p.createdDay);
  fail(Number.isFinite(p.progress)&&p.progress>=0&&int(p.workDays)&&p.workDays<=60&&Array.isArray(p.escrow)&&p.receivers&&typeof p.receivers==='object');
  if(p.signedDay!==undefined){const m=p.meritAwards;fail(m&&Object.keys(m).sort().join(',')==='effective,fulfilled'&&Object.values(m).every(day=>day===null||int(day)&&day>=p.signedDay&&day<=s.campaign.day)&&(m.fulfilled===null||m.effective!==null&&m.fulfilled>=m.effective)&&(!(p.initial||p.parentId)||Object.values(m).every(day=>day===null)));}
  else fail(p.meritAwards===undefined);
  for(const [f,a]of Object.entries(p.approvals))fail(p.factions.includes(f)&&a.version===p.version&&int(a.day)&&a.day<=s.campaign.day&&a.controller===(isPlayerControlled(s,f)?'player':'ai')&&typeof a.terms==='string'&&a.terms.length<100000);
  if(['pending','approved'].includes(p.status))fail(Object.values(p.approvals).every(a=>a.terms===terms(p)));
  if(p.signedDay!==undefined){fail(int(p.signedDay)&&p.signedDay>=p.createdDay&&p.signedDay<=s.campaign.day&&int(p.deadline)&&p.deadline>p.signedDay&&typeof p.signedTerms==='string'&&p.factions.every(f=>p.approvals[f]?.terms===p.signedTerms));const escrowIds=new Set();for(const e of p.escrow){const c=p.clauses.find(c=>c.id===e.clauseId);fail(c&&!escrowIds.has(e.clauseId)&&int(e.amount)&&e.amount<=c.amount-c.delivered&&['gold','grain','manpower'].includes(e.kind)&&e.kind===(c.kind==='supply'?'grain':c.kind)&&e.cityId===p.sites[e.faction]&&p.factions.includes(e.faction)&&e.faction===c.from);escrowIds.add(e.clauseId);}}
  if(['signed','completed'].includes(p.status))fail(p.signedDay!==undefined&&p.factions.every(f=>p.approvals[f]?.version===p.version));
  if(p.signedDay!==undefined){
   let approved;try{approved=JSON.parse(p.signedTerms);}catch{fail(false);}fail(approved?.version===p.version&&JSON.stringify(approved.sites)===JSON.stringify(p.sites)&&Array.isArray(approved.clauses)&&approved.clauses.length===p.clauses.length);
   const fixed=['kind','from','to','amount','gift','duration','cityId','officerId','route','resource','quota','unitPrice','deferred','dueOffset','milestone','aid','information','targetId','enemy','officerIds','troops','days','task','deadline','deploymentId','armyIds','troopCap','renews','startDay','contractId','after'];
   for(const original of approved.clauses){const c=p.clauses.find(c=>c.id===original.id);fail(c);for(const key of new Set([...Object.keys(original),...fixed,...(original.kind==='deploy'?[]:['armyId'])])){if(key==='kind'&&original.kind==='spoils'&&c.kind==='city')continue;fail(JSON.stringify(c[key])===JSON.stringify(original[key]));}}
  }
  if(p.parentId){const parent=d.contracts.find(x=>x.id===p.parentId),frame=parent?.clauses.find(x=>x.id===p.frameClauseId&&x.kind==='trade');fail(parent&&frame&&p.version===parent.version&&p.factions.every(f=>p.sites[f]===parent.sites[f]&&p.approvals[f]?.sourceContractId===parent.id&&p.approvals[f].controller===parent.approvals[f].controller)&&p.clauses.filter(c=>!['envoyPass','tradePass'].includes(c.kind)).length===2);const grain=p.clauses.find(c=>c.kind==='grain'),gold=p.clauses.find(c=>c.kind==='gold');fail(grain&&gold&&grain.amount<=frame.quota&&gold.amount===Math.ceil(grain.amount*frame.unitPrice)&&gold.from===grain.to&&gold.to===grain.from);}
 }
 for(const [pair,w]of Object.entries(d.wars))fail(pair.split(':').length===2&&pair.split(':').every(f=>FACTIONS[f])&&typeof w.active==='boolean'&&int(w.day)&&w.day<=s.campaign.day);
 for(const [f,p]of Object.entries(d.policies))fail(FACTIONS[f]&&GOALS[p.goal]&&['goldReserve','grainReserve','manpowerReserve','feeBudget','fees','feeTurn'].every(k=>int(p[k]))&&(p.target===null||FACTIONS[p.target]));
 for(const a of d.assignments)fail(a.projectId===null||ids.has(a.projectId)&&[...d.proposals,...d.contracts].some(p=>p.id===a.projectId&&p.officerId===a.officerId));
 for(const o of servingPeople(s).values()){validateDiplomaticMission(s,o.unit);const m=o.unit.mission;if(m?.type==='diplomacy'){const p=[...d.proposals,...d.contracts].find(p=>p.id===m.projectId);fail(p&&p.factions.includes(m.faction)&&(m.clauseId===null||p.clauses.some(c=>c.id===m.clauseId))&&['envoy','cargo','prisoner','handover','evacuation','collect-cargo','collect-prisoner','collect-handover','collect-evacuation'].includes(m.purpose)&&typeof m.cancelled==='boolean'&&typeof m.workDone==='boolean');if(m.cargo){const c=p.clauses.find(c=>c.id===m.clauseId);fail(c.kind===m.cargo.kind&&m.cargo.amount<=c.amount-c.delivered);}}}
 for(const a of s.armies)if(a.diplomaticTask){const t=a.diplomaticTask,p=d.contracts.find(p=>p.id===t.contractId),c=p?.clauses.find(c=>c.id===t.clauseId&&c.kind==='deploy');fail(c&&c.armyId===a.id&&c.from===a.faction&&c.to===t.recipient&&c.enemy===t.enemy&&int(t.untilDay));}
 for(const t of s.campaign.domestic.people)if(t.diplomaticLock){const p=d.contracts.find(p=>p.id===t.diplomaticLock);fail(t.status==='CAPTIVE'&&p&&(p.clauses.some(c=>c.kind==='prisoner'&&c.officerId===t.id)||t.diplomaticEscort)&&(!t.diplomaticEscort||servingPeople(s).get(t.diplomaticEscort)?.unit.mission?.projectId===p.id));}
}

export function planDiplomaticAI(...args){return runDecisionModule('planDiplomaticAI',args,()=>policy_planDiplomaticAI(...args));}
