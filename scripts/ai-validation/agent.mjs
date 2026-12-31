import assert from 'node:assert/strict';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {RULES} from './rules.mjs';
import {atomic,changes,exists,fingerprint,readJSON,sha,writeJSON} from './storage.mjs';
import {executeRepair,registerRepair} from './repair.mjs';

const slug = /^[a-z][a-z0-9-]{0,63}$/;
const caseFile = id => 'scripts/ai-validation/cases/'+id+'.mjs';
const testFile = id => 'tests/'+id+'.test.mjs';
const progress = message => console.error(message);

export function makePlan(args, s) {
  const probes = [...RULES.daily.probes];
  if (args.case) {
    const id = args.case, test = args.test || id;
    assert.match(id,slug); assert.match(test,slug);
    assert.ok(s.judge.hashes[caseFile(id)] && s.judge.hashes[testFile(test)], 'Freeze both the probe and its regression test before starting');
    assert.ok(!probes.some(p => p.id === id), 'This case is already included');
    probes.push({id,test,label:id});
  } else assert.ok(!args.test,'--test requires --case');
  const origin = {...RULES.daily.origin};
  if (args.scenario) { assert.match(args.scenario,slug); origin.scenario=args.scenario; }
  if (args.seed !== undefined) origin.seed=Number(args.seed);
  if (args.turns !== undefined) origin.turns=Number(args.turns);
  assert.ok(Number.isInteger(origin.seed) && origin.seed >= 0 && origin.seed <= 0xffffffff);
  assert.ok(Number.isInteger(origin.turns) && origin.turns >= 1 && origin.turns <= 6,'Daily diagnosis covers 1 to 6 turns');
  const used = new Set([...RULES.developmentSeeds,origin.seed]);
  const windows = RULES.scenarios.map(scenario => {
    let seed;
    do { seed=randomBytes(4).readUInt32LE(); } while (used.has(seed));
    used.add(seed);
    return {scenario,seed,turns:1};
  });
  return {baseline:s.champion.hash,probes,origin,windows};
}

export function checkPlan(plan,args) {
  for (const k of ['scenario','seed','turns']) if (args[k] !== undefined)
    assert.equal(String(plan.origin[k]),args[k],'Cannot replace the registered '+k);
  if (args.case || args.test) assert.ok(plan.probes.some(p => p.id===args.case && p.test===(args.test||args.case)), 'Cannot replace the registered probe');
}

async function checkpoint(path, s, data) {
  const now = Date.now(), round=s.round;
  const record={...data,session:path,version:RULES.version,champion:s.champion.hash,
    resumeArgs:['agent','--session='+path],budgetParent:s.budgetParent,
    round:round.number,deadline:new Date(round.deadline).toISOString(),remainingSeconds:Math.max(0,Math.floor((round.deadline-now)/1000)),
    candidates:round.candidates,rejections:round.rejections,updatedAt:new Date(now).toISOString(),
    objective:RULES.objectiveMetrics[0],guardrails:RULES.guardrails,
    scope:data.tier==='strategy'?'日常检查通过后的历史取向探索。开发样本不允许采用，未验收完整可玩性或自然统一。':
      '日常诊断和行为修复。全局收益、历史符合率、可玩性和自然统一均未评估。'};
  await writeJSON(join(path,'agent.json'),record);
  const lines=['# 战略 AI 迭代交接','',record.scope,'','当前状态 '+record.state,'下一步 '+record.next,
    '本轮截止 '+record.deadline+'，已登记 '+record.candidates+' 个候选，连续未通过 '+record.rejections+' 次。',
    '当前基线 '+record.champion,'先保护正常行为，再比较共同可选的历史方向。空转、缺粮、计划完成和保城不提供晋级分数。',
    ...(record.observation?.history||[]).map(h=>'- 第'+h.day+'日 '+h.lord+' '+h.action+' '+h.base+' → '+h.target+'，可比选项 '+h.options.length+' 项。'),'',...(record.editRoot?['候选目录 '+record.editRoot]:[]),
    ...(record.report?['验证报告 '+record.report]:[]),
    ...(record.observation?['自然局逐日记录 '+record.observation.trace,
      '出征 '+record.observation.departures+' 次，缺粮 '+record.observation.hungerDays+' 单位日，欠俸 '+record.observation.arrearsCities+' 城，取消计划 '+record.observation.cancellations+' 项。']:[]),
    ...record.history.map(h=>'- '+h.id+' · '+(h.status||'待验证')+' · '+h.hypothesis+(h.report?' · '+h.report:'')),'',
    ...record.jobs.map(j=>'- '+j.id+' · '+j.status+' · '+j.directory),
    ...record.probes.map(p=>'- '+p.label+' · '+p.count+' 项 · '+(p.failures.join('、')||'全部通过')),
    '', '详细证据、自然局记录及未通过原因见同目录 agent.json。'];
  await atomic(join(path,'current.md'),lines.join('\n')+'\n');
  return record;
}

function diagnosisTasks(path,plan,source) {
  const root=join(path,'diagnosis');
  const task=(id,body)=>({id,source:source.root,sourceHash:source.hash,out:join(root,id),...body});
  const sample=(id,{scenario,seed,turns})=>task(id,{kind:'campaign',scenario,seed,throughTurn:turns,previous:null});
  return [sample('origin',plan.origin),...plan.windows.map((w,i)=>sample('guard-'+i,w)),
    ...plan.probes.map(p=>task('probe-'+p.id,{kind:'diagnosis',casePath:join(source.root,caseFile(p.id))})),
    task('mechanisms',{kind:'mechanisms',smoke:false})];
}

export function baselineBlockers(result, probes) {
  if (result?.status==='passed') return [];
  // A failing named behavior may itself be the defect. Never whitelist a
  // broken import, a missing test, a skipped check or an unrelated failure.
  const failures = result?.failures || [];
  if (!failures.length || result.skipped?.length || result.diagnostics?.length)
    return ['mechanisms-incomplete'];
  const matched = new Set(failures.filter(f=>f.causeCode==='ERR_ASSERTION' &&
    probes.some(p=>testFile(p.test)===f.file && p.failures.includes(f.name))));
  const coveredFiles = new Set([...matched].map(f=>f.file));
  const blocked = failures.filter(f=>!matched.has(f) &&
    !(f.failureType==='subtestsFailed' && coveredFiles.has(f.file)));
  for (const missing of result.missing || []) {
    // '*' means no passing test in the file. All checks may have genuinely failed.
    if (missing.name==='*' ? !coveredFiles.has(missing.file) :
      !failures.some(f=>f.file===missing.file && f.name===missing.name)) blocked.push(missing);
  }
  return blocked;
}

export function agentRoute(failed, args, activeTier) {
  assert.ok(!args.tier || ['strategy','repair'].includes(args.tier), 'Unknown candidate tier');
  if (failed.length) return args.tier === 'strategy' || activeTier === 'strategy' ? 'blocked' : 'repair';
  if (activeTier === 'strategy' || args.tier === 'strategy') return 'strategy';
  return 'diagnosed';
}

export async function agent(path,args,api,started) {
  const seconds=Number(args.seconds??RULES.budgetHours*3600);
  assert.ok(Number.isFinite(seconds)&&seconds>0,'Supply a positive --seconds value');
  let s=await api.loadSession(path);
  const deadline=Math.min(s.round.deadline,started+seconds*1000);
  const plan=s.agentPlan || makePlan(args,s);
  if (!s.agentPlan) {
    assert.ok(!s.candidates.length,'Start the agent in a fresh session');
    s.agentPlan=plan; s.agentPlanHash=sha(JSON.stringify(plan));
    await writeJSON(join(path,'session.json'),s);
  }
  assert.equal(s.agentPlanHash,sha(JSON.stringify(plan)),'Registered diagnostic inputs changed');
  checkPlan(plan,args);
  const info={jobs:[],probes:[],history:s.candidates.map(id=>({id}))};
  const finish=(state,next,extra={})=>checkpoint(path,s,{...info,...extra,state,next});
  const again='用相同会话重新运行 ai:agent，复用已完成回执。';
  const paused=()=>Date.now()>=s.round.deadline
    ?finish('budget-exhausted','等待明确的新一轮授权，保留现有输入。')
    :finish('paused',again);
  for (const row of info.history) {
    const dir=join(path,'candidates',row.id);
    const proposal=await api.readProposal(path,row.id);
    Object.assign(row,{hypothesis:proposal.hypothesis,tier:proposal.tier});
    const stage=proposal.tier==='repair'?'repair':await exists(join(dir,'validation','report.json'))?'validation':'smoke';
    const report=join(dir,stage,'report.json');
    if(await exists(report)){
      const {decision}=await readJSON(report);
      Object.assign(row,{report,stage,status:decision.status,reasons:decision.reasons});
    }
  }
  if(s.adoptions.length) {
    const saved=join(path,'agent.json');
    if(await exists(saved)){
      const previous=await readJSON(saved);
      if(previous.state==='adopted'&&previous.champion===s.champion.hash)return previous;
    }
    return finish('adopted','已本机采用。复核差异和相关行为后按仓库流程交付。',{adoption:s.adoptions.at(-1),report:info.history.at(-1)?.report});
  }
  assert.equal(s.champion.hash,plan.baseline,'Agent baseline changed');
  if(Date.now()>=deadline)return paused();
  const drift=changes(s.champion,await fingerprint(s.workspace));
  if(drift.length)return finish('workspace-changed','保留候选。核对并行修改，按原剩余预算重新冻结。',{drift});
  const tasks=diagnosisTasks(path,plan,s.champion);
  const origin=tasks[0],guards=tasks.slice(1,1+plan.windows.length);
  for(const task of tasks) {
    const probe=plan.probes.find(p=>'probe-'+p.id===task.id);
    if(probe)task.input={path:join(origin.out,'campaign-save.json'),sha256:info.jobs[0].saveHash};
    const job={id:task.id,status:'running',directory:task.out};
    info.jobs.push(job);
    await finish('diagnosing','正在核对 '+task.id+'，中断后'+again);
    const r=await api.runTask({task,judge:s.judge,source:s.champion,deadline,progress,worker:probe?'repair-worker.mjs':'worker.mjs'});
    Object.assign(job,{status:r.status,elapsedMs:r.elapsedMs});
    if(!['passed','failed'].includes(r.status))return paused();
    const result=r.evidenceHashes['result.json']?await readJSON(join(task.out,'result.json')):null;
    if(task.kind==='mechanisms'){
      if(r.status!==result?.status)return finish('blocked','机制进程与检查结果不一致，请查看 run.log。');
      info.mechanisms=result;
      const blockers=baselineBlockers(result,info.probes);
      if(blockers.length)return finish('blocked','先处理基线的缺失依赖、测试错误或未配套复现的失败。',{blockers});
    } else if(r.status!=='passed'||result?.status!=='passed') {
      return finish('blocked','检查 '+task.id+' 的 run.log 和失败存档。',{error:result?.error});
    } else if(probe) {
      info.probes.push({...probe,caseFile:caseFile(probe.id),testFile:testFile(probe.test),count:Object.keys(result.checks).length,failures:result.failures,checks:result.checks});
    } else {
      assert.ok(!result.unified && result.turns===task.throughTurn && r.evidenceHashes['campaign-save.json']);
      Object.assign(job,{scenario:task.scenario,seed:task.seed,day:result.turns*10+1,saveHash:r.evidenceHashes['campaign-save.json']});
      if(task===origin) info.observation={...result.daily,history:result.history,trace:join(origin.out,'accumulator.json'),save:join(origin.out,'campaign-save.json')};
    }
  }
  const failed=info.probes.filter(p=>p.failures.length);
  if(Date.now()>=deadline)return paused();
  const last=s.candidates.at(-1);
  const rejected=last && await exists(join(path,'candidates',last,'non-improvement-counted.json'));
  let id=rejected?null:last;
  const route=agentRoute(failed,args,id && info.history.at(-1)?.tier);
  if(route==='blocked')return finish('blocked','日常行为仍有具名失败。先去掉 --tier=strategy，按失败现场修复。');
  if(route==='diagnosed')return finish('diagnosed','受控检查通过。复核 observation。若已授权探索历史决策，用 --tier=strategy 和 --hypothesis 登记可证伪的取舍及让步条件。');
  info.tier=route;
  if(route==='strategy') {
    assert.ok(!args.target,'Only a repair can target a failing probe');
    const previous=info.history.at(-1);
    if(id && args.hypothesis?.trim() && args.hypothesis!==previous.hypothesis) {
      assert.ok(previous.stage==='smoke' && (await readJSON(previous.report)).complete,'Finish the current development sample first');
      id=null;
    }
    if(!id) {
      if(!args.hypothesis?.trim())return finish('needs-hypothesis','说明哪些情形应体现历史取向，何时应因本局需要放弃。');
      if(s.round.candidates>=RULES.maximumCandidatesPerRound||s.round.rejections>=RULES.consecutiveRejectionsBeforeStop)
        return finish('stopped','已达到候选或连续失败上限，整理证据后停止。');
      assert.ok(!args.review && !info.history.some(row=>row.hypothesis===args.hypothesis),'Register a new hypothesis before editing');
      id='intent-'+(s.candidates.length+1);
      await api.propose(path,{id,tier:route,hypothesis:args.hypothesis});
      s=await api.loadSession(path);
      info.history.push({id,tier:route,hypothesis:args.hypothesis});
    }
  } else if(!id){
    if(s.round.candidates>=RULES.maximumCandidatesPerRound||s.round.rejections>=RULES.consecutiveRejectionsBeforeStop)
      return finish('stopped','已达到候选或连续失败上限，整理证据后停止。');
    const selected=args.target?failed.find(p=>p.id===args.target):failed[0];
    assert.ok(selected,'Select a reproduced --target');
    Object.assign(info,{target:selected.id,caseFile:caseFile(selected.id),expectedFailures:selected.failures});
    if(!args.hypothesis?.trim())return finish(rejected?'rejected':'needs-hypothesis','根据失败检查与原始记录写出可证伪假设，用相同命令加 --hypothesis="具体假设" 登记新候选。');
    assert.ok(!args.review,'Review only after editing the proposed candidate');
    assert.ok(!info.history.some(row=>row.hypothesis===args.hypothesis),'Use a new hypothesis after rejection');
    const repair='daily-'+plan.probes.findIndex(p=>p.id===selected.id);
    if(!s.repairs?.some(r=>r.id===repair)){
      await registerRepair(path,s,{id:repair,caseFile:caseFile(selected.id),
        checkNames:Object.keys(selected.checks),expectedFailures:selected.failures,
        tests:[...new Set([...RULES.repair.requiredTests,...plan.probes.map(p=>testFile(p.test))])],
        reproductionDirectory:origin.out,windows:guards.map(t=>({directory:t.out,days:RULES.repair.minimumDays}))});
    }
    id='fix-'+(s.candidates.length+1);
    await api.propose(path,{id,tier:'repair',repair,hypothesis:args.hypothesis});
    s=await api.loadSession(path);
    info.history.push({id,hypothesis:args.hypothesis});
  }
  const p=await api.readProposal(path,id),directory=join(path,'candidates',id);
  assert.equal(p.tier,route);
  Object.assign(info,{id,editRoot:p.editRoot,hypothesis:p.hypothesis});
  if(p.repair)Object.assign(info,{target:plan.probes.find(item=>caseFile(item.id)===p.repair.caseFile)?.id,caseFile:p.repair.caseFile,expectedFailures:p.repair.expectedFailures});
  if(!await exists(join(directory,'candidate.json'))){
    info.changedFiles=changes(p.baseline,await fingerprint(p.editRoot));
    if(!args.review?.trim()||!info.changedFiles.length)
      return finish('edit','仅在 editRoot 修改战略策略。核对差异后在相同命令加 --review="合法情报、守备、补给和共同规则复核说明"。');
    if(Date.now()>=deadline)return paused();
    await api.seal(path,{id,review:args.review});
  }
  if(Date.now()>=deadline)return paused();
  if(route==='strategy'){
    await finish('validating','仅运行开发样本。中断后'+again);
    if(Date.now()>=deadline)return paused();
    await api.execute(path,{id,stage:'smoke',deadline},progress);
    s=await api.loadSession(path);
    const report=join(directory,'smoke','report.json');
    const {decision,jobs,complete}=await readJSON(report);
    Object.assign(info,{report,decision,validation:jobs});
    Object.assign(info.history.at(-1),{report,status:decision.status,reasons:decision.reasons});
    if(decision.status==='rejected')return finish('rejected','先核对失败检查与现场。保留失败证据，勿采用。');
    if(!complete)return paused();
    return finish('explored','复核共同选择、缺测和反例。可按剩余额度用不同 --hypothesis 继续探索。仅在明确授权发布前数值迭代后才做独立验证。');
  }
  await finish('validating','按登记输入验证候选，中断后'+again);
  const output=await executeRepair(path,{id,deadline},{...api,progress});
  const {decision,jobs}=await readJSON(output.report);
  s=await api.loadSession(path);
  Object.assign(info,{report:output.report,decision,validation:jobs,adoption:output.adoption});
  Object.assign(info.history.at(-1),{report:output.report,status:decision.status,reasons:decision.reasons});
  if(output.adoption?.status==='adopted')return finish('adopted','已本机采用。复核影响与未覆盖情形后按仓库流程交付。');
  if(output.adoption)return finish('pending','保留通过的候选，先解决采用冲突。');
  if(jobs.some(j=>j.status==='failed')||jobs.every(j=>j.status==='passed')){
    const stopped=s.round.rejections>=RULES.consecutiveRejectionsBeforeStop||s.round.candidates>=RULES.maximumCandidatesPerRound;
    return finish(stopped?'stopped':'rejected',stopped?'已达到本轮上限，停止。':'检查失败任务及存档，提出不同假设后加 --hypothesis 开新候选。');
  }
  return paused();
}
