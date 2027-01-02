import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,advanceCampaignDay,serializeCampaign,validateCampaign,transferOfficer,appointGovernor} from '../strategic-campaign.mjs';
import {isMainCity} from '../city-classification.mjs';
import {diplomaticCandidates,diplomaticAIPlan,approveDiplomaticProposal,decideDiplomaticProposal,
 diplomaticApprovalError,advanceDiplomacy,validateDiplomacy,signProposal} from '../diplomacy.mjs';
import {context,clauseError,reviewFinalProposal,evaluateDiplomaticProposal} from '../diplomatic-proposals.mjs';
import {diplomaticPlanPreview,diplomaticProposalMarkup} from '../diplomacy-view.mjs';
import {factionsAllied,factionsHostile,diplomaticAssetReserve} from '../diplomacy-relations.mjs';
import {OFFICER_BY_ID,withOfficerLibrary} from '../officer-catalog.mjs';
import {emptyOfficerLibrary,officerEdit} from '../officer-library-data.mjs';
import {submissionRequirements,submissionOutlook,submissionCost} from '../diplomatic-submission.mjs';
import {intelligenceWorld,cityVisible} from '../strategic-vision.mjs';
import {servingPeople,factionLord} from '../talent-core.mjs';
import {campaignEnding} from '../campaign-ending.mjs';
import {campaignEndingMarkup} from '../campaign-ending-view.mjs';
import {resolveOfficerLoss,officerLossResult,fateRoll} from '../officer-fates.mjs';
import {cancelDomestic} from '../domestic-appointments.mjs';
import {disputedCourt,submissionAudience} from './helpers/submission.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {diplomaticDay,stationDiplomaticRuler} from './helpers/diplomacy-campaign.mjs';

const f='cao',g='force-7',ally='force-2';
const reload=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
const holdings=(s,who)=>s.cities.filter(c=>c.owner===who);
const coins=s=>s.cities.reduce((n,c)=>n+c.gold,0);
const balance=s=>s.cities.reduce((n,c)=>n+c.manpower+c.wounded,0)+
 [...servingPeople(s).values()].reduce((n,o)=>n+o.unit.troops+o.unit.wounded,0);
const probe=(s,other=g)=>submissionOutlook(s,intelligenceWorld(s,f),context(s,f),context(s,other,f));
const find=s=>s.campaign.diplomacy.proposals.find(p=>p.goal==='submission'&&p.factions[1]===g);
let sender,recipient;
function audience(player=f){
 const initial=player===f?(sender??=submissionAudience().s):(recipient??=submissionAudience(g).s);
 const s=reload(initial);
 return {s,p:find(s)};
}
function approve(s,p){
 assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);
 assert.equal(approveDiplomaticProposal(s,p.id,p.version,{faction:g,automatic:true}),null);
 assert.equal(p.status,'approved');
}

test('使团只据己方情报拟案，稳定开局、同盟、大国和资金不足不能轻取全境',()=>{
 const ordinary=newCampaign(917,'red-cliffs-208',f);
 assert.ok(probe(ordinary).error);
 const original=disputedCourt(f,'red-cliffs-208',{lostGuiyang:false});
 assert.deepEqual([f,g].map(side=>holdings(original,side).filter(isMainCity).length),[19,7]);
 assert.match(probe(original).error,/主城数/);
 const s=disputedCourt(),a={homeCity:'xuchang',faction:f,direction:'negotiation',officerId:'dun'};
 assert.equal(probe(s).error,null);
 const later=structuredClone(s);
 later.campaign.day+=120;
 assert.match(probe(later).error,/进逼|交战/);
 const forecast=context(s,g,f);
 forecast.cities=[...forecast.cities,...holdings(s,f)];
 assert.match(submissionOutlook(s,intelligenceWorld(s,f),context(s,f),forecast).error,/主城过多/);
 const read=()=>diplomaticCandidates(s,a).find(p=>p.goal==='submission'&&p.other===g);
 const before=serializeCampaign(s),offer=read();
 assert.ok(offer);
 const holdingsShown=holdings(s,g),seats=holdingsShown.filter(isMainCity).length;
 assert.equal(seats,6);
 assert.ok(holdingsShown.length>seats);
 assert.equal(offer.clauses[0].amount,900+650*seats+150*(holdingsShown.length-seats));
 assert.equal(offer.clauses[0].amount,submissionCost(holdings(s,g)));
 assert.ok(diplomaticPlanPreview(s,'submission',g).hint.includes('刘琮'));
 assert.equal(serializeCampaign(s),before);
 const hidden=holdings(s,g).find(c=>!cityVisible(s,c.id,f));
 hidden.manpower+=1000000;hidden.gold=0;
 for(const u of hidden.units)s.campaign.domestic.loyalty[u.id]=0;
 assert.deepEqual(read(),offer);
 const view=intelligenceWorld(s,ally);
 assert.ok(submissionOutlook(s,view,context(s,ally),context(s,g,ally)).error);
 const empire=newCampaign(917,'jiange-263','caohuan');
 assert.ok(submissionOutlook(empire,intelligenceWorld(empire,'caohuan'),context(empire,'caohuan'),context(empire,'sunxiu','caohuan')).error);
 s.cities.find(c=>c.id==='xuchang').gold=100;
 assert.equal(read(),undefined);
});

test('志向、性情和情义限制玩家及 AI，继位和高分不得绕过',()=>{
 const {s,p}=audience(g),id=p.clauses[1].lord;
 const ordinary=disputedCourt();
 const tryCourt=(traits,pattern)=>{
  const lord={...officerEdit(OFFICER_BY_ID[id]),strategyTraits:{initiative:30,temperament:50,attachment:50,...traits}};
  const patron={...officerEdit(OFFICER_BY_ID[p.clauses[1].patron]),strategyTraits:{initiative:80,temperament:10,attachment:50}};
  withOfficerLibrary({...emptyOfficerLibrary(),officers:[lord,patron]},()=>{
   assert.match(probe(ordinary).error,pattern);
   assert.equal(evaluateDiplomaticProposal(s,p,g).approve,false);
   assert.match(diplomaticApprovalError(s,p.id,p.version),pattern);
   assert.match(clauseError(s,p,{signing:true}),pattern);
   assert.ok(!p.approvals[g]);
  });
 };
 tryCourt({initiative:70},/进取/);
 tryCourt({temperament:95},/多座主城/);
 tryCourt({initiative:45},/多座主城/);
 tryCourt({attachment:70},/多座主城/);
 const r=submissionRequirements(OFFICER_BY_ID.cao,{personality:3,strategyTraits:{initiative:20,attachment:20,temperament:60}});
 assert.ok(r.desperate);assert.deepEqual([r.lead,r.active,r.force],[5,2,4]);
 assert.equal(diplomaticApprovalError(s,p.id,p.version),null);
});

test('现役与总兵力都要达标，空有预备兵、疆域或擅自批准都不能受降',()=>{
 const s=disputedCourt(),view=intelligenceWorld(s,f),x=context(s,f),y=context(s,g,f);
 const army=(n,reserves)=>({...x,power:n,cities:x.cities.map((c,i)=>({...c,manpower:i?0:reserves}))});
 const enemy={...y,power:10000,cities:y.cities.map(c=>({...c,manpower:0}))};
 const check=(n,reserves)=>submissionOutlook(s,view,army(n,reserves),enemy).error;
 assert.match(check(14999,500000),/现役/);
 assert.match(check(15000,24999),/总兵力/);
 assert.equal(check(15000,25000),null);
 const idle=submissionAudience(f,{muster:false}),coinsBefore=coins(idle.s);
 approve(idle.s,idle.p);
 assert.match(clauseError(idle.s,idle.p,{signing:true}),/现役/);
 signProposal(idle.s,idle.p);
 assert.equal(idle.p.status,'cancelled');assert.equal(coins(idle.s),coinsBefore);
 assert.ok(holdings(idle.s,g).length&&factionsAllied(idle.s,g,ally));
});

test('受控继位后双方 AI 自主遣使、改赴新驻城并签署，盟友不跟降',()=>{
 const s=disputedCourt('observer'),d=s.campaign.diplomacy;
 // A succession alone need not induce surrender. Model a divided court
 // without relying on the current roster's average loyalty or envoy choice.
 const lord=factionLord(s,g);
 for(const [id,o] of servingPeople(s))if(o.faction===g&&id!==lord)s.campaign.domestic.loyalty[id]=45;
 assert.ok(factionsAllied(s,g,ally));
 assert.equal(diplomaticAIPlan(s,f)[0].goal,'submission');
 // Relocate the ruler by an actual journey instead of relying on the AI
 // picking a particular new posting before the delegation arrives.
 const known=new Set(holdings(s,ally).map(c=>c.id));
 let revised=false;
 for(let i=0;i<50&&!d.contracts.some(q=>q.goal==='submission');i++){
  // Keep the relocated court in Jiangling through this turn instead of
  // allowing a new offensive to take the ruler out during the audience.
  if(s.campaign.day===11)diplomaticDay(s);
  else advanceCampaignDay(s);
  const p=find(s);
  if(i===0){
   assert.equal(p.sites[g],'town-30');
   assert.equal(transferOfficer(s,factionLord(s,g),'town-31',{faction:g,scheduled:true}),null);
  }
  if(s.campaign.day===11){
   assert.equal(appointGovernor(s,'town-31',factionLord(s,g),{faction:g,scheduled:true}),null);
   stationDiplomaticRuler(s,g);
  }
  if(p?.attempts&&!revised){
   assert.equal(p.sites[g],'town-31');
   const mission=servingPeople(s).get(p.officerId).unit.mission;
   assert.equal(mission.targetCity,'town-31');
   assert.equal(mission.route.at(-1)??mission.location,'town-31');
   assert.ok(['outbound','negotiating'].includes(p.status));
   assert.equal(Object.keys(p.approvals).length,0);
   revised=true;
  }
 }
 const p=d.contracts.find(q=>q.goal==='submission');
 assert.equal(p?.status,'completed');
 assert.ok(revised&&p.version>1);
 assert.equal(p.clauses[1].lord,'person-631');
 assert.ok(p.factions.every(side=>p.approvals[side].controller==='ai'));
 assert.equal(holdings(s,g).length,0);
 assert.ok(holdings(s,ally).some(c=>known.has(c.id)));
 assert.equal(servingPeople(s).get(factionLord(s,ally)).faction,ally);
 assert.equal(factionsAllied(s,g,ally),false);
 assert.equal(factionsAllied(s,f,ally),false);
 const copy=reload(s);
 advanceCampaignDay(s);advanceCampaignDay(copy);
 assert.ok(serializeCampaign(copy)===serializeCampaign(s));
});

test('势力劝降一次交割，安置费不返库，人员、现役、伤兵、旧约和在途军团可续行',()=>{
 const {s,p}=audience(),d=s.campaign.diplomacy;
 assert.equal(diplomaticAssetReserve(s,f,'gold',p.sites[f]),p.clauses[0].amount);
 const old=holdings(s,g),who=[...servingPeople(s)].filter(([,o])=>o.faction===g).map(([id])=>id);
 const available=(c,u)=>u.id!==c.governor&&!u.cityGuard&&u.troops>0&&!u.mission&&!u.scouting;
 const origin=old.find(c=>c.id!==p.sites[g]&&c.units.some(u=>available(c,u)));
 const unit=origin.units.find(u=>available(origin,u));
 cancelDomestic(s,unit.id,'出征');
 const army=fieldFromCity(s,origin.id,{ids:[unit.id],target:p.sites[g]});
 army.travel={from:army.location,to:army.route[0],road:'main',progress:.5};
 // The old government returns unused recruitment funds when it cancels work.
 const expectedRefund=c=>s.campaign.domestic.assignments.filter(a=>a.cityId===c.id&&a.action?.recruitMode==='replenish')
  .reduce((sum,{action})=>sum+action.cost-action.baseCost,0);
 const refunds=old.map(expectedRefund),returned=refunds.reduce((sum,n)=>sum+n,0);
 const supplies=army.supply,stock=old.map((c,i)=>[c.gold+refunds[i],c.grain]);
 const city=old.find(c=>c.units.some(u=>!u.mission&&u.troops>10)),resident=city.units.find(u=>!u.mission&&u.troops>10);
 resident.troops-=10;resident.wounded+=10;
 const armyLocation=army.location,armyNext=army.travel.to;
 const wealth=coins(s),headcount=balance(s),initialWounded=city.wounded;
 const otherWar=factionsHostile(s,f,ally);
 approve(s,p);
 assert.equal(coins(s),wealth);
 const resume=reload(s);
 for(const state of [s,resume])advanceDiplomacy(state);
 assert.equal(p.status,'completed');
 assert.ok(serializeCampaign(resume)===serializeCampaign(s));
 assert.ok(old.every(c=>c.owner===f&&c.domestic.owner===f&&!c.governor));
 assert.deepEqual(old.map(c=>[c.gold,c.grain]),stock);
 assert.equal(city.wounded,initialWounded+10);
 assert.equal(balance(s),headcount);
 const fees=d.contracts.concat(d.proposals).reduce((n,q)=>n+(q.expenses?.[f]||0),0);
 assert.ok(fees>=p.expenses[f]&&p.expenses[f]>0);
 assert.ok(wealth+returned-coins(s)>=p.clauses[0].amount);
 assert.equal(diplomaticAssetReserve(s,f,'gold',p.sites[f]),0);
 assert.equal(p.escrow[0].amount,0);
 assert.match(probe(s).error,/安置期/);
 assert.equal(army.faction,f);assert.equal(army.supply,supplies);
 assert.deepEqual(new Set([army.location,army.travel.to]),new Set([armyLocation,armyNext]));
 assert.ok(army.diplomaticWithdrawal);
 const serving=servingPeople(s),left=who.filter(id=>!serving.has(id));
 assert.ok(left.length>0&&left.length<who.length);
 assert.ok(left.every(id=>s.campaign.domestic.people.some(t=>t.id===id&&t.status==='FREE'&&!t.unit.troops)));
 assert.ok([...serving.values()].every(o=>o.faction!==g));
 assert.equal(serving.get('person-631').faction,f);
 assert.ok(s.campaign.domestic.loyalty['person-631']<100);
 assert.equal(factionsAllied(s,g,ally),false);
 assert.equal(factionsHostile(s,f,ally),otherWar);
 assert.ok(!Object.entries(d.wars).some(([k,v])=>k.split(':').includes(g)&&v.active));
 assert.ok(!d.assignments.some(a=>a.faction===g)&&!s.campaign.domestic.orders.some(q=>q.faction===g));
 assert.ok(!s.campaign.scouting.tasks.some(a=>a.faction===g));
 assert.ok(s.campaign.talent.processedEvents.includes('submission:'+p.id));
 const after=serializeCampaign(s);advanceDiplomacy(s);signProposal(s,p);
 assert.ok(after===serializeCampaign(s));
 reload(s);
});

test('归附解除本方看押，旧臣被第三方拘押仍须本人获释，国库宝物只移交一次',()=>{
 const {s,p}=audience(),d=s.campaign.diplomacy;
 function capture(side,enemy){
  const o=[...servingPeople(s).values()].find(o=>o.faction===side&&o.cityUnit&&!o.unit.mission&&!o.unit.scouting&&
   o.unit.id!==factionLord(s,side)&&!s.cities.some(c=>c.governor===o.unit.id)&&!d.assignments.some(a=>a.officerId===o.unit.id));
  const id=o.unit.id;cancelDomestic(s,id,'战败');
  let eventId;
  for(let i=0;i<1000;i++){
   eventId='submission-captive:'+id+':'+i;
   if(officerLossResult(fateRoll(s,eventId),enemy)==='CAPTIVE')break;
  }
  assert.equal(resolveOfficerLoss(s,{unit:o.unit,faction:side,location:holdings(s,enemy)[0].id,enemy,eventId}),'CAPTIVE');
  return id;
 }
 const released=capture(f,g),detained=capture(g,'sunquan');
 const treasure=s.campaign.treasures.items.find(t=>t.state==='hidden');
 Object.assign(treasure,{state:'treasury',cityId:null,factionId:g,holderId:null});
 approve(s,p);
 reload(s);
 advanceDiplomacy(s);
 assert.equal(p.status,'completed');
 assert.equal(servingPeople(s).get(released).faction,f);
 assert.ok(!servingPeople(s).has(detained));
 const captive=s.campaign.domestic.people.find(o=>o.id===detained);
 assert.equal(captive.status,'CAPTIVE');assert.equal(captive.fate.captor,'sunquan');
 assert.equal(treasure.factionId,f);
 const copy=reload(s),contract=copy.campaign.diplomacy.contracts.find(q=>q.id===p.id);
 contract.clauses[1].territory.pop();
 assert.throws(()=>validateDiplomacy(copy));
});

test('交出全境必须玩家明确批准，拒绝与超期均保留主权和盟约',()=>{
 const {s,p}=audience(g),before=serializeCampaign(s);
 const markup=diplomaticProposalMarkup(s,p);
 assert.match(markup,/确认归附并结束本局/);
 assert.equal(serializeCampaign(s),before);
 assert.ok(approveDiplomaticProposal(s,p.id,p.version,{faction:g,automatic:true}));
 const refusal=reload(s),timeout=reload(s);
 assert.equal(decideDiplomaticProposal(refusal,p.id,'reject'),null);
 assert.equal(find(refusal).status,'rejected');
 assert.ok(factionsAllied(refusal,g,ally));
 assert.ok(probe(refusal).error);
 find(timeout).expiresDay=timeout.campaign.day-1;advanceDiplomacy(timeout);
 assert.equal(find(timeout).status,'expired');assert.ok(factionsAllied(timeout,g,ally));
 assert.equal(holdings(refusal,g).length,holdings(s,g).length);
 assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);
 diplomaticDay(s,{validate:true});
 assert.equal(p.status,'completed');assert.equal(s.finished,'defeat');
 const end=campaignEnding(s);
 assert.equal(end.territory.controlled,0);assert.equal(end.territory.lost,0);
 assert.equal(end.handover.ceded,p.clauses[1].territory.length);
 assert.equal(end.territory.initial,end.handover.ceded);
 const html=campaignEndingMarkup(s,{});
 assert.ok(html.includes('刘琮归附曹操')&&html.includes('归附交出 '+end.handover.ceded+' 城'));
 assert.equal(end.title,'举境归附');
});

test('旬初守方局势已稳时 AI 可拒绝已获发起方批准的方案，不扣安置金',()=>{
 const {s,p}=audience();
 const before=coins(s),cities=holdings(s,g).map(c=>c.id);
 assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);
 // Compare the same court without a recent transition or losses. A smaller
 // realm alone does not authorize annexation even if the sender approved.
 delete s.campaign.court.accessions[g];
 assert.equal(evaluateDiplomaticProposal(s,p,g).approve,false);
 reviewFinalProposal(s,p,{planning:true});
 assert.equal(p.status,'rejected');
 assert.ok(!p.approvals[g]&&p.approvals[f]);
 assert.equal(coins(s),before);
 assert.deepEqual(holdings(s,g).map(c=>c.id),cities);
 assert.equal(diplomaticAssetReserve(s,f,'gold',p.sites[f]),0);
 assert.match(probe(s).error,/120天/);
 assert.ok(factionsAllied(s,g,ally));
});

test('交涉与批准不替代签署复核，旧君、兵力逆转、失地、交战、债务及撤使均无部分交割',()=>{
 const first=audience();
 approve(first.s,first.p);
 const cases=[
  (s,p)=>{s.campaign.court.rulers[g]='person-618';},
  s=>{holdings(s,g)[0].manpower+=5000000;},
  (s,p)=>{holdings(s,g).find(t=>t.id!==p.sites[g]).owner=ally;},
  s=>{s.campaign.battles.push({cityId:holdings(s,g)[0].id,armies:[],armyIds:[],settled:false});},
  s=>{s.campaign.diplomacy.contracts.find(q=>q.factions.includes(g)).clauses.push({kind:'gold',deferred:true,status:'waiting'});},
  (s,p)=>{servingPeople(s).get(p.officerId).unit.mission.cancelled=true;},
  (s,p)=>{s.cities.find(t=>t.id===p.sites[f]).gold=1;},
  (s,p)=>{p.clauses[0].amount=1;}
 ];
 for(const change of cases){
  const s=reload(first.s),p=find(s);change(s,p);
  const before=coins(s),owners=s.cities.map(c=>c.owner);
  assert.ok(clauseError(s,p,{signing:true}));
  signProposal(s,p);
  assert.equal(p.status,'cancelled');assert.equal(coins(s),before);
  assert.deepEqual(s.cities.map(c=>c.owner),owners);assert.ok(factionsAllied(s,g,ally));
 }
});

test('劝降旧档、伪装赠礼、混入条款和伪造安置费不能通过验档或审批',()=>{
 const {s,p}=audience();
 assert.ok(diplomaticApprovalError(s,p.id,p.version+1));
 for(const mutate of [q=>q.goal='friendship',q=>q.clauses[0].gift=true,q=>q.clauses[0].amount--,
  q=>q.clauses[1].territory.push(q.clauses[1].territory[0]),q=>q.clauses[1].duration=1]){
  const bad=structuredClone(s),q=find(bad);mutate(q);
  assert.ok(diplomaticApprovalError(bad,q.id,q.version));
  assert.throws(()=>validateDiplomacy(bad));
 }
 const forged=structuredClone(s);find(forged).status='approved';
 assert.throws(()=>validateDiplomacy(forged));
 const prior=structuredClone(s);delete prior.campaign.court.accessions;
 assert.throws(()=>reload(prior));
 const old=structuredClone(s);old.campaign.version--;
 assert.throws(()=>validateCampaign(old));
});
