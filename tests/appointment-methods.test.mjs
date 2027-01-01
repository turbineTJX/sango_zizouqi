import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {assignDomestic,assignmentFor,domesticOutlook,ACTIONS} from '../domestic.mjs';
import {domesticWorkChoices,chooseDomesticWork,chooseTalentContact,scoutMethod} from '../appointment-methods.mjs';
import {campaignRosterMarkup} from '../strategic-roster.mjs';
import {assignmentPickerMarkup} from '../assignment-picker.mjs';
import {envoyOutlook,assignDiplomat,diplomaticCandidates,setDiplomaticGoal,approveDiplomaticProposal} from '../diplomacy.mjs';
import {purchaseLot,envoyMethod,relationAfterGift} from '../diplomatic-traits.mjs';
import {harvestStripMarkup} from '../reward-presentation.mjs';
import {scoutingDurationRange,dispatchScout,scoutRoute,scoutJourney,scoutTargets} from '../scouting.mjs';
import {compactActivityState} from '../activity-retention.mjs';
import {pendingActivityReports} from '../activity-nodes.mjs';
import {syncResourceTotals} from '../city-resources.mjs';

const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function setup(){
 const s=newCampaign(203,'guandu-200'),city='xuchang',c=s.cities.find(t=>t.id===city);
 const person=name=>cityPersonnel(s,city).find(o=>o.unit.name===name).unit;
 return {s,c,city,person};
}
const firstTurn=s=>{
 assert.equal(beginExecution(s),null);
 for(let i=0;i<10;i++)advanceCampaignDay(s);
 assert.equal(s.campaign.day,11);
};
test('可办事项按需求、专长、本人和太守倾向加权抽取，急务单独优先',()=>{
 const options=[{key:'fair',score:82,cost:0},{key:'build_commerce',score:80,cost:500}];
 const choices=(governor,skill='',actor=3)=>domesticWorkChoices(options,ACTIONS,{personality:actor},{personality:governor},d=>d.id===skill);
 const fair=rows=>rows.find(p=>p.pick.key==='fair').probability;
 assert.ok(fair(choices(1))>fair(choices(3)));
 assert.ok(fair(choices(2))<.5);
 assert.ok(fair(choices(2,'fair'))>.5);
 assert.ok(fair(choices(3,'',1))>fair(choices(3)));
 options[0].score=100;
 const rows=choices(3);
 assert.equal(fair(rows),.8);
 const draws=Array.from({length:100},(_,i)=>chooseDomesticWork(rows,(i+.5)/100));
 assert.equal(draws.filter(p=>p===options[0]).length,80);
 assert.equal(draws.filter(p=>p===options[1]).length,20);
 options[1].urgent=true;
 assert.deepEqual(choices(1,'fair'),[{pick:options[1],probability:1}]);
 assert.equal(chooseDomesticWork([],0),null);
});
test('人才负责人从合资格人选中优先拜访故交，保留在办项目次序',()=>{
 const a={id:'a',score:76,progress:0},b={id:'b',score:71,progress:0};
 const choose=()=>chooseTalentContact([a,b],id=>id==='b'?90:50);
 assert.equal(choose(),b);
 a.progress=8;assert.equal(choose(),a);
 a.progress=0;b.score=49;assert.equal(choose(),a);
 assert.equal(chooseTalentContact([],()=>assert.fail()),undefined);
});
test('选人表逐人比较，选搭档、改派、查看拟办均不动存档或随机种子',()=>{
 const {s,c,city,person}=setup(),u=person('荀彧');
 c.grain=300;syncResourceTotals(s);
 const before=serializeCampaign(s);
 for(const direction of ['agriculture','commerce','technology','military','martial','talent']){
  const html=campaignRosterMarkup(s,{personnel:{city}},{city,direction,task:'domestic',selected:[u.id]});
  const headings=html.match(/<thead>.*?<\/thead>/s)[0].replace(/<[^>]*>/g,'');
  assert.match(headings,/协作太守加成/);
  const bonuses=[...html.matchAll(/data-outlook="supervision">([^<]*)<\/td>/g)].map(m=>m[1]);
  assert.ok(bonuses.some(b=>b.startsWith('+')));
  for(const value of bonuses)assert.match(value,/^(?:—|\+\d+(?:\.\d+)?%)$/);
  const workCells=[...html.matchAll(/<tr class="[^"]*">.*?<td class="appointment-outlook" data-outlook="work">(.*?)<\/td>/g)].map(m=>m[1].replace(/<[^>]*>/g,''));
  assert.ok(workCells.length);
  for(const name of workCells)assert.doesNotMatch(name,/[·，（）]|可获|待裁|把握|推进|线索|最多|可备/);
  if(direction==='agriculture'){
   assert.ok(workCells.includes('购粮'));assert.ok(workCells.includes('督耕'));
   assert.match(headings,/预计先办数量/);
   assert.match(html,/>购粮<\/button><\/td><td class="appointment-outlook" data-outlook="amount">1200粮<\/td>/);
   assert.match(html,/省时 <b>5天/);
  }
 }
 assert.match(campaignRosterMarkup(s,{personnel:{city}},{city,task:'governor',selected:[]}),/施政倾向/);
 for(const direction of ['friendship','commerce','negotiation']){
  const table=assignmentPickerMarkup(s,{city,direction,kind:'diplomacy-officer'}).body;
  assert.match(table,/出使作风/);
 }
 const scout=assignmentPickerMarkup(s,{city,kind:'scout-officer'}).body;
 assert.match(scout,/驻点留探/);assert.match(scout,/沿路设哨/);
 assert.equal(serializeCampaign(s),before);
});
test('许昌缺粮时只换人，荀彧五日购粮，陈群十日督耕，收获按实际记名且不会重复结算',()=>{
 for(const [name,key,days,cost] of [['荀彧','buy',5,330],['陈群','cultivate',10,0]]){
  const {s,c,person}=setup(),u=person(name);
  c.grain=300;syncResourceTotals(s);
  const view=domesticOutlook(s,c,u,'agriculture');
  assert.deepEqual([view.key,view.days,view.cost],[key,days,cost]);
  assert.equal(assignDomestic(s,c.id,'agriculture',u.id),null);
  beginExecution(s);
  const job=assignmentFor(s,u.id).action;
  assert.deepEqual([job.key,job.remaining,job.cost],[key,days,cost]);
  for(let i=0;i<4;i++)advanceCampaignDay(s);
  // 固定第五日的内政结算抽样，确保覆盖全额成交及军粮备齐，避免依赖其他势力的用人次数。
  s.campaign.domestic.seed=1;
  advanceCampaignDay(s);
  if(key==='buy'){
   const purchase=s.campaign.activity.nodes.find(n=>n.officerId===u.id&&n.key==='buy'&&n.phase==='complete').result;
   assert.deepEqual([purchase.actual,purchase.spent,purchase.refund],[1200,330,0]);
   assert.ok(c.grain>1000);
  }else assert.ok(c.grain<300);
  for(let i=0;i<5;i++)advanceCampaignDay(s);
  const receipt=s.campaign.activity.nodes.findLast(n=>n.phase==='harvest');
  const results=s.campaign.activity.nodes.filter(n=>receipt.result.appointmentIds.includes(n.id));
  assert.ok(results.every(n=>n.faction==='cao'));
  assert.ok(results.some(n=>n.officerId===u.id&&n.key===key&&n.result.actual>0));
  assert.ok(!pendingActivityReports(s).some(n=>n.phase==='governance'));
  const copy=restore(s),prior=serializeCampaign(copy);
  const markup=harvestStripMarkup(copy);
  assert.ok(markup.includes(name));
  if(key==='buy')assert.match(markup,/较通常工期缩短5天/);
  assert.equal(serializeCampaign(copy),prior);
  const broken=JSON.parse(prior);
  broken.campaign.activity.nodes.findLast(n=>n.phase==='harvest').result.appointmentIds.push('activity:invalid');
  assert.throws(()=>validateCampaign(broken),/任职成效/);
  if(key==='buy'){
   assert.match(markup,/军粮备齐/);
   copy.campaign.day=17;
   const today=harvestStripMarkup(copy);
   assert.match(today,/余14天/);
   compactActivityState(copy);
   assert.equal(harvestStripMarkup(copy),today);
  }
 }
});
test('同一出使目标的两种赠礼和停战条件，未批准不得兑现',()=>{
 const {s,city,person}=setup(),d=s.campaign.diplomacy;
 d.relations['cao:sunce']=16;
 const make=(name,direction)=>({officerId:person(name).id,homeCity:city,faction:'cao',direction});
 assert.equal(setDiplomaticGoal(s,'friendship','sunce'),null);
 const x=make('夏侯惇','friendship'),z=make('荀攸','friendship');
 const cache=new Map(),before=serializeCampaign(s);
 const one=envoyOutlook(s,x,person('夏侯惇'),cache),other=envoyOutlook(s,z,person('荀攸'),cache);
 assert.deepEqual([one.days,other.days,one.date,other.date],[4,3,11,11]);
 assert.deepEqual([one.terms,other.terms],['拟赠300金','拟赠150金']);
 assert.equal(serializeCampaign(s),before);
 assert.equal(setDiplomaticGoal(s,'peace','sunce'),null);
 for(const [name,days] of [['郭嘉',60],['夏侯惇',30]]){
  const pick=diplomaticCandidates(s,make(name,'negotiation'))[0];
  assert.deepEqual(pick.clauses.filter(c=>['peace','nonaggression'].includes(c.kind)).map(c=>c.duration),[days,days,days]);
 }
 setDiplomaticGoal(s,'friendship','sunce');assert.ok(assignDiplomat(s,x.officerId,x.direction).applied);
 firstTurn(s);
 const proposal=d.proposals.find(p=>p.officerId===x.officerId);
 assert.equal(proposal.status,'pending');assert.equal(proposal.clauses[0].amount,300);
 assert.equal(d.relations['cao:sunce'],16);
 assert.equal(approveDiplomaticProposal(s,proposal.id,proposal.version),null);
 assert.equal(d.relations['cao:sunce'],16);
 beginExecution(s);
 for(let i=0;i<3;i++)advanceCampaignDay(s);
 assert.equal(proposal.status,'completed');assert.equal(proposal.clauses[0].delivered,300);
 assert.equal(d.relations['cao:sunce'],relationAfterGift(16,300));
 assert.equal(d.relations['cao:sunce'],31);
 restore(s);
});
test('通商按含交情倍率的实际总额量力采购，仍受最小批量约束',()=>{
 const {person}=setup();
 const flexible=envoyMethod(person('陈群'),'commerce'),bulk=envoyMethod(person('夏侯惇'),'commerce');
 assert.equal(purchaseLot(flexible,3000,270,1.5),1000);
 assert.equal(purchaseLot(flexible,3000,269,1.5),900);
 assert.equal(purchaseLot(bulk,3000,270,1.5),3000);
});
test('驻点与巡路只在各自地点留满期限，行程和收费相同，读档不会刷新',()=>{
 const journeys=[];
 for(const name of ['郭嘉','夏侯恩']){
  const {s,c,person}=setup(),u=person(name);
  const target=scoutTargets(s,c.id).find(t=>t.name==='虎牢关');
  const route=scoutRoute(s,c.id,target.id),trip=scoutJourney(s,c.id,route);
  journeys.push(trip);const gold=c.gold;
  assert.equal(dispatchScout(s,c.id,u.id,target.id),null);
  assert.equal(c.gold,gold-trip.gold);
  assert.equal(s.campaign.vision.factions.cao.scouted.length,0);
  for(let i=1;i<=trip.days;i++){
   if(s.campaign.phase==='planning')assert.equal(beginExecution(s),null);
   advanceCampaignDay(s);
   assert.equal(s.campaign.day,i+1);
  }
  assert.ok(!s.campaign.scouting.tasks.some(t=>t.officerId===u.id));
  const wards=s.campaign.vision.factions.cao.scouted,range=scoutingDurationRange(u.intellect);
  for(const site of [true,false]){
   const marks=wards.filter(v=>!v.travel?.progress===site&&v.officerId===u.id);
   assert.ok(marks.length>0);
   const durations=marks.map(v=>v.expiresDay-v.seenDay);
   assert.ok(durations.every(d=>d>=range.min&&d<=range.max));
   if((scoutMethod(u)==='site')===site)assert.ok(durations.every(d=>d===range.max));
   else assert.ok(durations.some(d=>d<range.max));
  }
  assert.deepEqual(restore(s).campaign.vision.factions.cao.scouted,wards);
 }
 assert.deepEqual(journeys[0],journeys[1]);
});
