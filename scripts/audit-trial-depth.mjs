// Run from the project root. Use --json to retain the matrices for inspection.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {availableParallelism} from 'node:os';
import {parseArgs} from 'node:util';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {HEX_GRID,hexNeighbors,sideCell} from '../hex-grid.mjs';
import {TRIAL_ARMIES,TRIAL_FIELDS,TRIAL_LAYOUTS,TRIAL_STRENGTHS,DEPLOY_DEPTH,
  trialDeployment,createTrialBattle,assignTrialTroops,deployTrialUnit,stepTrial} from '../formation-trial.mjs';

// Fixed before simulation. Each row is [first line, flexible slot, bow,
// spear, rider]. The flexible slot depends on the selected troop type.
const shapes = {
  wing:   [[3,3],null,[1,2],[1,1],[3,6]],
  push:   [[3,3],null,[1,2],[3,2],[3,6]],
  rescue: [[3,3],null,[1,2],[1,1],[2,2]],
  wait:   [[3,3],null,[1,2],[1,1],[1,5]],
  centre: [[3,3],null,[1,2],[1,1],[3,5]],
  north:  [[3,2],{foot:[3,3],riders:[3,1],bows:[2,3]},[2,2],[1,2],[3,0]],
  south:  [[3,5],{foot:[3,4],riders:[3,6],bows:[2,4]},[2,5],[1,5],[3,7]],
  split:  [[3,2],{foot:[3,5],riders:[3,1],bows:[1,5]},[1,2],[2,5],[2,7]],
};
const allocations = {
  even:[100,100,100,100,100], stagger:[120,80,120,80,100],
  core:[145,70,70,70,145], heavy:[175,50,50,50,175], second:[70,145,70,70,145],
};
const fields = Object.keys(TRIAL_FIELDS);
const plans = [];
for (const army of Object.keys(TRIAL_ARMIES)) for (const [shape,points] of Object.entries(shapes)) {
  for (const [budget,counts] of Object.entries(allocations)) {
    const team = trialDeployment('tutorial',army).filter(u=>!u.side);
    for (const [i,n] of [...counts.entries()].sort((a,b)=>a[1]-b[1])) assert.ok(assignTrialTroops(team,team[i].id,n));
    // Park each detachment in an unused legal cell before moving into position.
    const posts = points.map((p,i)=>i===1 ? p?.[army] ?? p?.foot ?? [team[i].x,team[i].y] : p);
    for (const [i,u] of team.entries()) assert.ok(deployTrialUnit(team,u.id,0,i));
    for (const [i,u] of team.entries()) assert.ok(deployTrialUnit(team,u.id,...posts[i]));
    plans.push({army,shape,budget,team});
  }
}

function redAt(opponent,layout,strength) {
  return trialDeployment(opponent,'line',layout,strength).filter(u=>u.side);
}
const rows = [];
// Perturb one opponent by exactly one hex. Use the same offset on all fields
// and at all troop levels. No outcome is consulted to choose the perturbation.
let offset = 0;
for (const [opponent,options] of Object.entries(TRIAL_LAYOUTS)) for (const layout of Object.keys(options)) {
  const base = redAt(opponent,layout,'even');
  const choices = base.flatMap((u,i)=>hexNeighbors(u)
    .filter(([x,y])=>x>=HEX_GRID.cols-DEPLOY_DEPTH && x<HEX_GRID.cols && y>=0 && y<HEX_GRID.rows &&
      !base.some(v=>v.x===x && v.y===y))
    .map(([x,y])=>({i,x,y})));
  const move = choices[(17+offset++*31)%choices.length];
  for (const strength of Object.keys(TRIAL_STRENGTHS)) {
    const team = redAt(opponent,layout,strength);
    const shifted = team.map((u,i)=>i===move.i ? {...u,x:move.x,y:move.y} : u);
    for (const field of fields) {
      const config = {opponent,layout,strength,field,headcount:team.reduce((n,u)=>n+u.troops,0)};
      rows.push({...config,set:'menu',team},{...config,set:'shift',team:shifted});
    }
  }
}
for (const [peer,p] of plans.entries()) for (const field of fields) {
  const team = p.team.map((u,i)=>({...u,...sideCell(u,1),side:1,id:'1-'+i}));
  rows.push({set:'peer',peer,field,headcount:500,team});
}

function fight(units,field,swap) {
  const b=createTrialBattle(swap ? units.map(u=>({...u,...sideCell(u,1),side:1-u.side})) : units,field,swap);
  while (b.result===null) stepTrial(b);
  const hp=b.units.map(u=>u.hp);
  const margin=hp.reduce((n,v,i)=>n+(units[i].side ? -v : v),0);
  return {margin,time:b.timeMs,hp,timeout:b.result==='draw' && hp.some(Boolean)};
}
if (!isMainThread) {
  const {from,step} = workerData;
  const results = [];
  for (let i=from;i<rows.length;i+=step) {
    const row=rows[i], margins=[];
    let timeouts=0, maxMs=0;
    for (const p of plans) {
      const units=[...p.team,...row.team];
      const normal=fight(units,row.field,false);
      assert.deepEqual(fight(units,row.field,true),normal,'mirror row '+i+' / '+[p.army,p.budget,p.shape].join('/'));
      timeouts+=Number(normal.timeout);
      maxMs=Math.max(maxMs,normal.time);
      margins.push(normal.timeout ? 0 : normal.margin);
    }
    results.push({i,margins,timeouts,maxMs});
    if (results.length%20===0) parentPort.postMessage({done:20});
  }
  parentPort.postMessage({results});
} else {
  const {values}=parseArgs({options:{jobs:{type:'string'},json:{type:'boolean'}}});
  const jobs=Number(values.jobs??Math.min(4,availableParallelism()));
  assert.ok(Number.isInteger(jobs) && jobs>=1 && jobs<=availableParallelism());
  const hash = bytes=>createHash('sha256').update(bytes).digest('hex');
  const design=hash(JSON.stringify({plans,rows}));
  const engine=hash(readFileSync(new URL('../formation-trial.mjs',import.meta.url)));
  console.error('Design',design,'Engine',engine,'Cases',rows.length,'Plans',plans.length);
  let progress=0;
  await Promise.all(Array.from({length:jobs},(_,from)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{from,step:jobs}});
    worker.on('message',({done,results})=>{
      if (results) for (const {i,...data} of results) Object.assign(rows[i],data);
      else if ((progress+=done)%200===0) console.error(progress,'of',rows.length);
    });
    worker.on('error',reject);
    worker.on('exit',code=>code ? reject(new Error('worker exit '+code)) : resolve());
  })));
  assert.ok(rows.every(r=>r.margins.length===plans.length));
  const matrix={design,engine,plans,rows};
  if (values.json) console.log(JSON.stringify(matrix));
  else console.log('Paired simulations',plans.length*rows.length,'timeouts',rows.reduce((n,r)=>n+r.timeouts,0),
    '\nUse --json > matrix.json and run node scripts/summarize-trial-depth.mjs matrix.json for comparisons.');
}
