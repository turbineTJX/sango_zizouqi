import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay,activeBattles,chooseEncounter} from '../strategic-campaign.mjs';
import {domesticRandom,domesticOutlook,assignDomestic,assignmentFor,beginDomesticTurn,finishDomesticDay,reconcileDomestic,ACTIONS} from '../domestic.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {envoyOutlook,assignDiplomat,approveDiplomaticProposal,setDiplomaticGoal,diplomaticCandidates,diplomaticOpening,prepareDiplomaticProposal} from '../diplomacy.mjs';
import {dispatchScout,recallScout,advanceScouting} from '../scouting.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {createOpportunity,availableOpportunity,opportunityEnd,localOpportunities} from '../city-opportunities.mjs';
import {opportunityPanel} from '../city-opportunities-view.mjs';
import {harvestStripMarkup} from '../reward-presentation.mjs';
import {willingness,servingPeople,talentKey,projectNeed} from '../talent-core.mjs';
import {setRelationshipType} from '../relationships.mjs';
import {completeTalentProject,seekTalent,talentSummary} from '../talent-lifecycle.mjs';
import {domesticDirectionMarkup} from '../domestic-direction-view.mjs';
import {campaignRosterMarkup} from '../strategic-roster.mjs';
import {localTalentLink,talentPanel} from '../talent-view.mjs';
import {domesticAlertsMarkup} from '../domestic-feedback.mjs';

const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
const town=(s,id='xuchang')=>s.cities.find(c=>c.id===id);
const officer=(s,name,city='xuchang')=>cityPersonnel(s,city).find(o=>o.unit.name===name).unit;
const state=(seed=37)=>newCampaign(seed,'guandu-200');
// These cases settle a particular fair, independently of the weighted draw.
function openMarketOnly(s){
 for(const [key,def]of Object.entries(ACTIONS))if(def.direction==='commerce'&&key!=='fair')town(s).domestic.cooldowns[key]=21;
}
const lead=(s,kind)=>localOpportunities(s,town(s)).find(o=>o.kind===kind);
const envoy=(s,name)=>({officerId:officer(s,name).id,direction:'friendship',homeCity:'xuchang',faction:'cao'});
function turn(s,afterStart,afterDay){
 assert.equal(beginExecution(s),null);
 afterStart?.();
 for(let i=0;i<10;i++){
  let result=advanceCampaignDay(s);
  // A national campaign can pause for a player encounter (e.g. Hefei
  // on day 125). Delegate it and still require the same day to settle.
  if(result.encounter){
   for(const battle of activeBattles(s).filter(b=>b.awaiting))assert.equal(chooseEncounter(s,battle.id,false),null);
   result=advanceCampaignDay(s);
  }
  assert.ok(result.dayEnded);
  afterDay?.();
 }
 assert.equal(s.campaign.phase,'planning');
}
test('官渡许昌，斥候访路、开市引荐、派使、双方批准、回赠荐书均经真实旬日办理',()=>{
 let s=state();
 const scout=officer(s,'夏侯恩').id,worker=officer(s,'吕虔').id;
 assert.equal(domesticOutlook(s,town(s),officer(s,'吕虔'),'commerce').key,'build_commerce');
 assert.equal(dispatchScout(s,'xuchang',scout,'junction:atlas-qiao:xuchang'),null);
 assert.equal(lead(s,'market'),undefined);
 turn(s);s=restore(s);
 assert.equal(lead(s,'market').day,5);
 assert.equal(lead(s,'market').amount,5);
 const before=serializeCampaign(s);
 assert.equal(domesticOutlook(s,town(s),officer(s,'吕虔'),'commerce').key,'fair');
 assert.equal(domesticOutlook(s,town(s),officer(s,'袁涣'),'commerce').key,'build_commerce');
 assert.match(opportunityPanel(s),/沿途商路/);assert.match(harvestStripMarkup(s),/鄢陵/);
 assert.equal(serializeCampaign(s),before);
 openMarketOnly(s);
 assert.equal(assignDomestic(s,'xuchang','commerce',worker),null);
 turn(s);s=restore(s);
 assert.equal(lead(s,'market'),undefined);
 const receipt=s.campaign.activity.nodes.find(n=>n.key==='fair'&&n.officerId===worker&&n.phase==='complete');
 assert.equal(receipt.day,15);assert.equal(receipt.result.actual,225);assert.equal(receipt.result.assistance.amountUsed,5);
 assert.deepEqual(lead(s,'merchant').people,[scout,worker]);
 assert.equal(setDiplomaticGoal(s,'friendship','sunce'),null);
 const saved=serializeCampaign(s);
 const outlook=name=>envoyOutlook(s,envoy(s,name),officer(s,name));
 assert.deepEqual([outlook('荀攸').fee,outlook('荀攸').days,outlook('荀攸').promise],[10,3,'名士荐书']);
 assert.deepEqual([outlook('夏侯惇').fee,outlook('夏侯惇').days,outlook('夏侯惇').promise],[100,1,'工匠来投']);
 assert.equal(serializeCampaign(s),saved);
 // Reusing the scout is legal, but does not add a third participant.
 assert.equal(outlook('夏侯恩').fee,25);
 const id=officer(s,'荀攸').id,relation=s.campaign.diplomacy.relations['cao:sunce']??0;
 assert.ok(assignDiplomat(s,id,'friendship').applied);
 turn(s);s=restore(s);
 const p=s.campaign.diplomacy.proposals.find(p=>p.officerId===id);
 assert.equal(p.status,'pending');assert.equal(p.introduction.amountUsed,90);
 // The introduction was spent. The next fair may already have supplied a new one.
 const next=lead(s,'merchant');
 if(next){
  assert.ok(next.day>receipt.day);
  assert.deepEqual(next.people,[worker]);
  assert.ok(s.campaign.activity.nodes.some(n=>n.key==='fair'&&n.officerId===worker&&n.phase==='complete'&&n.day===next.day));
 }
 assert.equal(lead(s,'letter'),undefined);
 assert.equal(s.campaign.diplomacy.relations['cao:sunce']??0,relation);
 assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);assert.equal(lead(s,'letter'),undefined);
 turn(s);s=restore(s);
 assert.deepEqual(lead(s,'letter').people,[scout,worker,id]);
 assert.ok(s.campaign.diplomacy.relations['cao:sunce']>relation);
 assert.equal(s.campaign.activity.nodes.filter(n=>n.phase==='homecoming'&&n.result.proposalId===p.id).length,1);
});
test('商路可以节省时间，部分开市仍按实入库，不能冒领商人引荐',()=>{
 const s=state(203),worker=officer(s,'吕虔');
 assert.equal(dispatchScout(s,'xuchang',officer(s,'夏侯恩').id,'junction:atlas-qiao:xuchang'),null);
 for(let day=1;day<=10;day++){s.campaign.day=day;advanceScouting(s);}
 s.campaign.day=11;s.turn=2;
 assert.equal(assignDomestic(s,'xuchang','commerce',worker.id),null);
 openMarketOnly(s);
 s.campaign.phase='executing';
 beginDomesticTurn(s);
 for(let day=11;day<15;day++){s.campaign.day=day;finishDomesticDay(s);}
 assert.equal(assignmentFor(s,worker.id).action.remaining,1);
 // Two consecutive draws of the original fixture stream bracket the chance.
 // The isolated branches pay and use the same market lead.
 s.campaign.domestic.seed=2027808452;
 const full=structuredClone(s);
 domesticRandom(s);
 for(const branch of [full,s]){
  for(let day=15;day<=20;day++){branch.campaign.day=day;finishDomesticDay(branch);}
  assert.equal(lead(branch,'market'),undefined);
 }
 const success=full.campaign.activity.nodes.find(n=>n.officerId===worker.id&&n.key==='fair'&&n.phase==='complete');
 assert.equal(success.day,15);assert.equal(success.result.resourceCredit.gold,225);
 assert.ok(lead(full,'merchant'));
 const result=s.campaign.activity.nodes.find(n=>n.officerId===worker.id&&n.key==='fair'&&n.phase==='failure');
 assert.equal(result.day,15);assert.equal(result.result.resourceCredit.gold,178);
 assert.equal(result.result.factor,.45);assert.equal(result.result.assistance.amountUsed,5);
 assert.equal(lead(s,'merchant'),undefined);assert.match(result.text,/未获商人引荐/);
});
test('出使报价、经费不足和取消侦察不消费机会；改派急使改变实际首轮工量',()=>{
 const s=state(),c=town(s),actor=officer(s,'夏侯恩').id;
 dispatchScout(s,c.id,actor,'chenliu');recallScout(s,actor);assert.deepEqual(localOpportunities(s,c),[]);
 createOpportunity(s,c,'merchant',actor);s.campaign.day=11;
 setDiplomaticGoal(s,'friendship','sunce');
 const a=envoy(s,'夏侯惇'),pick=diplomaticCandidates(s,a)[0];
 const policy=s.campaign.diplomacy.policies.cao;
 policy.feeBudget=0;assert.equal(prepareDiplomaticProposal(s,a,pick),null);assert.ok(lead(s,'merchant'));
 policy.feeBudget=600;
 const before=c.gold;
 assert.equal(diplomaticOpening(s,a,pick).proposal.workDays,3);assert.ok(lead(s,'merchant'));
 const p=prepareDiplomaticProposal(s,a,pick);
 assert.equal(p.workDays,3);assert.equal(p.introduction.amountUsed,2);assert.equal(p.introduction.unit,'talk');
 assert.equal(c.gold,before-100);assert.equal(lead(s,'merchant'),undefined);
});
test('城中机会下旬才可用，限本方本城他人一次，不叠加、不延期、不随易主移交',()=>{
 const s=state(),c=town(s),u=officer(s,'郭嘉'),other=officer(s,'陈群');
 const o=createOpportunity(s,c,'grain',u.id);
 assert.equal(opportunityEnd(o),30);assert.equal(availableOpportunity(s,c,other.id,'prepare'),undefined);
 assert.equal(createOpportunity(s,c,'grain',other.id),null);
 const broken=structuredClone(s);broken.campaign.domestic.leads[0].amount=30;assert.throws(()=>restore(broken),/城中机会/);
 assert.ok(!intelligenceWorld(s,'sunce').campaign.domestic.leads?.some(l=>l.faction==='cao'));
 s.campaign.day=11;
 assert.equal(availableOpportunity(s,c,u.id,'prepare'),undefined);
 assert.equal(availableOpportunity(s,c,other.id,'prepare'),o);
 assert.equal(availableOpportunity(s,town(s,'chenliu'),other.id,'recruit'),undefined);
 const old=structuredClone(s);old.campaign.day=31;reconcileDomestic(old);assert.equal(lead(old,'grain'),undefined);
 c.owner='sunce';reconcileDomestic(s);assert.equal(s.campaign.domestic.leads,undefined);
});
test('同一路线驻点留探只在实际入城后访贤，不泄露未来人物，接续研究用图志不重复',()=>{
 const s=state(42),c=town(s),id=officer(s,'郭嘉').id;
 assert.equal(dispatchScout(s,c.id,id,'wan'),null);
 for(let day=1;day<=19;day++){s.campaign.day=day;advanceScouting(s);}
 assert.equal(lead(s,'survey'),undefined);assert.equal(Object.keys(s.campaign.talent.knowledge.cao).length,0);
 s.campaign.day=20;advanceScouting(s);
 assert.equal(lead(s,'survey').amount,20);
 assert.equal(Object.values(s.campaign.talent.knowledge.cao).filter(k=>k.sponsorId===id&&k.lastKnownCityId==='wan').length,1);
 assert.equal(Object.keys(intelligenceWorld(s,'sunce').campaign.talent.knowledge).includes('cao'),false);
 s.campaign.day=21;const u=officer(s,'袁涣');
 for(const [key,d] of Object.entries(ACTIONS))if(d.direction==='technology'&&key!=='research')c.domestic.cooldowns[key]=1000;
 assert.equal(assignDomestic(s,c.id,'technology',u.id),null);beginDomesticTurn(s);
 const a=assignmentFor(s,u.id);assert.equal(a.action.key,'research');a.action.researchRoll=.25;
 const noMap=structuredClone(s);delete noMap.campaign.domestic.leads;
 finishDomesticDay(noMap);finishDomesticDay(s);
 assert.equal(a.action.assistance.amountUsed,20);assert.equal(lead(s,'survey'),undefined);
 assert.ok(Math.abs(c.domestic.research.progress-town(noMap).domestic.research.progress-20)<.0001);
 const once=c.domestic.research.progress;finishDomesticDay(s);assert.equal(c.domestic.research.progress,once);
});
test('人才与技术的选人预估只按已知线索，隐藏在野人数不改变办理打算',()=>{
 const s=state(42),c=town(s,'wan'),u=officer(s,'张绣','wan');
 assert.ok(s.campaign.domestic.people.some(p=>p.status==='FREE'&&p.cityId===c.id&&!p.travel));
 for(const [key,d] of Object.entries(ACTIONS))if(['technology','talent'].includes(d.direction)&&!['explore','build_hall'].includes(key))c.domestic.cooldowns[key]=1000;
 const empty=structuredClone(s);empty.campaign.domestic.people=[];
 const before=serializeCampaign(s);
 for(const direction of ['technology','talent']){
  const plan=domesticOutlook(s,c,u,direction);
  assert.equal(plan.key,direction==='technology'?'explore':'build_hall');
  assert.equal(plan.needsClue,true);assert.doesNotMatch(plan.label,/线索/);
  assert.deepEqual(domesticOutlook(empty,town(empty,c.id),officer(empty,'张绣','wan'),direction),plan);
 }
 assert.equal(localTalentLink(s,c),localTalentLink(empty,town(empty,c.id)));
 assert.equal(serializeCampaign(s),before);
});
function seekHuCheer(s){
 // The base Cao roster is crowded. A friendly patron alone leaves W below
 // the hiring threshold, while Zhang Xiu's real introduction crosses it.
 const id='person-204';
 Object.assign(s.campaign.talent.records[id],{phase:'SEEK',phaseUntilDay:181});
 setRelationshipType(s,id,'cao','liked',76);
 assert.ok(willingness(s,id,'cao').W<60);
}
test('全国推进保留实际引荐与付费接洽，未达门槛不能预签',()=>{
 const s=state(333),id='person-204',u=officer(s,'张绣','wan');
 // The seed fixes the national stream, not which draws the hall receives.
 seekHuCheer(s);
 // Keep the talent appointment free for inquiry even if another officer
 // becomes eligible for reassurance while the hall is under construction.
 for(const [k,def] of Object.entries(ACTIONS))if(def.direction==='talent'&&!['build_hall','hire'].includes(k))town(s,'wan').domestic.cooldowns[k]=41;
 s.campaign.domestic.seed=1;
 assert.equal(assignDomestic(s,'wan','talent',u.id),null);
 const key=talentKey(id,'cao');
 let buildId,built;
 assert.equal(town(s,'wan').hall,0);
 for(let i=0;i<3&&!town(s,'wan').hall;i++){
  turn(s,()=>{
   const job=assignmentFor(s,u.id).action;
   assert.equal(job.key,'build_hall');
   buildId??=job.id;
   assert.equal(job.id,buildId);
  },()=>{
   // The temporary work ledger can be compacted before the next turn.
   built??=s.campaign.domestic.workHistory[u.id]?.find(r=>r.actionId===buildId&&r.status==='completed');
  });
  assert.equal(willingness(s,id,'cao').sponsor,undefined);
  assert.equal(s.campaign.talent.projects[key],undefined);
  assert.ok(!servingPeople(s).has(id));
 }
 assert.equal(town(s,'wan').hall,1);
 assert.equal(built.status,'completed');assert.equal(built.startedDay,1);
 // Only a full idle appointment can introduce the applicant.
 const inquiryDay=s.campaign.day;
 turn(s,()=>assert.equal(assignmentFor(s,u.id).inquiryDay,inquiryDay));
 assert.ok(s.campaign.domestic.events.some(e=>e.phase==='inquiry'&&e.day===inquiryDay+9&&
  e.cityId==='wan'&&e.officerId===u.id&&e.result.personId===id));
 assert.equal(willingness(s,id,'cao').sponsor.id,u.id);
 assert.equal(domesticOutlook(s,town(s,'wan'),u,'talent').progress,29);
 // The nationwide economy shares its random stream with every other city.
 // Verify the normal result on a copy of the real paid assignment, then
 // check that the live roll was recorded at its own exact outcome tier.
 let actionId;
 turn(s,()=>{
  const sample=structuredClone(s),actor=sample.campaign.domestic.assignments.find(a=>a.officerId===u.id);
  assert.equal(actor.action.targetId,id);actionId=actor.action.id;
  assert.equal(completeTalentProject(sample,actor,town(sample,'wan'),1).actual,29);
  assert.equal(sample.campaign.talent.projects[talentKey(id,'cao')].progress,29);
 });
 const copy=restore(s),first=copy.campaign.talent.projects[talentKey(id,'cao')];
 assert.equal(first.executorId,u.id);assert.equal(first.spent,180);
 const event=copy.campaign.domestic.events.find(e=>e.actionId===actionId&&['complete','failure'].includes(e.phase));
 assert.ok(event);
 assert.equal(first.progress,event.result.actual);
 assert.equal(first.progress,({0:0,0.45:6,1:29,1.2:37})[event.result.factor]);
 assert.equal(first.attempts,1);
 assert.ok(!servingPeople(copy).has(id));
 // Keep the real 150-day window. A partial contact imposes a cooldown and
 // the officer can legally work on other candidates before the next attempt.
 while(s.campaign.day<=150&&s.campaign.talent.projects[key].state!=='CLOSED'){
  turn(s);
  const p=s.campaign.talent.projects[key];
  assert.ok(p.attempts>=first.attempts&&p.spent>=first.spent);
  assert.equal(servingPeople(s).get(id)?.faction==='cao',p.reason==='signed');
  if(p.reason==='signed')assert.equal(p.progress,projectNeed(id));
  else assert.ok(!s.campaign.activity.nodes.some(n=>n.category==='talent'&&n.phase==='signed'&&n.officerId===id&&n.faction==='cao'));
 }
 restore(s);
});
// Run a single city's ordinary domestic lifecycle without starting an AI
// planning round. Outside cities share the campaign's domestic random stream.
// Full strategic turns are covered separately, including their other officers.
function localTurn(s){
 s.campaign.phase='executing';
 beginDomesticTurn(s);
 for(let i=0;i<10;i++){
  finishDomesticDay(s);
  s.campaign.day++;
 }
 s.turn++;
 s.campaign.phase='planning';
}
test('真实人物的举荐改变入仕意愿，首次访贤前不显示姓名，接洽要付费且须实际签约',()=>{
 let s=state(333);
 seekHuCheer(s);
 const id='person-204',u=officer(s,'张绣','wan');
 assert.ok(willingness(s,id,'cao').W<60);assert.doesNotMatch(localTalentLink(s,town(s,'wan')),/胡车儿/);
 assert.equal(assignDomestic(s,'wan','talent',u.id),null);
 localTurn(s);localTurn(s);s=restore(s);
 const w=willingness(s,id,'cao');assert.equal(w.sponsor.id,u.id);assert.equal(w.sponsor.bonus,26);assert.ok(w.W>=60);
 const before=serializeCampaign(s),c=town(s,'wan');
 assert.match(localTalentLink(s,c),/胡车儿/);
 assert.equal(domesticOutlook(s,c,officer(s,'张绣','wan'),'talent').progress,29);
 assert.equal(domesticOutlook(s,c,officer(s,'满宠','wan'),'talent').progress,21);
 const current=/预计登用胡车儿<\/span><span>推进 <b>\+29<\/b><\/span><span>把握 <b>一般/;
 assert.match(domesticDirectionMarkup(s,c.id,'talent'),current);
 const roster=campaignRosterMarkup(s,{personnel:{city:c.id}},{city:c.id,direction:'talent',task:'domestic',selected:[]});
 assert.match(roster,/现任 <b>张绣/);assert.match(roster,current);
 assert.match(roster.match(/<thead>.*?<\/thead>/s)[0].replace(/<[^>]*>/g,''),/预计先办推进把握/);
 const alternative=roster.split('<tr ').find(r=>r.includes('>满宠</button>'));
 assert.deepEqual([...alternative.matchAll(/<td class="appointment-outlook" data-outlook="\w+">(.*?)<\/td>/g)].slice(0,3).map(m=>m[1].replace(/<[^>]*>/g,'')),['登用胡车儿','+21','较高']);
 assert.equal(serializeCampaign(s),before);
 const key=talentKey(id,'cao');
 localTurn(s);
 const first=s.campaign.talent.projects[key];
 assert.equal(first.spent,180);assert.equal(first.progress,29);assert.equal(first.attempts,1);
 assert.ok(!servingPeople(s).has(id));
 for(let i=0;i<12&&s.campaign.talent.projects[key].state!=='CLOSED';i++)localTurn(s);
 const copy=restore(s),p=copy.campaign.talent.projects[key];
 assert.equal(p.progress,projectNeed(id));assert.equal(p.reason,'signed');assert.equal(servingPeople(copy).get(id).faction,'cao');
 assert.equal(copy.campaign.domestic.people.some(o=>o.id===id),false);
 assert.equal(talentSummary(copy).people.find(r=>r.id===id).reason,'signed');
 const receipt=copy.campaign.activity.nodes.find(n=>n.category==='talent'&&n.phase==='signed'&&n.officerId===id);
 assert.equal(p.referredBy,u.id);assert.equal(receipt.result.attempts,p.attempts);assert.equal(receipt.result.cost,p.spent);
 assert.match(domesticAlertsMarkup(copy,[receipt]),/张绣举荐并经办/);
 const signed=talentPanel(copy);
 // Other ongoing contacts add optional columns to the signed officer's row.
 const headings=[...signed.matchAll(/<th scope="col">(.*?)<\/th>/g)].map(m=>m[1]);
 const row=signed.split('<tr>').find(r=>r.startsWith('<td>胡车儿</td>'));
 const cells=[...row.matchAll(/<td>(.*?)<\/td>/g)].map(m=>m[1]);
 assert.deepEqual(['状态','举荐','经办','次数','支出（金）'].map(k=>cells[headings.indexOf(k)]),
  ['已签约','张绣','张绣',String(p.attempts),String(p.spent)]);
});
test('访贤不提前调用未来在野、在途或俘虏，举荐人离开本方后不再提供意愿',()=>{
 const s=state(42),u=officer(s,'张绣','wan'),target=s.campaign.domestic.people.find(p=>p.id==='person-204');
 const future={...target,status:'NOT_DEBUTED'};
 assert.equal(seekTalent(s,[future,{...target,travel:{}},{...target,status:'CAPTIVE'}],u,'cao'),null);
 assert.equal(seekTalent(s,[target],u,'cao'),target);
 const points=willingness(s,target.id,'cao').W;
 town(s,'wan').units=town(s,'wan').units.filter(v=>v.id!==u.id);
 assert.equal(willingness(s,target.id,'cao').sponsor,undefined);
 assert.ok(willingness(s,target.id,'cao').W<points);
});
test('工匠、荐书与军粮只加快真实工作，围城中不消耗，工期留足最后一日',()=>{
 for(const [key,kind,unit,expected] of [['build_workshop','artisan','work',5],['reassure','letter','days',5],['patrol','grain','days',3]]){
  const s=state(),c=town(s),worker=officer(s,'袁涣'),source=officer(s,'夏侯惇');
  const direction=ACTIONS[key].direction;
  for(const [k,d]of Object.entries(ACTIONS))if(d.direction===direction&&k!==key)c.domestic.cooldowns[k]=1000;
  s.campaign.domestic.loyalty[officer(s,'郭嘉').id]=50;
  createOpportunity(s,c,kind,source.id);
  s.campaign.day=11;
  assert.equal(assignDomestic(s,c.id,direction,worker.id),null);
  beginDomesticTurn(s);
  const job=assignmentFor(s,worker.id).action;
  assert.equal(job.key,key);
  const before=job.remaining,cost=c.gold;
  s.campaign.battles.push({kind:'siege',settled:false,cityId:c.id,armyIds:[]});
  finishDomesticDay(s);assert.ok(lead(s,kind));assert.equal(job.remaining,before);
  s.campaign.battles.pop();s.campaign.day++;
  const control=structuredClone(s);delete control.campaign.domestic.leads;
  finishDomesticDay(s);finishDomesticDay(control);
  assert.equal(lead(s,kind),undefined);assert.equal(job.assistance.amountUsed,expected);assert.equal(job.assistance.unit,unit);
  assert.ok(Math.abs(assignmentFor(control,worker.id).action.remaining-job.remaining-expected)<1e-8);
  assert.equal(c.gold,cost);
 }
});
test('刚查明的同一终点不再带回机会，重复经过只按视野规则办理',()=>{
 const s=state(),who=officer(s,'夏侯恩').id;
 assert.equal(dispatchScout(s,'xuchang',who,'junction:atlas-qiao:xuchang'),null);
 for(let i=1;i<=5;i++){s.campaign.day=i;advanceScouting(s);}
 assert.ok(lead(s,'market'));delete s.campaign.domestic.leads;
 s.campaign.day=11;
 assert.equal(dispatchScout(s,'xuchang',who,'junction:atlas-qiao:xuchang'),null);
 for(let i=11;i<=15;i++){s.campaign.day=i;advanceScouting(s);}
 assert.equal(lead(s,'market'),undefined);
 assert.ok(!s.campaign.scouting.tasks.some(t=>t.officerId===who));
});
