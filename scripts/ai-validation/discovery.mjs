import assert from 'node:assert/strict';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {atomic,readJSON,writeJSON,sha} from './storage.mjs';
import {RULES} from './rules.mjs';

const scope='只检验编年开局的首个侦察方向。下期同家领地是事后参照，不能据此证明历史动机、战争结果或整局还原度。';
const conditions={ambitious:'进取心较强',cautious:'进取心较弱',loyal:'重视交情',smallDomain:'领地不超过两城'};
const cues={theatre:'当前立足点可达的编年方向',region:'君主根据地',ties:'与对方主君疏远',temperament:'性格与对手关系',province:'同州',links:'与己方多城相连',seat:'主城'};
export function describe(p){
  const list=order=>order.map(k=>cues[k]).join(' → ');
  return p.when?'若'+conditions[p.when]+'，依次看'+list(p.yes)+'。其余情形依次看'+list(p.no):list(p.order);
}

export function studyPlan(sourceHash,seed){
  assert.ok(Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff,'Invalid seed');
  return {kind:'historical-scouting',version:1,sourceHash,seed,limit:2,
    train:[194,197,211,215],select:[208,219],years:[190,200,222,225,228,234,249],
    regressions:[...new Set([...RULES.repair.requiredTests,...RULES.daily.probes.map(p=>'tests/'+p.test+'.test.mjs'),
      'tests/strategic-ai-scouting.test.mjs','tests/scouting-routes.test.mjs','tests/scouting-dispatch.test.mjs',
      'tests/historical-strategy.test.mjs','tests/ai-discovery.test.mjs'])]};
}

export function evidenceStatus(fit,test){
  if(fit.selection.some(p=>p.unsafe)||test.unsafe)return 'unsafe';
  if(!fit.selection[0].informative||!test.informative)return 'insufficient';
  return 'descriptive-only';
}

function report(record){
  const lines=['# 历史方向探索 · 首次侦察','',scope,'','状态 '+record.state+'。'+record.next,'',
    '种子 '+record.seed+'，冻结版本 '+record.champion,'',
    '真实派遣先过人员、视野、通路和费用检查。只比较同一座城的可用方向，留出一旬行程差。缺粮、欠俸、受威胁或已有任务时保留日常决策。','',
    '历史吻合只统计合理选项中既有下期归本家、又有未归本家的情形。没有对照机会的局面单列。'];
  if(record.passed)lines.push('','冻结副本通过 '+record.passed+' 项前置检查。');
  if(record.fit){
    lines.push('','## 候选与选择','');
    if(!record.fit.selection[0].informative)
      lines.push('选择组中没有可区分的样本。封存的只是按预定顺序和改选次数取出的演示方案，无法判定哪种算法更符合历史。','');
    for(const p of record.fit.selection)lines.push('- '+p.id+' 采用'+describe(p.program)+'。可区分的 '+p.informative+' 例中吻合 '+p.matched+' 例。');
  }
  if(record.test){
    const t=record.test;
    if(record.evidence==='insufficient')lines.push('','**证据不足。以下计数仅用于复查具体案例。**');
    lines.push('','## 未参与选择的剧本','','封存方案 '+t.winner+'。'+describe(t.program)+'。','',
      '实派复核 '+t.total+' 例，其中 '+t.informative+' 例可区分，另有 '+(t.total-t.informative)+' 例缺少对照机会。现行方案吻合 '+t.current+' 例，生成方案吻合 '+t.matched+' 例。增加 '+t.gained+' 例，失去 '+t.lost+' 例。','',
      '首选发生变化 '+t.changed+' 例，附加反事实检查 '+t.challenges+' 项。','',
      '| 开局 | 君主 | 出发地 | 现行首选 | 生成首选 | 与下期同家归属对照 |','| --- | --- | --- | --- | --- | --- |',
      ...t.differences.map(r=>'| '+[r.year,r.ruler,r.original.from,r.original.to+'（'+r.original.days+' 天）',r.proposed.to+'（'+r.proposed.days+' 天）',
        !r.relevant?'缺少对照机会':r.before===r.after?'不变':r.after?'新增吻合':'失去吻合'].join(' | ')+' |'),'',
      '封存程序见 fit/program.json，逐项证据见 test/decisions.json。结果仅用于研究，未采用到游戏。');
  }
  return lines.join('\n')+'\n';
}

export async function discover(path,args,{loadSession,runTask},started){
  const s=await loadSession(path),seconds=Number(args.seconds??RULES.budgetHours*3600);
  assert.ok(Number.isFinite(seconds)&&seconds>0);
  assert.ok(!s.agentPlan && !s.candidates.length && !s.adoptions.length && !s.repairs?.length,'Use a separate discovery session');
  const seed=Number(args.seed??s.discovery?.seed??randomBytes(4).readUInt32LE());
  const deadline=Math.min(s.round.deadline,started+seconds*1000);
  if(!s.discovery){
    const plan=studyPlan(s.judge.hash,seed);
    assert.ok(s.round.candidates+plan.limit<=RULES.maximumCandidatesPerRound &&
      s.round.rejections<RULES.consecutiveRejectionsBeforeStop && Date.now()<s.round.deadline,'No discovery budget left');
    s.discovery=plan;
    s.discoveryHash=sha(JSON.stringify(plan));
    s.round.candidates+=plan.limit;
    await writeJSON(join(path,'session.json'),s);
  }
  const plan=s.discovery;
  assert.equal(plan.kind,'historical-scouting','Use the original frozen study for older experiments');
  assert.equal(plan.seed,seed,'Cannot redraw samples');
  assert.equal(plan.sourceHash,s.judge.hash);
  assert.equal(s.discoveryHash,sha(JSON.stringify(plan)),'Registered study changed');
  const base={kind:'discovery',seed,session:path,version:RULES.version,champion:s.judge.hash,
    deadline:new Date(s.round.deadline).toISOString(),candidates:s.round.candidates,scope,promotable:false};
  const checkpoint=async(state,next,data={})=>{
    const record={...base,...data,state,next,updatedAt:new Date().toISOString()};
    await writeJSON(join(path,'agent.json'),record);
    await atomic(join(path,'current.md'),report(record));
    return record;
  };
  const run=(id,body)=>runTask({judge:s.judge,source:s.judge,deadline,
    worker:id==='daily'?'repair-worker.mjs':'discovery-worker.mjs',progress:message=>console.error(message),
    task:{id,kind:'historical-'+id,source:s.judge.root,sourceHash:s.judge.hash,
      out:join(path,id),planHash:s.discoveryHash,...body}});
  const incomplete=(r,id,data)=>r.status==='failed'
    ?checkpoint('blocked','核查 '+id+' 的 run.log 和 result.json，保留失败现场。',data)
    :Date.now()>=s.round.deadline?checkpoint('budget-exhausted','本轮已截止。',data)
      :checkpoint('paused','同名运行 ai:discover，沿用冻结输入与已封存的阶段。',data);
  await checkpoint('checking','先核查日常行为和历史选策边界。');
  const daily=await run('daily',{kind:'regressions',files:plan.regressions});
  if(daily.status!=='passed')return incomplete(daily,'daily');
  const checks=await readJSON(join(path,'daily/result.json'));
  assert.ok(checks.status==='passed' && !checks.failed.length && !checks.skipped.length &&
    plan.regressions.every(f=>checks.passed.some(t=>t.file===f)),'Missing daily checks');
  base.passed=checks.passed.length;
  await checkpoint('fitting','正在生成可解释的方向选择规则。');
  const fitted=await run('fit',{seed,train:plan.train,select:plan.select,limit:plan.limit});
  if(fitted.status!=='passed')return incomplete(fitted,'fit');
  const fit=await readJSON(join(path,'fit/result.json'));
  const input={path:join(path,'fit/program.json'),sha256:fitted.evidenceHashes['program.json']};
  await checkpoint('testing','方向规则已封存，正在独立复核。',{fit,input});
  const tested=await run('test',{seed,input,years:plan.years});
  if(tested.status!=='passed')return incomplete(tested,'test',{fit,input});
  const {verdict:comparison,...test}=await readJSON(join(path,'test/result.json'));
  assert.equal(test.winner,fit.winner);
  const evidence=evidenceStatus(fit,test);
  const next=evidence==='insufficient'?'证据不足。保留方向案例，不能据此选出更符合历史的策略。':
    '先读失去吻合与没有对照机会的局面。正式采用须另行验证日常行为。';
  return checkpoint('studied',next,{fit,input,test:{...test,comparison},evidence});
}
