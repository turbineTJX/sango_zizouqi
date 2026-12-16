// node scripts/audit-trial-tactics.mjs [--strength even|focused|reinforced] [--json] [--engine path/to/formation-trial.mjs]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,realpathSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {MUSTER_SCALE,trialMuster,createMusterBattle,assignMusterTroops} from '../trial-muster.mjs';
import {sideCell} from '../hex-grid.mjs';

export async function openTrialAudit() {
  const {values} = parseArgs({options:{
    json:{type:'boolean'},engine:{type:'string'},strength:{type:'string',default:'even'},
  }});
  const {strength} = values;
  const scale=values.engine?1:MUSTER_SCALE;
  const labels = {even:'赤军每队 '+100*scale+' 人',focused:'赤军总兵力不变，增兵两队',reinforced:'赤军每队 '+120*scale+' 人'};
  if (!Object.hasOwn(labels,strength)) throw new RangeError('--strength 仅支持 even、focused、reinforced');
  const source = values.engine ? pathToFileURL(values.engine) : new URL('../formation-trial.mjs',import.meta.url);
  const engineSha256 = createHash('sha256').update(readFileSync(source)).digest('hex');
  const engine = await import(source.href);
  const {deployTrialUnit,stepTrial} = engine;
  const {assignTrialTroops,createTrialBattle,trialDeployment} = values.engine ? engine :
    {assignTrialTroops:assignMusterTroops,createTrialBattle:createMusterBattle,trialDeployment:trialMuster};

  // Bind red strength to roster slots, independently of the layouts and blue army.
  const redSlots = roster => roster.filter(u => u.side === 1).map(({id,type,troops}) => ({id,type,troops}));
  const redAllocations = {};
  for (const opponent of Object.keys(engine.TRIAL_OPPONENTS)) {
    const slots = redSlots(trialDeployment(opponent,'line','standard',strength));
    const counts = slots.map(u => u.troops);
    assert.equal(counts.length,engine.TRIAL_OPPONENTS[opponent].posts.length);
    if (strength === 'focused') {
      assert.equal(counts.reduce((n,v) => n+v,0),100*scale*counts.length);
      const main = (counts.length === 6 ? 160 : 145)*scale;
      assert.deepEqual(counts.filter(v => v !== 70*scale),[main,main]);
    } else {
      assert.ok(counts.every(v => v === (strength === 'even' ? 100 : 120)*scale));
    }
    redAllocations[opponent] = slots;
  }

  function deploy(opponent,army,allocation,post,field,layout) {
    const roster = trialDeployment(opponent,army,layout,strength);
    const own = roster.filter(u => u.side === 0);
    // Release soldiers to the reserve before increasing any slot.
    for (const [i,count] of [...allocation.entries()].sort((a,b) => a[1]-b[1])) {
      assert.ok(assignTrialTroops(roster,own[i].id,count));
    }
    if (post) assert.ok(deployTrialUnit(roster,...post,field));
    assert.deepEqual(own.map(u => u.troops),allocation);
    assert.deepEqual(redSlots(roster),redAllocations[opponent],`${opponent}/${layout}/${strength}`);
    return roster;
  }

  function fight(roster,field,swap) {
    const units = roster.map(u => ({...u,side:u.side^swap,...sideCell(u,swap)}));
    const b = createTrialBattle(units,field,Boolean(swap));
    while (b.result === null) stepTrial(b);
    return {
      result:b.result === 'draw' ? 'draw' : b.result === swap ? 'win' : 'loss',
      timeMs:b.timeMs, hp:b.units.map(u => u.hp),
      events:b.events.map(e => e.x === undefined ? e : {...e,...sideCell(e,swap)}),
    };
  }

  function measure({opponent,army,allocation,post,field='open',layout='standard'}) {
    const roster = deploy(opponent,army,allocation,post,field,layout);
    const normal = fight(roster,field,0), mirrored = fight(roster,field,1);
    // Compare all timestamped actions, including movement and simultaneous damage.
    // Events at the same instant may have a different insertion order.
    const records = b => ({...b,events:b.events.map(e => JSON.stringify(e)).sort()});
    assert.deepEqual(records(mirrored),records(normal),JSON.stringify({field,opponent,layout,roster}));
    const total = side => roster.reduce((n,u,i) => n+(u.side === side ? normal.hp[i] : 0),0);
    return {field,opponent,roster,margin:total(0)-total(1),...normal};
  }

  return {engine,engineSha256,json:values.json,measure,strength,redLabel:labels[strength],redAllocations,scale};
}

function describe(row) {
  const {roster,events} = row;
  const byId = new Map(roster.map(u => [u.id,u]));
  const shots = events.filter(e => e.actor === '0-2' && e.amount > 0);
  const hits = events.filter(e => e.target === '0-2' && e.amount > 0 && byId.get(e.actor).type === 'cavalry');
  const intercepts = events.filter(e => e.kind === 'intercept' && e.actor === '0-3');
  const firstHit = events.find(e => e.actor === '0-4' && e.amount > 0);
  const flanks = events.filter(e => e.flankBy && byId.get(e.actor).side === 0);
  const routMs = id => events.find(e => e.kind === 'rout' && e.actor === id)?.timeMs ?? null;
  return {
    firstCavalryTarget:firstHit ? byId.get(firstHit.target).type : null,
    firstCavalryHitMs:firstHit?.timeMs ?? null,
    firstFlankMs:flanks[0]?.timeMs ?? null,
    interceptMs:intercepts.map(e => e.timeMs),
    interceptedRoutMs:routMs(intercepts[0]?.target), spearRoutMs:routMs('0-3'),
    bowHits:hits.length, bowHp:row.hp[roster.findIndex(u => u.id === '0-2')],
    // An area attack can hit several units in one shot.
    damagingShots:new Set(shots.map(e => e.timeMs)).size,
    bowDamage:shots.reduce((n,e) => n+e.amount,0),
  };
}

if (import.meta.main ?? (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url)) {
  const {engine:{TRIAL_FIELDS,TRIAL_OPPONENTS,TROOPS},engineSha256,json,measure,strength,redLabel,scale} = await openTrialAudit();
  const tactics = [], matrix = [], summary = [];
  for (const counts of [[100,100,100,100,100],[120,80,120,80,100]]) {
    const allocation=counts.map(n=>n*scale);
    const spear = [['前枪','0-3',3,2],['护弓','0-3',1,1]];
    for (const [army,opponent,plans] of [
      ['line','tutorial',spear], ['line','bows',spear],
      ['line','riders',[['下翼','0-4',3,6],['弓前','0-4',2,2],['压中','0-4',3,5]]],
      ['riders','column',[['下翼','0-4',3,6],['前列','0-4',3,2],['弓前','0-4',2,2]]],
    ]) {
      for (const [plan,...post] of plans) {
        const row = measure({opponent,army,allocation,post});
        tactics.push({army,allocation,plan,...row,...describe(row)});
      }
    }
  }

  for (const perRider of [100,145,175].map(n=>n*scale)) {
    const rest = (500*scale-2*perRider)/3;
    const allocation = [rest,perRider,rest,rest,perRider];
    const group = [];
    for (const field of Object.keys(TRIAL_FIELDS)) for (const opponent of Object.keys(TRIAL_OPPONENTS)) {
      const {events,...row} = measure({opponent,army:'riders',allocation,field});
      assert.deepEqual(row.roster.filter(u => !u.side && u.type === 'cavalry').map(u => u.troops),[perRider,perRider]);
      group.push({perRider,...row});
    }
    matrix.push(...group);
    const count = result => group.filter(r => r.result === result).length;
    summary.push({perRider,rest,wins:count('win'),draws:count('draw'),losses:count('loss'),total:group.length,
      meanMargin:group.reduce((n,r) => n+r.margin,0)/group.length});
  }

  const mirrorPairs = tactics.length+matrix.length;
  if (json) {
    console.log(JSON.stringify({engineSha256,mirrorPairs,tactics,summary,matrix,...(strength === 'even' ? {} : {strength})}));
  } else {
    const seconds = ms => ms === null ? '—' : ms/1000;
    console.log('开阔平原，'+redLabel+'。时间单位为秒，兵差为青军剩余减赤军剩余。');
    console.table(tactics.map(r => ({
      青军:r.army==='line'?'双戟':'双骑',配兵:r.allocation.join('/'),敌阵:TRIAL_OPPONENTS[r.opponent].label,站位:r.plan,
      下翼骑首击:r.firstCavalryTarget ? seconds(r.firstCavalryHitMs)+'秒击'+TROOPS[r.firstCavalryTarget].label : '—',
      青军首夹击:seconds(r.firstFlankMs),
      截骑:r.interceptMs.map(seconds).join('、') || '—',首支被截敌骑退场:seconds(r.interceptedRoutMs),青枪退场:seconds(r.spearRoutMs),
      弓受骑击:r.bowHits,弓有效射击:r.damagingShots,弓伤害:r.bowDamage,弓余兵:r.bowHp,
      结局:{win:'胜',draw:'平',loss:'负'}[r.result],兵差:r.margin,耗时:r.timeMs/1000,
    })));
    console.log('青军双骑混编默认站位，'+redLabel+'，各地形和敌阵组合各计一局。');
    console.table(summary.map(s => ({
      每队骑兵:s.perRider,其他每队:s.rest,胜:s.wins,平:s.draws,负:s.losses,局数:s.total,平均兵差:s.meanMargin,
    })));
    console.log(`共 ${mirrorPairs} 组镜像对照一致，镜像不重复计数。`);
  }
}
