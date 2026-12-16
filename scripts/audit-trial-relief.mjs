// Isolated design probe. No live game option, changes to stats or combat orders.
// node scripts/audit-trial-relief.mjs [--json | --example]
import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {HEX_GRID,hexDistance,sideCell} from '../hex-grid.mjs';
import {TRIAL_ARMIES,TRIAL_FIELDS,TRIAL_LAYOUTS,TRIAL_STRENGTHS,deployTrialUnit,stepTrial,trialGround} from '../formation-trial.mjs';
import {trialMuster,createMusterBattle,musterReserve} from '../trial-muster.mjs';

// No outcome determines the front unit. Identify a melee vanguard one column
// ahead in the same or a neighboring lane, measured in the player's frame.
function vanguard(b,rider) {
  const post=u=>sideCell(u,rider.side);
  const gap=u=>Math.abs(post(u).y-post(rider).y);
  return b.units.filter(u=>u.side===rider.side && u.role==='front' &&
    post(u).x===post(rider).x+1 && gap(u)<=1)
    .sort((a,c)=>gap(a)-gap(c)||post(a).y-post(c).y)[0];
}

const policies=['immediate','step','contact'];
function measure(roster,field,policy,rotated,frames) {
  const pieces=rotated?roster.map(u=>({...u,side:1-u.side,...sideCell(u,1)})):roster;
  const b=createMusterBattle(pieces,field,rotated);
  const rider=b.units.find(u=>u.id==='0-4');
  const front=vanguard(b,rider);
  assert.ok(rider.role==='front' && (policy==='immediate'||front));
  const adjacent=u=>b.units.some(v=>v.side!==u.side && v.hp && hexDistance(u,v)===1);
  const reason=()=>policy==='immediate'?'opening':!front.hp?'lost':
    adjacent(rider)||rider.intercepted||rider.hp<rider.troops?'self':
    adjacent(front)?'engaged':policy==='step'&&(front.home.x!==front.x||front.home.y!==front.y)?'moved':null;
  let released=null;
  function remember() {
    if(!frames) return;
    const units=b.units.map(({x,y,hp})=>[x,y,hp]);
    if(!frames.length||b.result!==null||units.some(([x,y,hp],i)=>{
      const prev=frames.at(-1).units[i];
      return x!==prev[0]||y!==prev[1]||hp!==prev[2];
    })) frames.push({ms:b.timeMs,units});
  }
  remember();
  while(b.result===null) {
    if(!released && rider.hp) {
      const why=reason();
      if(why) released={ms:b.timeMs,why};
    }
    // Only this ordinary, unengaged inner cavalry unit is held at its post.
    // Do not bank free movement, touch a target, or rewrite an attack.
    if(!released) rider.credit=0;
    stepTrial(b);
    remember();
    if(!released) {
      assert.equal(rider.x,rider.home.x);
      assert.equal(rider.y,rider.home.y);
      rider.credit=0;
    }
  }
  assert.ok(b.result!=='draw'||b.units.every(u=>!u.hp),'unresolved battle');
  const hp=b.units.map(u=>u.hp);
  const margin=hp.reduce((n,h,i)=>n+(roster[i].side?-h:h),0);
  const hits=b.events.filter(e=>e.actor===rider.id && e.amount>0);
  const bow=b.units.find(u=>u.id==='0-2');
  const frontOut=front&&b.events.find(e=>e.kind==='rout'&&e.actor===front.id);
  return {front:front?.id,released,ms:b.timeMs,hp,margin,bow:bow.hp,
    first:hits[0]?.timeMs??null,target:hits[0]?.target??null,frontOut:frontOut?.timeMs??null,
    late:Boolean(frontOut&&(!hits.length||hits[0].timeMs>frontOut.timeMs)),
    flank:Boolean(front&&hits.some(e=>e.flankBy===front.id))};
}

const budgets={even:[2000,2000,2000,2000,2000],weighted:[2400,1600,2400,1600,2000]};
const groups=Object.keys(TRIAL_ARMIES).flatMap(army=>Object.keys(budgets).map(budget=>({army,budget})));
function sample({army,budget}) {
  const rows=[];
  for(const lane of [2,3,4]) for(const [opponent,layouts] of Object.entries(TRIAL_LAYOUTS))
    for(const layout of Object.keys(layouts)) for(const strength of Object.keys(TRIAL_STRENGTHS)) {
      const roster=trialMuster(opponent,army,layout,strength);
      budgets[budget].forEach((n,i)=>{roster[i].troops=n;});
      assert.equal(musterReserve(roster),0);
      assert.ok(deployTrialUnit(roster,'0-4',2,lane));
      for(const field of Object.keys(TRIAL_FIELDS)) {
        const row={army,budget,lane,opponent,layout,strength,field};
        for(const key of policies) {
          row[key]=measure(roster,field,key,false);
          assert.deepEqual(measure(roster,field,key,true),row[key],JSON.stringify({army,budget,lane,opponent,layout,strength,field,key}));
        }
        // Could a player achieve the same benefit today by deploying one
        // column farther back? Exclude occupied posts instead of moving allies.
        const rear=structuredClone(roster);
        if(deployTrialUnit(rear,'0-4',1,lane,field)) {
          row.rear=measure(rear,field,'immediate',false);
          assert.deepEqual(measure(rear,field,'immediate',true),row.rear);
        }
        rows.push(row);
      }
    }
  return rows;
}
function summarize(rows) {
  return policies.map(key=>{
    const n=fn=>rows.filter(r=>fn(r[key],r.immediate)).length;
    return {key,n:rows.length,wins:n(v=>v.margin>0),draws:n(v=>!v.margin),
      gained:n((v,a)=>v.margin>0&&a.margin<=0),lost:n((v,a)=>v.margin<=0&&a.margin>0),
      bowSurvived:n(v=>v.bow>0),frontLostBeforeHit:n(v=>v.late),flank:n(v=>v.flank),
      neverReleased:n(v=>!v.released)};
  });
}
function example() {
  const field='forest-belt';
  const terrain=Array.from({length:HEX_GRID.rows},(_,y)=>Array.from({length:HEX_GRID.cols},(_,x)=>trialGround(field,x,y)));
  const battles=[];
  for(const layout of ['guard','mass','standard']) for(const key of ['immediate','step','rear']) {
    const roster=trialMuster('column','line',layout,'focused');
    assert.ok(deployTrialUnit(roster,'0-4',key==='rear'?1:2,4,field));
    const frames=[];
    const policy=key==='rear'?'immediate':key;
    const result=measure(roster,field,policy,false,frames);
    assert.deepEqual(measure(roster,field,policy,true),result);
    battles.push({layout,key,roster,frames,result});
  }
  return {field,terrain,battles};
}
if(isMainThread && process.argv.includes('--example')) {
  console.log(JSON.stringify(example()));
} else if(!isMainThread) {
  parentPort.postMessage(sample(workerData));
} else {
  const rows=(await Promise.all(groups.map(job=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:job});
    worker.once('message',resolve);
    worker.once('error',reject);
    worker.once('exit',code=>{if(code) reject(new Error('worker exit '+code));});
  })))).flat();
  const shared=rows.filter(r=>r.rear);
  const alternatives=['immediate','rear','step'];
  const summary={all:summarize(rows),withRear:alternatives.map(key=>({
    key,n:shared.length,wins:shared.filter(r=>r[key].margin>0).length,
    uniqueWins:shared.filter(r=>r[key].margin>0&&alternatives.every(k=>k===key||r[k].margin<=0)).length
  }))};
  for(const key of Object.keys(budgets)) summary[key]=summarize(rows.filter(r=>r.budget===key));
  if(process.argv.includes('--json'))console.log(JSON.stringify({budgets,summary,rows}));
  else for(const [name,table] of Object.entries(summary)){console.log(name);console.table(table);}
}
