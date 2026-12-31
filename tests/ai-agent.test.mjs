import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,mkdir,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RULES} from '../scripts/ai-validation/rules.mjs';
import {makePlan,checkPlan,baselineBlockers,agentRoute} from '../scripts/ai-validation/agent.mjs';
import {dailySummary,observeDay,retainedCities,windowSignals} from '../scripts/ai-validation/observations.mjs';
import {initialize,listAgentSessions,main,runTask,runWorker} from '../scripts/ai-validation/cli.mjs';
import {sha,writeJSON,readJSON,verifySnapshot} from '../scripts/ai-validation/storage.mjs';

test('daily diagnostics bind current scenario and two fresh independent seeds before results',()=>{
 const s={champion:{hash:'first'},judge:{hashes:{'scripts/ai-validation/cases/extra.mjs':'a','tests/extra.test.mjs':'b'}}};
 const args={case:'extra',scenario:'coalition-190',turns:'2',seed:'777'};
 const plan=makePlan(args,s);
 assert.deepEqual(plan.windows.map(x=>x.scenario),RULES.scenarios);
 assert.equal(new Set([...RULES.developmentSeeds,777,...plan.windows.map(w=>w.seed)]).size,5);
 assert.deepEqual(plan.origin,{scenario:args.scenario,turns:2,seed:777});
 assert.equal(plan.probes.length,RULES.daily.probes.length+1);
 checkPlan(plan,{});checkPlan(plan,args);
 for(const bad of [{scenario:'guandu-200'},{seed:'778'},{turns:'3'},{case:'unregistered'}])
  assert.throws(()=>checkPlan(plan,bad));
 for(const bad of [{case:'../escape'},{case:'missing'},{turns:'100'},{seed:'1.5'},{test:'unchecked'}])
  assert.throws(()=>makePlan(bad,s));
});

test('the agent gives daily failures priority and enters historical research only on request',()=>{
 assert.equal(agentRoute([],{}),'diagnosed');
 assert.equal(agentRoute([],{tier:'strategy'}),'strategy');
 assert.equal(agentRoute([],{review:'checked'},'strategy'),'strategy');
 assert.equal(agentRoute(['supply'],{}),'repair');
 assert.equal(agentRoute(['supply'],{tier:'strategy'}),'blocked');
 assert.equal(agentRoute(['defense'],{},'strategy'),'blocked');
 assert.throws(()=>agentRoute([],{tier:'efficiency'}));
});

test('the agent can explore and resume a strategy without forging a repair or starting a long validation',async t=>{
 const scratch=resolve('.local');
 await mkdir(scratch,{recursive:true});
 const root=await mkdtemp(join(scratch,'agent-strategy-fixture-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'scripts/ai-validation'),{recursive:true});
 await writeFile(join(root,'strategic-ai.mjs'),'// fixture');
 const worker=`import {readFile,writeFile} from 'node:fs/promises';
 import {join} from 'node:path';
 const t=JSON.parse(await readFile(process.argv[2],'utf8'));
 const r={status:'passed',kind:t.kind,key:t.caseId+'-'+t.seed,checks:{guard:true},failures:[]};
 if(t.kind==='campaign'){
  if(t.throughTurn!==1)throw Error('Long campaign');
  await writeFile(join(t.out,'campaign-save.json'),'{}');
  Object.assign(r,{key:t.scenario+'-'+t.seed,seed:t.seed,scenario:t.scenario,turns:1,daily:{},history:[],metrics:{},troopExposure:100,dayP95Ms:1});
 }
 await writeFile(join(t.out,'result.json'),JSON.stringify(r));`;
 for(const file of ['worker','repair-worker'])await writeFile(join(root,'scripts/ai-validation/'+file+'.mjs'),worker);
 const {session}=await initialize({root});
 const run=(...args)=>main(['agent','--session='+session,...args]);
 assert.equal((await run()).state,'diagnosed');
 const edit=await run('--tier=strategy','--hypothesis=front only when safe');
 assert.equal(edit.state,'edit');
 assert.equal(edit.tier,'strategy');
 assert.equal((await run()).editRoot,edit.editRoot);
 await writeFile(join(edit.editRoot,'strategic-ai.mjs'),'// fixture change');
 const result=await run('--review=fixture');
 assert.equal(result.state,'explored');
 assert.equal(result.decision.promotable,false);
 assert.equal(result.decision.history.length,RULES.scenarios.length);
 assert.equal((await run()).report,result.report);
 const next=await run('--tier=strategy','--hypothesis=other opportunity');
 assert.equal(next.state,'edit');
 assert.equal(next.candidates,2);
 assert.equal(next.deadline,result.deadline);
 assert.equal(await readFile(join(root,'strategic-ai.mjs'),'utf8'),'// fixture');
 assert.equal((await main(['status','--session='+session])).workspaceChanged,false);
 await writeFile(join(root,'battle-ai.mjs'),'// new battle system');
 assert.equal((await main(['status','--session='+session])).workspaceChanged,true);
 assert.equal((await run()).state,'workspace-changed');
});

test('unrelated baseline errors and missing imports block proposals, a reproduced assertion remains repairable',()=>{
 const probes=[{test:'guard',failures:['weakWall']}],failure={file:'tests/guard.test.mjs',name:'weakWall',causeCode:'ERR_ASSERTION'};
 const result={status:'failed',failures:[failure],missing:[failure],diagnostics:[],skipped:[]};
 assert.deepEqual(baselineBlockers(result,probes),[]);
 const parent={file:failure.file,name:'wall tests',failureType:'subtestsFailed'};
 assert.deepEqual(baselineBlockers({...result,failures:[failure,parent],missing:[parent,{file:failure.file,name:'*'}]},probes),[]);
 for(const change of [{failures:[failure,{...failure,name:'unrelated'}]},{failures:[{...failure,causeCode:'ERR_MODULE_NOT_FOUND'}]},
   {failures:[parent]},{failures:[]},{missing:[{...failure,name:'other'}]},{diagnostics:['import error']},
   {skipped:[failure]},{failures:[{...failure,name:'guard.test.mjs'}]},{failures:[{...failure,file:'tests/other.test.mjs'}]}])
  assert.ok(baselineBlockers({...result,...change},probes).length);
 assert.ok(baselineBlockers(result,[]).length);
});

test('the actual mechanism worker distinguishes a failed subtest from an unrelated failure in the same file',async()=>{
 const root=await mkdtemp(join(tmpdir(),'sango-agent-worker-')),fixture='tests/guard.test.mjs';
 const worker=fileURLToPath(new URL('../scripts/ai-validation/worker.mjs',import.meta.url));
 const taskFile=join(root,'task.json');
 await writeJSON(taskFile,{kind:'mechanisms',source:root,out:root,smoke:false});
 await writeFile(join(root,'ai-decision-tests.mjs'),"export const AI_DECISION_TESTS={defense:[{file:'tests/guard.test.mjs',name:'guard'}]}");
 await writeFile(join(root,'player-ai-decisions.mjs'),"export const PLAYER_AI_DECISIONS={defense:{}}");
 await mkdir(join(root,'tests'));
 for(const path of [...RULES.repair.requiredTests,...RULES.daily.probes.map(p=>'tests/'+p.test+'.test.mjs'),'tests/opening-formations.test.mjs'])
  await writeFile(join(root,path),"import test from 'node:test';test('other coverage',()=>{});");
 const sample="import test from 'node:test';import assert from 'node:assert/strict';test('guard',async t=>{await t.test('weakWall',()=>assert.equal(false,true))});";
 for(const other of ['', "test('unexpected',()=>assert.fail('another failure'));"]){
  await writeFile(join(root,fixture),sample+other);
  const receipt=await runWorker({worker,taskFile,cwd:root,timeoutMs:30000,logPath:join(root,'run.log')});
  assert.equal(receipt.status,'failed');
  const report=await readJSON(join(root,'result.json'));
  assert.ok(report.failures.some(f=>f.name==='weakWall' && f.causeCode==='ERR_ASSERTION'));
  const blockers=baselineBlockers(report,[{test:'guard',failures:['weakWall']}]);
  assert.deepEqual(blockers.map(f=>f.name),other?['unexpected']:[]);
 }
});

test('retention restarts at the last ownership change and excludes neutral occupation',()=>{
 const events=[{day:1,from:'a',to:'b',city:'x'},{day:3,from:'b',to:'a',city:'x'},{day:19,from:'a',to:'b',city:'x'},
  {day:2,from:'neutral',to:'b',city:'y'},{day:3,from:'b',to:'neutral',city:'z'}];
 const owners={x:'b',y:'b',z:'neutral'};
 assert.deepEqual(retainedCities(events,owners,21),[]);
 assert.deepEqual(retainedCities(events,owners,29),[events[2]]);
 assert.deepEqual(retainedCities(events,{...owners,x:'a'},29),[]);
});

test('daily trace counts each launch and phase once, separates cargo from idle personnel and records actual causes',()=>{
 const acc={trace:{reviews:[],hunger:[],departures:{},arrears:{},planTrace:[]},plans:{}};
 const p={id:7,phase:'attack',reason:'advance',tasks:[{id:'assault',refs:['army:a1']}]};
 const s={cities:[{id:'x',owner:'a',hunger:1,payroll:{arrears:5}}],armies:[{id:'a1',faction:'a'}],
  campaign:{ai:{plans:[p],decisions:[{day:1,kind:'transfer'}]},domestic:{assignments:[]},
   idle:[{destination:'x',cargo:{grain:0}},{destination:'x',cargo:{grain:5}}]}};
 observeDay(acc,s,1);observeDay(acc,s,2);
 p.phase='cancelled';p.reason='supply';s.cities[0].hunger=0;
 observeDay(acc,s,3);
 const summary=dailySummary(acc.trace);
 assert.deepEqual(summary.reviews,[{day:1,assignments:0,transports:1,decisions:1}]);
 assert.equal(summary.hungerDays,2);assert.equal(summary.departures,1);assert.equal(summary.arrearsCities,1);
 assert.equal(summary.cancellations,1);assert.equal(summary.inspect.at(-1).reason,'supply');
 assert.equal(acc.trace.planTrace.length,2);
 assert.deepEqual(windowSignals({metrics:{startDay:11,cityHungerDays:1,armyHungerDays:2,newDepartures:2},
  battleStarts:[{startedDay:1},{startedDay:15,banditCampId:'camp'},{startedDay:14}],
  daily:[{day:11,transports:1},{day:12,transports:4}],captures:[{from:'neutral',to:'a'}]}),
  {battle:1,transport:1,departure:2,capture:0,hunger:3});
});

test('a fresh agent can find a saved session and re-freeze without resetting budget counters',async()=>{
 const root=await mkdtemp(join(tmpdir(),'sango-agent-budget-'));
 await writeFile(join(root,'strategic-ai.mjs'),'// fixture\n');
 assert.deepEqual((await listAgentSessions(root)).sessions,[]);
 const {session}=await initialize({root,out:join(root,'.local','ai-iterations','previous')});
 const s=await readJSON(join(session,'session.json'));
 Object.assign(s.round,{candidates:4,rejections:2});
 await writeJSON(join(session,'session.json'),s);
 await writeJSON(join(session,'agent.json'),{state:'paused',updatedAt:new Date().toISOString()});
 const before=await listAgentSessions(root);
 assert.equal(before.sessions.length,1);
 assert.equal(before.sessions[0].path,session);
 assert.equal(before.sessions[0].running,false);
 const next=await initialize({root,out:join(root,'.local','ai-iterations','new'),continueBudget:session});
 assert.deepEqual((await readJSON(join(next.session,'session.json'))).round,s.round);
 s.round.deadline=1;await writeJSON(join(session,'session.json'),s);
 await assert.rejects(initialize({root,out:join(root,'.local','late'),continueBudget:session}),/exhausted/);
});

test('frozen renderer dependency, live status, registered retries and immutable evidence work together',async()=>{
 const root=await mkdtemp(join(tmpdir(),'sango-agent-')),file='vendor/pixi/pixi.mjs';
 await mkdir(join(root,'vendor/pixi'),{recursive:true});await writeFile(join(root,file),'// fixture');
 await mkdir(join(root,'scripts/ai-validation'),{recursive:true});
 await writeFile(join(root,'scripts/ai-validation/worker.mjs'),"import {writeFileSync} from 'node:fs';writeFileSync(process.argv[2].replace('task.json','result.json'),JSON.stringify({status:'passed'}))");
 const {session}=await initialize({root}),{judge}=await readJSON(join(session,'session.json'));
 assert.ok(judge.hashes[file]);
 await writeJSON(join(session,'active.lock'),{pid:process.pid});
 const status=await main(['status','--session='+session]);
 assert.equal(status.running,true);assert.equal(status.candidates.length,0);
 const out=join(session,'probe'),task={id:'demo',source:judge.root,sourceHash:judge.hash,out};
 const params={task,source:judge,judge,progress:()=>{},deadline:Date.now()+10000};
 assert.equal((await runTask({...params,deadline:0})).status,'pending');
 await writeJSON(join(out,'receipt.json'),{status:'budget-exhausted',sourceHash:judge.hash,judgeHash:judge.hash,
  taskHash:sha(JSON.stringify(task)),evidenceHashes:{}});
 const done=await runTask(params);
 assert.equal(done.status,'passed');
 assert.deepEqual(await runTask({...params,deadline:0}),done);
 const result=join(out,'result.json');
 assert.equal(sha(await readFile(result)),done.evidenceHashes['result.json']);
 await writeFile(result,'{}');
 await assert.rejects(runTask(params),/Evidence changed/);
 await writeFile(join(judge.root,file),'// modified');await assert.rejects(verifySnapshot(judge),/Frozen/);
});
