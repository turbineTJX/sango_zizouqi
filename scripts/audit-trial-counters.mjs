// After the main audit, vary which TWO slots receive the large detachments.
// node scripts/audit-trial-counters.mjs matrix.json > counters.json
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {hexNeighbors,sideCell} from '../hex-grid.mjs';
import {assignTrialTroops,createTrialBattle,deployTrialUnit,stepTrial} from '../formation-trial.mjs';

const {design,engine,plans,rows}=JSON.parse(readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));
const hash=data=>createHash('sha256').update(data).digest('hex');
assert.equal(engine,hash(readFileSync(new URL('../formation-trial.mjs',import.meta.url))));
const scenarios=rows.map(({margins,timeouts,maxMs,...r})=>r);
assert.equal(design,hash(JSON.stringify({plans,rows:scenarios})));
const fields=[...new Set(rows.map(r=>r.field))];
const anchors=['wait','wing','rescue'].map(shape=>plans.findIndex(p=>
  p.army==='bows' && p.shape===shape && p.budget==='heavy'));
const peers=Map.groupBy(rows.filter(r=>r.set==='peer'),r=>r.peer);
assert.ok(rows.every(r=>r.timeouts===0));
const armies=[...new Set(plans.map(p=>p.army))];
const count=a=>a.filter(n=>n>0).length;

// Seat order changes the lineup on the original map. A separate 180° check
// also rotates the ground and is never counted as a second seat.
function margin(blue,red,field) {
  const roster=[...blue,...red.map((u,i)=>({...u,...sideCell(u,1),side:1,id:'1-'+i}))];
  function play(rotate) {
    const units=rotate ? roster.map(u=>({...u,...sideCell(u,1),side:1-u.side})) : roster;
    const b=createTrialBattle(units,field,rotate);
    while(b.result===null) stepTrial(b);
    assert.ok(b.result!=='draw'||b.units.every(u=>!u.hp));
    return {hp:b.units.map(u=>u.hp),end:b.timeMs};
  }
  const original=play(false);
  assert.deepEqual(play(true),original);
  return original.hp.reduce((s,n,i)=>s+(roster[i].side?-n:n),0);
}

function responses(army) {
  const out=[];
  for(const base of plans.filter(p=>p.army===army && p.budget==='even')) {
    const same=plans.filter(p=>p.army===army && p.shape===base.shape);
    const budgets=new Map(same.map(p=>[p.team.map(u=>u.troops).join(),plans.indexOf(p)]));
    for(const big of [145,175]) for(let i=0;i<5;i++) for(let j=i+1;j<5;j++) {
      const counts=base.team.map((_,k)=>k===i||k===j ? big : (500-2*big)/3);
      if(!budgets.has(counts.join())) budgets.set(counts.join(),null);
    }
    for(const [key,id] of budgets) {
      const counts=key.split(',').map(Number), blue=structuredClone(base.team);
      for(const [i,n] of [...counts.entries()].sort((a,b)=>a[1]-b[1])) assert.ok(assignTrialTroops(blue,blue[i].id,n));
      if(id!==null) assert.deepEqual(blue,plans[id].team);
      const margins={};
      for(const a of anchors) {
        const target=plans[a];
        margins[target.shape]=fields.flatMap(f=>id!==null
          ? [peers.get(a).find(r=>r.field===f).margins[id],-peers.get(id).find(r=>r.field===f).margins[a]]
          : [margin(blue,target.team,f),-margin(target.team,blue,f)]);
      }
      const wins=Object.fromEntries(Object.entries(margins).map(([k,v])=>[k,count(v)]));
      out.push({army,shape:base.shape,counts,id,wins,margins});
    }
  }
  return out;
}

function summary(list) {
  const half=fields.length;
  const beat=list.filter(r=>r.wins.wait>half);
  const maxWins=Math.max(...list.map(r=>r.wins.wait));
  return {total:list.length,maxWins,beat:beat.length,
    alsoWing:beat.filter(r=>r.wins.wing>half).length,
    alsoRescue:beat.filter(r=>r.wins.rescue>half).length,
    allThree:beat.filter(r=>Math.min(r.wins.wing,r.wins.rescue)>half).length};
}

// Fit one response per map on all three original cavalry posts. The smallest
// margin across the six seat/post combinations breaks ties between clean sweeps.
// Then move any one opposing detachment by a single legal hex. Neither the
// chosen response nor the fixed baseline may be refitted after the move.
function nearby(candidates,field,index) {
  const seatMargins=r=>Object.values(r.margins).flatMap(a=>a.slice(2*index,2*index+2));
  const minimum=r=>Math.min(...seatMargins(r));
  const sweeps=candidates.filter(r=>minimum(r)>0).sort((a,b)=>minimum(b)-minimum(a));
  if(!sweeps.length) return {field,sweeps:[]};
  const {army,shape,counts}=sweeps[0];
  const chosen=plans.find(p=>p.army===army && p.shape===shape).team.map((u,i)=>({...u,troops:counts[i]}));
  const fixed=plans[anchors[0]].team;
  const signature=us=>us.map(u=>[u.type,u.x,u.y,u.troops].join(',')).sort().join('|');
  const seen=new Set(anchors.map(i=>signature(plans[i].team)));
  const cases=[];
  for(const id of anchors) {
    const {team,shape:anchor}=plans[id];
    for(const u of team) for(const [x,y] of hexNeighbors(u)) {
      const red=structuredClone(team);
      if(!deployTrialUnit(red,u.id,x,y,field)||seen.has(signature(red))) continue;
      seen.add(signature(red));
      const score=blue=>[margin(blue,red,field),-margin(red,blue,field)];
      cases.push({anchor,move:[u.id,x,y],chosen:score(chosen),fixed:score(fixed)});
    }
  }
  const summarize=key=>{
    const values=cases.flatMap(c=>c[key]);
    return {wins:count(values),draws:values.filter(v=>!v).length,both:cases.filter(c=>c[key].every(v=>v>0)).length};
  };
  return {field,sweeps:sweeps.map(r=>({army:r.army,shape:r.shape,counts:r.counts,minimum:minimum(r)})),
    n:cases.length,chosen:summarize('chosen'),fixed:summarize('fixed'),cases};
}
if(isMainThread) {
  const candidates=(await Promise.all(armies.map(army=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:army,argv:[process.argv[2]]});
    worker.once('message',resolve);
    worker.once('error',reject);
    worker.once('exit',code=>{if(code) reject(new Error('worker exit '+code));});
  })))).flat().filter(r=>r.id!==anchors[0]);
  const byArmy=Object.fromEntries(armies.map(k=>[k,summary(candidates.filter(r=>r.army===k))]));
  const followUp=fields.map((field,i)=>nearby(candidates,field,i));
  console.log(JSON.stringify({design,engine,fields,anchors,initial:summary(candidates.filter(r=>r.id!==null)),
    expanded:summary(candidates),byArmy,followUp,candidates}));
} else parentPort.postMessage(responses(workerData));
