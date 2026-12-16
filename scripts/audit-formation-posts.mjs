// node scripts/audit-formation-posts.mjs [--json | --replay opponent field strength budget count]
import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {HEX_GRID,sideCell} from '../hex-grid.mjs';
import {TRIAL_FIELDS,TRIAL_LAYOUTS,TRIAL_STRENGTHS,stepTrial,trialGround} from '../formation-trial.mjs';
import {createMusterBattle} from '../trial-muster.mjs';
import {formations,weights,musterPosts,preparePosts,postPriorities} from './trial-formation-posts.mjs';

const shapes=Object.keys(formations);
const rules=['place','posts'];
const fill=['normal','swap'];
function fight(roster,field,rule,rotate,frames) {
  const team=rotate?roster.map(u=>({...u,side:1-u.side,...sideCell(u,1)})):roster;
  const b=createMusterBattle(team,field,rotate);
  const ai=rule==='posts';
  if(ai) preparePosts(b);
  function snapshot(){
    if(!frames) return;
    const units=b.units.map(u=>[u.x,u.y,u.hp]);
    const last=frames.at(-1)?.[1];
    if(!last || b.result!==null || units.some((v,i)=>v.some((n,k)=>n!==last[i][k]))) frames.push([b.timeMs,units]);
  }
  snapshot();
  while(b.result===null) {
    stepTrial(b,ai?postPriorities:undefined);
    snapshot();
  }
  const hp=b.units.map(u=>u.hp);
  const margin=hp.reduce((total,n,i)=>total+(roster[i].side?-n:n),0);
  const attacks=b.events.filter(e=>e.amount>0);
  const ride=attacks.find(e=>e.actor==='0-4');
  const bows=roster.filter(u=>!u.side&&u.type==='archer').map(u=>u.id);
  const shots=new Set(attacks.filter(e=>bows.includes(e.actor)).map(e=>e.actor+'/'+e.timeMs));
  return {margin,hp,time:b.timeMs,first:ride?.timeMs??null,target:ride?.target??null,
    shots:shots.size,bowHit:attacks.find(e=>bows.includes(e.target))?.timeMs??null,
    timeout:b.result==='draw'&&hp.some(Boolean)};
}

function sample({count,budget},example) {
  const rows=[];
  for(const [opponent,layouts] of Object.entries(TRIAL_LAYOUTS)) for(const layout of Object.keys(layouts))
    for(const field of Object.keys(TRIAL_FIELDS)) for(const strength of Object.keys(TRIAL_STRENGTHS)) {
      if(example && (field!==example.field || opponent!==example.opponent || strength!==example.strength)) continue;
      const group={opponent,layout,field,strength,count,budget};
      let reference;
      for(const assignment of fill) for(const formation of shapes) {
        const roster=musterPosts({...group,formation,swap:assignment==='swap'});
        const fixed=roster.map(({id,side,type,troops,x,y})=>[id,type,troops,...(side?[x,y]:[])]);
        reference??=fixed;
        assert.deepEqual(fixed,reference);
        const row={...group,assignment,formation};
        for(const rule of rules) {
          const frames=example?[]:null;
          const result=fight(roster,field,rule,false,frames);
          assert.deepEqual(fight(roster,field,rule,true),result,JSON.stringify(row));
          row[rule]=result;
          if(example) Object.assign(row[rule],{frames,roster});
        }
        rows.push(row);
      }
    }
  return rows;
}
// Learn a single choice on four fields, test on the unseen fifth. Both
// methods see the player's roster. Only the second sees enemy deployment.
function transfer(rows,key) {
  const by=(list,field)=>Object.values(Object.groupBy(list,field));
  const plan=r=>r.assignment+'-'+r.formation;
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
  const count=fn=>rows.filter(fn).length;
  const wins=(r,k)=>r[k].margin>0;
  const unique=(r,i,k)=>wins(r,k)&&shapes.every((s,j)=>s===r.formation||!wins(rows[i-i%shapes.length+j],k));
  const byFormation=shapes.map(s=>{
    const group=rows.filter(r=>r.formation===s);
    const n=fn=>group.filter(fn).length;
    return {formation:s,n:group.length,place:n(r=>wins(r,'place')),posts:n(r=>wins(r,'posts')),
      onlyPlace:count((r,i)=>r.formation===s&&unique(r,i,'place')),
      onlyPosts:count((r,i)=>r.formation===s&&unique(r,i,'posts')),
      gain:n(r=>wins(r,'posts')&&!wins(r,'place')),loss:n(r=>!wins(r,'posts')&&wins(r,'place')),
      differentTarget:n(r=>r.posts.target!==r.place.target),
      timeout:n(r=>r.place.timeout||r.posts.timeout)};
  });
  const groups=[];
  for(let i=0;i<rows.length;i+=shapes.length*fill.length) groups.push(rows.slice(i,i+shapes.length*fill.length));
  const result=rules.map(k=>{
    const some=(g,assignment)=>g.some(r=>r.assignment===assignment&&wins(r,k));
    return {rule:k,scenarios:groups.length,
      normal:groups.filter(g=>some(g,'normal')).length,
      swapOnly:groups.filter(g=>!some(g,'normal')&&some(g,'swap')).length,
      noWin:groups.filter(g=>!g.some(r=>wins(r,k))).length,
      swapGains:count((r,i)=>r.assignment==='normal'&&!wins(r,k)&&wins(rows[i+shapes.length],k)),
      swapLosses:count((r,i)=>r.assignment==='normal'&&wins(r,k)&&!wins(rows[i+shapes.length],k))};
  });
  return {byFormation,result,transfer:rules.map(k=>transfer(rows,k))};
}
if(!isMainThread) parentPort.postMessage(sample(workerData));
else if(process.argv[2]==='--replay') {
  const [opponent='riders',field='open',strength='even',budget='even',size='5']=process.argv.slice(3);
  const rows=sample({count:Number(size),budget},{opponent,field,strength});
  assert.ok(rows.length);
  const terrain=Array.from({length:HEX_GRID.rows},(_,y)=>Array.from({length:HEX_GRID.cols},(_,x)=>trialGround(field,x,y)));
  console.log(JSON.stringify({terrain,rows}));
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
  else {console.table(summary.byFormation);console.table(summary.result);console.table(summary.transfer);}
}
