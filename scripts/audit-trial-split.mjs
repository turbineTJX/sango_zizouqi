// node scripts/audit-trial-split.mjs [--json]
// Same 10,000-person army against all public red lineups. Each matchup is
// checked again with both sides and terrain rotated, never counted twice.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {sideCell} from '../hex-grid.mjs';
import {stepTrial,TRIAL_FIELDS,TRIAL_LAYOUTS,TRIAL_STRENGTHS} from '../formation-trial.mjs';
import {createMusterBattle,trialMuster,musterReserve,splitMusterUnit} from '../trial-muster.mjs';

const names={h:'halberd',a:'archer',s:'spear',r:'cavalry'};
const plans=[];
function plan(label,posts,counts) {
  const team=posts.split(' ').map(([type,x,y],i)=>({
    id:'0-'+i,side:0,type:names[type],x:Number(x),y:Number(y),troops:counts[i]??counts[0],
  }));
  assert.equal(musterReserve(team),0);
  plans.push({label,team});
  return team;
}

// Keep total soldiers per type fixed and only split off one new unit each time.
const mixed=plan('四队合兵','h33 a12 s11 r15',[2500]);
const additions=[[1,4],[3,4],[3,0],[2,5]];
for(const [i,slot] of [1,0,3,2].entries()) {
  const team=structuredClone(plans.at(-1).team);
  assert.ok(splitMusterUnit(team,'0-'+slot,...additions[i]));
  assert.equal(musterReserve(team),0);
  for(const {type,troops} of mixed) {
    assert.equal(team.filter(u=>u.type===type).reduce((s,u)=>s+u.troops,0),troops);
  }
  plans.push({label:'分为'+team.length+'队',team});
}
plan('四队重戟骑','h33 a12 s11 r15',[3500,2000,1000,3500]);
plan('双弓后撤','h33 a14 a12 s11 r15',[3500,1000,1000,1000,3500]);
plan('双弓均分','h33 a14 a12 s11 r15',[2000]);
plan('双骑均分','h33 r30 a12 s11 r36',[2000]);
plan('双骑重兵','h33 r30 a12 s11 r36',[1000,3500,1000,1000,3500]);
plan('一骑七弓','r33 a21 a22 a23 a24 a25 a13 a14',[3000,1000,1000,1000,1000,1000,1000,1000]);
plan('一戟七弓','h33 a21 a22 a23 a24 a25 a13 a14',[3000,1000,1000,1000,1000,1000,1000,1000]);
plan('八弓单翼','a30 a31 a32 a33 a20 a21 a22 a23',[1240,1260,1240,1260,1260,1240,1260,1240]);
plan('八弓横排','a30 a31 a32 a33 a34 a35 a36 a37',[1240,1260,1240,1260,1260,1240,1260,1240]);
plan('八骑中路','r32 r33 r34 r35 r22 r23 r24 r25',[1240,1260,1240,1260,1260,1240,1260,1240]);
plan('五骑中路','r32 r33 r34 r35 r23',[2000]);
plan('两队重骑','r33 r34',[5000]);
plan('单骑','r33',[10000]);
plan('单弓','a33',[10000]);
const rows=[];
for(const field of Object.keys(TRIAL_FIELDS)) for(const [opponent,layouts] of Object.entries(TRIAL_LAYOUTS))
  for(const layout of Object.keys(layouts)) for(const strength of Object.keys(TRIAL_STRENGTHS)) {
    const team=trialMuster(opponent,'line',layout,strength).filter(u=>u.side);
    rows.push({opponent,layout,strength,field,team});
  }

function simulate(roster,field,rotate) {
  const team=rotate?roster.map(u=>({...u,...sideCell(u,1),side:1-u.side})):roster;
  const b=createMusterBattle(team,field,rotate);
  while(b.result===null) stepTrial(b);
  const hp=b.units.map(u=>u.hp);
  const outcome=b.result==='draw'?'draw':b.result===Number(rotate)?'win':'loss';
  return {outcome,hp,ms:b.timeMs,timeout:outcome==='draw'&&hp.some(Boolean)};
}
if(!isMainThread) {
  const {start,stride}=workerData;
  for(let i=start;i<plans.length;i+=stride) {
    const results=rows.map(r=>{
      const roster=[...plans[i].team,...r.team];
      const before=simulate(roster,r.field,false);
      assert.deepEqual(simulate(roster,r.field,true),before);
      return before;
    });
    parentPort.postMessage({i,results});
  }
} else {
  const stride=4;
  await Promise.all(Array.from({length:stride},(_,start)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{start,stride}});
    w.on('message',({i,results})=>{plans[i].results=results;});
    w.on('error',reject);
    w.on('exit',code=>code?reject(new Error('worker exit '+code)):resolve());
  })));
  const summary=plans.map(({label,results})=>{
    const wins=(where)=>results.filter((r,i)=>r.outcome==='win' && where(rows[i])).length;
    return {label,wins:wins(()=>true),total:results.length,even:wins(r=>r.strength==='even'),
      focused:wins(r=>r.strength==='focused'),reinforced:wins(r=>r.strength==='reinforced'),
      vsSix:wins(r=>r.team.length===6),draw:results.filter(r=>r.outcome==='draw').length,
      timeout:results.filter(r=>r.timeout).length};
  });
  const sha=createHash('sha256');
  for(const name of ['formation-trial','trial-muster','hex-grid','data/design/battle-terrain','data/design/battle-maps'])
    sha.update(readFileSync(new URL('../'+name+'.mjs',import.meta.url)));
  if(process.argv.includes('--json')) console.log(JSON.stringify({engine:sha.digest('hex'),summary,plans,rows}));
  else console.table(summary);
}
