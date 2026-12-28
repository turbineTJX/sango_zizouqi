import {trackOfficeDay,reviewCareer,presentPetitions} from './officer-career.mjs';
import {factionHasMainCity,isMainCity} from './city-classification.mjs';
import {CAPTIVE_TERMS} from './data/design/succession.mjs';
import {conquerTreasures,followTreasureOfficerFaction,treasureFate} from './treasures.mjs';
import {REVOLT_RULES} from './data/design/talent-loyalty.mjs';
import {workProfile,workQuantity} from './work-traits.mjs';
import {ACTIONS} from './domestic-designs.mjs';
import {mapNode,mapNodes,isJunction} from './road-network.mjs';
import {activityByDay} from './activity-query-index.mjs';
import {retainFactionMerit,meritChangeText,PROGRESSION} from './progression.mjs';
import {settleOfficerMerit,settleMeritCapacity} from './campaign-merit.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
import {cancelUnsignedProposal,clearDiplomaticAppointments,dismissDiplomat} from './diplomatic-operations.mjs';
import {recallScout} from './scouting.mjs';
import {assignDomestic} from './domestic-appointments.mjs';
import {appointGovernor} from './campaign-personnel.mjs';
import {disbandCityUnits} from './campaign-muster.mjs';
import {playerFaction} from './player-faction.mjs';
import {lightPersonnelSpeed,startPersonnelJourney} from './personnel-journey.mjs';
import {roadCost} from './strategic-movement.mjs';
import {cityPersonnel} from './city-personnel.mjs';
import {OFFICER_BY_ID,OFFICER_CATALOG} from './officer-catalog.mjs';
import {strategyTraits} from './officer-strategy.mjs';
import {passiveList} from './passives.mjs';
import {makeOfficer,newGame,validateSave,log,FACTIONS} from './engine.mjs';
import {nationalScenario,nationalWorld,nationalPersonnel,talentScenarioEntry} from './national-scenarios.mjs';
import {relationshipInfo,changeRelationshipScore} from './relationships.mjs';
import {setHireGrade} from './officer-salaries.mjs';
import {canFundHire} from './personnel-budget.mjs';
import {expectedGrade,failPersuasion,persuasionStep,contactProgress,firstService,serviceProgress,willingToTalk,introductionProgress,TALENT_RULES,talentTurn,talentKey,righteousness,relation,servingPeople,factionLord,isLord,loyaltyWarningThreshold,loyaltyResignationChance,legalRoad,cityBesieged,refreshTalentDemand,talentContext,willingness,projectNeed,talentEligibility,persuasionEligibility,TALENT_REASONS} from './talent-core.mjs';
import {scenarioDateDay} from './scenario-date.mjs';
import {configuredScenarioOfficer} from './scenario-opening.mjs';
import {data,day,talentRandom,report,record,discoverTalent} from './talent-search.mjs';
import {findCampaignRoute} from './campaign-routes.mjs';

export {prepareEnemyDomestic} from './ai-policy/domestic-staffing.mjs';
export {talentRandom,seekTalent,seekIntroductions,discoverTalent,unknownTalent,talentCandidates} from './talent-search.mjs';

const randomInt=(s,a,b)=>a+Math.floor(talentRandom(s)*(b-a+1));
export function initializeTalent(s){
 s.campaign.talent={version:TALENT_RULES.version,seed:(s.seed^0x9a325f17)>>>0,records:{},projects:{},knowledge:{},demands:{},demandSignature:'',demandMonth:-1,reports:[],processedEvents:[],defeats:{},lastDay:day(s)-1,nextProject:1};
 const occupied=servingPeople(s),spec=nationalScenario(s.campaign.scenarioId),t=data(s),presets=new Map((spec?nationalPersonnel(spec.id,s.cities):[]).map(o=>[o.id,o]));let index=0,missing=0;
 for(const f of new Set(s.cities.map(c=>c.owner)))if(f!=='neutral'){t.knowledge[f]={};}
 s.campaign.domestic.people=[];
 for(const u of OFFICER_CATALOG){
  const r=record(s,u.id);if(occupied.has(u.id)){r.meritFaction=occupied.get(u.id).faction;continue;}
  const entry=talentScenarioEntry(s.campaign.scenarioId,u,s.cities),preset=presets.get(u.id),location=preset?.cityId||entry.activityCityIds[0],cityId=location||s.cities[index++%s.cities.length].id;if(!location&&entry.autoEligible)missing++;
  const d=spec?.customDocument||(spec?{...spec,month:spec.month||1,day:spec.day||1}:null);
  const defaultDebut=entry.earliestTurn===null?1:1+10*randomInt(s,entry.earliestTurn,entry.latestTurn);
  const debutDay=preset?Math.max(day(s),scenarioDateDay(d,preset.debutDate),preset.state==='free'?scenarioDateDay(d,preset.freeDate):0):defaultDebut;
  const status=preset?({dead:'DEAD',excluded:'EXCLUDED'}[preset.state]||(debutDay>day(s)?'NOT_DEBUTED':preset.state==='captive'?'CAPTIVE':'FREE')):!entry.autoEligible?'EXCLUDED':spec&&spec.kind!=='fictional'&&u.deathYear&&u.deathYear<spec.year?'DEAD':debutDay>day(s)?'NOT_DEBUTED':'FREE';
  r.phase=talentRandom(s)<.35?'SEEK':'WAIT';r.phaseUntilDay=debutDay+(r.phase==='SEEK'?180:randomInt(s,3,36)*10);
  const p={id:u.id,cityId:preset?.cityId||cityId,status,debutDay,travel:null};
  if(preset&&spec.customDocument&&!['DEAD','EXCLUDED'].includes(status)){p.unit={...configuredScenarioOfficer(preset,0,0,d.level,s.seed),homeCity:preset.state==='captive'?d.forces.find(f=>f.id===preset.faction).capitalId:p.cityId};if(status==='CAPTIVE')p.fate={originalFaction:spec.factionMap[preset.faction],captor:spec.factionMap[preset.captor],day:day(s),eventId:'scenario-captive-'+p.id,reason:'剧本初始俘虏'};}
  if(preset?.loyalty!==undefined)s.campaign.domestic.loyalty[u.id]=preset.loyalty;
  s.campaign.domestic.people.push(p);
 }
 if(missing)report(s,'initialization',null,`${missing}名人物暂无活动城市配置，暂按地图顺序分布；不代表历史地理。`);
 refreshTalentDemand(s,true);
}
export function activateScheduledScenarioPeople(s){
 if(!s.campaign.domestic.people.some(p=>p.status==='NOT_DEBUTED'&&p.debutDay<=day(s)))return;
 const spec=nationalScenario(s.campaign.scenarioId);if(!spec)return;
 const d=spec.customDocument||spec,entries=new Map(nationalPersonnel(spec.id,nationalWorld(spec.id).cities).map(o=>[o.id,o])),runtimeFaction=f=>spec.factionMap?.[f]||f;
 for(const p of [...s.campaign.domestic.people]){
  if(p.status!=='NOT_DEBUTED'||p.debutDay>s.campaign.day)continue;
  const entry=entries.get(p.id);
  const faction=runtimeFaction(entry?.faction),home=s.cities.find(c=>c.id===p.cityId);
  if(entry?.state==='serving'&&home?.owner===faction){
   const unit=p.unit||configuredScenarioOfficer(entry,0,0,d.level||3,s.seed);unit.homeCity=home.id;
   s.campaign.domestic.people=s.campaign.domestic.people.filter(o=>o!==p);
   if(unit.troops+unit.wounded>0)home.units.push(unit);else s.campaign.idle.push({unit,faction,location:home.id,destination:null,remainingDays:0});
   s.campaign.domestic.loyalty[p.id]=entry.loyalty??85;Object.assign(record(s,p.id),{meritFaction:faction,graceUntilDay:day(s)+90});
   if(entry.role==='governor')appointGovernor(s,home.id,p.id,{scheduled:true,faction});
   else if(entry.role)assignDomestic(s,home.id,entry.role,p.id,{scheduled:true,faction});
   if(faction===playerFaction(s))report(s,'signed',p.id,unit.name+'已在'+home.name+'登场任职。',faction);
  }else if(entry?.state==='captive'&&home?.owner===runtimeFaction(entry.captor)){p.status='CAPTIVE';p.fate={originalFaction:runtimeFaction(entry.faction),captor:runtimeFaction(entry.captor),day:day(s),eventId:'scenario-captive-'+p.id,reason:'剧本初始俘虏'};}
  else {p.status='FREE';if(entry?.state==='serving'&&p.unit){p.unit.troops=0;p.unit.wounded=0;}}
 }
}
// Invitations and local volunteers move the same real person from its actual
// location, using the existing personnel journey rather than a duplicate.
function moveFreeTalentIntoService(s,free,unit,faction,homeCity){
 // Earlier saves can still carry the former employer's appointment.
 endFormerEmbassy(s,unit.id);
 s.campaign.domestic.people=s.campaign.domestic.people.filter(p=>p!==free);
 followTreasureOfficerFaction(s,unit.id,faction);unit.homeCity=homeCity;const recruit={unit,faction,location:free.cityId,destination:free.cityId===homeCity?null:homeCity,remainingDays:0};
 if(recruit.destination)startPersonnelJourney(s,recruit);s.campaign.idle.push(recruit);return recruit;
}
export function acceptSurrender(s,p,city,grade){
 const {unit,id}=p,faction=city.owner,previous=p.fate.originalFaction;
 const growth=retainFactionMerit(unit);
 moveFreeTalentIntoService(s,p,unit,faction,city.id);
 treasureFate(s,id,'RELEASE',city.id);followTreasureOfficerFaction(s,id,faction);
 s.campaign.domestic.loyalty[id]=CAPTIVE_TERMS.loyalty;
 setHireGrade(s,id,faction,grade);
 Object.assign(record(s,id),{meritFaction:faction,idleTurns:0,idleDays:0,idlePenaltyStep:2,workedDays:0,loyaltyWarning:false,lastLoyaltyRiskDay:0,graceUntilDay:day(s)+91,voluntaryFaction:faction});
 for(const knowledge of Object.values(data(s).knowledge))if(knowledge[id])knowledge[id].locationConfirmed=false;
 report(s,'signed',id,unit.name+'在'+city.name+'归降，旧功绩保留20%。'+meritChangeText(growth),faction,{grade});
 report(s,'changed-side',id,unit.name+'被俘后改仕'+FACTIONS[faction].name+'。',previous);
 refreshTalentDemand(s,true);
}
export function welcomeBanditTalent(s,id,faction,homeCity,campName){
 const free=s.campaign.domestic.people.find(p=>p.id===id&&p.status==='FREE'&&!p.travel),home=mapNode(s,homeCity);if(!free||home?.owner!==faction)return false;
 const r=record(s,id);if(r.hardWaitUntilDay>day(s)||(r.rejoinBlocks[faction]||0)>day(s)||Object.values(data(s).projects).some(p=>p.personId===id&&p.state!=='CLOSED'))return false;
 const grade=expectedGrade(s,id,faction);
 if(!canFundHire(s,home,grade))return false;
 const unit=free.unit||makeOfficer(id,0,0,1,s.seed);if(r.meritFaction&&r.meritFaction!==faction)retainFactionMerit(unit);
 const recruit=moveFreeTalentIntoService(s,free,unit,faction,homeCity);s.campaign.domestic.loyalty[id]=80;
 setHireGrade(s,id,faction,grade);
 Object.assign(r,{meritFaction:faction,idleTurns:0,idleDays:0,idlePenaltyStep:2,workedDays:0,loyaltyWarning:false,lastLoyaltyRiskDay:0,graceUntilDay:day(s)+91,voluntaryFaction:faction});
 for(const knowledge of Object.values(data(s).knowledge))if(knowledge[id])knowledge[id].locationConfirmed=false;
 report(s,'signed',id,`${unit.name}闻${campName}已平，前来投效${home.name}${recruit.destination?'，正沿道路赴任':''}。`,faction,{banditVolunteer:true,grade});refreshTalentDemand(s,true);return true;
}
// Keep the actual expense ledger when a former employee becomes a free
// candidate, but do not turn a defection interview into a paid hire round.
function resetContact(p){
 p.progress=0;
 for(const key of ['visitId','settledVisit','targetCity','introducerId','transferPath'])delete p[key];
}
function reopenAsHire(s,p){
 resetContact(p);
 Object.assign(p,{mode:'hire',targetFaction:null,grade:expectedGrade(s,p.personId,p.factionId),state:'PAUSED',reason:'hardWait'});
}
export function startTalentProject(s,a,c){
 const x=a.action,t=data(s),key=talentKey(x.targetId,c.owner);
 const previous=t.projects[key];
 if(previous?.state==='CLOSED')delete t.projects[key];
 else if(previous&&previous.mode!==x.key)resetContact(previous);
 const p=t.projects[key]??={personId:x.targetId,factionId:c.owner,mode:x.key,executorId:a.officerId,cityId:c.id,progress:0,attempts:0,spent:0,createdOrder:t.nextProject++,createdDay:day(s),lastContactDay:day(s),lastDecayDay:day(s),nextAttemptDay:0,lastAttemptTurn:-1,state:'ACTIVE',reason:'ready',meritPenalty:0};
 p.executorId=a.officerId;p.cityId=c.id;p.mode=x.key;p.state='ACTIVE';p.targetFaction=servingPeople(s).get(x.targetId)?.faction??null;p.lastAttemptTurn=talentTurn(s);p.attempts++;p.spent+=x.cost;
 p.grade=expectedGrade(s,x.targetId,c.owner,x.key);
 if(x.key==='persuade'){
  p.targetCity=servingPeople(s).get(x.targetId)?.location;
  p.visitId=x.id;p.settledVisit=false;
  delete p.introducerId;
  delete p.transferPath;
 }
 const r=record(s,x.targetId);if(x.key==='hire'&&r.phase==='WAIT'){r.phase='SEEK';r.phaseUntilDay=day(s)+180;}
}
export function completeTalentProject(s,a,c,factor){
 const x=a.action,p=data(s).projects[talentKey(x.targetId,c.owner)];
 if(!p||p.state==='CLOSED'||p.mode!==x.key||p.executorId!==a.officerId)return {actual:0,details:'项目已失效'};
 if(p.mode==='persuade'&&(p.settledVisit||p.visitId!==x.id||p.progress>=projectNeed(p.personId,p.mode)))return {actual:0,details:'此轮已结束'};
 const actor=servingPeople(s).get(a.officerId)?.unit,actual=s.campaign.domestic.people.find(x=>x.id===p.personId)?.cityId||servingPeople(s).get(p.personId)?.location;
 const moved=actor?.mission&&actual!==actor.mission.location;
 if(moved&&p.mode==='hire'){p.state='PAUSED';p.reason='range';return {actual:0,details:'接洽对象已经离开，未产生远程接洽进度'};}
 const check=talentEligibility(s,p.personId,c.owner,c.id,p.mode);
 if(p.mode==='persuade'){
  // A partial result earns no signature. A critical success is still one
  // audience and cannot bypass the second paid journey.
  p.settledVisit=true;
  p.lastContactDay=p.lastDecayDay=day(s);
  if(moved||!check.ok||factor<1){
   failPersuasion(s,p,moved?'range':check.ok?'cooldown':check.reason);
   return {actual:0,details:'本轮未谈妥，已付费用不退。'+TALENT_REASONS[p.reason]+'。'+(p.state==='CLOSED'?'':'三十天后可再访。')};
  }
  const gain=persuasionStep(p.personId);
  p.progress+=gain;
  p.transferPath=check.transferPath;
  if(check.introducerId)p.introducerId=check.introducerId;
  p.nextAttemptDay=day(s)+1;
  const full=p.progress>=projectNeed(p.personId,'persuade');
  const lead=p.introducerId?OFFICER_BY_ID[p.introducerId].name+'引荐，':'';
  return {actual:gain,details:lead+(full?'两轮谈妥，等待旬末复核':'首轮谈妥，还需再访一次')};
 }
 if(!check.ok){p.state='PAUSED';p.reason=check.reason;p.nextAttemptDay=day(s)+21;return {actual:0,details:`接洽中止：${TALENT_REASONS[p.reason]}，不退已付费用`};}
 const room=Math.max(0,projectNeed(p.personId,p.mode)-p.progress);
 const {base,extra:audience}=contactProgress({id:a.officerId},factor,workQuantity(factor,workProfile(a.action.traitIds,ACTIONS[a.action.key])));
 const basic=Math.min(room,base+audience),assisted=Math.max(0,basic-base);
 const extra=p.mode==='hire'&&factor>=1?Math.min(room-basic,introductionProgress(s,p.personId,c.owner,a.officerId)):0;
 const interest=p.mode==='hire'?Math.min(room-basic-extra,serviceProgress(s,p.personId,c.owner,factor)):0;
 const gain=basic+extra+interest;p.progress+=gain;p.lastContactDay=day(s);p.lastDecayDay=day(s);
 p.nextAttemptDay=day(s)+(factor<1?20:0)+1;
 if(gain&&a.officerId!==p.personId){const info=relationshipInfo(a.officerId,p.personId,s.relationshipScores,s.relationshipTypes);if(info.type!=='disliked'&&info.score<65)changeRelationshipScore({relationshipScores:s.relationshipScores,relationshipTypes:s.relationshipTypes},a.officerId,p.personId,1);}
 return {actual:gain,details:`接洽进度+${gain}（${p.progress}/${projectNeed(p.personId,p.mode)}）${assisted?'，延揽多推进'+assisted+'点':''}${extra?'，其中'+OFFICER_BY_ID[check.sponsor.id].name+'举荐助力+'+extra:''}${interest?'，'+(check.refuge?.reason||'有意来投')+'多推进'+interest:''}${p.progress>=projectNeed(p.personId,p.mode)?'，等待旬末统一签约':factor<1?'，进入接洽冷却':''}`};
}
function signingCredit(p){
 const executor=OFFICER_BY_ID[p.executorId].name;
 if(p.introducerId&&p.introducerId!==p.executorId)return OFFICER_BY_ID[p.introducerId].name+'引荐，'+executor+'经办';
 if(!p.referredBy)return executor+'经办';
 return p.referredBy===p.executorId?executor+'举荐并经办':OFFICER_BY_ID[p.referredBy].name+'举荐，'+executor+'经办';
}
function stableRank(s,key){let hash=s.seed>>>0;for(const ch of key)hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;return hash/4294967296;}
export function resolveTalentOffers(s,cancel){
 const t=data(s);let offers=Object.values(t.projects).filter(p=>p.state!=='CLOSED'&&p.progress>=projectNeed(p.personId,p.mode));
 while(offers.length){
  const context=talentContext(s),valid=[];
  for(const p of offers){
   if(p.state==='CLOSED')continue;
   const e=talentEligibility(s,p.personId,p.factionId,p.cityId,p.mode,context,{ignoreCooldown:true});
   if(e.ok&&canFundHire(s,mapNode(s,p.cityId),p.grade)){valid.push({p,e});continue;}
   const reason=e.ok?'budget':e.reason;
   if(p.mode==='persuade'){
    // A rejected signature is final for this negotiation. Do not poll the
    // other side's private roster to revive the project every ten days.
    p.state='CLOSED';p.reason=reason;p.nextAttemptDay=day(s)+91;
    report(s,'project-closed',p.personId,OFFICER_BY_ID[p.personId].name+'未能改仕，'+TALENT_REASONS[reason]+'。九十天后可再议。',p.factionId);
   }else{
    if(p.reason!==reason)report(s,'offer-paused',p.personId,OFFICER_BY_ID[p.personId].name+'签约暂停，'+TALENT_REASONS[reason]+'。',p.factionId);
    p.state='PAUSED';p.reason=reason;
   }
  }
  if(!valid.length)break;
  const groups=new Map();for(const v of valid){if(!groups.has(v.p.personId))groups.set(v.p.personId,[]);groups.get(v.p.personId).push(v);}
  const winners=[];
  for(const [id,list] of groups){const top=Math.max(...list.map(x=>x.e.W)),close=list.filter(x=>top-x.e.W<=5);
   const rank=x=>x.e.W+(close.length>1?stableRank(s,`${day(s)}:${id}:${x.p.factionId}`)*4-2:0);
   close.sort((a,b)=>rank(b)-rank(a)||stableRank(s,`${id}:${b.p.factionId}`)-stableRank(s,`${id}:${a.p.factionId}`)||a.p.factionId.localeCompare(b.p.factionId));winners.push(close[0]);}
  winners.sort((a,b)=>b.e.W-a.e.W||b.e.Q-a.e.Q||a.p.createdOrder-b.p.createdOrder||a.p.personId.localeCompare(b.p.personId));
  const {p,e}=winners[0],free=s.campaign.domestic.people.find(x=>x.id===p.personId),existing=s.campaign.idle.find(o=>o.unit.id===p.personId),location=free?.cityId||existing?.location;
  if(!location){offers=offers.filter(x=>x!==p);continue;}
  const unit=free?(free.unit||makeOfficer(p.personId,0,0,1,s.seed)):existing.unit;
  const previousFaction=record(s,p.personId).meritFaction||existing?.faction;
  let factionGrowth=null;
  if(previousFaction&&previousFaction!==p.factionId){
   factionGrowth=retainFactionMerit(unit);
   report(s,'merit-transfer',p.personId,`${unit.name}改仕，旧功绩保留20%；${meritChangeText(factionGrowth)}。`,p.factionId,{growth:factionGrowth,previousFaction});
  }
  record(s,p.personId).meritFaction=p.factionId;
  if(existing)report(s,'changed-side',p.personId,`${unit.name}接受其他势力邀请，离开本方。`,existing.faction);
  cancel(s,p.personId,'接受新势力邀请');
  if(existing){
   if(diplomaticAssignment(s,p.personId))dismissDiplomat(s,p.personId,{scheduled:true,faction:existing.faction});
   if(s.campaign.ai)s.campaign.ai.staffing=s.campaign.ai.staffing.filter(o=>o.officerId!==p.personId);
   s.campaign.idle=s.campaign.idle.filter(o=>o!==existing);
   p.transferPath=e.transferPath;
   if(e.introducerId)p.introducerId=e.introducerId;
   else delete p.introducerId;
  }
  let recruit;
  if(free)recruit=moveFreeTalentIntoService(s,free,unit,p.factionId,p.cityId);
  else {unit.homeCity=p.cityId;recruit={unit,faction:p.factionId,location,destination:location===p.cityId?null:p.cityId,remainingDays:0};if(recruit.destination)startPersonnelJourney(s,recruit);s.campaign.idle.push(recruit);}
  followTreasureOfficerFaction(s,unit.id,p.factionId);s.campaign.domestic.loyalty[p.personId]=free?80:65;
  setHireGrade(s,p.personId,p.factionId,p.grade);
  const r=record(s,p.personId);Object.assign(r,{idleTurns:0,idleDays:0,idlePenaltyStep:2,workedDays:0,loyaltyWarning:false,lastLoyaltyRiskDay:0,graceUntilDay:day(s)+91+(location===p.cityId?0:2),voluntaryFaction:p.factionId});
  for(const other of Object.values(t.projects).filter(x=>x.personId===p.personId)){
   if(other!==p&&other.state!=='CLOSED'){
    const o=servingPeople(s).get(other.executorId),penalty=Math.max(0,PROGRESSION.failures.talentProject-other.meritPenalty);
    if(o?.faction===other.factionId&&penalty)settleOfficerMerit(s,o.unit,{sourceId:`talent-project-failed:${other.createdOrder}`,amount:-penalty,faction:other.factionId,cityId:other.cityId,category:'talent',reason:'接洽项目未能签约'});
    report(s,'project-closed',p.personId,`${unit.name}已接受其他势力邀请，接洽项目结束。`,other.factionId);
   }
   other.state='CLOSED';other.reason=other===p?'signed':'other-faction';
   // Only a signed project owns this field. The original signing receipt
   // retains its referral when the officer later joins another faction.
   if(other!==p)delete other.referredBy;
  }
  for(const knowledge of Object.values(t.knowledge))if(knowledge[p.personId])knowledge[p.personId].locationConfirmed=false;
  // Preserve the actual signatories before later transfers or lost sight.
  if(p.mode==='hire'&&e.sponsor?.bonus)p.referredBy=e.sponsor.id;
  if(e.veteran)delete t.records[e.veteran.id].endorsement;
  const note=(e.refuge?e.refuge.reason+'，':e.veteran?OFFICER_BY_ID[e.veteran.id].name+'保举故旧，':'')+(e.fit?'可补'+mapNode(s,p.cityId).name+e.fit.role+'，':'');
  const signing=signingCredit(p);
  report(s,'signed',p.personId,`${note}${signing}，${unit.name}完成接洽，加入${mapNode(s,p.cityId).name}${location===p.cityId?'':'，正沿道路赴任'}。`,p.factionId,{grade:p.grade,signing,...(e.fit?{role:e.fit.role}:{}),...(e.veteran?{endorsedBy:e.veteran.id}:{}),...(p.referredBy?{referredBy:p.referredBy}:{}),attempts:p.attempts,cost:p.spent,elapsed:day(s)-p.createdDay+1,reward:{kind:'officer',officerId:unit.id,stats:Object.fromEntries(['leadership','force','intellect','politics','charm'].map(k=>[k,unit[k]])),traits:passiveList(unit).filter(t=>!t.cap).map(t=>({id:t.id,name:t.name})),location,destination:recruit.destination}});
  const executor=servingPeople(s).get(p.executorId);
  if(executor?.faction===p.factionId)settleOfficerMerit(s,executor.unit,{sourceId:`talent-signed:${p.createdOrder}`,amount:PROGRESSION.talentSigned,faction:p.factionId,cityId:p.cityId,category:'talent',reason:`促成${unit.name}签约`});
  settleMeritCapacity(s);
  offers=offers.filter(x=>x.personId!==p.personId);
 }
}
function invalidateLocation(s,id,cityId){
 for(const [f,k]of Object.entries(data(s).knowledge))if(k[id]?.locationConfirmed){k[id].locationConfirmed=false;report(s,'moved',id,`${OFFICER_BY_ID[id].name}离开${mapNode(s,cityId).name}，原位置线索失效。`,f);}
}
// During the first six months a new applicant can approach a nearby main
// city. Only physical arrival creates a lead. A paid courtship gets to finish.
function seekFirstPost(s,p,r){
 const yellow=s.campaign.scenarioId==='yellow-184';
 if(day(s)<p.debutDay+9||r.hardWaitUntilDay>day(s)||(!yellow&&day(s)-p.debutDay>=TALENT_RULES.seekDays))return;
 const faction=firstService(s,p.id);
 if(!faction)return;
 // A new house can appear years after the applicant. Only world settlement
 // needs its foundation date. Never move the debut or grant a second career.
 const founded=yellow?s.campaign.revolts.foundings.find(h=>h.id===faction)?.day:0;
 const age=day(s)-Math.max(p.debutDay,founded||0)+1;
 if(age>TALENT_RULES.seekDays||age<10+10*Math.floor(stableRank(s,p.id+':seek')*8))return;
 if(Object.values(data(s).projects).some(q=>q.personId===p.id&&q.state!=='CLOSED'&&day(s)-q.lastContactDay<=30)
   ||s.campaign.domestic.assignments.some(a=>(a.action||a.proposal?.pick)?.targetId===p.id)){
  // A prior search period can expire on this very tick. Keep a new patron
  // from displacing an ongoing visit via the ordinary wandering step below.
  if(founded&&r.phase==='SEEK'&&day(s)+1>=r.phaseUntilDay)r.phaseUntilDay=day(s)+30;
  return;
 }
 const home=mapNode(s,p.cityId);
 if(cityBesieged(s,p.cityId))return;
 const w=willingness(s,p.id,faction);
 if(!w.interest||w.W<60)return;
 if(r.phase==='WAIT'||founded&&day(s)+1>=r.phaseUntilDay){r.phase='SEEK';r.phaseUntilDay=day(s)+TALENT_RULES.seekDays;}
 if(home.owner===faction&&isMainCity(home)){
  if(!data(s).knowledge[faction]?.[p.id]?.locationConfirmed)discoverTalent(s,p.id,faction);
  return;
 }
 // Prefer closer seats, varying the destination between nearby towns.
 const seats=s.cities.filter(c=>c.owner===faction&&isMainCity(c)&&!cityBesieged(s,c.id));
 const distance=c=>Math.hypot(c.x-home.x,c.y-home.y)*(1+stableRank(s,p.id+':'+c.id));
 seats.sort((a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id));
 for(const seat of seats){
  const path=findCampaignRoute(s,p.cityId,seat.id);
  if(!path?.length||!path.every((to,i)=>legalRoad(s,path[i-1]??p.cityId,to)))continue;
  p.travel={path,progress:0,remainingDays:Math.ceil(roadCost(s,p.cityId,path[0])/lightPersonnelSpeed(p))};
  invalidateLocation(s,p.id,p.cityId);
  break;
 }
}
// Displaced officers can seek a new patron. A surviving former ruler or an
// old comrade is a reason to travel, not a substitute for a paid appointment.
function seekRefuge(s,p,r){
 const loss=r.defeatHistory.at(-1),now=day(s);
 if(!loss||r.meritFaction!==loss.oldFactionId||now<p.debutDay||now<r.hardWaitUntilDay||now-p.debutDay>REVOLT_RULES.refugeDays||
    loss.defeatedTurn<Math.floor((p.debutDay-1)/10)-1||cityBesieged(s,p.cityId))return false;
 if(Object.values(data(s).projects).some(q=>q.personId===p.id&&q.state!=='CLOSED'&&now-q.lastContactDay<=30)||
    s.campaign.domestic.assignments.some(a=>(a.action||a.proposal?.pick)?.targetId===p.id))return true;
 const context=talentContext(s),patron=context.serving.get(loss.formerLordId)?.faction;
 const {attachment}=strategyTraits(OFFICER_BY_ID[p.id]);
 const close=p.id!==loss.formerLordId&&relation(s,p.id,loss.formerLordId)>=70;
 const former=close&&!patron&&data(s).records[loss.formerLordId];
 const exile=former&&former.defeatHistory.at(-1)?.eventId===loss.eventId&&former.phase==='SEEK'
  ?s.campaign.domestic.people.find(q=>q.id===loss.formerLordId&&q.status==='FREE'):null;
 const destination=exile?.travel?.path.at(-1)??exile?.cityId;
 const here=mapNode(s,p.cityId);
 const seats=[];
 for(const seat of s.cities){
  const f=seat.owner;
  if(f==='neutral'||!isMainCity(seat)||cityBesieged(s,seat.id)||now<(r.rejoinBlocks[f]||0))continue;
  const w=willingness(s,p.id,f,context,seat.id);
  if(w.W<60)continue;
  const follow=close&&(patron===f||seat.id===destination&&f!==loss.defeatingFactionId);
  const score=w.W+(w.refuge?12:0)+(follow?10+.5*attachment:0)-
   Math.hypot(seat.x-here.x,seat.y-here.y)/6;
  seats.push({seat,score});
 }
 for(const {seat} of seats.sort((a,b)=>b.score-a.score||a.seat.id.localeCompare(b.seat.id))){
  const path=findCampaignRoute(s,p.cityId,seat.id);
  if(!path||!path.every((to,i)=>legalRoad(s,path[i-1]??p.cityId,to)))continue;
  r.phase='SEEK';r.phaseUntilDay=now+TALENT_RULES.seekDays;r.hardWaitUntilDay=0;
  if(!path.length){
   if(!data(s).knowledge[seat.owner]?.[p.id]?.locationConfirmed)discoverTalent(s,p.id,seat.owner);
  }else{
   p.travel={path,progress:0,remainingDays:Math.ceil(roadCost(s,p.cityId,path[0])/lightPersonnelSpeed(p))};
   invalidateLocation(s,p.id,p.cityId);
  }
  return true;
 }
 return false;
}
function moveFreePerson(s,p){
 const routes=new Map([[p.cityId,[]]]),queue=[p.cityId];
 while(queue.length){const current=queue.shift(),path=routes.get(current);if(path.filter(id=>!isJunction(s,id)).length>=2)continue;
  for(const [a,b]of s.roads){const next=a===current?b:b===current?a:null;if(next&&!routes.has(next)&&legalRoad(s,current,next)){routes.set(next,[...path,next]);queue.push(next);}}
 }
 const context=talentContext(s),choices=[];
 for(const [id,path]of [...routes].sort(([a],[b])=>a.localeCompare(b))){if(isJunction(s,id)||cityBesieged(s,id)&&id!==p.cityId)continue;const c=s.cities.find(c=>c.id===id),friend=[...context.serving.values()].some(o=>o.location===id&&relation(s,p.id,o.unit.id)>=80);
  choices.push({id,path,score:(c.owner==='neutral'?50:willingness(s,p.id,c.owner,context).W)+(friend?6:0)-3*path.length+talentRandom(s)*10-5});
 }
 choices.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));const pick=choices[0];
 if(pick?.path.length){p.travel={path:pick.path,progress:0,remainingDays:Math.ceil(roadCost(s,p.cityId,pick.path[0])/lightPersonnelSpeed(p))};invalidateLocation(s,p.id,p.cityId);return true;}return false;
}
export function departForFrontier(s,o,path,hardDays){
 freeOfficer(s,o,{hardDays,departing:true});
 const p=s.campaign.domestic.people.find(p=>p.id===o.unit.id);
 p.travel={path:[...path],progress:0,remainingDays:Math.ceil(roadCost(s,p.cityId,path[0])/lightPersonnelSpeed(p))};
 invalidateLocation(s,p.id,p.cityId);
}
// A diplomat leaving service cannot still represent the old faction.
// Only an unsigned proposal ends here. Signed obligations remain in force.
function endFormerEmbassy(s,id){
 const a=diplomaticAssignment(s,id);if(!a)return;
 cancelUnsignedProposal(s,a.projectId);
 clearDiplomaticAppointments(s,[id]);
}
function freeOfficer(s,o,{hardDays=60,defeat=null,departing=false}={}){
 followTreasureOfficerFaction(s,o.unit.id,'neutral');
 const t=data(s),r=record(s,o.unit.id);s.campaign.idle=s.campaign.idle.filter(x=>x!==o);
 endFormerEmbassy(s,o.unit.id);
 // A former employee cannot retain a staffing promise after leaving service.
 // Release it in this transition so a same-day year-end save remains valid.
 if(s.campaign.ai)s.campaign.ai.staffing=s.campaign.ai.staffing.filter(p=>p.officerId!==o.unit.id);
 if(s.campaign.domestic.people.some(p=>p.id===o.unit.id))throw new Error('人物重复转为在野');
 s.campaign.domestic.people.push({id:o.unit.id,cityId:o.location,status:'FREE',debutDay:day(s),travel:null,unit:o.unit});
 Object.assign(r,{phase:'WAIT',phaseUntilDay:day(s)+hardDays+1,hardWaitUntilDay:day(s)+hardDays+1,idleDays:0,idleTurns:0,idlePenaltyStep:2,workedDays:0,loyaltyWarning:false,lastLoyaltyRiskDay:0});
 delete r.endorsement;
 if(defeat)r.defeatHistory.push(defeat);else r.rejoinBlocks[o.faction]=day(s)+181;
 // A free former employee starts a fresh project if they later approach the old employer.
 for(const p of Object.values(t.projects).filter(p=>p.personId===o.unit.id&&p.state!=='CLOSED')){
  if(p.mode==='persuade')reopenAsHire(s,p);
  else {p.state='PAUSED';p.reason='hardWait';}
 }
 (t.knowledge[o.faction]??={})[o.unit.id]={discovered:true,lastKnownCityId:o.location,lastSeenDay:day(s),locationConfirmed:true,lastReportedAttitude:'waiting'};
 if(departing)return;
 report(s,defeat?'displaced':'resigned',o.unit.id,`${o.unit.name}${defeat?'因势力灭亡流离在野':'因忠诚低辞官'}，整理${hardDays}天后再考虑出仕。`,o.faction);
}
export function noteTalentCityCapture(s,oldFaction,newFaction,eventId){if(oldFaction==='neutral'||data(s).defeats[oldFaction]?.eventId===eventId)return;conquerTreasures(s,oldFaction,newFaction,eventId);data(s).defeats[oldFaction]={oldFactionId:oldFaction,formerLordId:factionLord(s,oldFaction),defeatingFactionId:newFaction,defeatedTurn:talentTurn(s),eventId};}
export function processTalentDefeats(s,cancel){
 const t=data(s);
 for(const [f,h]of Object.entries(t.defeats)){
  if(t.processedEvents.includes(h.eventId)||factionHasMainCity(s,f))continue;
  const engaged=new Set(s.campaign.battles.filter(b=>!b.settled).flatMap(b=>b.armyIds)),armies=s.armies.filter(a=>a.faction===f&&!engaged.has(a.id)),ongoing=s.armies.some(a=>a.faction===f&&engaged.has(a.id));
  const units=new Map();for(const a of armies){for(const u of a.units)units.set(u.id,{unit:u,faction:f,location:a.location,destination:null,remainingDays:0});for(const o of a.returningOfficers||[])units.set(o.unit.id,o);}
  const remnants=s.cities.filter(c=>c.owner===f);
  for(const c of remnants){for(const unit of c.units)units.set(unit.id,{unit,faction:f,location:c.id,destination:null,remainingDays:0});c.units=[];c.owner='neutral';c.garrison=0;c.governor=null;}
  if(remnants.length)log(s,`${FACTIONS[f].name}失去最后一座主城，势力覆灭；${remnants.map(c=>c.name).join('、')}转为中立。`,'war');
  s.armies=s.armies.filter(a=>a.faction!==f||engaged.has(a.id));for(const o of s.campaign.idle.filter(o=>o.faction===f))units.set(o.unit.id,o);
  s.pendingAppointments=s.pendingAppointments.filter(p=>s.armies.some(a=>a.id===p.armyId));
  for(const o of units.values()){cancel(s,o.unit.id,'势力灭亡');o.unit.troops=0;o.unit.wounded=0;delete o.unit.mission;delete o.unit.scouting;freeOfficer(s,o,{hardDays:(3+Math.floor(righteousness(o.unit.id)/20))*10,defeat:{...h}});}
  if(!ongoing)t.processedEvents.push(h.eventId);
 }
}
function hasDuty(s,o,completedScouts){
 if(o.cityUnit&&s.cities.some(c=>c.id===o.location&&c.owner===o.faction&&c.domestic.watch.some(r=>r.id===o.unit.id&&r.until>=day(s))))return true;
 if(completedScouts?.has(o.unit.id))return true;
 if(diplomaticAssignment(s,o.unit.id))return true;
 if(o.unit.mission||o.unit.scouting)return true;
 if(isLord(s,o.unit.id,o.faction))return true;
 if(o.army&&!o.army.disbanded&&o.army.units.some(u=>u.troops+u.wounded>0))return true;
 if(o.army&&!cityPersonnel(s,o.location).some(x=>x.unit.id===o.unit.id))return false;
 if(o.destination)return false;
 return s.cities.some(c=>c.id===o.location&&c.owner===o.faction&&(c.governor===o.unit.id||s.campaign.domestic.assignments.some(a=>a.officerId===o.unit.id&&a.cityId===c.id)));
}
export function resolveTalentResignations(s,cancel){
 for(const o of servingPeople(s).values()){
  if(o.faction==='neutral'||isLord(s,o.unit.id,o.faction))continue;
  const r=record(s,o.unit.id),checked=r.lastLoyaltyRiskDay===day(s);r.lastLoyaltyRiskDay=day(s);
  const loyalty=s.campaign.domestic.loyalty[o.unit.id]??85,threshold=loyaltyWarningThreshold(s,o.unit.id,o.faction);
  if(loyalty>=threshold){if(r.loyaltyWarning){r.loyaltyWarning=false;report(s,'loyalty-restored',o.unit.id,`${o.unit.name}忠诚回升至${loyalty}，解除低忠诚提醒。`,o.faction);}continue;}
  if(!r.loyaltyWarning){r.loyaltyWarning=true;report(s,'loyalty-low',o.unit.id,`${o.unit.name}忠诚偏低（${loyalty}），可通过本城人才事务安抚。`,o.faction);}
  if(checked)continue;
  // Empty formations are not employment. Detach without deleting soldiers
  // or changing an ongoing battle or the other officers in the army.
  const a=o.army;
  const emptyArmy=a&&!a.travel&&!a.route.length&&!a.units.some(u=>u.troops+u.wounded>0)&&!s.campaign.battles.some(b=>!b.settled&&b.armyIds.includes(a.id));
  if(a&&!emptyArmy||o.destination||o.retreating||o.unit.mission||cityBesieged(s,o.location))continue;
  if(talentRandom(s)>=loyaltyResignationChance(s,o.unit.id,o.faction))continue;
  if(emptyArmy){
   a.units=a.units.filter(u=>u.id!==o.unit.id);if(!a.units.length)s.armies=s.armies.filter(x=>x!==a);else{if(!a.units.some(u=>u.id===a.leader))a.leader=a.units[0].id;if(!a.units.some(u=>u.id===a.advisor))a.advisor=a.units[0].id;}
   delete o.army;
  }
  // A person on a real mission must return before leaving service.
  if(!o.army&&!o.destination&&!o.retreating&&!o.unit.mission){
   let leaving=o;
   // Return all real troops through the shared disband operation first.
   if(o.cityUnit){if(disbandCityUnits(s,o.location,[o.unit.id],{scheduled:true,faction:o.faction}))continue;leaving=s.campaign.idle.find(x=>x.unit.id===o.unit.id);}
   if(o.unit.scouting)recallScout(s,o.unit.id,{faction:o.faction,scheduled:true});
   if(diplomaticAssignment(s,o.unit.id))dismissDiplomat(s,o.unit.id,{scheduled:true,faction:o.faction});
   cancel(s,o.unit.id,'辞官');for(const c of s.cities)if(c.governor===o.unit.id){c.governor=null;c.domestic.approvalGovernor=null;}freeOfficer(s,leaving);
  }
 }
}
export function finishTalentDay(s,cancel,{deferResignations=false}={}){
 const t=data(s);if(t.lastDay===day(s))return;t.lastDay=day(s);
 processTalentDefeats(s,cancel);
 // Completion releases the post immediately, while its actual last work day
 // still counts as employment. This set never reserves the officer tomorrow.
 const petitions=new Map(),seats=new Map(s.cities.filter(c=>c.governor&&isMainCity(c)).map(c=>[c.governor,c]));
 const openOffices=new Set();
 if(day(s)%10===0)for(const pay of Object.values(s.campaign.stipends)){
  const q=pay.career.request;
  if(q)openOffices.add(pay.faction+':'+q.kind);
 }
 const completedScouts=new Set(activityByDay(s.campaign.activity?.nodes||[],day(s)).filter(n=>n.phase==='SCOUT_COMPLETE').map(n=>n.officerId));
 for(const o of servingPeople(s).values()){
  if(o.faction==='neutral')continue;const r=record(s,o.unit.id);if(r.lastDutyDay===day(s))continue;r.lastDutyDay=day(s);
  if(hasDuty(s,o,completedScouts)){r.workedDays++;if(r.workedDays>=30){r.idleDays=0;r.idleTurns=0;r.idlePenaltyStep=2;}}
  else {r.workedDays=0;if(day(s)>=r.graceUntilDay)r.idleDays++;}
  trackOfficeDay(s,o,seats);
  r.idleTurns=Math.floor(r.idleDays/10);
  if(day(s)%10||isLord(s,o.unit.id,o.faction))continue;
  const high=righteousness(o.unit.id)>=80||relation(s,o.unit.id,factionLord(s,o.faction))>=80;let loyalty=s.campaign.domestic.loyalty[o.unit.id]??85;
  const penaltyStep=Math.floor(r.idleDays/30);
  if(day(s)>=r.graceUntilDay&&!hasDuty(s,o,completedScouts)&&penaltyStep>r.idlePenaltyStep){loyalty=Math.max(0,loyalty-(high?2:5)*(penaltyStep-r.idlePenaltyStep));r.idlePenaltyStep=penaltyStep;}
  // Monthly duty loyalty is awarded by settleStipends only after actual pay.
  s.campaign.domestic.loyalty[o.unit.id]=loyalty;
  reviewCareer(s,o,r,high,report,petitions,openOffices);
 }
 presentPetitions(s,petitions,report);
 for(const p of s.campaign.domestic.people){
  const r=record(s,p.id);if(['DEAD','CAPTIVE','EXCLUDED'].includes(p.status))continue;
  if(p.status==='NOT_DEBUTED'){if(day(s)<p.debutDay)continue;p.status='FREE';}
  if(p.travel){let budget=lightPersonnelSpeed(p);while(p.travel&&budget>0){const t=p.travel,next=t.path[0];if(!legalRoad(s,p.cityId,next))break;const cost=roadCost(s,p.cityId,next),used=Math.min(budget,cost-t.progress);t.progress+=used;budget-=used;if(t.progress>=cost){p.cityId=t.path.shift();t.progress=0;if(!t.path.length){p.travel=null;r.phaseUntilDay=day(s)+(r.phase==='SEEK'?180:randomInt(s,6,18)*10);}}if(p.travel)p.travel.remainingDays=Math.max(1,Math.ceil((roadCost(s,p.cityId,p.travel.path[0])-p.travel.progress)/lightPersonnelSpeed(p)));}continue;}
  if(day(s)%10===0){
   if(r.defeatHistory.length&&seekRefuge(s,p,r))continue;
   seekFirstPost(s,p,r);
  }
  if(day(s)%10||day(s)+1<r.phaseUntilDay||day(s)+1<r.hardWaitUntilDay)continue;
  if(r.phase==='WAIT'){r.phase='SEEK';r.phaseUntilDay=day(s)+180;if(r.hardWaitUntilDay){r.hardWaitUntilDay=0;moveFreePerson(s,p);}for(const [f,k]of Object.entries(t.knowledge))if(k[p.id]?.locationConfirmed)report(s,'seeking',p.id,`${OFFICER_BY_ID[p.id].name}开始求仕。`,f);}
  else {
   const active=Object.values(t.projects).some(x=>x.personId===p.id&&x.state!=='CLOSED'&&x.progress>0&&day(s)-x.lastContactDay<=30&&talentEligibility(s,p.id,x.factionId,x.cityId,'hire',undefined,{ignoreCooldown:true}).ok)||s.campaign.domestic.assignments.some(a=>a.action?.targetId===p.id&&a.action.remaining<=1&&a.action.key==='hire');
   if(active){r.phaseUntilDay=day(s)+30;continue;}r.phase='WAIT';r.phaseUntilDay=day(s)+randomInt(s,6,18)*10;moveFreePerson(s,p);
  }
 }
 if(day(s)%10===0){refreshTalentDemand(s,day(s)%30===0);refreshTalentProjects(s);}
 if(!deferResignations)resolveTalentResignations(s,cancel);
}
export function talentArrived(s,id){const r=record(s,id);r.graceUntilDay=day(s)+90;}
export function refreshTalentProjects(s){
 const t=data(s),context=talentContext(s);
 for(const p of Object.values(t.projects)){
  if(p.state==='CLOSED')continue;
  if(p.mode==='persuade'&&day(s)<p.nextAttemptDay){p.state='PAUSED';continue;}
  if(p.mode==='persuade'&&t.knowledge[p.factionId]?.[p.personId]?.locationConfirmed)reopenAsHire(s,p);
  // Private changes are learned when a real contact or signing is settled,
  // never by polling the rival's current loyalty or willingness each day.
  const check=p.mode==='persuade'?persuasionEligibility(s,p.personId,p.factionId,p.cityId):talentEligibility(s,p.personId,p.factionId,p.cityId,p.mode,context,{ignoreCooldown:p.progress>=projectNeed(p.personId,p.mode)});
  if(check.ok&&p.state==='PAUSED')report(s,'project-resumed',p.personId,`${OFFICER_BY_ID[p.personId].name}的接洽项目可以恢复。`,p.factionId);
  p.state=check.ok?'ACTIVE':'PAUSED';p.reason=check.reason;
  if(p.mode==='persuade'){
   // Keep whole rounds only. An abandoned offer cannot sit open forever.
   if(day(s)-p.lastContactDay>=120&&!s.campaign.domestic.assignments.some(a=>a.action&&a.action.id===p.visitId)){
    p.state='CLOSED';p.reason='invalid';
   }
   continue;
  }
  if(day(s)-p.lastContactDay>=120&&day(s)-p.lastDecayDay>=30){const ticks=Math.floor((day(s)-Math.max(p.lastDecayDay,p.lastContactDay+90))/30);if(ticks>0){p.progress=Math.max(0,p.progress-ticks*6);p.lastDecayDay+=Math.max(0,p.lastContactDay+90-p.lastDecayDay)+ticks*30;}}
 }
 for(const [f,known]of Object.entries(t.knowledge))for(const [id,k]of Object.entries(known)){
  if(!k.locationConfirmed)continue;const p=s.campaign.domestic.people.find(p=>p.id===id);if(!p||p.travel||p.cityId!==k.lastKnownCityId){k.locationConfirmed=false;continue;}
  const w=willingness(s,id,f,context),attitude=w.W>=60?willingToTalk(record(s,id),w)?'ready':'waiting':'unwilling';
  if(attitude!==k.lastReportedAttitude){k.lastReportedAttitude=attitude;report(s,'attitude',id,`${OFFICER_BY_ID[id].name}：${TALENT_REASONS[attitude]}${w.H?'（有旧主顾虑）':''}。`,f);}
 }
}
export function talentSummary(s,faction=playerFaction(s)){
 const context=talentContext(s),f=context.factions[faction]||{N:0,D:1},t=data(s);
 const knowledge=t.knowledge[faction]||{},ids=new Set(Object.keys(knowledge));
 for(const p of Object.values(t.projects))if(p.factionId===faction)ids.add(p.personId);
 return {N:f.N,D:f.D,people:[...ids].map(id=>{
  const k=knowledge[id],p=t.projects[talentKey(id,faction)];
  const row={id,grade:p?.grade??(k?.locationConfirmed?expectedGrade(s,id,faction):undefined),attempts:p?.attempts,introducerId:p?.introducerId,transferPath:p?.transferPath,progress:p?.progress||0,need:projectNeed(id,p?.mode),reason:p?.reason||k?.lastReportedAttitude};
  if(p?.reason==='signed'&&p.state==='CLOSED'&&!k?.locationConfirmed)return {...row,signing:signingCredit(p),referredBy:p.referredBy,executorId:p.executorId,attempts:p.attempts,spent:p.spent};
  if(p?.mode==='persuade'&&!k?.locationConfirmed)return {...row,mode:p.mode,nextAttemptDay:p.nextAttemptDay};
  if(!k?.locationConfirmed)return {...row,...k};
  const home=p?.state&&p.state!=='CLOSED'?p.cityId:k.lastKnownCityId;
  const w=willingness(s,id,faction,context,home);
  return {...row,...k,W:Math.round(w.W),H:w.H,fit:w.fit,veteran:w.veteran,interest:w.interest,phase:t.records[id].phase,sponsor:w.sponsor,executorId:p?.executorId,nextAttemptDay:p?.nextAttemptDay};
 }),reports:t.reports.filter(r=>r.faction===faction).slice(0,16)};
}
export function validateTalent(s){
 const fail=(ok,message='人才存档无效')=>{if(!ok)throw new Error(message);},int=(x,max=1e9)=>Number.isSafeInteger(x)&&x>=0&&x<=max,map=x=>x&&typeof x==='object'&&!Array.isArray(x),t=data(s),city=id=>!!mapNode(s,id);
 fail(t?.version===TALENT_RULES.version,'人才存档版本不兼容，请重新开始');
 const factions=new Set([...s.cities.map(c=>c.owner),...Object.keys(t.knowledge)]);
 fail(int(t.seed,0xffffffff)&&int(t.lastDay,day(s))&&t.lastDay===s.campaign.domestic.lastFinishedDay&&int(t.nextProject)&&t.nextProject>0&&int(t.demandMonth)&&typeof t.demandSignature==='string');
 for(const key of ['records','projects','knowledge','demands','defeats'])fail(map(t[key]));
 fail(Object.keys(t.records).length===OFFICER_CATALOG.length);
 for(const [id,r]of Object.entries(t.records)){
  fail(OFFICER_BY_ID[id]&&r&&['WAIT','SEEK'].includes(r.phase)&&['phaseUntilDay','hardWaitUntilDay','idleTurns','idleDays','idlePenaltyStep','workedDays','graceUntilDay','lastDutyDay'].every(k=>int(r[k]))&&r.idleTurns===Math.floor(r.idleDays/10)&&r.lastDutyDay<=day(s));
  fail(typeof r.loyaltyWarning==='boolean'&&int(r.lastLoyaltyRiskDay,day(s))&&!Object.hasOwn(r,'leaveAtDay'));fail(r.voluntaryFaction===null||factions.has(r.voluntaryFaction));fail(r.meritFaction===null||factions.has(r.meritFaction));fail(map(r.rejoinBlocks)&&Object.entries(r.rejoinBlocks).every(([f,n])=>factions.has(f)&&int(n))&&Array.isArray(r.defeatHistory));
  if(r.endorsement)fail(factions.has(r.endorsement.faction)&&city(r.endorsement.cityId)&&int(r.endorsement.day,day(s))&&r.endorsement.day>0);
  for(const h of r.defeatHistory)fail(factions.has(h.oldFactionId)&&factions.has(h.defeatingFactionId)&&(h.formerLordId===null||OFFICER_BY_ID[h.formerLordId])&&int(h.defeatedTurn)&&typeof h.eventId==='string');
 }
 const serving=servingPeople(s),seen=new Set(serving.keys());
 for(const p of s.campaign.domestic.people){
  fail(OFFICER_BY_ID[p.id]&&!seen.has(p.id)&&city(p.cityId)&&['FREE','NOT_DEBUTED','CAPTIVE','DEAD','EXCLUDED'].includes(p.status)&&int(p.debutDay),'人才身份或唯一性无效');seen.add(p.id);
  if(p.travel){fail(p.status==='FREE'&&Array.isArray(p.travel.path)&&p.travel.path.length>0&&p.travel.path.length<=mapNodes(s).length&&int(p.travel.remainingDays,100)&&p.travel.remainingDays>0&&Number.isFinite(p.travel.progress)&&p.travel.progress>=0&&p.travel.progress<roadCost(s,p.cityId,p.travel.path[0]));let from=p.cityId;for(const to of p.travel.path){fail(city(to)&&s.roads.some(([a,b])=>a===from&&b===to||b===from&&a===to));from=to;}}
  if(p.fate){fail(['CAPTIVE','DEAD'].includes(p.status)&&factions.has(p.fate.originalFaction)&&(p.status==='DEAD'?p.fate.captor===null:factions.has(p.fate.captor))&&int(p.fate.day,day(s))&&typeof p.fate.eventId==='string'&&typeof p.fate.reason==='string');}
  if(p.fate?.approachTurn!==undefined)fail(p.status==='CAPTIVE'&&int(p.fate.approachTurn,talentTurn(s)));
  if(p.fate?.transferOrigin!==undefined)fail(p.status==='CAPTIVE'&&s.cities.some(c=>c.id===p.fate.transferOrigin));
  if(p.custody){const t=p.custody;fail(p.status==='CAPTIVE'&&p.fate&&city(t.destination)&&Array.isArray(t.route)&&t.route.length>0&&t.route.length<=mapNodes(s).length&&Number.isFinite(t.progress)&&t.progress>=0&&t.progress<roadCost(s,p.cityId,t.route[0]));let from=p.cityId;for(const to of t.route){fail(Number.isFinite(roadCost(s,from,to)));from=to;}fail(from===t.destination);}
  if(p.unit){fail(p.unit.id===p.id&&city(p.unit.homeCity));const proxy=newGame();if(s.treasureDesigns)proxy.treasureDesigns=s.treasureDesigns;proxy.armies=[{...proxy.armies[0],units:[p.unit],leader:p.id,advisor:p.id,}];validateSave(proxy);}
 }
 fail(seen.size===OFFICER_CATALOG.length,'人物池存在遗漏');
 const orders=new Set();
 for(const [key,p]of Object.entries(t.projects)){
  fail(key===talentKey(p.personId,p.factionId)&&OFFICER_BY_ID[p.personId]&&factions.has(p.factionId)&&['hire','persuade'].includes(p.mode)&&OFFICER_BY_ID[p.executorId]&&city(p.cityId));
  fail(int(p.grade,5)&&p.grade>=1,'招揽官阶无效');
  if(p.mode==='persuade'){
   fail(int(p.attempts,3)&&p.attempts>0&&city(p.targetCity)&&factions.has(p.targetFaction)&&p.targetFaction!==p.factionId,'改仕次数或目标无效');
   fail(p.progress<=projectNeed(p.personId,p.mode)&&p.progress%persuasionStep(p.personId)===0,'改仕轮次无效');
   fail(typeof p.settledVisit==='boolean'&&(p.visitId===undefined||int(p.visitId)),'改仕事务无效');
   fail(p.transferPath===undefined||['patron','friend','vacancy'].includes(p.transferPath),'改仕缘由无效');
   fail(p.introducerId===undefined||p.introducerId!==p.personId&&Object.hasOwn(OFFICER_BY_ID,p.introducerId),'改仕引荐人无效');
  }
  fail(p.referredBy===undefined||p.mode==='hire'&&p.state==='CLOSED'&&p.reason==='signed'&&p.referredBy!==p.personId&&Object.hasOwn(OFFICER_BY_ID,p.referredBy),'签约举荐人无效');
  fail(Number.isSafeInteger(p.meritPenalty)&&p.meritPenalty>=0,'人才扣罚记录无效');fail(['progress','attempts','spent','createdOrder','createdDay','lastContactDay','lastDecayDay','nextAttemptDay'].every(k=>int(p[k]))&&p.progress<=projectNeed(p.personId,'persuade')&&p.createdOrder>0&&p.createdOrder<t.nextProject&&!orders.has(p.createdOrder)&&int(p.lastAttemptTurn)&&['ACTIVE','PAUSED','CLOSED'].includes(p.state)&&typeof p.reason==='string');orders.add(p.createdOrder);
 }
 for(const [f,known]of Object.entries(t.knowledge)){fail(factions.has(f)&&map(known));for(const [id,k]of Object.entries(known))fail(OFFICER_BY_ID[id]&&(k.sponsorId===undefined||k.sponsorId!==id&&Object.hasOwn(OFFICER_BY_ID,k.sponsorId))&&k.discovered===true&&city(k.lastKnownCityId)&&int(k.lastSeenDay,day(s))&&typeof k.locationConfirmed==='boolean'&&['ready','waiting','unwilling'].includes(k.lastReportedAttitude));}
 for(const [f,d]of Object.entries(t.demands))fail(factions.has(f)&&int(d.cities,s.cities.length)&&int(d.soldiers)&&int(d.demand)&&d.demand>=1);

 fail(Array.isArray(t.processedEvents)&&new Set(t.processedEvents).size===t.processedEvents.length&&t.processedEvents.every(x=>typeof x==='string'));
 for(const [f,h]of Object.entries(t.defeats))fail(factions.has(f)&&h.oldFactionId===f&&factions.has(h.defeatingFactionId)&&typeof h.eventId==='string'&&int(h.defeatedTurn));
 fail(Array.isArray(t.reports)&&t.reports.length<=160&&t.reports.every(r=>int(r.day,day(s))&&typeof r.text==='string'&&r.text.length<1000&&typeof r.code==='string'&&(r.personId===null||OFFICER_BY_ID[r.personId])&&factions.has(r.faction)));
}
