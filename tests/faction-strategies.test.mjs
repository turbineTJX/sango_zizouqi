import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {setFactionStrategies,factionStrategicProfile,estimateStrategicEnemy,planStrategicAI} from '../strategic-ai.mjs';
import {FACTION_STRATEGIES,capturePreference,frontierPreference,committedAssaultHolds} from '../ai-policy/faction-methods.mjs';
import {planningFront} from './helpers/strategic-planning.mjs';
import {updateVision} from '../strategic-vision.mjs';

const ids=Object.keys(FACTION_STRATEGIES);
test('只可在开局给电脑指定打法，不改变情报、资源、命令、随机状态或君主判断力',()=>{
 const s=newCampaign(123,'guandu-200','cao');
 const before=serializeCampaign(s),profile=factionStrategicProfile(s,'yuan');
 assert.throws(()=>setFactionStrategies(s,{yuan:'guard',cao:'link'}));
 assert.throws(()=>setFactionStrategies(s,{yuan:'constructor'}));
 assert.equal(serializeCampaign(s),before);
 const estimate=estimateStrategicEnemy(s,'yuan','ye',12345);
 for(const strategy of ids){
  const game=validateCampaign(JSON.parse(before));
  setFactionStrategies(game,{yuan:strategy});
  const saved=validateCampaign(JSON.parse(serializeCampaign(game)));
  const current=factionStrategicProfile(saved,'yuan');
  assert.equal(current.approach,strategy);
  assert.equal(current.judgment,profile.judgment);
  assert.equal(current.errorBound,profile.errorBound);
  assert.equal(estimateStrategicEnemy(saved,'yuan','ye',12345),estimate);
  saved.campaign.ai.factions.yuan=JSON.parse(before).campaign.ai.factions.yuan;
  assert.deepEqual(JSON.parse(serializeCampaign(saved)),JSON.parse(before));
 }
 s.campaign.ai.factions.yuan.approach='作弊';
 assert.throws(()=>validateCampaign(JSON.parse(serializeCampaign(s))));
});

test('同一批可行目标中，抢攻选近城、稳守选低损、连城选通路，均衡保留原分',()=>{
 const goals=[
  {assaultDays:3,canDepartNow:true,retainsGarrison:false,offensiveEvaluation:{estimatedLosses:400}},
  {assaultDays:22,canDepartNow:true,retainsGarrison:true,offensiveEvaluation:{estimatedLosses:30}},
  {assaultDays:24,canDepartNow:false,retainsGarrison:false,offensiveEvaluation:{estimatedLosses:350},victoryValue:{connection:12,corridor:10}}
 ].map(g=>({...g,forces:{troops:1000}}));
 assert.deepEqual(ids.sort(),['balanced','guard','link','rush']);
 for(const [id,i] of [['rush',0],['guard',1],['link',2]]){
  const scores=goals.map(g=>capturePreference(id,g));
  assert.ok(scores.every(Number.isFinite));
  assert.ok(scores.every((x,j)=>j===i||x<scores[i]));
 }
 assert.ok(goals.every(g=>capturePreference('balanced',g)===0));
 assert.ok(frontierPreference('rush',{},3)>frontierPreference('rush',{},20));
 assert.ok(frontierPreference('link',{connection:12},5)>frontierPreference('link',{},5));
});

test('未出动的城内援兵只允许一次小幅偏差，实际援军、断粮、陈旧情报与整补缺口仍会止损',()=>{
 const facts={approach:'balanced',ratio:1.187,required:1.2,allMarching:true,fresh:true,previousRelief:1200,
  opposition:{reinforcementPower:1200,contestingPower:0,reinforcements:[{kind:'city'}]},
  recovery:{feasible:true,currentCoverage:.47,projectedCoverage:1.035},lossShare:.46};
 assert.equal(committedAssaultHolds(facts),true);
 for(const change of [{approach:'guard'},{ratio:1.15},{lossShare:.6},{fresh:false},{allMarching:false},
  {previousRelief:300},{recovery:{...facts.recovery,feasible:false}},{opposition:{...facts.opposition,contestingPower:1}},
  ...['approaching','field'].map(kind=>({opposition:{...facts.opposition,reinforcements:[{kind}]}}))])
  assert.equal(committedAssaultHolds({...facts,...change}),false);
});

test('两路攻向最后据点的在途容差仍要求整补充足、无增援、各路持续前进',()=>{
 const facts={approach:'balanced',ratio:1.19,required:1.2,allMarching:true,fresh:true,jointFinalAssault:true,previousRelief:0,
  opposition:{reinforcementPower:0,contestingPower:0,reinforcements:[],lateArrivals:[]},
  recovery:{feasible:true,currentCoverage:1.2,projectedCoverage:1.8},lossShare:.45};
 const original=structuredClone(facts);
 assert.ok(committedAssaultHolds(facts));
 assert.deepEqual(facts,original);
 for(const change of [{approach:'guard'},{jointFinalAssault:false},{ratio:1.12},{allMarching:false},{fresh:false},{lossShare:.6},
  {recovery:{...facts.recovery,currentCoverage:.9}},{recovery:{...facts.recovery,projectedCoverage:1.4}},
  {recovery:{...facts.recovery,feasible:false}},{opposition:{...facts.opposition,lateArrivals:[{kind:'city'}]}},
  {opposition:{...facts.opposition,contestingPower:1}},{opposition:{...facts.opposition,reinforcementPower:1,reinforcements:[{kind:'approaching'}]}}])
  assert.equal(committedAssaultHolds({...facts,...change}),false,JSON.stringify(change));
});

test('各打法均执行合法出兵、旬内不重选、已知压倒性增兵时停止进攻',()=>{
 for(const strategy of ids){
  const {s,target}=planningFront();
  setFactionStrategies(s,{yuan:strategy});
  planStrategicAI(s);
  const p=s.campaign.ai.plans.find(p=>p.faction==='yuan');
  assert.equal(p?.phase,'attack',strategy);
  assert.throws(()=>setFactionStrategies(s,{yuan:'rush'}));
  const revision=s.campaign.ai.factions.yuan.strategy.revision;
  target.units.forEach(u=>u.troops=100000);
  s.campaign.day++;updateVision(s);planStrategicAI(s);
  assert.equal(p.phase,'attack',strategy);
  assert.equal(s.campaign.ai.factions.yuan.strategy.revision,revision);
  s.campaign.day=11;s.turn=2;updateVision(s);planStrategicAI(s);
  assert.equal(p.phase,'cancelled',strategy);
 }
});
