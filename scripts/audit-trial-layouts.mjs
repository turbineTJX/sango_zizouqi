// node scripts/audit-trial-layouts.mjs [--strength even|focused|reinforced] [--json] [--engine path/to/formation-trial.mjs]
import assert from 'node:assert/strict';
import {openTrialAudit} from './audit-trial-tactics.mjs';

const {engine,engineSha256,json,measure,strength,redLabel,redAllocations,scale} = await openTrialAudit();
const {TRIAL_FIELDS,TRIAL_OPPONENTS,TRIAL_LAYOUTS,TROOPS} = engine;
const fields = Object.keys(TRIAL_FIELDS);
const layouts = Object.keys(TRIAL_OPPONENTS).flatMap(opponent =>
  Object.keys(TRIAL_LAYOUTS[opponent]).map(layout => ({opponent,layout})));
const even = Array(5).fill(100*scale);
const bowAllocation = [145,70,70,70,145].map(n=>n*scale);
const plans = [];
for (const allocation of [even,bowAllocation]) {
  for (const [name,x,y] of [['下翼',3,6],['压中',3,4],['接应',1,5]]) {
    plans.push({name:(allocation === even ? '双弓均分' : '双弓调兵')+name,army:'bows',allocation,post:['0-4',x,y]});
  }
}
// The second halberd occupies (3,4). Keep both line deployments unchanged.
plans.push({name:'双戟均分',army:'line',allocation:even},
  {name:'双戟调兵',army:'line',allocation:[120,80,120,80,100].map(n=>n*scale)});

function turningPoints({events,roster}) {
  const units = new Map(roster.map(u => [u.id,u]));
  const rider = roster.find(u => !u.side && u.type === 'cavalry').id;
  const hits = events.filter(e => e.amount > 0);
  const attacks = hits.filter(e => e.actor === rider);
  const first = attacks[0];
  const versusBows = attacks.filter(e => units.get(e.target).type === 'archer');
  const damage = rows => rows.reduce((n,e) => n+e.amount,0);
  return {
    firstTarget:first ? units.get(first.target).type : null,
    firstHitMs:first?.timeMs ?? null,
    firstBowHitMs:versusBows[0]?.timeMs ?? null,
    riderRoutMs:events.find(e => e.kind === 'rout' && e.actor === rider)?.timeMs ?? null,
    hitsFromRedRiders:hits.filter(e => e.target === rider && units.get(e.actor).type === 'cavalry').length,
    riderDamage:damage(attacks), riderDamageToBows:damage(versusBows),
    flankHits:attacks.filter(e => e.flankBy),
    redVolleyDamage:damage(hits.filter(e => e.kind === 'volley' && units.get(e.actor).side === 1)),
  };
}

function stats(rows) {
  const count = result => rows.filter(r => r.result === result).length;
  return {wins:count('win'),draws:count('draw'),losses:count('loss'),total:rows.length,
    meanMargin:rows.reduce((n,r) => n+r.margin,0)/rows.length};
}

const rows = [], highlights = [], summary = [];
const examples = {tutorial:'cover',bows:'depth'};
for (const [opponent,layout] of Object.entries(examples)) assert.ok(TRIAL_LAYOUTS[opponent][layout]);
for (const plan of plans) {
  const group = [];
  for (const {opponent,layout} of layouts) for (const field of fields) {
    const battle = measure({...plan,field,opponent,layout});
    const {result,timeMs,margin} = battle;
    // A simultaneous wipe also yields a draw. Only surviving units imply timeout.
    const timedOut = result === 'draw' && battle.hp.some(hp => hp > 0);
    const row = {plan:plan.name,field,opponent,layout,result,timeMs,margin,timedOut};
    group.push(row);
    if (field === 'open' && plan.allocation === bowAllocation && examples[opponent] &&
        (layout === 'standard' || layout === examples[opponent])) {
      highlights.push({...row,...turningPoints(battle),roster:battle.roster,events:battle.events});
    }
  }
  rows.push(...group);
  summary.push({...plan,standard:stats(group.filter(r => r.layout === 'standard')),
    variants:stats(group.filter(r => r.layout !== 'standard')),all:stats(group)});
}
const byLayout = layouts.map(({opponent,layout}) => {
  const group = rows.filter(r => r.opponent === opponent && r.layout === layout);
  return {opponent,layout,results:Object.fromEntries(plans.map(({name}) => [name,stats(group.filter(r => r.plan === name))]))};
});
const mirrorPairs = rows.length;
const timeouts = rows.filter(r => r.timedOut).length;
const maxTimeMs = Math.max(...rows.map(r => r.timeMs));
if (json) {
  console.log(JSON.stringify({engineSha256,strength,redAllocations,mirrorPairs,timeouts,maxTimeMs,summary,byLayout,highlights,rows}));
} else {
  const score = s => [s.wins,s.draws,s.losses].join('/');
  const seconds = ms => ms === null ? '—' : ms/1000;
  const label = r => TRIAL_LAYOUTS[r.opponent][r.layout].label;
  console.log(redLabel+'。战绩按胜、平、负排列。兵差为青军剩余减赤军剩余。');
  console.table(summary.map(p => ({
    青军:p.name,配兵:p.allocation.join('/'),原阵:score(p.standard),变阵:score(p.variants),
    合计:score(p.all),平均兵差:Number(p.all.meanMargin.toFixed(1)),
  })));
  console.log('按赤军布阵分别统计，每格覆盖全部地形。');
  console.table(byLayout.map(r => ({
    赤军:TRIAL_OPPONENTS[r.opponent].label,布阵:label(r),
    ...Object.fromEntries(plans.map(({name}) => [name,score(r.results[name])])),
  })));
  console.log('开阔平原双弓混编，青军配兵 '+bowAllocation.join('/')+'。时间单位为秒，夹击列为每次实际杀伤。');
  console.table(highlights.sort((a,b) => label(a).localeCompare(label(b),'zh')).map(r => ({
    赤阵:label(r),青军:r.plan,青骑首击:r.firstTarget ? seconds(r.firstHitMs)+'秒击'+TROOPS[r.firstTarget].label : '—',
    青骑首击弓:seconds(r.firstBowHitMs),青骑受骑击:r.hitsFromRedRiders,青骑退场:seconds(r.riderRoutMs),青骑杀伤:r.riderDamage,
    其中击弓:r.riderDamageToBows,青骑夹击:r.flankHits.map(e => seconds(e.timeMs)+'秒/'+e.amount).join('、') || '—',
    赤齐射杀伤:r.redVolleyDamage,兵差:r.margin,
  })));
  console.log(`共 ${mirrorPairs} 组镜像对照一致，镜像不重复计数。超时 ${timeouts} 局，最长 ${seconds(maxTimeMs)} 秒。`);
}
