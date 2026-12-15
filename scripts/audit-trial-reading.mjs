import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {HEX_GRID, sideCell} from '../hex-grid.mjs';
import {
  advanceTrial, assignTrialTroops, canEnterTrialCell, createTrialBattle, deployTrialUnit,
  DEPLOY_DEPTH, TRIAL_FIELDS, TRIAL_LAYOUTS, trialDeployment, unassignedTrialTroops,
} from '../formation-trial.mjs';

// Blue always starts with two halberds, one bow, one spear and one rider.
// Each option moves at most one detachment. Null keeps its assigned post.
const plans = {
  cavalry: {upper:['0-4',2,2], lower:['0-4',2,5], original:null},
  spear: {escort:null, forward:['0-3',3,2]},
};
const labels = {read:'读阵', upper:'固定上路', lower:'固定下路', original:'原阵绕翼', escort:'固定护弓', forward:'固定前置'};
const opponents = ['riders','tutorial','column','bows','pikes'];
const strengths = ['even','focused'];
const fields = Object.keys(TRIAL_FIELDS);

function layoutKey(roster) {
  return roster.filter(u=>u.side).map(u=>[u.type,u.x,u.y].join(',')).sort().join('|');
}

function opening(op,idx,flip,strength) {
  const roster = trialDeployment(op,'line','standard',strength);
  if (strength === 'focused') {
    // Blue 120/80/120/80/100. Red uses the game's concentrated opening.
    for (const [id,count] of [['0-1',80],['0-3',80],['0-0',120],['0-2',120]]) {
      assert.ok(assignTrialTroops(roster,id,count));
    }
  }
  // Each bit changes a visible position. Reflecting ONLY the red formation
  // creates a second sample. The whole-board rotation below is just a check.
  const a = idx & 1, b = (idx >> 1) & 1, c = (idx >> 2) & 1, d = (idx >> 3) & 1;
  const front = [[10+a,2+b],[10+c,4+d]], rear = [12+a,3+c], wing = [10+b,1-d];
  const positions = {
    riders: [...front,rear,wing,[12-c,d]],
    tutorial: [...front,rear,[11+c,5+b],wing],
    column: [...front,[12+d,2],[12+a,5],[10+b,6],wing],
    bows: [...front,[12,1+b],rear,[12+c,5+d]],
    pikes: [...front,rear,[11+b,1-d],[10+d,6+c]],
  }[op];
  const red = roster.filter(u=>u.side);
  assert.equal(positions.length,red.length);
  positions.forEach(([x,y],i)=>Object.assign(red[i],{x,y:flip ? HEX_GRID.rows-1-y : y}));
  return roster;
}

function fight(roster,field,swap) {
  const units = roster.map(u=>({...u,side:u.side^swap,...sideCell(u,swap)}));
  const rotated = Boolean(swap);
  assert.equal(new Set(units.map(u=>u.x+','+u.y)).size,units.length);
  for (const u of units) {
    assert.ok(sideCell(u,u.side).x < DEPLOY_DEPTH && canEnterTrialCell(field,u.x,u.y,rotated));
  }
  for (const side of [0,1]) assert.equal(unassignedTrialTroops(units,side),0);
  const b = createTrialBattle(units,field,rotated);
  advanceTrial(b,100000);
  assert.notEqual(b.result,null);
  const type = id=>units.find(u=>u.id===id).type;
  const guard = b.events.filter(e=>e.actor==='0-3' && e.kind==='intercept').length;
  const bowLoss = b.events.filter(e=>e.target==='0-2' && e.amount>0 && type(e.actor)==='cavalry')
    .reduce((sum,e)=>sum+e.amount,0);
  const bowRounds = new Set(b.events.filter(e=>e.actor==='0-2' && e.amount>0).map(e=>e.timeMs)).size;
  const firstHit = b.events.find(e=>e.actor==='0-4' && e.amount>0);
  const hitHorse = Number(Boolean(firstHit && type(firstHit.target)==='cavalry'));
  const net = b.units.reduce((sum,u)=>sum+(u.side===swap ? u.hp : -u.hp),0);
  const outcome = {win:Number(b.result===swap),draw:Number(b.result==='draw'),net,bowLoss,bowRounds,guard,hitHorse,end:b.timeMs};
  return {outcome,remaining:b.units.map(u=>u.hp)};
}

function compare(task,op,idx,flip,strength,field,roster,pick) {
  const results = {};
  for (const [plan,post] of Object.entries(plans[task])) {
    const units = roster.map(u=>({...u}));
    if (post) assert.ok(deployTrialUnit(units,...post,field));
    assert.deepEqual(units.map(u=>u.troops),roster.map(u=>u.troops));
    const original = fight(units,field,0);
    assert.deepEqual(fight(units,field,1),original,JSON.stringify({task,op,idx,flip,strength,field,plan}));
    results[plan] = original.outcome;
  }
  const start = roster.map(u=>[u.id,u.type,u.x,u.y,u.troops]);
  return {task,op,idx,flip,strength,field,roster:start,pick,results};
}

function summarize(rows) {
  const table = {n:rows.length};
  for (const plan of ['read',...Object.keys(rows[0].results)]) {
    const totals = {win:0,draw:0,net:0,guard:0,bowLoss:0,bowRounds:0,hitHorse:0};
    let gained = 0, lost = 0;
    for (const row of rows) {
      const read = row.results[row.pick], fixed = plan === 'read' ? read : row.results[plan];
      for (const key of Object.keys(totals)) totals[key] += fixed[key];
      // Compare wins in matched openings. Draws remain draws in the W/D/L totals.
      gained += Number(read.win > fixed.win);
      lost += Number(read.win < fixed.win);
    }
    for (const key of ['net','guard','bowLoss','bowRounds','hitHorse']) {
      totals[key] = Number((totals[key]/rows.length).toFixed(3));
    }
    table[plan] = {...totals,loss:rows.length-totals.win-totals.draw,gained,lost};
  }
  return table;
}

export function auditTrialReading() {
  const hash = createHash('sha256').update(readFileSync(new URL('../formation-trial.mjs',import.meta.url))).digest('hex');
  const all = [];
  for (const op of opponents) {
    const seen = new Set(Object.keys(TRIAL_LAYOUTS[op]).map(layout=>layoutKey(trialDeployment(op,'line',layout))));
    for (let idx=0;idx<16;idx++) for (const strength of strengths) for (const flip of [false,true]) {
      const roster = opening(op,idx,flip,strength);
      if (strength === 'even') {
        const key = layoutKey(roster);
        assert.ok(!seen.has(key),`Repeated red formation: ${op} ${idx} ${flip}`);
        seen.add(key);
      }
      // Decide before simulating any outcome. Blue's bow is on the upper side.
      const threat = roster.some(u=>u.side && u.type==='cavalry' && u.y<=1);
      const cavalry = threat ? 'upper' : 'lower', spear = threat ? 'escort' : 'forward';
      for (const field of fields) {
        if (op === 'riders') all.push(compare('cavalry',op,idx,flip,strength,field,roster,cavalry));
        all.push(compare('spear',op,idx,flip,strength,field,roster,spear));
      }
    }
  }
  const summary = {};
  for (const task of Object.keys(plans)) {
    const rows = all.filter(r=>r.task===task);
    const subsets = {all:rows};
    for (const key of ['strength','field','op','pick']) {
      for (const value of new Set(rows.map(r=>r[key]))) subsets[value] = rows.filter(r=>r[key]===value);
    }
    for (const strength of strengths) for (const field of fields) {
      subsets[strength+'-'+field] = rows.filter(r=>r.strength===strength && r.field===field);
    }
    summary[task] = Object.fromEntries(Object.entries(subsets).map(([key,group])=>[key,summarize(group)]));
  }
  const battles = all.reduce((n,r)=>n+Object.keys(r.results).length,0);
  return {hash,battles,mirrorChecks:battles,plans,summary,all};
}

function printSummary({summary,battles,mirrorChecks}) {
  console.log(`${battles} 局，另有 ${mirrorChecks} 局换边并旋转地形的校验，不计入样本。`);
  for (const [task,title] of [['cavalry','双骑同翼时，青骑在同侧内路接应'],['spear','青弓侧外两路有敌骑时留枪，其余前置']]) {
    const table = summary[task].all;
    console.log(`\n${title}（${table.n} 组）`);
    for (const plan of ['read',...Object.keys(plans[task])]) {
      const r = table[plan];
      const delta = plan === 'read' ? '' : `，读阵多赢 ${r.gained} 局、少赢 ${r.lost} 局`;
      console.log(`${labels[plan]}　${r.win} 胜 ${r.draw} 平 ${r.loss} 负，青弓每局遭骑击损失 ${r.bowLoss.toFixed(2)} 人${delta}`);
    }
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const audit = auditTrialReading();
  if (process.argv.includes('--json')) console.log(JSON.stringify(audit));
  else printSummary(audit);
}
