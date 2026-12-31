import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtemp} from 'node:fs/promises';
import {chooseDirection,eligible,evaluateDirections,compare,synthesizeDirections} from '../scripts/ai-validation/historical-search.mjs';
import {observeFront,replayDirection} from '../scripts/ai-validation/discovery-scenes.mjs';
import {discover,studyPlan,evidenceStatus} from '../scripts/ai-validation/discovery.mjs';
import {historicalHouse} from '../scripts/compare-historical-arc.mjs';
import {newCampaign} from '../strategic-campaign.mjs';
import {RULES} from '../scripts/ai-validation/rules.mjs';

const plan={order:['theatre','region']};
const choice=(days,theatre,region)=>({base:'home',days,safe:true,
  signals:{theatre,region,ties:0,province:0,links:1,seat:1,temperament:0}});
const input=()=>({current:0,historical:true,committed:false,allowance:10,traits:{ambitious:false},
  choices:[choice(5,0,1),choice(15,1,0)]});

test('within the feasible set a ruler can choose a more distant historical front',()=>{
  const q=input();
  assert.equal(chooseDirection(q,plan),1);
  for(const flags of [{historical:false},{committed:true}])assert.equal(chooseDirection({...q,...flags},plan),0);
  for(const change of [{days:16},{safe:false},{base:'different'}]){
    const other=input();
    Object.assign(other.choices[1],change);
    assert.equal(chooseDirection(other,plan),0);
  }
  q.choices[0].safe=false;
  assert.deepEqual(eligible(q),[]);
  assert.equal(chooseDirection(q,plan),0);
});

test('a city name, a future result or a numerical reward cannot be a program instruction',()=>{
  const q=input();
  for(const key of ['utility','target','lordId','seed','labels','__proto__'])
    assert.throws(()=>chooseDirection(q,{order:[key]}));
  assert.throws(()=>chooseDirection(q,{when:'year',yes:['theatre'],no:['region']}));
  const before=chooseDirection(q,plan);
  q.choices[0].utility=99999;q.labels=[0];q.seed=1;
  assert.equal(chooseDirection(q,plan),before);
  q.choices[0].signals={...q.choices[1].signals};
  assert.equal(chooseDirection(q,plan),0);
});

test('synthesis discovers a ruler-dependent branch and excludes non-discriminating labels',()=>{
  const data=Array.from({length:10},(_,i)=>{
    const q=input();q.traits.ambitious=i>=5;
    return {input:q,labels:[Number(q.traits.ambitious)]};
  });
  const fitted=synthesizeDirections(data);
  assert.deepEqual(fitted,synthesizeDirections(structuredClone(data)));
  const program=fitted.find(c=>c.id==='conditional').program;
  const score=evaluateDirections([...data,{input:input(),labels:[]},{input:input(),labels:[0,1]}],program);
  assert.deepEqual([score.total,score.informative,score.matched,score.current,score.unsafe],[12,10,10,5,0]);
  assert.ok(compare({...score,unsafe:1},{...score,matched:0})>0);
});

test('programs are rechecked by the game dispatch, preserving the original world and the assigned scout',()=>{
  const s=newCampaign(417,'warlords-194',undefined,{allAI:true}),before=JSON.stringify(s);
  const sample=observeFront(s,'cao');
  assert.ok(sample && sample.input.choices.length>1);
  const sent=replayDirection(s,sample,sample.input.current);
  assert.equal(sent.officer,sample.officer);
  assert.equal(sent.orders,sample.orders);
  assert.ok(sent.days>0 && sent.paid>=0);
  assert.equal(JSON.stringify(s),before);
  assert.equal(historicalHouse('person-371'),historicalHouse('person-368'));
  assert.notEqual(historicalHouse('person-636'),historicalHouse('person-625'));
});

test('a count improvement on later examples cannot rescue an empty selection comparison',()=>{
  const fit={selection:[{unsafe:0,informative:0}]};
  const test={informative:2,current:1,matched:2,unsafe:0};
  assert.equal(evidenceStatus(fit,test),'insufficient');
  assert.equal(evidenceStatus(fit,{...test,unsafe:1}),'unsafe');
});

test('the frozen study reserves two slots once, checks daily behavior first and rejects reseeding or exhausted budgets',async()=>{
  const path=await mkdtemp(join(tmpdir(),'sango-direction-'));
  const s={round:{deadline:Date.now()+60000,rejections:0,candidates:6},judge:{hash:'study',root:path},candidates:[],adoptions:[]};
  const api={loadSession:async()=>s,runTask:async({task})=>{
    assert.equal(task.kind,'regressions');
    assert.ok(RULES.repair.requiredTests.every(f=>task.files.includes(f)));
    return {status:'pending'};
  }};
  const run=seed=>discover(path,{seed},api,Date.now());
  assert.equal((await run(417)).state,'paused');
  const result=await run(417);
  assert.equal(result.promotable,false);
  assert.equal(s.round.candidates,8);
  await assert.rejects(run(643),/redraw/);
  const {train,select,years}=studyPlan('study',417),all=[...train,...select,...years];
  assert.equal(new Set(all).size,all.length);
  s.discovery.years.push(190);
  await assert.rejects(run(417),/Registered study/);
  delete s.discovery;
  await assert.rejects(run(417),/budget/);
});
