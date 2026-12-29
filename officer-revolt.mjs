import {CAREER_RULES,REVOLT_RULES as R} from './data/design/talent-loyalty.mjs';
import {foundHouse,revoltKinds} from './revolt-state.mjs';
import {FACTIONS} from './national-scenarios.mjs';
import {isMainCity} from './city-classification.mjs';
import {cityPersonnel} from './city-personnel.mjs';
import {factionLord,relation,officerAffinity,refreshTalentDemand} from './talent-core.mjs';
import {report} from './talent-search.mjs';
import {DIRECTIONS} from './domestic-designs.mjs';
import {cancelDomestic,reconcileDomestic} from './domestic-appointments.mjs';
import {recallScout,reconcileScouting} from './scouting.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
import {dismissDiplomat} from './diplomatic-operations.mjs';
import {registerIndependentDiplomacy,registerHanCommandDiplomacy} from './diplomacy.mjs';
import {registerIndependentVision} from './strategic-vision.mjs';
import {newFactionAI,releaseRevoltCommitments} from './strategic-ai.mjs';
import {officerReturnCity,sendOfficerHome,fateRoll} from './officer-fates.mjs';
import {redirectRetreat} from './strategic-retreat.mjs';
import {retainFactionMerit} from './progression.mjs';
import {settleMeritCapacity} from './campaign-merit.mjs';
import {followTreasureOfficerFaction} from './treasures.mjs';
import {setHireGrade} from './officer-salaries.mjs';
import {appendActivityNode} from './activity-nodes.mjs';
import {departForFrontier} from './talent-lifecycle.mjs';
import {canRefill,reservedMen} from './domestic-state.mjs';
import {trainingCost} from './troop-training.mjs';
import {disbandCityUnits,recruitLocalUnits} from './campaign-muster.mjs';
import {findCampaignRoute} from './campaign-routes.mjs';
import {isJunction,cityRoads} from './road-network.mjs';
import {HAN_COMMANDS,HAN_COURT,HAN_MANDATE} from './data/design/han-commands.mjs';
import {strategyTraits,acceptsCommand} from './officer-strategy.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {troopCapacity} from './troop-capacity.mjs';

const loyalty=(s,id)=>s.campaign.domestic.loyalty[id]??85;
const strength=rows=>rows.reduce((n,o)=>n+o.unit.troops,0);
const formerLord=(s,id)=>s.campaign.talent.records[id]?.defeatHistory.some(h=>h.formerLordId===id);
function inclination(s,id,lord,ex){
 const {initiative,attachment}=strategyTraits(OFFICER_BY_ID[id]);
 return Math.max(0,Math.min(100,Math.round(50+(initiative-50)*R.initiativeWeight-
  (attachment-50)*R.attachmentWeight-officerAffinity(s,id,lord)+(ex?R.formerLordBonus:0))));
}
function backsLeader(s,id,leader,lord){
 if(id===leader)return true;
 if(id===lord||loyalty(s,id)>=R.secureLoyalty)return false;
 const tie=relation(s,id,leader),old=s.campaign.talent.records[id]?.defeatHistory.some(h=>h.formerLordId===leader);
 const pay=s.campaign.stipends[id];
 return tie>=40&&officerAffinity(s,id,leader)-officerAffinity(s,id,lord)+(old?26:0)+(pay?.arrears?10:0)+
  (70-loyalty(s,id))-.12*strategyTraits(OFFICER_BY_ID[id]).attachment>=15;
}

// Only local authority counts. An absent general, a besieged governor, and
// an army fighting on another front cannot turn their base over remotely.
function localContest(s,c,people,leader,command){
 const id=leader.unit.id,pay=s.campaign.stipends[id],lord=factionLord(s,c.owner);
 const trust=loyalty(s,id),ex=formerLord(s,id);
 if(id===lord||trust>=R.secureLoyalty)return null;
 const led=command?.leader===id&&command.faction===c.owner&&s.campaign.day-command.day<=R.commandDays;
 if(!led&&id!==c.governor)return null;
 const cause=!!(pay?.broken||pay?.arrears),ambition=inclination(s,id,lord,ex);
 // Loyal officers in line for regional command need more than ambition to rebel.
 if(!cause&&!ex&&trust>=75&&c.owner===HAN_COURT&&s.campaign.scenarioId==='yellow-184'&&
    s.campaign.day<=HAN_MANDATE.lastDay&&HAN_COMMANDS.some(q=>q.leader===id&&q.seats.includes(c.id)))return null;
 if(!cause&&!ex&&trust>=75&&ambition<R.highAmbition)return null;
 const followers=people.filter(o=>backsLeader(s,o.unit.id,id,lord));
 const troops=strength(followers),total=strength(people)+c.garrison;
 if(troops<R.minimumTroops||troops<total*R.minimumSupport)return null;
 // An established and well treated officer needs a real power base too.
 const entrenched=ambition>=R.highAmbition&&id===c.governor&&pay?.career?.seat===c.id&&pay.career.tenure>=CAREER_RULES.districtTenure;
 if(!ex&&!cause&&trust>=75&&!led&&!entrenched&&followers.length===1)return null;
 const authority=entrenched?R.tenureBonus:led?10:0;
 // Even the closest bond leaves a chance at zero loyalty with enough troops.
 const score=Math.round(.8*ambition-8+(75-trust)*1.1+authority+(cause?15:0)+
  Math.min(12,(followers.length-1)*5)+(troops/total-.7)*20);
 if(score<R.minimumScore)return null;
 const kind=led?(command.neutral?'frontier':'conquest'):'governor';
 const resolve=Math.min(1,(R.secureLoyalty-trust)/(R.secureLoyalty-R.fullRiskLoyalty));
 return {kind,id,score,followers,troops,leader,ex,cause,chance:Math.min(R.maximumChance,(score-R.minimumScore+3)*resolve/100)};
}
export function revoltRisk(s,c){
 const camp=s.campaign;
 if(!camp.revolts||c.owner==='neutral'||!isMainCity(c)||!c.grain||
    !s.cities.some(t=>t!==c&&t.owner===c.owner&&isMainCity(t))||
    camp.battles.some(b=>!b.settled&&b.cityId===c.id)||
    s.armies.some(a=>!a.travel&&!a.disbanded&&a.location===c.id)||
    c.units.some(u=>u.mission)||camp.domestic.people.some(p=>p.status==='CAPTIVE'&&!p.custody&&p.cityId===c.id))return null;
 const command=camp.revolts.commands[c.id];
 if(!command&&!c.governor)return null;
 const people=cityPersonnel(s,c.id),lord=factionLord(s,c.owner);
 if(people.some(o=>o.unit.id===lord))return null;
 const best=people.filter(o=>o.unit.id===c.governor||o.unit.id===command?.leader)
  .map(o=>localContest(s,c,people,o,command)).filter(Boolean)
  .sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))[0];
 return best?{...best,people}:null;
}

function changeAllegiance(s,c,unit,faction,leader){
 const camp=s.campaign,r=camp.talent.records[unit.id];
 unit.homeCity=c.id;
 retainFactionMerit(unit);
 followTreasureOfficerFaction(s,unit.id,faction);
 setHireGrade(s,unit.id,faction,unit.id===leader?3:camp.stipends[unit.id]?.grade||1);
 camp.domestic.loyalty[unit.id]=unit.id===leader?100:Math.min(94,60+Math.round(.34*relation(s,unit.id,leader)));
 Object.assign(r,{voluntaryFaction:faction,meritFaction:faction,idleDays:0,idleTurns:0,idlePenaltyStep:2,workedDays:0,
  loyaltyWarning:false,lastLoyaltyRiskDay:0,graceUntilDay:camp.day+90});
 delete r.endorsement;
}

function startGovernment(s,c,faction,parent,peaceful=false){
 const camp=s.campaign;
 camp.domestic.priorities[faction]=Object.keys(DIRECTIONS);
 camp.talent.knowledge[faction]={};
 camp.ai.factions[faction]=newFactionAI(s,faction);
 registerIndependentDiplomacy(s,faction,c.id,parent,!peaceful);
 registerIndependentVision(s,faction,parent);
}
function releasePosts(s,c,people,cityLost=true){
 const reason=c.name+'将领离任',residents=new Set(people.map(o=>o.unit.id));
 for(const {unit} of people){
  if(diplomaticAssignment(s,unit.id))dismissDiplomat(s,unit.id,{scheduled:true,faction:c.owner});
  if(unit.scouting)recallScout(s,unit.id,{scheduled:true,faction:c.owner});
  cancelDomestic(s,unit.id,reason);
 }
 releaseRevoltCommitments(s,c.owner,cityLost?c.id:null,residents);
}
function withdrawLoyalist(s,c,unit,faction){
 const reason='拒绝追随，撤回本军';
 if(!unit.troops&&!unit.wounded)return sendOfficerHome(s,unit,faction,c.id,{reason});
 // Armed units are exposed to interception, unlike a lone officer going home.
 const home=officerReturnCity(s,unit,faction);
 const o={unit,faction,location:c.id,destination:home.id,remainingDays:1,movementReason:reason,retreating:true,
  retreatFormation:{id:'loyal:'+c.owner,name:unit.name+'撤离队',capacity:0,homeCity:home.id,
   leader:unit.id,advisor:unit.id,morale:70,tactic:'defensive'},
  cargo:{gold:0,grain:0,manpower:0},journey:{route:[],progress:0,blocked:''}};
 redirectRetreat(s,o);
 s.campaign.idle.push(o);
}
function secede(s,c,contest){
 const {people,id,followers,kind,leader}=contest,camp=s.campaign,parent=c.owner;
 const faction=foundHouse(camp,{day:camp.day,leader:id,city:c.id,parent,kind});
 const allies=new Set(followers.map(o=>o.unit.id));
 releasePosts(s,c,people);
 const loyal=people.filter(o=>!allies.has(o.unit.id));
 c.units=c.units.filter(u=>allies.has(u.id));
 camp.idle=camp.idle.filter(o=>!loyal.includes(o));
 for(const o of followers)if(!o.cityUnit)o.faction=faction;
 c.owner=faction;c.governor=id;
 startGovernment(s,c,faction,parent);
 for(const o of loyal)withdrawLoyalist(s,c,o.unit,parent);
 for(const o of followers)changeAllegiance(s,c,o.unit,faction,id);
 delete camp.revolts.commands[c.id];
 reconcileDomestic(s);reconcileScouting(s);settleMeritCapacity(s);refreshTalentDemand(s,true);
 const title=leader.unit.name+'在'+c.name+revoltKinds[kind]+'，与'+FACTIONS[parent].name+'军交战。';
 const list=rows=>rows.slice(0,6).map(o=>o.unit.name).join('、')+(rows.length>6?'等'+rows.length+'人':'');
 const detail=(followers.length>1?list(followers.filter(o=>o!==leader))+'追随。':'')+
  (loyal.length?list(loyal)+'拒绝追随，正撤回本军。':'');
 for(const side of [parent,faction]){
  const phase=side===faction?'captured':'lost';
  appendActivityNode(s,{sourceId:'revolt:'+faction+':'+phase,category:'occupation',phase,faction:side,
   officerId:id,officerIds:[...allies],cityId:c.id,text:title+detail,result:{previous:parent,owner:faction,revolt:kind}});
 }
}

// The court delegates command of actual local garrisons. It cannot recall
// a general in the field, appoint a captive or convey territory it has lost.
function commandGarrison(s,c){
 const camp=s.campaign;
 if(c?.owner!==HAN_COURT||c.grain<HAN_MANDATE.minimumGrain||
    camp.battles.some(b=>!b.settled&&b.cityId===c.id)||
    s.armies.some(a=>!a.disbanded&&!a.travel&&a.location===c.id)||
    camp.districts.some(d=>d.home===c.id||d.peer===c.id)||
    c.units.some(u=>u.mission)||camp.idle.some(o=>o.unit.mission?.homeCity===c.id)||
    camp.domestic.people.some(p=>p.status==='CAPTIVE'&&!p.custody&&p.cityId===c.id))return null;
 const people=cityPersonnel(s,c.id);
 if(strength(people)<HAN_MANDATE.minimumTroops||people.some(o=>o.unit.id===factionLord(s,HAN_COURT)))return null;
 return {c,people};
}

function commandDistrict(s,q,seat,mainCount){
 const rows=[seat],roads=cityRoads(s);
 const pending=new Set(q.district);pending.delete(seat.c.id);
 let left=mainCount-1;
 for(const {c} of rows)for(const id of pending){
  // A trail between junctions may bypass a hostile town (陈留—谯).
  if(!roads.some(([a,b])=>a===id&&b===c.id||b===id&&a===c.id)){
   const path=findCampaignRoute(s,c.id,id,HAN_COURT);
   if(!path||!path.slice(0,-1).every(node=>isJunction(s,node)))continue;
  }
  pending.delete(id);
  const row=commandGarrison(s,s.cities.find(t=>t.id===id));
  if(!row||row.people.some(o=>HAN_COMMANDS.some(h=>h.leader===o.unit.id)))continue;
  if(isMainCity(row.c)){if(left<=1)continue;left--;}
  rows.push(row);
 }
 return rows;
}

function settleHanCommand(s,prior){
 const camp=s.campaign,r=camp.revolts,day=camp.day;
 if(camp.scenarioId!=='yellow-184'||day>HAN_MANDATE.lastDay)return false;
 const mainCount=s.cities.filter(c=>c.owner===HAN_COURT&&isMainCity(c)).length;
 if(mainCount<HAN_MANDATE.minimumMainCities)return false;
 for(const q of HAN_COMMANDS){
  const id=q.leader;
  if(day<q.first||r.foundings.some(f=>f.leader===id))continue;
  for(const seatId of q.seats){
   const seat=commandGarrison(s,s.cities.find(c=>c.id===seatId));
   const leader=seat?.people.find(o=>o.unit.id===id);
   if(!leader||leader.unit.scouting||!leader.unit.troops||!acceptsCommand(strategyTraits(OFFICER_BY_ID[id]),loyalty(s,id))||diplomaticAssignment(s,id)||
      seat.people.some(o=>o.unit.id!==id&&HAN_COMMANDS.some(h=>h.leader===o.unit.id)))continue;
   const {c}=seat,parent=HAN_COURT,kind='mandate',w=prior[id];
   const rows=commandDistrict(s,q,seat,mainCount);
   const places=rows.map(row=>row.c.name).join('、');
   if(w?.kind!==kind||w.city!==seatId||w.day!==day-10){
    if(day===HAN_MANDATE.lastDay)return false;
    r.warnings[id]={day,parent,city:seatId,kind};
    report(s,'revolt-warning',id,'朝廷拟命'+leader.unit.name+'驻节'+c.name+'，分领'+places+'军政。下旬末按实际驻军交接，调离主将可中止。',parent,{revolt:kind});
    return false;
   }
   const faction=foundHouse(camp,{day,leader:id,city:seatId,parent,kind});
   for(const row of rows){
    releasePosts(s,row.c,row.people);
    row.c.owner=faction;
    for(const o of row.people)if(!o.cityUnit)o.faction=faction;
    delete r.commands[row.c.id];
   }
   c.governor=id;
   startGovernment(s,c,faction,parent,true);
   registerHanCommandDiplomacy(s,faction);
   for(const row of rows){
    for(const o of row.people)changeAllegiance(s,row.c,o.unit,faction,id);
    for(const side of [parent,faction]){
     const phase=side===faction?'captured':'lost';
     appendActivityNode(s,{sourceId:'mandate:'+faction+':'+row.c.id+':'+phase,category:'occupation',phase,faction:side,
      officerId:id,officerIds:row.people.map(o=>o.unit.id),cityId:row.c.id,
      text:leader.unit.name+'奉诏分镇'+c.name+'，'+row.c.name+'驻军归其节制，与汉军约定互不侵犯。',
      result:{previous:parent,owner:faction,revolt:kind}});
    }
   }
   reconcileDomestic(s);reconcileScouting(s);settleMeritCapacity(s);refreshTalentDemand(s,true);
   return true;
  }
 }
 return false;
}

// An officer without a city can take willing comrades, but never the
// employer's army or stores. A remembered vacancy may already be occupied.
function departureRisk(s,c){
 const camp=s.campaign,parent=c.owner;
 if(parent==='neutral'||!isMainCity(c)||camp.battles.some(b=>!b.settled&&b.cityId===c.id))return null;
 const lord=factionLord(s,parent);
 const committed=new Set(camp.domestic.orders.filter(q=>q.kind==='expedition'&&q.faction===parent).flatMap(q=>q.officerIds));
 const people=cityPersonnel(s,c.id).filter(o=>!o.army&&!committed.has(o.unit.id)&&o.unit.id!==lord&&o.unit.id!==c.governor&&
  !o.unit.scouting&&!diplomaticAssignment(s,o.unit.id)&&!o.unit.wounded&&(o.cityUnit||!o.unit.troops));
 if(people.length<2)return null;
 for(const leader of people){
  const id=leader.unit.id,trust=loyalty(s,id),ex=formerLord(s,id);
  if(trust>=(ex?R.secureLoyalty:65))continue;
  const ambition=inclination(s,id,lord,ex);
  if(ambition<(ex?70:R.highAmbition)||ambition+15<=trust)continue;
  const followers=[leader,...people.filter(o=>o!==leader&&backsLeader(s,o.unit.id,id,lord))].slice(0,R.maximumParty);
  if(followers.length<2)continue;
  const reports=camp.vision.factions[parent].cities;
  const options=s.cities.filter(t=>reports[t.id]?.owner==='neutral'&&isMainCity(t))
   .sort((a,b)=>Math.hypot(c.x-a.x,c.y-a.y)-Math.hypot(c.x-b.x,c.y-b.y));
  for(const town of options){
   const path=findCampaignRoute(s,c.id,town.id);
   if(!path?.length||!path.slice(0,-1).every(node=>isJunction(s,node)))continue;
   return {kind:'departure',id,leader,followers,path,ex,chance:Math.min(R.maximumChance,(ambition-trust+15)/100)};
  }
 }
 return null;
}
function depart(s,c,contest){
 const {followers,path,leader}=contest,parent=c.owner;
 releasePosts(s,c,followers,false);
 const units=followers.filter(o=>o.cityUnit).map(o=>o.unit.id);
 if(units.length&&disbandCityUnits(s,c.id,units,{scheduled:true,faction:parent}))throw Error('出走前未能交回部队');
 const members=followers.map(o=>o.unit.id);
 for(const id of members){
  const person=s.campaign.idle.find(o=>o.unit.id===id);
  departForFrontier(s,person,path,R.departureDays);
 }
 s.campaign.revolts.parties.push({parent,members,target:path.at(-1),day:s.campaign.day});
 report(s,'departed',leader.unit.id,followers.map(o=>o.unit.name).join('、')+'离开'+c.name+'，交还兵权后结伴出走。',parent);
 refreshTalentDemand(s,true);
}
function settleParties(s){
 const camp=s.campaign,r=camp.revolts;
 r.parties=r.parties.filter(q=>{
  const party=q.members.map(id=>camp.domestic.people.find(p=>p.id===id&&p.status==='FREE'));
  if(party.some(p=>!p))return false;
  if(party.some(p=>p.travel)&&camp.day-q.day<R.departureDays)return true;
  const c=s.cities.find(t=>t.id===q.target),leader=party[0].unit;
  const vacant=party.every(p=>!p.travel&&p.cityId===c.id)&&c.owner==='neutral'&&!c.garrison&&!c.units.length&&
   !camp.battles.some(b=>!b.settled&&b.cityId===c.id)&&!s.armies.some(a=>!a.travel&&a.location===c.id);
  if(!vacant||!canRefill(c,leader)||c.grain<R.minimumGrain||troopCapacity(leader)<R.musterTroops||
     c.manpower-reservedMen(c)<R.musterTroops||c.gold<trainingCost(leader,R.musterTroops,c)){
   for(const p of party)Object.assign(camp.talent.records[p.id],{hardWaitUntilDay:0,phase:'SEEK',phaseUntilDay:camp.day+180});
   return false;
  }
  const kind='departure',faction=foundHouse(camp,{day:camp.day,leader:leader.id,city:c.id,parent:q.parent,kind});
  c.owner=faction;c.governor=leader.id;
  startGovernment(s,c,faction,q.parent,true);
  camp.domestic.people=camp.domestic.people.filter(p=>!q.members.includes(p.id));
  for(const p of party){
   for(const known of Object.values(camp.talent.knowledge))if(known[p.id])known[p.id].locationConfirmed=false;
   if(p.unit===leader)c.units.push(p.unit);
   else camp.idle.push({unit:p.unit,faction,location:c.id,destination:null,remainingDays:0});
   changeAllegiance(s,c,p.unit,faction,leader.id);
   camp.talent.records[p.id].hardWaitUntilDay=0;
  }
  reconcileDomestic(s);
  const error=recruitLocalUnits(s,c,[leader.id],{faction,cap:R.musterTroops});
  if(error)throw Error(error);
  appendActivityNode(s,{sourceId:'revolt:'+faction+':captured',category:'occupation',phase:'captured',
   faction,officerId:leader.id,officerIds:q.members,cityId:c.id,text:party.map(p=>p.unit.name).join('、')+
    '抵达'+c.name+'，动用当地预备兵'+leader.troops+'人起兵，推举'+leader.name+'为主。',result:{previous:'neutral',owner:faction,revolt:kind}});
  return false;
 });
}

function warn(s,c,id,kind){
 const {day,revolts}=s.campaign;
 revolts.warnings[id]={day,parent:c.owner,city:c.id,kind};
 const sign=kind==='departure'?'可能结伴出走':'可能据城自立';
 report(s,'revolt-warning',id,c.name+'传言'+OFFICER_BY_ID[id].name+sign+'，尚未证实。请核对交情、忠诚和兵权，撤换太守会降低其忠诚。',c.owner);
}

// One roll per quiet faction, independent of the number of cities. A rumor
// must never count as the previous turn of a newly genuine contest.
function settleRumors(s,affected){
 const {day,revolts}=s.campaign;
 for(const w of Object.values(revolts.warnings))affected.add(w.parent);
 for(const f of new Set(s.cities.map(c=>c.owner))){
  if(f==='neutral'||affected.has(f)||fateRoll(s,'rumor:'+day+':'+f)>=R.rumorChance)continue;
  const lord=factionLord(s,f);
  const seats=s.cities.filter(c=>c.owner===f&&isMainCity(c)&&c.governor&&c.governor!==lord&&
   cityPersonnel(s,c.id).some(o=>o.unit.id===c.governor));
  if(!seats.length)continue;
  const c=seats[Math.floor(fateRoll(s,'rumor-seat:'+day+':'+f)*seats.length)];
  warn(s,c,c.governor,'rumor');
 }
}

// Once per completed ten-day period. Only the simulation draws, and only
// after a full planning window with the same leader and site under warning.
export function settleRevolts(s){
 const camp=s.campaign,r=camp.revolts;
 if(!r||camp.day%10!==0||r.lastDay===camp.day||s.finished||s.cities.every(c=>c.owner===s.cities[0].owner))return;
 r.lastDay=camp.day;
 settleParties(s);
 const prior=r.warnings;r.warnings={};
 const affected=new Set(),delegated=settleHanCommand(s,prior);
 for(const c of s.cities){
  const command=r.commands[c.id];
  if(command&&(command.faction!==c.owner||camp.day-command.day>R.commandDays))delete r.commands[c.id];
  if(affected.has(c.owner))continue;
  const contest=revoltRisk(s,c)||departureRisk(s,c);
  if(!contest)continue;
  const {id,kind}=contest,w=prior[id];
  if(r.warnings[id]?.kind==='mandate')continue;
  const same=w?.parent===c.owner&&w.city===c.id&&w.kind===kind;
  // The court already transferred a command. Keep a still valid warning
  // elsewhere without issuing it again or drawing until the next turn.
  if(delegated&&c.owner===HAN_COURT){
   if(same)r.warnings[id]=w;
   continue;
  }
  if(!same){
   warn(s,c,id,kind);
   continue;
  }
  r.seed=(Math.imul(r.seed,1664525)+1013904223)>>>0;
  if(w.day>=camp.day||r.seed/4294967296>=contest.chance){r.warnings[id]=w;continue;}
  affected.add(c.owner);
  if(kind==='departure')depart(s,c,contest);
  else secede(s,c,contest);
 }
 settleRumors(s,affected);
}
