import {diplomaticProposalLabel} from '../diplomatic-labels.mjs';
import {fundCities} from './resource-fixtures.mjs';
import {observeFixtureCity} from './helpers/observed-city.mjs';
import {prepareGrainBuyer,proposeDiplomatic} from './helpers/diplomacy-campaign.mjs';
import {servingPeople} from '../talent-core.mjs';
import {assignmentFor} from '../domestic.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,chooseEncounter,validateCampaign,serializeCampaign,launchExpedition} from './helpers/auto-domestic-campaign.mjs';
import {assignDiplomat,dismissDiplomat,setDiplomaticGoal,diplomaticOfficerCandidates,diplomaticCandidates,approveDiplomaticProposal,decideDiplomaticProposal,lordCity,evaluateDiplomaticProposal} from '../diplomacy.mjs';
import {factionsHostile} from '../diplomacy-relations.mjs';
import {pendingActivityReports,acknowledgeActivityReports,recentActivityReports} from '../activity-nodes.mjs';
import {cityStaffStatus,pendingDomesticAlerts,pendingReportDecisions} from '../domestic-feedback.mjs';
import {strategicHUD} from '../strategic-hud.mjs';
import {diplomacyMarkup,diplomaticPlanPreview,diplomaticProposalMarkup} from '../diplomacy-view.mjs';

const fresh=()=>{const s=newCampaign(281,'guandu-200');fundCities(s,9000);for(const pair of Object.keys(s.campaign.diplomacy.wars))if(pair.split(':').includes('cao'))s.campaign.diplomacy.relations[pair]=90;return s;};
// Isolate logistics from new military offensives. Diplomacy AI, economics,
// personnel movement and existing battles still use their actual daily engines.
function nextDay(s){s.campaign.ai.lastPlanDay=s.campaign.day;if(s.campaign.phase==='planning')beginExecution(s);for(const r of s.campaign.battles.filter(r=>r.awaiting))chooseEncounter(s,r.id,false);for(let i=0;i<3;i++){const before=s.campaign.day;advanceCampaignDay(s);if(s.campaign.day!==before)break;for(const r of s.campaign.battles.filter(r=>r.awaiting))chooseEncounter(s,r.id,false);}validateCampaign(JSON.parse(serializeCampaign(s)));}
function appoint(s,goal='buyGrain',direction='commerce'){
 // Formation no longer burns grain. Begin genuinely short of food so the
 // negotiated purchase is still needed after the real outward journey.
 if(goal==='buyGrain'){lordCity(s,'cao').grain=2000;s.grain=Math.floor(s.cities.filter(c=>c.owner==='cao').reduce((n,c)=>n+c.grain,0));}
 assert.equal(setDiplomaticGoal(s,goal),null);const rows=diplomaticOfficerCandidates(s,'cao',direction),o=rows.find(o=>!o.work)||rows[0];assert.ok(o);assert.equal(assignDiplomat(s,o.unit.id,direction,{choice:'now'}).error,undefined);return o;
}
function waitFor(s,predicate,limit=90){for(let i=0;i<limit&&!predicate();i++)nextDay(s);assert.ok(predicate(),'expected diplomacy state within real travel/work time '+JSON.stringify(s.campaign.diplomacy.contracts.filter(p=>p.factions.includes('cao')).map(p=>({id:p.id,status:p.status,failure:p.failure,clauses:p.clauses.map(c=>({kind:c.kind,status:c.status,delivered:c.delivered,carrierId:c.carrierId})),escrow:p.escrow}))).slice(0,1800));}

test('goal preview shows the matching assignment and the same threshold as saving without mutating policy',()=>{
 const s=fresh();s.campaign.diplomacy.relations['cao:sunce']=29;
 const before=serializeCampaign(s);
 const preview=diplomaticPlanPreview(s,'buyGrain','sunce');
 assert.ok(preview.changed);assert.equal(preview.direction,'commerce');assert.ok(preview.error);
 assert.equal(preview.error,setDiplomaticGoal(s,'buyGrain','sunce'));
 assert.equal(diplomaticPlanPreview(s,'peace','sunce').direction,'negotiation');
 assert.equal(diplomaticPlanPreview(s,'friendship','sunce').direction,'friendship');
 assert.equal(serializeCampaign(s),before);
});

test('conditional delivery shows one current state without dropping its quantity or prerequisites',()=>{
 const s=fresh(),other='force-7';
 assert.match(diplomaticPlanPreview(s,'buyGrain',null).hint,/目标未保存。尚未委任通商使臣/);
 const {p}=proposeDiplomatic(s,{goal:'buyGrain',direction:'commerce',other,clauses:[
  {kind:'gold',from:'cao',to:other,amount:10},
  {kind:'grain',from:other,to:'cao',amount:80,after:[1]}
 ]});
 const gold=p.clauses.find(c=>c.kind==='gold'),grain=p.clauses.find(c=>c.kind==='grain');
 const terms=()=>diplomaticProposalMarkup(s,p).split('交付粮 80').at(-1).split('</li>')[0];
 assert.match(terms(),/前置交付后生效/);
 gold.status=grain.status='waiting';
 assert.match(terms(),/待前置交付 · 0 \/ 80/);
 assert.doesNotMatch(terms(),/待交付/);
 gold.status='done';gold.delivered=gold.amount;
 assert.match(terms(),/待交付 · 0 \/ 80/);
 assert.doesNotMatch(terms(),/前置交付/);
 grain.status='done';grain.delivered=grain.amount;
 assert.match(terms(),/已完成 · 80 \/ 80/);
 assert.doesNotMatch(terms(),/待交付|待前置交付/);
});

test('direction appointment excludes actual idle staff and browsing does not mutate simulation',()=>{
 const s=fresh(),o=appoint(s);assert.ok(!cityStaffStatus(s,s.cities.find(c=>c.id===o.location)).idle.some(p=>p.unit.id===o.unit.id));const before=serializeCampaign(s);assert.match(diplomacyMarkup(s),/data-action="diplomacy-goal"/);assert.equal(serializeCampaign(s),before);assert.ok(diplomaticCandidates(s,s.campaign.diplomacy.assignments[0]).length);
});
test('envoy walks actual roads; final offer and read acknowledgement never sign or pay',()=>{
 const s=fresh(),o=appoint(s);waitFor(s,()=>s.campaign.diplomacy.proposals.some(p=>p.status==='pending'&&p.officerId===o.unit.id));const p=s.campaign.diplomacy.proposals.find(p=>p.officerId===o.unit.id);assert.notEqual(o.unit.mission.location,o.location);assert.equal(p.approvals.cao,undefined);assert.equal(s.campaign.diplomacy.contracts.some(c=>c.id===p.id),false);assert.ok(pendingActivityReports(s).some(n=>n.result.proposalId===p.id));acknowledgeActivityReports(s,pendingActivityReports(s).map(n=>n.id));assert.equal(p.status,'pending');assert.equal(p.approvals.cao,undefined);validateCampaign(JSON.parse(serializeCampaign(s)));
});

test('pending offers survive mid-turn inspection and reload, allow replies in planning, and expire if deferred',()=>{
 const s=fresh(),officer=appoint(s);
 const proposal=state=>state.campaign.diplomacy.proposals.find(p=>p.officerId===officer.unit.id);
 waitFor(s,()=>s.campaign.phase==='executing'&&proposal(s)?.status==='pending');
 const pending=proposal(s),expires=pending.expiresDay,terms=structuredClone(pending.clauses);
 const restored=validateCampaign(JSON.parse(serializeCampaign(s)));
 for(const state of [s,restored]){
  const p=proposal(state),before=serializeCampaign(state);
  for(const side of [{faction:'cao'},{faction:p.factions.find(f=>f!=='cao'),automatic:true}]){
   assert.match(approveDiplomaticProposal(state,p.id,p.version,side),/旬初筹划/);
   for(const decision of ['renegotiate','reject'])assert.match(decideDiplomaticProposal(state,p.id,decision,side),/旬初筹划/);
  }
  assert.equal(serializeCampaign(state),before);
 }
 acknowledgeActivityReports(restored,pendingActivityReports(restored).map(n=>n.id));
 waitFor(restored,()=>restored.campaign.phase==='planning');
 const ready=proposal(restored);
 assert.equal(ready.id,pending.id);assert.equal(ready.expiresDay,expires);assert.deepEqual(ready.clauses,terms);
 for(const decision of ['approve','renegotiate','reject']){
  const state=validateCampaign(JSON.parse(serializeCampaign(restored))),p=proposal(state),stocks=state.cities.map(c=>c.gold);
  assert.equal(decision==='approve'?approveDiplomaticProposal(state,p.id,p.version):decideDiplomaticProposal(state,p.id,decision),null);
  assert.deepEqual(state.cities.map(c=>c.gold),stocks);
  if(decision==='approve')assert.equal(p.approvals.cao.day,state.campaign.day);
  else assert.equal(p.status,decision==='reject'?'rejected':'negotiating');
 }
 waitFor(restored,()=>restored.campaign.day>expires+1);
 assert.equal(ready.status,'expired');assert.equal(ready.approvals.cao,undefined);
 assert.ok(!restored.campaign.diplomacy.contracts.some(c=>c.id===ready.id));
});

test('player and AI approval use the same final proposal, version and lawful preflight without paying early',()=>{
 const s=fresh(),o=appoint(s);waitFor(s,()=>s.campaign.phase==='planning'&&s.campaign.diplomacy.proposals.some(p=>p.status==='pending'&&p.officerId===o.unit.id));
 const p=s.campaign.diplomacy.proposals.find(p=>p.officerId===o.unit.id),ai=structuredClone(s);ai.campaign.allAI=true;
 const before=structuredClone(s.cities);
 const site=p.sites.cao;p.sites.cao=s.cities.find(c=>c.owner==='cao'&&c.id!==site).id;
 const staleSave=serializeCampaign(s),markup=diplomacyMarkup(s);
 assert.match(markup,/君主驻城已变化，需要重新交涉/);
 assert.match(markup,new RegExp(`data-action="diplomacy-approve" data-proposal="${p.id}"[^>]+disabled`));
 assert.equal(serializeCampaign(s),staleSave,'approval preview is read-only');
 assert.match(approveDiplomaticProposal(s,p.id,p.version),/君主驻城已变化/);
 p.sites.cao=site;
 assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);assert.equal(approveDiplomaticProposal(ai,p.id,p.version,{faction:'cao',automatic:true}),null);
 const automatic=ai.campaign.diplomacy.proposals.find(q=>q.id===p.id);
 assert.deepEqual(automatic.approvals.cao.terms,p.approvals.cao.terms);assert.equal(automatic.approvals.cao.controller,'ai');assert.equal(p.approvals.cao.controller,'player');
 assert.deepEqual(s.cities,before);assert.deepEqual(ai.cities,before);assert.equal(automatic.status,p.status);
 assert.match(approveDiplomaticProposal(ai,p.id,p.version,{faction:'cao',automatic:true}),/本方已批准/);
});
test('approved trade escrows real assets then unloads at the confirmed ruler city exactly once',()=>{
 const s=fresh(),o=appoint(s);waitFor(s,()=>s.campaign.phase==='planning'&&s.campaign.diplomacy.proposals.some(p=>p.status==='pending'&&p.officerId===o.unit.id));const p=s.campaign.diplomacy.proposals.find(p=>p.officerId===o.unit.id),gold=p.clauses.find(c=>c.kind==='gold'),grain=p.clauses.find(c=>c.kind==='grain');assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);assert.match(approveDiplomaticProposal(s,p.id,p.version),/本方已批准/);
 const available=new Set([...servingPeople(s).values()].filter(o=>o.faction===grain.from&&!assignmentFor(s,o.unit.id)?.action).map(o=>o.unit.id));
 waitFor(s,()=>s.campaign.diplomacy.contracts.some(c=>c.id===p.id));assert.equal(p.status,'signed');assert.equal(p.escrow.find(e=>e.kind==='gold').amount,gold.amount);assert.equal(gold.delivered,0);assert.equal(p.sites.cao,lordCity(s,'cao').id);
 assert.ok(available.has(grain.carrierId),'reserve an actual seller escort without cancelling work in progress');
 assert.equal(servingPeople(s).get(grain.carrierId).unit.mission.projectId,p.id);
 assert.ok(!assignmentFor(s,grain.carrierId));
 assert.equal(grain.delivered,0);
 waitFor(s,()=>grain.status==='done',130);assert.equal(grain.delivered,grain.amount);assert.equal(gold.delivered,gold.amount);assert.equal(p.escrow.find(e=>e.kind==='gold').amount,0);const count=s.campaign.activity.nodes.filter(n=>n.sourceId.includes(`diplomacy:${p.id}:delivery:cao`)&&n.result.clauseId===grain.id).length;
 const meritNodes=()=>s.campaign.activity.nodes.filter(n=>n.officerId===o.unit.id&&[`merit:diplomacy-effective:${p.id}:${o.unit.id}`,`merit:diplomacy-fulfilled:${p.id}:${o.unit.id}`].includes(n.sourceId));
 assert.deepEqual(meritNodes().map(n=>n.result.growth.gained),[30,60]);
 nextDay(s);assert.equal(s.campaign.activity.nodes.filter(n=>n.sourceId.includes(`diplomacy:${p.id}:delivery:cao`)&&n.result.clauseId===grain.id).length,count);assert.equal(meritNodes().length,2);
});
test('returning a final offer invalidates approval version and denial does not count as breach',()=>{
 const s=fresh(),o=appoint(s);waitFor(s,()=>s.campaign.phase==='planning'&&s.campaign.diplomacy.proposals.some(p=>p.status==='pending'&&p.officerId===o.unit.id));const p=s.campaign.diplomacy.proposals.find(p=>p.officerId===o.unit.id),version=p.version;assert.equal(decideDiplomaticProposal(s,p.id,'renegotiate'),null);assert.match(approveDiplomaticProposal(s,p.id,version),/失效/);waitFor(s,()=>p.status==='pending'&&s.campaign.phase==='planning');const credit=JSON.stringify(s.campaign.diplomacy.credit);assert.equal(decideDiplomaticProposal(s,p.id,'reject'),null);assert.equal(JSON.stringify(s.campaign.diplomacy.credit),credit);assert.equal(p.status,'rejected');assert.equal(o.unit.mission.phase,'return');
});
test('recalling an envoy at planning closes the unsigned offer before either ruler can sign',()=>{
 const s=fresh(),o=appoint(s);
 const pending=()=>s.campaign.diplomacy.proposals.find(p=>p.officerId===o.unit.id&&p.status==='pending');
 waitFor(s,()=>s.campaign.phase==='planning'&&pending());
 const p=pending(),saved=serializeCampaign(s);
 for(const approved of [false,true]){
  const replay=validateCampaign(JSON.parse(saved)),d=replay.campaign.diplomacy;
  const proposal=d.proposals.find(q=>q.id===p.id);
  if(approved){
   for(const faction of p.factions)if(!proposal.approvals[faction])assert.equal(approveDiplomaticProposal(replay,p.id,p.version,{faction,automatic:faction!=='cao'}),null);
   assert.equal(proposal.status,'approved');
  }
  assert.equal(dismissDiplomat(replay,o.unit.id),null);
  assert.equal(proposal.status,'cancelled','recall must end the proposal at the point of command');
  assert.ok(approveDiplomaticProposal(replay,p.id,p.version));
  assert.ok(!pendingActivityReports(replay).some(n=>n.result.proposalId===p.id&&n.phase==='pending'));
  const restored=validateCampaign(JSON.parse(serializeCampaign(replay)));
  assert.equal(dismissDiplomat(restored,o.unit.id),null);
  waitFor(restored,()=>!restored.campaign.diplomacy.assignments.some(a=>a.officerId===o.unit.id));
  assert.ok(!restored.campaign.diplomacy.contracts.some(q=>q.id===p.id));
  assert.equal(restored.campaign.activity.nodes.filter(n=>n.result.proposalId===p.id&&n.phase==='cancelled').length,1);
 }
});
test('AI uses real candidates and ruler valuation, never supplies player approval',()=>{
 const s=fresh();
 // Give autonomous sellers a real customer need; forming troops is no longer
 // an artificial grain sink that can create it in an otherwise stocked city.
 lordCity(s,'cao').grain=1000;s.grain=Math.floor(s.cities.filter(c=>c.owner==='cao').reduce((n,c)=>n+c.grain,0));
 observeFixtureCity(s,lordCity(s,'cao').id,'yuan');
 nextDay(s);assert.ok(s.campaign.diplomacy.assignments.some(a=>a.faction!=='cao'));waitFor(s,()=>s.campaign.diplomacy.proposals.some(p=>p.status==='pending'&&p.factions.includes('cao')),100);const p=s.campaign.diplomacy.proposals.find(p=>p.status==='pending'&&p.factions.includes('cao'));assert.equal(p.approvals.cao,undefined);const f=p.factions.find(f=>f!=='cao'),bad=structuredClone(p);bad.clauses=[{id:1,kind:'gold',from:f,to:'cao',amount:50000}];assert.equal(evaluateDiplomaticProposal(s,bad,f).approve,false);const approval=new RegExp(`data-action="diplomacy-approve" data-proposal="${p.id}" data-version="${p.version}"`);
 assert.equal(p.goal,'sellGrain');
 if(s.campaign.phase!=='planning'){
  assert.doesNotMatch(diplomacyMarkup(s),approval);
  assert.match(approveDiplomaticProposal(s,p.id,p.version),/旬初筹划/);
 }
 waitFor(s,()=>s.campaign.phase==='planning');
 assert.match(diplomacyMarkup(s),approval);
 assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);
 assert.equal(p.status,'pending');
 const before=serializeCampaign(s),waiting=diplomacyMarkup(s);
 assert.doesNotMatch(waiting,approval);
 assert.match(waiting,new RegExp(`class="diplomatic-waiting"[\\s\\S]*?data-diplomatic-proposal="${p.id}"`));
 assert.doesNotMatch(waiting,/方案已失效/);
 assert.equal(serializeCampaign(s),before);
 assert.equal(decideDiplomaticProposal(s,p.id,'renegotiate'),null);
 assert.equal(p.approvals.cao,undefined);
 assert.ok(['negotiating','outbound'].includes(p.status));
});
test('foreign gifts need no player appointment and prompt only for the live version at planning',()=>{
 const s=newCampaign(281,'coalition-190','cao');
 // Remove the opening grain partner in this two-gift approval fixture.
 // In an ordinary game Tao Qian can buy from Kong Rong immediately.
 s.campaign.diplomacy.relations['force-17:force-19']=0;
 s.campaign.diplomacy.wars['force-17:force-19'].active=true;
 for(const f of ['force-18','force-19'])prepareGrainBuyer(s,f);
 const incoming=state=>state.campaign.diplomacy.proposals.filter(p=>p.factions[1]==='cao'&&p.status==='pending'&&p.clauses[0].gift);
 waitFor(s,()=>incoming(s).length>=2,10);
 const offer=incoming(s)[0],report=n=>n.category==='diplomacy'&&n.phase==='pending'&&n.result.proposalId===offer.id;
 assert.equal(s.campaign.phase,'executing');
 assert.ok(pendingActivityReports(s).some(report));
 assert.ok(!pendingDomesticAlerts(s).some(report));
 assert.deepEqual(pendingReportDecisions(s),[]);
 assert.match(strategicHUD(s,{}),/data-action="council-open"[^>]*外交提案待批/);
 const before=serializeCampaign(s),preview=diplomacyMarkup(s);
 assert.match(preview,/向我方赠礼/);
 assert.match(preview,/190年1月11日/);
 assert.doesNotMatch(preview,/data-action="diplomacy-(approve|renegotiate|reject)"/);
 assert.equal(serializeCampaign(s),before);
 acknowledgeActivityReports(s,pendingDomesticAlerts(s).map(n=>n.id));
 const restored=validateCampaign(JSON.parse(serializeCampaign(s)));
 waitFor(restored,()=>restored.campaign.phase==='planning');
 const d=restored.campaign.diplomacy,p=incoming(restored).find(p=>p.id===offer.id);
 assert.equal(d.assignments.filter(a=>a.faction==='cao').length,0);
 assert.equal(d.policies.cao.fees,0);
 assert.deepEqual(p.approvals,{});
 assert.equal(p.expiresDay,offer.expiresDay);
 assert.equal(pendingDomesticAlerts(restored).filter(report).length,1);
 assert.equal(pendingReportDecisions(restored).filter(report).length,1);
 assert.ok(pendingReportDecisions(restored).every(n=>n.category==='diplomacy'&&n.phase==='pending'));
 assert.ok(!recentActivityReports(restored).some(report));
 const other=incoming(restored).find(item=>item!==p);
 const node=pendingDomesticAlerts(restored).find(report);
 node.result.version++;
 assert.ok(!pendingDomesticAlerts(restored).some(report));
 assert.ok(!pendingReportDecisions(restored).some(report));
 node.result.version--;
 assert.equal(approveDiplomaticProposal(restored,p.id,p.version),null);
 assert.ok(!pendingDomesticAlerts(restored).some(report));
 assert.ok(!pendingReportDecisions(restored).some(report));
 assert.equal(p.approvals.cao.controller,'player');
 assert.equal(decideDiplomaticProposal(restored,other.id,'renegotiate'),null);
 assert.equal(other.status,'negotiating');
 assert.equal(d.assignments.filter(a=>a.faction==='cao').length,0);
 validateCampaign(JSON.parse(serializeCampaign(restored)));
});

test('ruler move or exhausted inventory stops signing an already approved version',()=>{
 const s=fresh(),o=appoint(s);waitFor(s,()=>s.campaign.phase==='planning'&&s.campaign.diplomacy.proposals.some(p=>p.status==='pending'&&p.officerId===o.unit.id));const p=s.campaign.diplomacy.proposals.find(p=>p.officerId===o.unit.id);assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);assert.equal(approveDiplomaticProposal(s,p.id,p.version,{faction:p.factions.find(f=>f!=='cao'),automatic:true}),null);fundCities(s,500);nextDay(s);assert.equal(p.status,'cancelled');assert.equal(s.campaign.diplomacy.contracts.some(c=>c.id===p.id),false);assert.match(p.failure||s.campaign.activity.nodes.findLast(n=>n.result.proposalId===p.id&&n.phase==='failed').text,/不足/);
});

test('incoming trade labels follow the viewer resource flow rather than the initiator goal',()=>{
 const p={factions:['yuan','cao'],goal:'sellGrain',clauses:[{kind:'grain',from:'yuan',to:'cao',amount:3000},{kind:'gold',from:'cao',to:'yuan',amount:540}]},before=JSON.stringify(p);
 assert.equal(diplomaticProposalLabel(p,'cao'),'购入粮食');assert.equal(diplomaticProposalLabel(p,'yuan'),'出售粮食');
 p.goal='buyGrain';p.clauses[0]={kind:'grain',from:'cao',to:'yuan',amount:3000};
 assert.equal(diplomaticProposalLabel(p,'cao'),'出售粮食');assert.equal(diplomaticProposalLabel(p,'yuan'),'购入粮食');
 const original=JSON.parse(before);diplomaticProposalLabel(original,'cao');assert.equal(JSON.stringify(original),before);
 assert.equal(diplomaticProposalLabel({...p,goal:'funding'},'cao'),'筹措借款（对方提议）');
});
