import {strategicTravelDays} from '../strategic-ai.mjs';
import {fundCities} from './resource-fixtures.mjs';
import {isMainCity} from '../city-classification.mjs';
import {busyFixture} from './helpers/domestic-orders.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,validateCampaign,serializeCampaign,orderCampaignArmy,settleDiplomaticCeasefire,findCampaignRoute,armyBattle,commissionProject} from './helpers/auto-domestic-campaign.mjs';
import {lordCity,advanceDiplomacy,approveDiplomaticProposal,decideDiplomaticProposal,diplomaticAIPlan,diplomaticRoute,assignDiplomat,diplomaticOfficerCandidates,cancelDiplomaticOrder,setDiplomaticGoal,evaluateDiplomaticProposal} from '../diplomacy.mjs';
import {factionsHostile,diplomaticProtection,diplomaticPassage,diplomaticPair,diplomaticAssignment} from '../diplomacy-relations.mjs';
import {officerActivityDays} from '../officer-activity.mjs';
import {siteActivityDays} from '../activity-nodes.mjs';
import {servingPeople,factionLord} from '../talent-core.mjs';
import {resolveOfficerLoss,ransomCost,fateRoll,officerLossResult} from '../officer-fates.mjs';
import {fieldFromCity,approachDestination,approachFieldContact} from './helpers/field-campaign.mjs';
import {stationDiplomaticRuler,proposeDiplomatic,approveAndSign,diplomaticDay,untilDiplomatic} from './helpers/diplomacy-campaign.mjs';
import {requestStrategicOrder} from '../strategic-orders.mjs';
import {assignmentFor,assignDomestic,cancelDomestic} from '../domestic.mjs';
import {diplomacyMarkup} from '../diplomacy-view.mjs';
import {interruptionMarkup} from '../strategic-order-view.mjs';
import {beginExecution,advanceCampaignStep,chooseEncounter,takeOverBattle,equipCityUnit,holdCampaignArmy} from '../strategic-campaign.mjs';
import {roadCost,roadDistance} from '../road-metrics.mjs';
import {canEquip} from '../troop-equipment.mjs';
import {troopCapacity} from '../troop-capacity.mjs';
const fresh=()=>{const s=newCampaign(281,'guandu-200');fundCities(s,9000);stationDiplomaticRuler(s,'sunce');for(const pair of Object.keys(s.campaign.diplomacy.wars))s.campaign.diplomacy.relations[pair]=90;return s;};
const leg=(kind,from,to,extra={})=>({kind,from,to,...extra});
const peaceTerms=duration=>[leg('peace','cao','sunce',{duration}),leg('nonaggression','cao','sunce',{duration}),leg('nonaggression','sunce','cao',{duration})];

test('a negotiated truce prices each side’s protection and lost attack opportunity once',()=>{
 const s=fresh(),{p}=proposeDiplomatic(s,{other:'sunce'});
 const peace=p.clauses.find(c=>c.kind==='peace'),pledges=p.clauses.filter(c=>c.kind==='nonaggression');
 assert.ok(peace);assert.equal(pledges.length,2);
 for(const faction of p.factions){
  const other=p.factions.find(f=>f!==faction);
  const quote=clauses=>evaluateDiplomaticProposal(s,{...p,clauses},faction);
  const single=quote([peace]);
  assert.deepEqual(quote(p.clauses),single);
  assert.deepEqual(quote(pledges),single);
  assert.equal(quote(pledges.filter(c=>c.from===faction)).benefit,0);
  assert.equal(quote(pledges.filter(c=>c.to===faction)).cost,0);
  const payment=leg('gold',faction,other,{amount:300});
  assert.equal(quote([...p.clauses,payment]).approve,false);
  assert.equal(quote([...p.clauses,payment]).cost,single.cost+300);
 }
 s.campaign.ai.factions.sunce.strategy.goal={kind:'capture',targetFaction:'cao'};
 const cost=clauses=>evaluateDiplomaticProposal(s,{...p,clauses},'sunce').cost;
 assert.ok(cost([peace])>0);
 assert.equal(cost(p.clauses),cost([peace]));
 assert.equal(cost(pledges.filter(c=>c.from==='sunce')),cost([peace]));
 assert.equal(cost(pledges.filter(c=>c.to==='sunce')),0);
});

test('protection starts next day, expires on its real boundary and never grants military access',()=>{
 const s=fresh(),{p}=proposeDiplomatic(s,{clauses:peaceTerms(3)});approveAndSign(s,p);const signed=p.signedDay;
 assert.equal(factionsHostile(s,'cao','sunce'),true);diplomaticDay(s);assert.equal(factionsHostile(s,'cao','sunce'),false);assert.equal(diplomaticPassage(s,'cao',p.sites.sunce),false);
 const source=s.cities.find(c=>c.owner==='cao'&&c.units.filter(u=>!u.mission).length>1),a=fieldFromCity(s,source.id,{ids:source.units.filter(u=>!u.mission).slice(0,1).map(u=>u.id)});
 assert.match(orderCampaignArmy(s,a.id,p.sites.sunce,'auto',{scheduled:true}),/外交保护/);
 untilDiplomatic(s,()=>s.campaign.day===signed+4);assert.equal(diplomaticProtection(s,'cao','sunce'),undefined);assert.equal(factionsHostile(s,'cao','sunce'),false);diplomaticDay(s);assert.ok(p.clauses.every(c=>c.status==='expired'));
});

test('approval is tied to exact terms even if a version number is incorrectly kept unchanged',()=>{
 const s=fresh(),{p}=proposeDiplomatic(s,{clauses:[leg('gold','cao','sunce',{amount:150,gift:true})],goal:'friendship',direction:'friendship'});untilDiplomatic(s,()=>s.campaign.phase==='planning'&&p.status==='pending');assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);p.clauses[0].amount++;
 diplomaticDay(s);assert.equal(p.status,'cancelled');assert.equal(s.campaign.diplomacy.contracts.some(c=>c.id===p.id),false);
});

test('military passage permits transit but cannot order a lasting foreign garrison',()=>{
 const s=fresh(),{p}=proposeDiplomatic(s,{clauses:[...peaceTerms(30),leg('militaryPass','sunce','cao',{duration:30})]});approveAndSign(s,p);diplomaticDay(s);
 const c=s.cities.find(c=>c.owner==='cao'&&c.units.filter(u=>!u.mission&&u.troops>0).length>1),a=fieldFromCity(s,c.id,{ids:c.units.filter(u=>!u.mission&&u.troops>0).slice(0,1).map(u=>u.id)});
 assert.equal(diplomaticPassage(s,'cao',p.sites.sunce,'military',null,a),true);assert.equal(diplomaticPassage(s,'cao',p.sites.sunce,'station',null,a),false);assert.match(orderCampaignArmy(s,a.id,p.sites.sunce,'auto',{scheduled:true}),/驻军协议/);assert.equal(a.route.length,0);validateCampaign(JSON.parse(serializeCampaign(s)));
});

test('a new local domestic appointment replaces a waiting diplomatic appointment',()=>{
 const s=fresh(),o=[...servingPeople(s).values()].find(o=>o.faction==='cao'&&!o.army&&!o.unit.mission&&o.unit.id!==factionLord(s,'cao')&&!s.cities.some(c=>c.governor===o.unit.id));assert.ok(assignDiplomat(s,o.unit.id,'commerce',{choice:'now'}).applied);assert.equal(assignDomestic(s,o.location,'commerce',o.unit.id),null);assert.equal(s.campaign.diplomacy.assignments.some(a=>a.officerId===o.unit.id),false);assert.equal(assignmentFor(s,o.unit.id).direction,'commerce');validateCampaign(JSON.parse(serializeCampaign(s)));
});

function envoyAppointments(s,officerId){
 return s.campaign.activity.nodes.filter(n=>n.category==='diplomacy'&&n.phase==='appointment'&&n.officerId===officerId);
}

for(const [scenario,seed,officerId,cityId] of [
 ['coalition-190',290163,'person-447','chenliu'],
 ['warlords-194',290164,'person-549','xuchang'],
]){
 test(`same-day envoy reappointments keep distinct facts through retries and reloads in ${scenario}`,()=>{
  let s=newCampaign(seed,scenario,'cao');
  const officer=diplomaticOfficerCandidates(s,'cao','friendship').find(o=>o.unit.id===officerId);
  assert.equal(officer.location,cityId);
  const directions=[];
  for(const [direction,label] of [['friendship','交好'],['commerce','通商'],['negotiation','交涉'],['friendship','交好']]){
   assert.ok(assignDiplomat(s,officerId,direction).applied);
   directions.push(direction);
   const facts=envoyAppointments(s,officerId);
   assert.equal(facts.length,directions.length);
   assert.deepEqual(facts.map(n=>n.result.direction),directions);
   const latest=facts.at(-1);
   assert.equal(latest.day,1);
   assert.equal(latest.siteId,cityId);
   assert.ok(latest.text.includes(officer.unit.name)&&latest.text.includes(label),latest.text);
   assert.equal(new Set(facts.map(n=>n.sourceId)).size,facts.length);
   const expectedIds=facts.map(n=>n.id);
   for(const journal of [officerActivityDays(s,officerId),siteActivityDays(s,cityId)]){
    assert.deepEqual(journal.rows[0].actions.filter(a=>expectedIds.includes(a.nodeId)).map(a=>a.nodeId),expectedIds);
   }
   s=validateCampaign(JSON.parse(serializeCampaign(s)));
   assert.equal(diplomaticAssignment(s,officerId).direction,direction);
   assert.deepEqual(envoyAppointments(s,officerId),facts);
   const saved=serializeCampaign(s);
   assert.deepEqual(assignDiplomat(s,officerId,direction),{applied:true,changed:false});
   assert.equal(serializeCampaign(s),saved,'retrying the current appointment is idempotent');
  }
 });
}

test('envoy appointment and reassignment prompts record only the confirmed choices',()=>{
 const {s,id}=busyFixture(),workId=assignmentFor(s,id).action.id;
 for(const [direction,choice] of [['friendship','after'],['commerce','after'],['commerce','now']]){
  const before=serializeCampaign(s);
  assert.equal(assignDiplomat(s,id,direction).confirmation.direction,direction);
  assert.equal(serializeCampaign(s),before);
  assert.ok(assignDiplomat(s,id,direction,{choice}).applied);
  assert.equal(diplomaticAssignment(s,id).waitAction,choice==='after'?workId:null);
  assert.equal(assignDiplomat(s,id,direction,{choice}).changed,false);
 }
 const facts=envoyAppointments(s,id);
 assert.deepEqual(facts.map(n=>[n.result.direction,n.result.waitAction]),[
  ['friendship',workId],['commerce',workId],['commerce',null],
 ]);
 assert.ok(!assignmentFor(s,id));
 const restored=validateCampaign(JSON.parse(serializeCampaign(s)));
 assert.deepEqual(envoyAppointments(restored,id),facts);
});

test('reassigning an envoy from an unversioned save preserves the original fact',()=>{
 const s=newCampaign(290163,'coalition-190','cao'),id='person-447';
 assert.ok(assignDiplomat(s,id,'friendship').applied);
 assert.ok(assignDiplomat(s,id,'commerce').applied);
 // Earlier saves kept the latest role but only the initial appointment node.
 const raw=JSON.parse(serializeCampaign(s)),appointment=diplomaticAssignment(raw,id);
 delete appointment.version;
 const [original,missing]=envoyAppointments(raw,id);
 raw.campaign.activity.nodes=raw.campaign.activity.nodes.filter(n=>n!==missing);
 original.result={proposalId:`appointment-${appointment.id}`,version:1};
 original.sourceId=`diplomacy:appointment-${appointment.id}:appointment:cao:1:`;
 const originalFact=structuredClone(original);
 const restored=validateCampaign(raw);
 assert.equal(diplomaticAssignment(restored,id).direction,'commerce');
 assert.equal(assignDiplomat(restored,id,'commerce').changed,false);
 assert.deepEqual(envoyAppointments(restored,id),[originalFact]);
 assert.ok(assignDiplomat(restored,id,'friendship').applied);
 const facts=envoyAppointments(validateCampaign(JSON.parse(serializeCampaign(restored))),id);
 assert.equal(facts.length,2);
 assert.deepEqual(facts[0],originalFact);
 assert.notEqual(facts[1].sourceId,originalFact.sourceId);
 assert.equal(facts[1].result.previousDirection,'commerce');
 assert.equal(facts[1].result.direction,'friendship');
});

test('expiry of an actual garrison permission sends the same army physically home',()=>{
 const s=fresh();for(const c of s.cities.filter(c=>c.owner==='cao'&&isMainCity(c)&&canEquip(c,'ship')))for(const u of c.units.filter(u=>u.troops>0))assert.equal(equipCityUnit(s,c.id,u.id,{...u.equipment,ship:'ship'}),null);
 // Border cities need not share a single edge in the junction road graph.
 const choices=[];for(const home of s.cities.filter(c=>c.owner==='cao'&&c.units.length>1))for(const foreign of s.cities.filter(c=>c.owner==='sunce')){
  const selected=home.units.filter(u=>!u.mission&&u.troops>0&&u.id!==factionLord(s,'cao')).slice(0,1),path=diplomaticRoute(s,home.id,foreign.id,'cao','sunce','military');if(!selected.length||!path)continue;
  const travelDays=strategicTravelDays(s,{units:selected,leader:selected[0].id,morale:80,hunger:0},path,home.id);if(Number.isFinite(travelDays))choices.push({home,foreign,selected,travelDays});
 }
 choices.sort((a,b)=>a.travelDays-b.travelDays);assert.ok(choices.length);const {home,foreign,selected,travelDays}=choices[0],permissionDays=travelDays+20;
 assert.ok(Number.isFinite(travelDays));
 const {p}=proposeDiplomatic(s,{clauses:[...peaceTerms(permissionDays+travelDays+10),leg('militaryPass','sunce','cao',{duration:permissionDays}),leg('station','sunce','cao',{cityId:foreign.id,duration:permissionDays})]});approveAndSign(s,p);diplomaticDay(s);
 const a=fieldFromCity(s,home.id,{ids:home.units.filter(u=>!u.mission&&u.troops>0).filter(u=>selected.includes(u)).map(u=>u.id)}),ids=a.units.map(u=>u.id);assert.equal(orderCampaignArmy(s,a.id,foreign.id,'auto',{scheduled:true}),null);untilDiplomatic(s,()=>a.location===foreign.id&&!a.travel,travelDays+10);assert.equal(foreign.owner,'sunce');const right=p.clauses.find(c=>c.kind==='station');untilDiplomatic(s,()=>s.campaign.day===right.untilDay+1,permissionDays);diplomaticDay(s);
 assert.ok(a.diplomaticWithdrawal);assert.equal(s.cities.find(c=>c.id===(a.target||a.location)).owner,'cao');assert.deepEqual(a.units.map(u=>u.id),ids);untilDiplomatic(s,()=>!a.travel&&s.cities.find(c=>c.id===a.location)?.owner==='cao',travelDays+10);assert.equal(foreign.owner,'sunce');assert.equal(a.faction,'cao');
});

test('signed resource promises cannot be changed through an imported save',()=>{
 const s=fresh(),{p}=proposeDiplomatic(s,{clauses:[leg('gold','cao','sunce',{amount:150,gift:true}),...peaceTerms(30)],goal:'friendship',direction:'friendship'});approveAndSign(s,p);const changed=JSON.parse(serializeCampaign(s)),contract=changed.campaign.diplomacy.contracts.find(c=>c.id===p.id);contract.clauses.find(c=>c.kind==='gold').amount++;assert.throws(()=>validateCampaign(changed),/外交存档/);
});

test('a renewal waits for a new approval and starts after existing protection',()=>{
 const s=fresh();
 // Keep the actual counterparty lord at local work and give its other envoys a
 // different focus, so unrelated negotiations cannot occupy this bilateral slot.
 assert.equal(assignDomestic(s,lordCity(s,'sunce').id,'commerce',factionLord(s,'sunce'),{scheduled:true,faction:'sunce'}),null);assert.equal(setDiplomaticGoal(s,'auto','yuan',{faction:'sunce'}),null);
 const {p:old}=proposeDiplomatic(s,{clauses:peaceTerms(30)});approveAndSign(s,old);diplomaticDay(s);const boundary=old.clauses.find(c=>c.kind==='peace').untilDay;untilDiplomatic(s,()=>s.campaign.phase==='planning'&&s.campaign.day>=boundary-20);
 const {p}=proposeDiplomatic(s,{goal:'renew'});assert.ok(p.clauses.filter(c=>c.renews).every(c=>c.startDay===boundary+1));assert.equal(p.approvals.cao,undefined);approveAndSign(s,p);const renewed=p.clauses.find(c=>c.kind==='peace');assert.equal(renewed.status,'waiting');untilDiplomatic(s,()=>s.campaign.day===boundary+1,40);diplomaticDay(s);assert.equal(old.clauses.find(c=>c.kind==='peace').status,'expired');assert.equal(renewed.status,'active');assert.equal(renewed.effectiveDay,boundary+1);assert.equal(renewed.untilDay,boundary+renewed.duration);assert.equal(p.approvals.cao.controller,'player');assert.equal(p.approvals.sunce.controller,'ai');validateCampaign(JSON.parse(serializeCampaign(s)));
});

test('an approved fixed-price framework creates bounded batches with inherited approval and real cargo',()=>{
 const s=fresh();s.campaign.diplomacy.wars[diplomaticPair('cao','sunce')].active=false;lordCity(s,'cao').grain=1800;s.grain=Math.floor(s.cities.filter(c=>c.owner==='cao').reduce((n,c)=>n+c.grain,0));
 const {p}=proposeDiplomatic(s,{goal:'trade',direction:'commerce',clauses:[leg('trade','cao','sunce',{duration:60,resource:'grain',quota:3000,unitPrice:.18}),leg('tradePass','cao','sunce',{duration:60}),leg('tradePass','sunce','cao',{duration:60})]});approveAndSign(s,p);
 // The envoy journey crosses a harvest; establish a real shortage when the
 // framework starts, rather than assuming the opening stock remains unchanged.
 lordCity(s,'cao').grain=1000;
 untilDiplomatic(s,()=>s.campaign.diplomacy.contracts.some(b=>b.parentId===p.id));const batch=s.campaign.diplomacy.contracts.find(b=>b.parentId===p.id),grain=batch.clauses.find(c=>c.kind==='grain');
 assert.equal(batch.approvals.cao.sourceContractId,p.id);assert.equal(batch.approvals.cao.day,p.approvals.cao.day);assert.ok(grain.amount<=3000);assert.equal(batch.clauses.find(c=>c.kind==='gold').amount,Math.ceil(grain.amount*.18));
 // Observe the creation receipt while it is current; routine civil records
 // can be compacted before a distant cargo reaches its destination.
 assert.ok(s.campaign.activity.nodes.some(n=>n.result.batchId===batch.id&&n.result.proposalId===p.id));
 untilDiplomatic(s,()=>grain.delivered>0);assert.ok(grain.delivered<=grain.amount);
});

test('a loan creates a real future debt, keeps unpaid balance and debits actual funds when paid',()=>{
 const s=fresh();
 // This checks debt settlement, so fund the real lender's treasury before
 // ordinary AI recruitment. An insolvent lender must cancel rather than lend.
 lordCity(s,'sunce').gold=50000;
 const {p}=proposeDiplomatic(s,{goal:'funding',direction:'commerce',clauses:[leg('gold','sunce','cao',{amount:500}),leg('gold','cao','sunce',{amount:550,deferred:true,dueOffset:10})]});approveAndSign(s,p);const principal=p.clauses[0],debt=p.clauses[1];assert.equal(principal.delivered,500);assert.equal(debt.delivered,0);assert.equal(p.escrow.find(e=>e.clauseId===debt.id).amount,0);
 while(s.campaign.day<=debt.dueDay+11){fundCities(s,500);diplomaticDay(s);}assert.equal(debt.delivered,0);assert.equal(debt.overdue,true);assert.equal(p.status,'signed');
 fundCities(s,3000);diplomaticDay(s);assert.equal(debt.delivered,debt.amount);assert.equal(debt.status,'done');assert.ok(lordCity(s,'cao').gold<3000);validateCampaign(JSON.parse(serializeCampaign(s)));
});

test('peace stops an actual live battle while preserving casualties and physical retreat',()=>{
 const s=fresh(),{p,o}=proposeDiplomatic(s,{clauses:peaceTerms(30)});untilDiplomatic(s,()=>p.status==='pending');
 // The counterparty now approves at the next planning phase. Stage contact
 // there so this checks ceasefire, not survival throughout a negotiation.
 untilDiplomatic(s,()=>s.campaign.phase==='planning');
 const eligible=u=>!u.mission&&u.troops>0&&u.id!==factionLord(s,'cao');const c=s.cities.filter(c=>c.owner==='cao').sort((a,b)=>b.units.filter(eligible).length-a.units.filter(eligible).length)[0],ids=c.units.filter(eligible).slice(0,6).map(u=>u.id),a=fieldFromCity(s,c.id,{ids,target:p.sites.sunce});
 // This fixture checks ceasefire during combat, not the preceding journey.
 // Approach the final road so contact occurs before the signed peace takes effect.
 a.location=a.route.at(-2)||a.location;a.route=[a.route.at(-1)];approachDestination(s,a);assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);
 untilDiplomatic(s,()=>s.campaign.battles.some(r=>r.armyIds.includes(a.id)),10);const r=s.campaign.battles.find(r=>r.armyIds.includes(a.id)),tick=r.battle.tick;
 untilDiplomatic(s,()=>r.settled,10);assert.equal(r.report.reason,'停战退兵');assert.ok(r.battle.tick>=tick);assert.equal(s.cities.find(c=>c.id===r.cityId).owner,'sunce');assert.equal(r.report.winner,null);assert.ok(r.report.stats.some(x=>x.initial>0));assert.ok(!armyBattle(s,a.id));
});

test('wartime city exchange waits for actual receivers, preserves stocks and construction, and does not end the war',()=>{
 const s=fresh(),first=s.cities.find(c=>c.id==='atlas-pengcheng'),second=s.cities.find(c=>c.id==='atlas-linchuan'),grain=first.grain,techs=[...first.domestic.techs],levels=first.farm;
 lordCity(s,'cao').gold=250000;
 assert.equal(commissionProject(s,first.id,'farm'),null);const paid=first.project;
 // This checks physical handover, not pricing. Pay real compensation for the
 // recipient's uncertainty about the remote city instead of giving it full intel.
 const {p}=proposeDiplomatic(s,{goal:'border',clauses:[leg('city','cao','sunce',{cityId:first.id}),leg('city','sunce','cao',{cityId:second.id}),leg('gold','cao','sunce',{amount:100000})]});approveAndSign(s,p);assert.equal(first.owner,'cao');assert.equal(second.owner,'sunce');
 untilDiplomatic(s,()=>p.clauses.filter(c=>c.kind==='city').every(c=>c.status==='done'));assert.equal(first.owner,'sunce');assert.equal(second.owner,'cao');assert.deepEqual(first.domestic.techs,techs);assert.ok(first.farm>=levels);assert.ok(first.project===paid||first.farm>levels);assert.ok(first.grain>0&&grain>0);assert.ok(p.receivers);assert.equal(s.campaign.activity.nodes.some(n=>n.category==='personnel'&&n.text.includes('和平交接')&&n.phase==='CAPTIVE'),false);
 assert.ok(factionsHostile(s,'cao','sunce'));
});

test('wartime land for peace delivers the actual city before starting the full peace duration',()=>{
 const s=fresh(),city=s.cities.find(c=>c.id==='atlas-zhongli'),stock={grain:city.grain,farm:city.farm},duration=30;
 const {p}=proposeDiplomatic(s,{goal:'peace',relation:0,clauses:[leg('city','cao','sunce',{cityId:city.id}),...peaceTerms(duration).map(c=>({...c,after:[1]}))]});
 assert.ok(factionsHostile(s,'cao','sunce'));untilDiplomatic(s,()=>p.status==='pending');
 assert.equal(city.owner,'cao');assert.equal(p.approvals.cao,undefined);assert.ok(factionsHostile(s,'cao','sunce'));
 approveAndSign(s,p);assert.equal(city.owner,'cao');assert.ok(factionsHostile(s,'cao','sunce'));
 assert.ok(p.clauses.filter(c=>['peace','nonaggression'].includes(c.kind)).every(c=>c.status==='waiting'));
 untilDiplomatic(s,()=>p.clauses.find(c=>c.kind==='city').status==='done');
 assert.equal(city.owner,'sunce');assert.equal(factionsHostile(s,'cao','sunce'),false);assert.ok(city.grain>0&&stock.grain>0);assert.ok(city.farm>=stock.farm);
 for(const c of p.clauses.filter(c=>['peace','nonaggression'].includes(c.kind))){assert.equal(c.status,'active');assert.equal(c.untilDay,p.fulfilledDay+duration-1);assert.ok(c.untilDay>p.signedDay+duration-1);}
 validateCampaign(JSON.parse(serializeCampaign(s)));
});

test('an envoy is really recalled before an immediate replacement domestic order can execute',()=>{
 const s=fresh(),{p,o}=proposeDiplomatic(s,{goal:'friendship',direction:'friendship',clauses:[leg('gold','cao','sunce',{amount:150,gift:true})]});untilDiplomatic(s,()=>p.status==='pending');
 untilDiplomatic(s,()=>s.campaign.phase==='planning');const command={kind:'assign',cityId:o.location,officerIds:[o.unit.id],direction:'commerce'},before=o.unit.mission.location;
 const result=requestStrategicOrder(s,command,null);assert.ok(result.confirmation);assert.ok(requestStrategicOrder(s,command,'now').queued);assert.equal(assignmentFor(s,o.unit.id),undefined);assert.equal(o.unit.mission.location,before);
 const order=s.campaign.diplomacy.orders.find(q=>q.officerIds.includes(o.unit.id));
 assert.match(diplomacyMarkup(s),new RegExp(`data-action="diplomacy-cancel-order" data-order="${order.id}"`));
 const {confirmation}=requestStrategicOrder(s,command,null);
 assert.deepEqual(confirmation.replacing,[{...order.command,id:order.id}]);
 assert.match(interruptionMarkup(s,confirmation),/替换[^<]*改任商业/);
 untilDiplomatic(s,()=>!o.unit.mission&&assignmentFor(s,o.unit.id)?.direction==='commerce');assert.equal(p.status,'cancelled');assert.equal(s.campaign.diplomacy.assignments.some(a=>a.officerId===o.unit.id),false);
});

test('cancelling a queued replacement keeps the real envoy journey and saves no future order',()=>{
 const s=fresh(),{p,o}=proposeDiplomatic(s,{goal:'friendship',direction:'friendship',clauses:[leg('gold','cao','sunce',{amount:150,gift:true})]});untilDiplomatic(s,()=>p.status==='pending');untilDiplomatic(s,()=>s.campaign.phase==='planning');const command={kind:'assign',cityId:o.location,officerIds:[o.unit.id],direction:'commerce'};assert.ok(requestStrategicOrder(s,command,'after').queued);const q=s.campaign.diplomacy.orders.find(q=>q.officerIds.includes(o.unit.id)),before=structuredClone(o.unit.mission);assert.equal(cancelDiplomaticOrder(s,q.id),null);assert.deepEqual(o.unit.mission,before);assert.equal(s.campaign.diplomacy.orders.length,0);assert.equal(assignmentFor(s,o.unit.id),undefined);assert.equal(p.status,'pending');validateCampaign(JSON.parse(serializeCampaign(s)));
});

test('AI priorities respond to real shortages and judgments never modify stocks',()=>{
 const s=fresh(),before=serializeCampaign(s),plan=diplomaticAIPlan(s,'yuan');assert.ok(plan.length);assert.equal(serializeCampaign(s),before);lordCity(s,'yuan').grain=2000;const shortage=diplomaticAIPlan(s,'yuan');assert.ok(shortage.some(p=>p.direction==='commerce'&&p.goal==='buyGrain'));assert.ok(shortage[0].score>plan[0].score);
});

test('a locked actual captive finishes original custody, is escorted and released once for the agreed ransom',()=>{
 const s=fresh();let prisoner;
 for(const o of [...servingPeople(s).values()].filter(o=>o.faction==='cao'&&!o.army&&o.unit.id!==factionLord(s,'cao')).slice(0,30)){
  resolveOfficerLoss(s,{unit:o.unit,faction:'cao',location:o.location,enemy:'sunce',eventId:Array.from({length:10000},(_,i)=>'diplomacy-captive-fixture:'+o.unit.id+':'+i).find(key=>officerLossResult(fateRoll(s,key),'sunce')==='CAPTIVE')});prisoner=s.campaign.domestic.people.find(t=>t.id===o.unit.id&&t.status==='CAPTIVE');if(prisoner)break;
 }
 assert.ok(prisoner);const {p}=proposeDiplomatic(s,{goal:'prisoners',clauses:[leg('prisoner','sunce','cao',{officerId:prisoner.id}),leg('gold','cao','sunce',{amount:ransomCost(prisoner)+100})]});approveAndSign(s,p);assert.equal(prisoner.diplomaticLock,p.id);const c=p.clauses.find(c=>c.kind==='prisoner');untilDiplomatic(s,()=>c.status==='done');
 assert.equal(c.delivered,1);assert.equal(p.clauses.find(c=>c.kind==='gold').delivered,p.clauses.find(c=>c.kind==='gold').amount);assert.equal(s.campaign.domestic.people.some(t=>t.id===prisoner.id&&t.status==='CAPTIVE'),false);assert.equal(servingPeople(s).get(prisoner.id).faction,'cao');const count=s.campaign.activity.nodes.filter(n=>n.category==='personnel'&&n.officerId===prisoner.id&&n.phase==='RELEASE').length;diplomaticDay(s);assert.equal(s.campaign.activity.nodes.filter(n=>n.category==='personnel'&&n.officerId===prisoner.id&&n.phase==='RELEASE').length,count);assert.equal(count,1);
});

function capturedForEscort(s, faction, location) {
 const officer=[...servingPeople(s).values()].find(o=>o.faction===faction&&!o.army&&o.unit.id!==factionLord(s,faction));
 const eventId=Array.from({length:1000},(_,i)=>'escort-capture:'+i).find(id=>officerLossResult(fateRoll(s,id),'sunce')==='CAPTIVE');
 assert.equal(resolveOfficerLoss(s,{unit:officer.unit,faction,location,enemy:'sunce',eventId}),'CAPTIVE');
 return s.campaign.domestic.people.find(t=>t.id===officer.unit.id);
}

function guardEscortRoad(s,prisoner) {
 const mission=servingPeople(s).get(prisoner.diplomaticEscort).unit.mission;
 const from=mission.location,to=mission.route[0],cost=roadCost(s,from,to);
 const fraction=(mission.progress+Math.min(25,(cost-mission.progress)/2))/cost;
 const home=s.cities.find(c=>c.owner==='yuan'&&c.units.some(u=>u.troops&&!u.mission));
 const guard=fieldFromCity(s,home.id,{ids:[home.units.find(u=>u.troops&&!u.mission).id]});
 guard.units[0].equipment.ship='ship';
 guard.location=from;guard.target=to;guard.route=[to];
 guard.travel={from,to,road:'main',progress:fraction*roadDistance(s,from,to)};
 assert.equal(holdCampaignArmy(s,guard.id,{scheduled:true,faction:'yuan'}),null);
 return {from,to,fraction};
}

function assertJourneyAtHit(s,edge,location,journey) {
 assert.ok(journey?.route.length,'the officer must have a real journey from the encounter');
 const next=journey.route[0],forward=location===edge.from;
 assert.deepEqual([location,next],forward?[edge.from,edge.to]:[edge.to,edge.from]);
 const fraction=journey.progress/roadCost(s,location,next);
 assert.ok(Math.abs(fraction-(forward?edge.fraction:1-edge.fraction))<1e-9);
}

const loadEscortCampaign=s=>validateCampaign(JSON.parse(serializeCampaign(s)));

test('intercepting a signed ransom transfers custody at the road contact and refunds the reserved gold',()=>{
 const s=fresh(),prisoner=capturedForEscort(s,'cao','town-27');
 const {p}=proposeDiplomatic(s,{goal:'prisoners',clauses:[
  leg('prisoner','sunce','cao',{officerId:prisoner.id}),leg('gold','cao','sunce',{amount:ransomCost(prisoner)+100}),
 ]});
 approveAndSign(s,p);
 untilDiplomatic(s,()=>prisoner.diplomaticEscort&&prisoner.custody?.progress>0);
 // Yuan is neutral towards the captive's side and hostile to the Sun escort.
 s.campaign.diplomacy.wars[diplomaticPair('cao','yuan')].active=false;
 const edge=guardEscortRoad(s,prisoner),gold=p.clauses.find(c=>c.kind==='gold'),cash=p.escrow.find(e=>e.clauseId===gold.id);
 assert.equal(gold.delivered,0);assert.equal(cash.amount,gold.amount);
 const peaceful=loadEscortCampaign(s),credit=structuredClone(s.campaign.diplomacy.credit);
 peaceful.campaign.diplomacy.wars[diplomaticPair('sunce','yuan')].active=false;
 advanceDiplomacy(peaceful);
 const resumed=loadEscortCampaign(s);
 advanceDiplomacy(s);advanceDiplomacy(resumed);
 assert.equal(p.status,'failed');
 assert.equal(p.clauses.find(c=>c.kind==='prisoner').delivered,0);
 assert.equal(gold.delivered,0);assert.equal(cash.amount,0);
 assert.equal(lordCity(s,'cao').gold,lordCity(peaceful,'cao').gold+gold.amount);
 assert.equal(lordCity(s,'sunce').gold,lordCity(peaceful,'sunce').gold);
 assert.deepEqual(s.campaign.diplomacy.credit,credit);
 const detained=s.campaign.domestic.people.find(t=>t.id===prisoner.id);
 assert.equal(detained.status,'CAPTIVE');assert.equal(detained.fate.originalFaction,'cao');assert.equal(detained.fate.captor,'yuan');
 assert.equal(detained.diplomaticLock,undefined);assert.equal(detained.diplomaticEscort,undefined);
 assertJourneyAtHit(s,edge,detained.cityId,detained.custody);
 const recapture=s.campaign.activity.nodes.find(n=>n.officerId===detained.id&&n.phase==='CAPTIVE'&&n.day===s.campaign.day);
 assert.deepEqual(recapture?.result.edge,edge);
 assert.equal(s.cities.find(c=>c.id===detained.custody.destination).owner,'yuan');
 assert.equal(servingPeople(s).has(detained.id),false);
 diplomaticDay(s);diplomaticDay(resumed);
 assert.equal(serializeCampaign(s),serializeCampaign(resumed));
 untilDiplomatic(s,()=>!detained.custody);
 assert.equal(s.cities.find(c=>c.id===detained.cityId).owner,'yuan');
 assert.equal(s.campaign.domestic.people.find(t=>t.id===detained.id)?.fate.captor,'yuan');
 assert.equal(s.campaign.personnelEvents.some(e=>e.officerId===detained.id&&e.type==='RELEASE'),false);

 // The same garrison lets the same escort pass when also neutral towards Sun.
 const delivered=peaceful.campaign.diplomacy.contracts.find(c=>c.id===p.id),payment=delivered.clauses.find(c=>c.kind==='gold');
 assert.equal(delivered.status,'signed');assert.equal(payment.delivered,0);
 const payer=lordCity(peaceful,'cao'),recipient=lordCity(peaceful,'sunce');
 // A free officer at the prison can escort directly. Track their actual
 // home city separately from the city that will receive the ransom.
 const escort=servingPeople(peaceful).get(delivered.clauses.find(c=>c.kind==='prisoner').carrierId);
 const escortCity=peaceful.cities.find(c=>c.id===escort.unit.mission.homeCity);
 assert.equal(escortCity.owner,'sunce');
 // The faction budget includes every mission. The payers of other fares
 // can be other cities, including when an envoy belongs to this same lord.
 const firstFare=peaceful.campaign.activity.nextSequence;
 const policy=peaceful.campaign.diplomacy.policies.sunce;
 const payerGold=payer.gold,recipientGold=recipient.gold,escortGold=escortCity.gold;
 const fares=policy.fees,turn=policy.feeTurn,escortFares=delivered.expenses.sunce;
 untilDiplomatic(peaceful,()=>payment.status==='done');
 assert.equal(payment.delivered,gold.amount);
 assert.equal(policy.feeTurn,turn);
 assert.ok(delivered.expenses.sunce>escortFares);
 const receipts=peaceful.campaign.activity.nodes.filter(n=>n.sequence>=firstFare&&n.faction==='sunce'&&n.phase.startsWith('fare-'));
 const expense=items=>items.reduce((n,r)=>n+r.result.fare,0);
 assert.equal(expense(receipts),policy.fees-fares);
 const escortReceipts=receipts.filter(n=>n.officerId===escort.unit.id);
 assert.ok(escortReceipts.length&&escortReceipts.every(n=>n.cityId===escortCity.id));
 assert.equal(expense(escortReceipts),delivered.expenses.sunce-escortFares);
 // Include paid jobs that actually started during the handoff interval.
 const spent=city=>expense(receipts.filter(n=>n.cityId===city.id))+peaceful.campaign.activity.nodes
  .filter(n=>n.sequence>=firstFare&&n.cityId===city.id&&n.category==='domestic'&&n.phase==='start')
  .reduce((sum,n)=>sum+n.result.cost,0);
 assert.equal(payer.gold,payerGold);
 assert.equal(recipient.gold,recipientGold+payment.amount-spent(recipient));
 if(escortCity!==recipient)assert.equal(escortCity.gold,escortGold-spent(escortCity));
 const handoff=delivered.clauses.find(c=>c.kind==='prisoner');
 assert.equal(handoff.delivered,1);
 const returned=peaceful.campaign.idle.find(o=>o.unit.id===prisoner.id);
 assert.equal(returned.faction,'cao');assert.ok(returned.returningHome);
 const releases=peaceful.campaign.activity.nodes.filter(n=>n.officerId===prisoner.id&&n.phase==='RELEASE');
 assert.equal(releases.length,1);assert.equal(releases[0].siteId,delivered.meetingCity);
 assert.equal(servingPeople(peaceful).get(handoff.carrierId)?.unit.mission?.captiveId,undefined);
});

test('the original faction intercepts a city evacuation escort and rescues its officer at the actual road position',()=>{
 const s=fresh(),ceded='atlas-linchuan';
 lordCity(s,'cao').gold=250000;
 const {p}=proposeDiplomatic(s,{goal:'border',clauses:[
  leg('city','cao','sunce',{cityId:'atlas-zhongli'}),leg('city','sunce','cao',{cityId:ceded}),
  leg('gold','cao','sunce',{amount:100000}),
 ]});
 approveAndSign(s,p);
 // The handover and evacuation need separate carriers. Free local staff
 // from unrelated domestic work so the escort can really travel.
 for(const o of servingPeople(s).values()){
  if(o.faction==='sunce'&&o.location===p.sites.sunce&&!o.unit.mission&&o.unit.id!==factionLord(s,'sunce'))cancelDomestic(s,o.unit.id);
 }
 const prisoner=capturedForEscort(s,'yuan',ceded);
 untilDiplomatic(s,()=>servingPeople(s).get(prisoner.diplomaticEscort)?.unit.mission?.captiveId===prisoner.id);
 const edge=guardEscortRoad(s,prisoner),resumed=loadEscortCampaign(s);
 advanceDiplomacy(s);advanceDiplomacy(resumed);
 assert.equal(p.status,'failed');assert.ok(!s.campaign.domestic.people.some(t=>t.id===prisoner.id));
 const returning=s.campaign.idle.filter(o=>o.unit.id===prisoner.id);
 assert.equal(returning.length,1);assert.equal(returning[0].faction,'yuan');assert.ok(returning[0].returningHome);
 assertJourneyAtHit(s,edge,returning[0].location,returning[0].journey);
 const releases=s.campaign.activity.nodes.filter(n=>n.officerId===prisoner.id&&n.phase==='RELEASE');
 assert.equal(releases.length,1);assert.deepEqual(releases[0].result.edge,edge);
 assert.ok(p.clauses.filter(c=>['city','gold'].includes(c.kind)).every(c=>c.delivered===0));
 diplomaticDay(s);diplomaticDay(resumed);
 assert.equal(serializeCampaign(s),serializeCampaign(resumed));
 loadEscortCampaign(s);
});

function checkAidOnTheRoad(s, task, enemyCity) {
 const save=serializeCampaign(s);
 for(const recipientAttacks of [true,false]){
  const world=validateCampaign(JSON.parse(save)),aid=world.armies.find(a=>a.id===task.armyId);
  const foe=fieldFromCity(world,enemyCity.id,{ids:enemyCity.units.filter(u=>!u.mission&&u.troops>0).slice(0,2).map(u=>u.id)});
  foe.location=aid.route[0];foe.target=aid.location;foe.route=[foe.target];
  approachFieldContact(world,aid,foe);
  if(!recipientAttacks)world.armies=[foe,...world.armies.filter(a=>a!==foe)];
  world.campaign.ai.lastPlanDay=world.campaign.day;
  if(world.campaign.phase==='planning')assert.equal(beginExecution(world),null);
  assert.equal(advanceCampaignStep(world).encounter,true);
  const battle=armyBattle(world,aid.id);
  assert.ok(battle.armyIds.includes(foe.id));
  assert.ok(battle.armies.every(a=>a.faction!=='cao'));
  assert.equal(battle.attackSide,recipientAttacks?0:1);
  assert.ok(battle.battle.sides[0].units.some(u=>u.armyId===aid.id));
  assert.equal(chooseEncounter(world,battle.id,false),null);
  assert.equal(takeOverBattle(world,battle.id),null);
  assert.equal(validateCampaign(JSON.parse(serializeCampaign(world))).battle.id,battle.id);
 }
}

test('real allied aid keeps its faction and joins the recipient battle on the correct side',()=>{
 const s=fresh(),choices=[];
 // Both the relief force and the opposing march may cross rivers. Equip
 // actual boats at eligible cities before selecting a traversable route.
 for(const c of s.cities.filter(c=>['yuan','sunce'].includes(c.owner)&&isMainCity(c)&&canEquip(c,'ship')))for(const u of c.units.filter(u=>u.troops>0))assert.equal(equipCityUnit(s,c.id,u.id,{...u.equipment,ship:'ship'},{faction:c.owner}),null);
 for(const target of s.cities.filter(c=>c.owner==='cao'&&c.units.length)){
  // The raid is staged at the last approach below. Only the relief
  // force has to obtain passage across the full route.
  const enemy=s.cities.filter(c=>c.owner==='yuan'&&c.units.length>1).map(c=>{const units=c.units.filter(u=>!u.mission&&u.troops>0).slice(0,2),path=findCampaignRoute(s,c.id,target.id);return {c,units,path,days:units.length&&path?strategicTravelDays(s,{units,leader:units[0].id,morale:80,hunger:0},path,c.id):Infinity};}).filter(x=>Number.isFinite(x.days)).sort((a,b)=>a.days-b.days)[0];if(!enemy)continue;
  for(const source of s.cities.filter(c=>c.owner==='sunce')){const unit=source.units.find(u=>u.troops>0&&u.id!==factionLord(s,'sunce')&&u.id!==source.governor),path=diplomaticRoute(s,source.id,target.id,'sunce','cao','military');if(unit&&path){const days=strategicTravelDays(s,{units:[unit],leader:unit.id,morale:80,hunger:0},path,source.id);if(Number.isFinite(days))choices.push({target,enemy,source,unit,path,days});}}
 }
 choices.sort((a,b)=>a.days-b.days);const x=choices[0];assert.ok(x);
 lordCity(s,'cao').gold=250000;
 const raidDays=x.enemy.days,permissionDays=Math.min(360,x.days*2+raidDays+80);
 const {p}=proposeDiplomatic(s,{goal:'aid',clauses:[...peaceTerms(permissionDays),leg('militaryPass','cao','sunce',{route:x.path,duration:permissionDays,officerIds:[x.unit.id],troopCap:troopCapacity(x.unit)}),leg('station','cao','sunce',{cityId:x.target.id,duration:permissionDays,officerIds:[x.unit.id],troopCap:troopCapacity(x.unit)}),leg('deploy','sunce','cao',{cityId:x.source.id,targetId:x.target.id,enemy:'yuan',officerIds:[x.unit.id],troops:x.unit.troops,days:x.days,route:x.path,task:'defend',deadline:s.campaign.day+x.days+90,duration:Math.min(360,x.days+raidDays+60)}),leg('gold','cao','sunce',{amount:15000,milestone:'arrival',aid:true})]});approveAndSign(s,p);const task=p.clauses.find(c=>c.kind==='deploy');
 untilDiplomatic(s,()=>!!task.armyId,x.days+60);checkAidOnTheRoad(s,task,x.enemy.c);
 untilDiplomatic(s,()=>task.status==='active',x.days+60);const helper=s.armies.find(a=>a.id===task.armyId);assert.equal(helper.faction,'sunce');assert.equal(helper.location,x.target.id);
// Relief has completed its actual journey. Stage the hostile column on the final
 // road to test joint battle membership, not conquest of intermediate cities.
 const raid=fieldFromCity(s,x.enemy.c.id,{ids:x.enemy.c.units.filter(u=>!u.mission&&u.troops>0).slice(0,2).map(u=>u.id),target:x.target.id});raid.route=[...x.enemy.path];raid.location=raid.route.at(-2)||raid.location;raid.route=[raid.route.at(-1)];approachDestination(s,raid);untilDiplomatic(s,()=>s.campaign.battles.some(r=>r.armyIds.includes(raid.id)&&r.armyIds.includes(helper.id)),raidDays+30);const battle=s.campaign.battles.find(r=>r.armyIds.includes(raid.id)&&r.armyIds.includes(helper.id));assert.ok(battle.battle.sides[0].units.some(u=>u.armyId===helper.id));assert.equal(battle.armies.find(a=>a.id===helper.id).faction,'sunce');validateCampaign(JSON.parse(serializeCampaign(s)));
 untilDiplomatic(s,()=>battle.settled,50);const aidReport=s.campaign.activity.nodes.find(n=>n.category==='battle'&&n.faction==='sunce'&&n.result.battleId===battle.id);assert.ok(aidReport);assert.ok(aidReport.officerIds.includes(x.unit.id));assert.equal(s.campaign.activity.nodes.filter(n=>n.category==='battle'&&n.faction==='cao'&&n.result.battleId===battle.id).some(n=>n.officerIds.includes(x.unit.id)),false);assert.equal(battle.armies.find(a=>a.id===helper.id).faction,'sunce');
});
