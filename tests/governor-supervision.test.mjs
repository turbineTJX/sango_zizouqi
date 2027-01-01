import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,appointGovernor,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay} from '../strategic-campaign.mjs';
import {ACTIONS,assignDomestic,assignmentFor,beginDomesticTurn,finishDomesticDay,domesticOutlook,researchDailyRate,setGovernorApproval} from '../domestic.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {cityIncomeBreakdown} from '../economy.mjs';
import {taskTraits} from '../officer-traits.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
import {setBuildingLevel} from './building-fixtures.mjs';
import {SUPERVISION,supervisionProfile,supervisionRate,supervisedChance,supervisionBonus,supervisionLabel} from '../governor-supervision.mjs';
import {campaignRosterMarkup} from '../strategic-roster.mjs';
import {domesticWorkLink} from '../domestic-governance-view.mjs';
import {harvestStripMarkup} from '../reward-presentation.mjs';

const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
const town=s=>s.cities.find(c=>c.id==='xuchang');
const person=(s,name)=>cityPersonnel(s,'xuchang').find(o=>o.unit.name===name).unit;
const assignment=s=>assignmentFor(s,person(s,'袁涣').id);
function appoint(s,name){
 assert.equal(appointGovernor(s,'xuchang',name?person(s,name).id:null),null);
}
// Fix the available work in the fixture, not through a player-facing command.
function fixture(key,{governor='曹操',market=6}={}){
 const s=newCampaign(203,'guandu-200'),c=town(s),u=person(s,'袁涣'),direction=ACTIONS[key].direction;
 c.grain=2000;c.manpower=0;
 if(key==='fair')setBuildingLevel(c,'commerce',market);
 if(['exercise','patrol'].includes(key))setBuildingLevel(c,'drill',1);
 if(key==='reassure')s.campaign.domestic.loyalty[person(s,'郭嘉').id]=55;
 syncResourceTotals(s);
 for(const [other,def] of Object.entries(ACTIONS))if(def.direction===direction&&key!==other)c.domestic.cooldowns[other]=1000;
 appoint(s,governor);
 assert.equal(assignDomestic(s,c.id,direction,u.id),null);
 return s;
}
function runDay(s){
 const day=s.campaign.day;finishDomesticDay(s);
 assert.equal(s.campaign.domestic.lastFinishedDay,day);
 s.campaign.day++;
}
function finish(s,drawSeed){
 const a=assignment(s),id=a.action.id;
 // Isolate a single worker and lock the same settlement draw across
 // governors. No off-screen cooperation in another city consumes it first.
 const seed=drawSeed??({fair:0,exercise:840})[a.action.key];
 if(seed!==undefined){
  s.campaign.domestic.assignments=[a];
  s.campaign.domestic.seed=seed;
 }
 for(let i=0;i<40&&a.action?.id===id;i++)runDay(s);
 const event=s.campaign.domestic.events.find(e=>e.actionId===id&&['complete','failure'].includes(e.phase));
 assert.ok(event);return {day:event.day,...event.result};
}
test('徐奕与徐宣政治同为81，常规收入相同，袁涣巡查城防时的把握和实效不同',()=>{
 let income;
 for(const [name,chance,shield] of [['徐奕',.639,.0714],['徐宣',.594,.0297]]){
  const s=fixture('patrol'),c=town(s),worker=person(s,'袁涣');
  // Seat each governor at the same test city and use the shared appointment rules.
  const officer=s.campaign.idle.find(o=>o.unit.name===name);
  assert.equal(s.cities.find(t=>t.id===officer.location).governor,null);
  officer.location=c.id;appoint(s,name);
  assert.equal(officer.unit.politics,81);
  const forecast=cityIncomeBreakdown(s,c).governor;
  income??=forecast;assert.deepEqual(forecast,income);
  const plan=domesticOutlook(s,c,worker,assignment(s).direction);
  assert.ok(Math.abs(plan.chance-chance)<1e-8);
  beginDomesticTurn(s);
  assert.equal(assignment(s).action.key,'patrol');
  const result=finish(s,965);
  assert.equal(c.domestic.preparation.shield.amount,shield);
  assert.equal(result.supervision.grade?.after,name==='徐奕'?'成功':undefined);
 }
});
test('安抚按太守本局实际适用的专长提高把握，满额截断，办成后核对真实忠诚',()=>{
 for(const name of ['徐奕','徐宣']){
  const s=fixture('reassure'),c=town(s),target=person(s,'郭嘉'),worker=person(s,'袁涣');
  const officer=s.campaign.idle.find(o=>o.unit.name===name);
  assert.equal(s.cities.find(t=>t.id===officer.location).governor,null);
  officer.location=c.id;appoint(s,name);
  const specialty=taskTraits(officer.unit,ACTIONS.reassure).includes('calmChain');
  const plan=domesticOutlook(s,c,worker,assignment(s).direction);
  // 两位太守当前都没有安众。用同一次抽签检查实际专长和安抚反应。
  assert.ok(Math.abs(plan.chance-(specialty?.94:.896))<1e-8);
  beginDomesticTurn(s);
  assert.equal(assignment(s).action.targetId,target.id);
  const result=finish(s,1720),loyalty=specialty?15:6;
  assert.equal(result.actual,loyalty);
  assert.equal(s.campaign.domestic.loyalty[target.id],55+loyalty);
  assert.equal(result.supervision.grade?.after,specialty?'成功':undefined);
 }
});
test('同城同一经办人，每日督办改变正常成功时真正入库的金，满额不记额外增收',()=>{
 for(const [governor,actual] of [[null,378],['许褚',408],['曹操',416],['荀彧',416],['袁涣',378]]){
  const s=fixture('fair',{governor});
  beginDomesticTurn(s);assert.equal(assignment(s).action.key,'fair');
  const r=finish(s);
  assert.equal(r.factor,1);assert.equal(r.actual,actual);assert.equal(r.resourceCredit.gold,actual);
  assert.equal(r.supervision?.gain||0,actual-378);
  if(actual===378)assert.equal(r.supervision,undefined);
 }
 const limited=fixture('fair',{market:1});beginDomesticTurn(limited);
 const capped=finish(limited);assert.equal(capped.actual,225);assert.equal(capped.supervision.gain,0);
});
test('实际研究工作日带来进度，完工前过量部分不计，原有研究抽取与费用不变',()=>{
 const source=fixture('research');beginDomesticTurn(source);
 // Compare the same ordinary success across governors, independent of the opening RNG sequence.
 const roll=.25;
 assignment(source).action.researchRoll=roll;
 for(const [governor,elapsed] of [[null,9],['许褚',9],['荀彧',8]]){
  const s=structuredClone(source);appoint(s,governor);
  const c=town(s),a=assignment(s),rate=researchDailyRate(s,c,a),base=researchDailyRate(s,c,a,0);
  assert.equal(a.action.researchRoll,roll);assert.equal(c.domestic.research.spent,200);
  runDay(s);assert.equal(c.domestic.research.progress,Math.round(rate*10000)/10000);
  const r=finish(s);assert.equal(r.day,elapsed);assert.equal(r.actual,100);
  const last=100-rate*(elapsed-1);
  const gain=(rate-base)*(elapsed-1)+Math.max(0,last-base);
  assert.ok(Math.abs((r.supervision?.gain||0)-gain)<.001);
 }
});
test('武备同一判定可由部分转为成功，太守专业对各方向分别生效',()=>{
 const source=fixture('exercise');beginDomesticTurn(source);
 for(const [governor,grade,intent] of [['许褚',1,13.2],['荀彧',.45,5.454]]){
  const s=structuredClone(source);appoint(s,governor);
  const r=finish(s);assert.equal(r.factor,grade);
  assert.equal(town(s).domestic.preparation.intent.amount,intent);
  if(grade===1)assert.deepEqual(r.supervision.grade,{before:'部分达成',after:'成功'});
  else assert.equal(r.supervision.grade,undefined);
 }
});
test('在岗按日累计，前任和接任分别署名，末日任命不能补足整轮',()=>{
 const s=fixture('fair',{governor:null});beginDomesticTurn(s);
 for(let i=0;i<5;i++)runDay(s);
 const c=town(s),x=assignment(s).action;
 assert.equal(x.supervision,undefined);
 c.governor=person(s,'许褚').id;for(let i=0;i<4;i++)runDay(s);
 c.governor=person(s,'荀彧').id;
 assert.equal(supervisionRate(x),.032);
 const r=finish(s);
 assert.deepEqual(r.supervision.supervisors.map(o=>o.days),[4,1]);
 assert.equal(r.supervision.points,2.1);assert.equal(r.actual,394);
});
test('督办与审批独立，围城停工、太守离开或兼办本人工作均不提供督办',()=>{
 const s=fixture('irrigate'),c=town(s),u=person(s,'曹操');
 assert.equal(setGovernorApproval(s,c.id,true),null);beginDomesticTurn(s);
 const a=assignment(s),x=a.action,profile=supervisionProfile(s,c,a.officerId,x);
 assert.ok(profile.points>0);assert.equal(supervisionProfile(s,c,u.id,x),null);
 u.scouting='test-scout';assert.equal(supervisionProfile(s,c,a.officerId,x),null);delete u.scouting;
 u.mission={phase:'outbound'};assert.equal(supervisionProfile(s,c,a.officerId,x),null);delete u.mission;
 const copy=structuredClone(s);town(copy).domestic.approvalGovernor=null;
 assert.deepEqual(finish(copy).supervision,finish(s).supervision);
 const paused=fixture('fair');beginDomesticTurn(paused);
 paused.campaign.battles.push({kind:'siege',cityId:'xuchang',armyIds:[],settled:false});
 const job=assignment(paused).action,left=job.remaining;
 runDay(paused);assert.equal(job.remaining,left);assert.equal(job.supervision,undefined);
});
test('太守加成按实际可增加的百分点显示，满额、无太守和产量加成各自保留含义',()=>{
 assert.equal(supervisionLabel({mode:'progress',points:13.6},{}),'进度 +14%');
 const profile={mode:'chance',points:9},work={key:'reassure',chance:.6};
 assert.equal(supervisionBonus(profile,work),9);
 assert.equal(supervisionBonus(profile,{...work,chance:.92}),2);
 assert.equal(supervisionLabel(profile,{...work,chance:.92}),'把握 +2 个百分点');
 assert.equal(supervisionBonus(profile,{...work,chance:.934}),.6);
 assert.equal(supervisionBonus(profile,{...work,chance:.94}),0);
 assert.equal(supervisionBonus(null,work),null);
 for(const mode of ['quantity','progress'])assert.equal(supervisionBonus({mode,points:17},{key:mode==='quantity'?'fair':'research',chance:.94}),17);
});
test('六方向督办同一主属性，人才把握尊重上限，预览只读且不显示未来的判定',()=>{
 const s=fixture('reassure'),c=town(s),a=assignment(s),u=person(s,'袁涣'),g=person(s,'曹操');
 const before=serializeCampaign(s);
 for(const key of ['fair','cultivate','recruit','exercise','research','reassure']){
  const work={key,cost:ACTIONS[key].cost,recruitMode:'reserve'},stat=ACTIONS[key].stat;
  const profile=p=>supervisionProfile(s,c,u.id,work,{...g,...p});
  assert.ok(profile({[stat]:95}).points>profile({[stat]:15}).points);
  for(const other of ['politics','leadership','force','intellect','charm'].filter(k=>k!==stat))
   assert.deepEqual(profile({[other]:0}),profile({[other]:100}));
 }
 const plan=domesticOutlook(s,c,u,a.direction);
 assert.equal(plan.supervision.mode,'chance');
 assert.ok(plan.chance>plan.work.chance);
 assert.equal(supervisedChance(plan.work,.93,.2),.94);
 assert.equal(serializeCampaign(s),before);
 beginDomesticTurn(s);
 const started=serializeCampaign(s);
 assert.match(domesticWorkLink(s,c,a,'详情'),/督办太守/);
 assert.match(campaignRosterMarkup(s,{personnel:{city:c.id}},{city:c.id,task:'governor',selected:[]}).match(/<thead>.*?<\/thead>/s)[0].replace(/<[^>]*>/g,''),/在办事务最高加成/);
 assert.equal(serializeCampaign(s),started);
});
test('真实跨日留存施工进度和督办，读档可续行，旬末对实际成果署名且不重复发放',()=>{
 const s=fixture('build_workshop'),u=person(s,'袁涣');
 assert.equal(beginExecution(s),null);
 for(let i=0;i<3;i++)advanceCampaignDay(s);
 const a=assignment(s);assert.equal(a.action.supervision[0].days,3);
 assert.equal(a.action.remaining,16.55);
 const copy=restore(s),bad=structuredClone(copy);
 assignment(bad).action.supervision[0].points=1000;
 assert.throws(()=>restore(bad),/内政督办/);
 for(const state of [s,copy]){
  for(let i=0;i<7;i++)advanceCampaignDay(state);
  appoint(state,'荀彧');beginExecution(state);
  for(let i=0;i<10;i++)advanceCampaignDay(state);
  const result=state.campaign.activity.nodes.find(n=>n.officerId===u.id&&n.key==='build_workshop'&&['complete','failure'].includes(n.phase));
  assert.equal(result.day,18);
  assert.equal(result.result.supervision.gain,2.62);
  assert.equal(result.result.supervision.supervisors.length,2);
  const prior=serializeCampaign(state),html=harvestStripMarkup(state);
  assert.match(html,/曹操、荀彧督办/);assert.match(html,/施工进度额外增加3 天/);
  assert.equal(serializeCampaign(state),prior);
 }
 assert.equal(serializeCampaign(s),serializeCampaign(copy));restore(s);
 const receipt=s.campaign.activity.nodes.find(n=>n.officerId===u.id&&n.key==='build_workshop'&&n.result?.supervision).result.supervision;
 receipt.points=SUPERVISION.maximum;
 restore(s);
 receipt.points++;
 assert.throws(()=>restore(s),/太守督办凭据无效/);
});
