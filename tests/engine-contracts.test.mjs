import test from 'node:test';
import assert from 'node:assert/strict';
import * as campaign from '../strategic-campaign.mjs';
import {strategicTravelDays} from '../strategic-ai.mjs';
import {cityVisible,intelligenceWorld} from '../strategic-vision.mjs';
import {CAMPAIGN_TIME,isCampaignPlanningDay,isCampaignTurnEnd,nextCampaignPlanningDay} from '../campaign-calendar.mjs';
import {requestStrategicOrder,requestFactionOrder} from '../strategic-orders.mjs';
import {cityGoldCommitment,cityBudget} from '../city-budget.mjs';
import {ACTIONS,DIRECTIONS,actionCandidates,domesticWorkBudget} from '../domestic.mjs';
import {appendActivityNode} from '../activity-nodes.mjs';
import {withPlanningQueries} from '../planning-queries.mjs';

test('a resumed quiet day matches the individual steps, including a full daily chronicle',()=>{
 const start=campaign.newCampaign(81);
 assert.equal(campaign.beginExecution(start),null);
 assert.ok(campaign.advanceCampaignStep(start).stepped);
 assert.equal(start.campaign.stepInDay,1);
 for(const count of [0,305]){
  const day=campaign.validateCampaign(JSON.parse(campaign.serializeCampaign(start)));
  for(let i=0;i<count;i++)appendActivityNode(day,{sourceId:'day-test:'+i,category:'personnel',phase:'event',faction:'cao',text:'调任记录 '+i});
  const stepped=structuredClone(day);
  const before=day.campaign.day;
  assert.ok(campaign.advanceCampaignDay(day).dayEnded);
  for(let i=0;i<CAMPAIGN_TIME.stepsPerDay&&stepped.campaign.day===before;i++)campaign.advanceCampaignStep(stepped);
  assert.equal(stepped.campaign.day,before+1);
  assert.equal(campaign.serializeCampaign(day),campaign.serializeCampaign(stepped));
 }
});

test('essential spending selects the same ranked jobs as filtering the complete work preview',()=>{
 const s=campaign.newCampaign(81,'guandu-200'),city=s.cities.find(c=>c.id==='xuchang');
 const essential=pick=>{
  const def=ACTIONS[pick.key];
  return ['cash','grain','heal','rescue'].includes(def.kind)||def.kind==='trade'&&def.value==='buy'||
   def.kind==='recruit'&&pick.recruitMode==='reserve';
 };
 let reserve=false,discretionary=false;
 for(const manpower of [0,20000]){
  Object.assign(city,{manpower,gold:15000,grain:16000,wounded:500});
  const before=campaign.serializeCampaign(s);
  withPlanningQueries(s,()=>{
   for(const direction of Object.keys(DIRECTIONS)){
    const job={cityId:city.id,officerId:city.units[0].id,direction,lastKey:null,failures:0};
    const all=actionCandidates(s,job),expected=all.filter(essential);
    reserve||=expected.some(p=>p.recruitMode==='reserve');
    discretionary||=all.length>expected.length;
    assert.deepEqual(actionCandidates(s,job,{essentialOnly:true}),expected,direction);
    assert.deepEqual(actionCandidates(s,job),all);
   }
  });
  assert.equal(campaign.serializeCampaign(s),before);
 }
 assert.ok(reserve&&discretionary);
});

test('candidate and budget previews share actual obligations and release caches even after an interruption',()=>{
 const s=campaign.newCampaign(81,'guandu-200','cao');
 const city=s.cities.find(c=>c.id==='xuchang');
 const job={cityId:city.id,direction:'agriculture',officerId:city.units[0].id,lastKey:null,failures:0};
 const before=campaign.serializeCampaign(s);
 const base=cityGoldCommitment(s,city),available=domesticWorkBudget(s,city,job);
 const candidates=actionCandidates(s,job,{preview:true});
 const budget=cityBudget(s,city);
 assert.ok(candidates.length);
 assert.throws(()=>withPlanningQueries(s,()=>{
  const copy=cityGoldCommitment(s,city);
  assert.deepEqual(copy,base);
  copy.payroll.gold=-1;
  copy.orders.length=0;
  actionCandidates(s,job,{preview:true})[0].cost=-1;
  assert.deepEqual(withPlanningQueries(s,()=>actionCandidates(s,job,{preview:true})),candidates);
  assert.deepEqual(cityGoldCommitment(s,city),base);
  assert.deepEqual(domesticWorkBudget(s,city,job),available);
  assert.deepEqual(cityBudget(s,city),budget);
  throw Error('cancel preview');
 }),/cancel preview/);
 assert.equal(campaign.serializeCampaign(s),before);
 city.budget.goldReserve=base.goldBuffer+100;
 assert.equal(cityGoldCommitment(s,city).goldBuffer,base.goldBuffer+100);
});

test('unobserved enemy stores stay private even when the underlying stock changes',()=>{
 const s=campaign.newCampaign(203,'guandu-200','cao');
 const enemy=s.cities.find(c=>c.owner!=='cao'&&c.owner!=='neutral'&&c.grain>0&&!cityVisible(s,c.id));
 assert.ok(enemy,'scenario needs an unseen enemy city with grain');
 const report=()=>intelligenceWorld(s).cities.find(c=>c.id===enemy.id);
 const before=structuredClone(report());
 assert.equal(before.owner,enemy.owner);
 assert.equal(before.grain,null);
 enemy.grain--;
 assert.deepEqual(report(),before);
});

test('a mid-turn start gives one planning opportunity and respects the next calendar boundary',()=>{
 const {daysPerTurn}=CAMPAIGN_TIME,start=daysPerTurn+3,end=2*daysPerTurn;
 assert.equal(isCampaignPlanningDay(start-1,start),false);
 for(let day=start;day<=end;day++){
  assert.equal(isCampaignPlanningDay(day,start),day===start);
  assert.equal(nextCampaignPlanningDay(day),end+1);
  assert.equal(isCampaignTurnEnd(day),day===end);
  assert.deepEqual(campaign.calendar({campaign:{day}}),{day,turn:2,dayInTurn:day-daysPerTurn});
 }
 assert.equal(isCampaignPlanningDay(end+1,start),true);
 assert.deepEqual(campaign.calendar({campaign:{day:end+1}}),{day:end+1,turn:3,dayInTurn:1});
});

test('player and faction orders use the same expedition rules and queries do not mutate the world',()=>{
 const player=campaign.newCampaign(81,'guandu-200','cao');
 const city=player.cities.find(c=>c.id==='xuchang');
 const ids=city.units.filter(u=>u.troops>0).slice(0,2).map(u=>u.id);
 assert.equal(ids.length,2);
 const order={kind:'expedition',cityId:city.id,target:'chenliu',policy:'auto',
  officerIds:ids,leader:ids[0],advisor:ids[1]};
 const initial=campaign.serializeCampaign(player);
 assert.ok(campaign.expeditionError(player,{...order,leader:'absent'}));
 assert.equal(campaign.expeditionError(player,order),null);
 assert.ok(campaign.findCampaignRoute(player,city.id,order.target,'cao')?.length);
 assert.equal(campaign.serializeCampaign(player),initial);
 const faction=structuredClone(player),grain=city.grain;
 const direct=requestStrategicOrder(player,order,'now');
 const scheduled=requestFactionOrder(faction,'cao',order,'now',true);
 assert.ifError(direct.error);
 assert.ifError(scheduled.error);
 assert.equal(player.armies.length,1);
 assert.equal(campaign.serializeCampaign(player),campaign.serializeCampaign(faction));
 const army=player.armies[0],departed=campaign.serializeCampaign(player);
 assert.ok(army.supply>0);
 assert.equal(player.cities.find(c=>c.id===order.cityId).grain+army.supply,grain);
 assert.ok(campaign.dailyConsumption(player,army)>0);
 assert.ok(campaign.supplyConnection(player,army));
 assert.ok(Number.isFinite(strategicTravelDays(player,army,army.route)));
 assert.equal(campaign.serializeCampaign(player),departed);
});
