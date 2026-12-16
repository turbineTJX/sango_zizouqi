// node scripts/audit-formation-posts.mjs [--json | --replay opponent field strength budget count]
// Each comparison reuses an immutable roster. All forms use the same initial
// coordinates. A separate ablation keeps entry preferences but removes both
// the roles and the signed attack and starting intent modifiers.
import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {HEX_GRID,sideCell} from '../hex-grid.mjs';
import {TRIAL_FIELDS,TRIAL_LAYOUTS,TRIAL_STRENGTHS,trialGround} from '../formation-trial.mjs';
import {formations,weights,musterPosts,createPostBattle,stepPostBattle} from './trial-formation-posts.mjs';

const shapes=Object.keys(formations);
const rules=['plain','posts','bonus','full'];
const queues={5:[],6:['0-5'],8:['0-7','0-6']};
function fight(roster,reserveIds,field,formation,mode,rotated,frames) {
  const b=createPostBattle({roster,formation,field,mode,rotated,reserveIds});
  const local=p=>sideCell(p,b.player);
  const active=roster.filter(u=>!reserveIds.includes(u.id));
  assert.deepEqual(b.units.map(u=>[u.id,u.type,u.hp,local(u)]),active.map(u=>[u.id,u.type,u.troops,sideCell(u,0)]));
  assert.deepEqual(b.reserve.map(u=>u.id),reserveIds);
  function snapshot(){
    if(!frames) return;
    const units=roster.map(v=>{
      const u=b.units.find(e=>e.id===v.id);
      return u?[u.x,u.y,u.hp]:[-1,-1,v.troops];
    });
    const last=frames.at(-1)?.[1];
    if(!last||b.result!==null||units.some((v,i)=>v.some((n,k)=>n!==last[i][k]))) frames.push([b.timeMs,units]);
  }
  snapshot();
  while(b.result===null) {
    stepPostBattle(b);
    snapshot();
  }
  const hp=roster.map(v=>b.units.find(u=>u.id===v.id)?.hp??v.troops);
  const attacks=b.events.filter(e=>e.amount>0);
  for(const [i,u] of roster.entries()) {
    assert.equal(hp[i]+attacks.reduce((n,e)=>n+(e.target===u.id?e.amount:0),0),u.troops);
  }
  const margin=hp.reduce((total,n,i)=>total+(roster[i].side?-n:n),0);
  const ride=attacks.find(e=>e.actor==='0-4');
  const entries=b.events.filter(e=>e.kind==='entry').map(e=>({...e,...local(e)}));
  assert.deepEqual([...entries.map(e=>e.actor),...b.reserve.map(u=>u.id)],reserveIds);
  return {margin,hp,time:b.timeMs,first:ride?.timeMs??null,target:ride?.target??null,entries,
    timeout:b.result==='draw'&&hp.some(Boolean)};
}

function sample({count,budget},example) {
  const rows=[],reserveIds=queues[count];
  for(const [opponent,layouts] of Object.entries(TRIAL_LAYOUTS)) for(const layout of Object.keys(layouts))
    for(const field of Object.keys(TRIAL_FIELDS)) for(const strength of Object.keys(TRIAL_STRENGTHS)) {
      if(example && (field!==example.field || opponent!==example.opponent || strength!==example.strength)) continue;
      const group={opponent,layout,field,strength,count,budget};
      const roster=musterPosts(group);
      roster.forEach(Object.freeze);
      Object.freeze(roster);
      const samples=[];
      for(const formation of shapes) {
        const row={...group,formation};
        for(const rule of rules) {
          const frames=example?[]:null;
          const result=fight(roster,reserveIds,field,formation,rule,false,frames);
          assert.deepEqual(fight(roster,reserveIds,field,formation,rule,true),result,JSON.stringify([group,formation,rule]));
          row[rule]=result;
          if(example) row[rule].frames=frames;
        }
        if(!reserveIds.length && samples.length) assert.deepEqual(row.plain,samples[0].plain);
        if(example) Object.assign(row,{roster,reserveIds});
        samples.push(row);
      }
      rows.push(...samples);
    }
  return rows;
}
// Learn a single choice on four fields, test on the unseen fifth. Both
// methods see the player's roster. Only the second sees enemy deployment.
function transfer(rows,key) {
  const by=(list,field)=>Object.values(Object.groupBy(list,field));
  const plan=r=>r.formation;
  const best=list=>by(list,plan).map(group=>({
    choice:plan(group[0]),wins:group.filter(r=>r[key].margin>0).length,
    margin:group.reduce((n,r)=>n+r[key].margin,0),
  })).sort((a,b)=>b.wins-a.wins || b.margin-a.margin)[0].choice;
  const won=(group,choice)=>Number(group.find(r=>plan(r)===choice)[key].margin>0);
  let fixed=0,read=0,gains=0,losses=0;
  for(const own of by(rows,r=>[r.budget,r.count])) for(const test of by(own,r=>r.field)) {
    const training=own.filter(r=>r.field!==test[0].field);
    const base=best(training);
    for(const enemy of by(test,r=>[r.opponent,r.layout])) {
      const counter=best(training.filter(r=>r.opponent===enemy[0].opponent&&r.layout===enemy[0].layout));
      for(const battle of by(enemy,r=>r.strength)) {
        const a=won(battle,base),b=won(battle,counter);
        fixed+=a;read+=b;gains+=Number(b>a);losses+=Number(a>b);
      }
    }
  }
  return {rule:key,fixed,read,gains,losses};
}
function summarize(rows) {
  const groups=[];
  for(let i=0;i<rows.length;i+=shapes.length) groups.push(rows.slice(i,i+shapes.length));
  const wins=(r,k)=>r[k].margin>0;
  const byFormation=shapes.map((formation,i)=>{
    const n=fn=>groups.filter(g=>fn(g[i],g)).length;
    return {formation,n:groups.length,...Object.fromEntries(rules.map(k=>[k,n(r=>wins(r,k))])),
      unique:n((r,g)=>wins(r,'full')&&g.every(t=>r===t||!wins(t,'full'))),
      plus:n(r=>wins(r,'full')&&!wins(r,'posts')),minus:n(r=>!wins(r,'full')&&wins(r,'posts')),
      timeout:n(r=>rules.some(k=>r[k].timeout))};
  });
  const byRoster=Object.keys(queues).map(Number).map(count=>{
    const subset=groups.filter(g=>g[0].count===count);
    const n=fn=>subset.filter(fn).length;
    return {count,n:subset.length,...Object.fromEntries(rules.map(k=>[k,
      n(g=>g.some(r=>wins(r,k))&&g.some(r=>!wins(r,k)))])),
      allWin:n(g=>g.every(r=>wins(r,'full'))),noneWin:n(g=>!g.some(r=>wins(r,'full'))),
      entered:subset.flat().filter(r=>r.full.entries.length).length};
  });
  return {byFormation,byRoster,transfer:rules.map(k=>transfer(rows,k))};
}
if(!isMainThread) parentPort.postMessage(sample(workerData));
else if(process.argv[2]==='--replay') {
  const [opponent='riders',field='open',strength='even',budget='even',size='8']=process.argv.slice(3);
  const rows=sample({count:Number(size),budget},{opponent,field,strength});
  assert.ok(rows.length);
  const terrain=Array.from({length:HEX_GRID.rows},(_,y)=>Array.from({length:HEX_GRID.cols},(_,x)=>trialGround(field,x,y)));
  console.log(JSON.stringify({formations,terrain,rows}));
} else {
  const tasks=[5,6,8].flatMap(count=>Object.keys(weights).map(budget=>({count,budget})));
  const rows=(await Promise.all(tasks.map(job=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:job});
    worker.once('message',resolve);
    worker.once('error',reject);
    worker.once('exit',code=>{if(code)reject(new Error('worker exit '+code));});
  })))).flat();
  const summary=summarize(rows);
  if(process.argv.includes('--json')) console.log(JSON.stringify({summary,rows}));
  else {console.table(summary.byFormation);console.table(summary.byRoster);console.table(summary.transfer);}
}
