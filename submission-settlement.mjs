import {SUBMISSION_TERMS as R} from './data/design/diplomacy-rules.mjs';
import {FACTIONS} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {strategyTraits} from './officer-strategy.mjs';
import {fateRoll,sendOfficerHome,releaseCaptive,roadEdgeForArmy} from './officer-fates.mjs';
import {officerAffinity,refreshTalentDemand,talentTurn} from './talent-core.mjs';
import {freeOfficer} from './talent-lifecycle.mjs';
import {retainFactionMerit} from './progression.mjs';
import {settleMeritCapacity} from './campaign-merit.mjs';
import {setHireGrade} from './officer-salaries.mjs';
import {followTreasureOfficerFaction} from './treasures.mjs';
import {servingPeople} from './serving-people.mjs';
import {cancelDomestic,reconcileDomestic,removeDomesticOrder} from './domestic-appointments.mjs';
import {releaseRevoltCommitments} from './strategic-ai.mjs';
import {recallScout,reconcileScouting} from './scouting.mjs';
import {roadCost} from './road-metrics.mjs';
import {diplomaticRetreat,applyDiplomaticWithdrawal} from './strategic-retreat.mjs';
import {beginReturn} from './diplomatic-travel.mjs';
import {emit,closePendingReports} from './diplomatic-operations.mjs';
import {admitCityWounded} from './city-wounded.mjs';
import {syncResourceTotals} from './city-resources.mjs';
import {updateVision} from './strategic-vision.mjs';

function closeGovernment(s,p,people){
 const [f,g]=p.factions,d=s.campaign.diplomacy;
 const ids=new Set(people.map(o=>o.unit.id));
 for(const o of people){
  if(o.unit.scouting)recallScout(s,o.unit.id,{scheduled:true,faction:g});
  cancelDomestic(s,o.unit.id,'举境归附，旧职解除');
 }
 for(const q of [...s.campaign.domestic.orders])if(q.faction===g)removeDomesticOrder(s,q.id,'举境归附，旧令解除');
 for(const city of p.clauses[1].territory){
  releaseRevoltCommitments(s,g,city,ids);
  delete s.campaign.revolts.commands[city];
 }
 for(const [id,w] of Object.entries(s.campaign.revolts.warnings))if(w.parent===g)delete s.campaign.revolts.warnings[id];
 for(const t of Object.values(s.campaign.talent.projects))if(t.factionId===g&&t.state!=='CLOSED'){t.state='CLOSED';t.reason='defeat';}
 for(const q of d.proposals){
  if(!q.factions.includes(g)||!['outbound','negotiating','pending','approved'].includes(q.status))continue;
  q.status='cancelled';closePendingReports(s,q);
  const u=servingPeople(s).get(q.officerId)?.unit;
  if(u?.mission?.projectId===q.id&&u.mission.faction!==g)beginReturn(s,u);
 }
 d.orders=d.orders.filter(q=>q.faction!==g);
 d.assignments=d.assignments.filter(a=>a.faction!==g);
 for(const [side,policy] of Object.entries(d.policies))if(side===g||policy.target===g){
  policy.target=null;
  if(side===g||policy.goal==='submission')policy.goal='auto';
 }
 for(const [key,war] of Object.entries(d.wars))if(key.split(':').includes(g)&&war.active){
  war.active=false;war.day=s.campaign.day;
 }
 for(const q of d.contracts){
  if(q===p||q.status!=='signed')continue;
  const ended=q.factions.includes(g);
  for(const c of q.clauses)if((ended||c.enemy===g)&&['active','waiting'].includes(c.status))c.status='failed';
  if(!ended)continue;
  q.status='failed';q.failure='缔约方已归附，旧约终止';
  for(const captive of s.campaign.domestic.people)if(captive.diplomaticLock===q.id)delete captive.diplomaticLock;
  for(const side of q.factions)if(side!==g)emit(s,q,'expired',OFFICER_BY_ID[p.clauses[1].lord].name+'已率部归附'+FACTIONS[f].name+'，原约终止。贵军自行决定去留。',{faction:side,officerId:null,result:{important:true}});
 }
}
function response(s,id,clause){
 const {lord,patron}=clause;
 const traits=strategyTraits(OFFICER_BY_ID[id]);
 const old=officerAffinity(s,id,lord),next=officerAffinity(s,id,patron);
 const loyalty=s.campaign.domestic.loyalty[id]??80;
 const refusal=.18+(traits.attachment-50)*.004+(loyalty-80)*.004+(old-next)*.01;
 const follows=id===lord||fateRoll(s,'submission:'+lord+':'+patron+':'+id)>=Math.min(.9,Math.max(.05,refusal));
 return {follows,trust:Math.max(40,Math.min(85,Math.round(64+next*.55-old*.15+(follows?4:-12))))};
}
function transferPeople(s,p,people,cities,defeat){
 const [f]=p.factions,camp=s.campaign,clause=p.clauses[1],resigned=[],joined=[];
 let demobilized=0;
 for(const o of people){
  const {unit:u}=o,id=u.id,record=camp.talent.records[id],m=u.mission;
  const city=cities.find(c=>c.units.includes(u)||!o.cityUnit&&c.id===o.location);
  const resident=city&&!m&&!o.army&&!o.destination&&!o.retreating;
  const {follows,trust}=response(s,id,clause);
  // Troops of a departing officer remain at their actual station. A column
  // or convoy cannot shed people or cargo in the middle of a road.
  if(city&&(resident||m)){
   const n=!follows||m?u.troops:Math.floor(u.troops*R.demobilize);
   city.manpower+=n;demobilized+=n;u.troops-=n;admitCityWounded(city,[u]);
  }
  if(resident&&!follows){
   city.units=city.units.filter(t=>t!==u);
   freeOfficer(s,o,{defeat:{...defeat},hardDays:60,departing:true});
   resigned.push(u.name);continue;
  }
  if(m?.type==='diplomacy'){
   const edge=m.route.length&&m.progress?{from:m.location,to:m.route[0],fraction:m.progress/roadCost(s,m.location,m.route[0])}:null;
   if(city)city.units=city.units.filter(t=>t!==u);
   camp.idle=camp.idle.filter(t=>t!==o);
   sendOfficerHome(s,u,f,m.location,{edge,reason:'归附后撤回使臣'});
  }else if(m)m.faction=f;
  if(!o.cityUnit&&!o.army)o.faction=f;
  retainFactionMerit(u);
  followTreasureOfficerFaction(s,id,f);
  setHireGrade(s,id,f,id===clause.lord?3:camp.stipends[id]?.grade||1);
  camp.domestic.loyalty[id]=trust;
  Object.assign(record,{voluntaryFaction:f,meritFaction:f,idleDays:0,idleTurns:0,idlePenaltyStep:2,workedDays:0,
   loyaltyWarning:false,lastLoyaltyRiskDay:0,graceUntilDay:camp.day+90});
  delete record.endorsement;
  record.defeatHistory.push({...defeat});joined.push(id);
 }
 return {joined,resigned,demobilized};
}
// Signature is the single commit point. All conditions have been checked
// against the approved roster before any gold or people change hands.
export function settleSubmission(s,p){
 const [f,g]=p.factions,[gold,clause]=p.clauses,camp=s.campaign;
 const cities=s.cities.filter(c=>c.owner===g);
 const people=[...servingPeople(s).values()].filter(o=>o.faction===g);
 const defeat={oldFactionId:g,formerLordId:clause.lord,defeatingFactionId:f,defeatedTurn:talentTurn(s),eventId:'submission:'+p.id};
 closeGovernment(s,p,people);
 camp.talent.defeats[g]=defeat;camp.talent.processedEvents.push(defeat.eventId);
 for(const c of cities){c.owner=f;c.governor=null;c.order=Math.max(0,c.order-15);}
 for(const a of s.armies.filter(a=>a.faction===g)){
  a.faction=f;delete a.banditTarget;a.supplyLine=null;a.supplyIn=0;delete a.diplomaticTask;delete a.diplomaticWithdrawal;
  // Finish only the current road segment if no friendly return path exists.
  const best=diplomaticRetreat(s,f,a.location,roadEdgeForArmy(s,a),[f,g]);
  if(best)applyDiplomaticWithdrawal(s,a,best,[f,g]);
  else {a.route=a.travel?[a.travel.to]:[];a.target=a.route[0]??null;a.task='待命';}
 }
 const {joined,resigned,demobilized}=transferPeople(s,p,people,cities,defeat);
 for(const t of camp.treasures?.items||[])if(t.state==='treasury'&&t.factionId===g)t.factionId=f;
 for(const captive of [...camp.domestic.people])if(captive.status==='CAPTIVE'&&captive.fate.captor===g)releaseCaptive(s,captive.id,{automatic:true});
 reconcileDomestic(s);reconcileScouting(s);settleMeritCapacity(s);refreshTalentDemand(s,true);
 // Funds go to the households. Crediting the ceded treasury would instantly
 // refund the entire cost to the acquiring faction.
 p.escrow[0].amount=0;
 Object.assign(gold,{status:'done',delivered:gold.amount,remaining:0});
 Object.assign(clause,{status:'done',delivered:1});
 const who=OFFICER_BY_ID[clause.lord].name,patron=OFFICER_BY_ID[clause.patron].name;
 const text=who+'率'+cities.map(c=>c.name).join('、')+'归附'+patron+'。安置用去'+gold.amount+'金，'+demobilized+'人转为预备兵。'+
  joined.length+'名武将归队。'+(resigned.length?resigned.slice(0,6).join('、')+(resigned.length>6?'等'+resigned.length+'人':'')+'辞官在野。':'');
 for(const side of p.factions)emit(s,p,'city',text,{faction:side,officerId:null,result:{clauseId:clause.id,submission:true,joined:joined.length,resigned:resigned.length,demobilized}});
 syncResourceTotals(s);updateVision(s);
}
