// Input: node scripts/audit-trial-depth.mjs --json > matrix.json
// Usage: node scripts/summarize-trial-depth.mjs matrix.json [--external]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {sideCell} from '../hex-grid.mjs';
import {createTrialBattle,deployTrialUnit,stepTrial} from '../formation-trial.mjs';

const {design,engine,plans,rows}=JSON.parse(readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));
const scenarios=rows.map(({margins,timeouts,maxMs,...scenario})=>scenario);
assert.equal(createHash('sha256').update(JSON.stringify({plans,rows:scenarios})).digest('hex'),design);
const menu=rows.filter(r=>r.set==='menu'), shift=rows.filter(r=>r.set==='shift'), peer=rows.filter(r=>r.set==='peer');
const ids=plans.map((_,i)=>i);
const label=i=>[plans[i].army,plans[i].shape,plans[i].budget].join('/');
const unique=items=>[...new Set(items)];
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const results=a=>({n:a.length,wins:a.filter(v=>v>0).length,draws:a.filter(v=>!v).length,meanMargin:mean(a)});
assert.equal(menu.length,shift.length);
assert.ok(rows.every(r=>r.margins.length===ids.length));
assert.ok(rows.every(r=>!r.timeouts),'Review unfinished battles separately');

// Score wins, then mean survivors minus enemy survivors. Ties use the fixed
// order of the candidate list. Never fit any of these choices on the test rows.
function rank(train,allowed=ids) {
  return allowed.map(i=>({i,...results(train.map(r=>r.margins[i]))}))
    .sort((a,b)=>b.wins-a.wins || b.meanMargin-a.meanMargin || a.i-b.i);
}
const fixed=rank(menu)[0].i;
const groups=(list,key)=>Map.groupBy(list,key);
const team=r=>r.opponent ?? plans[r.peer].army;
const budget=r=>r.strength ?? plans[r.peer].budget;
const terrain=r=>r.field;
const byBoth=r=>[team(r),r.field].join('/');
const byThree=r=>[team(r),budget(r),r.field].join('/');
const sameBuild=i=>ids.filter(j=>plans[i].army===plans[j].army && plans[i].budget===plans[j].budget);
function select(train,key,allowed=ids) {
  const chosen=new Map();
  for(const [k,g] of groups(train,key)) chosen.set(k,rank(g,allowed)[0].i);
  return r=>chosen.get(key(r));
}
function predict(train,test,key,allowed=ids) {
  const pick=select(train,key,allowed);
  return test.map(r=>r.margins[pick(r)]);
}
const compare=(a,b)=>({...results(a),
  extra:a.filter((v,i)=>v>0 && b[i]<=0).length,lost:a.filter((v,i)=>v<=0 && b[i]>0).length});
function evaluate(folds,extra={}) {
  const strategies={fixed:()=>0,terrain,team,budget,byBoth,byThree,...extra};
  const scores=Object.fromEntries([...Object.keys(strategies),'shapeOnly','hindsight'].map(k=>[k,[]]));
  for (const [train,test] of folds) {
    for (const [k,key] of Object.entries(strategies)) scores[k].push(...predict(train,test,key));
    const candidate=rank(train)[0].i;
    scores.shapeOnly.push(...predict(train,test,byBoth,sameBuild(candidate)));
    scores.hindsight.push(...test.map(r=>Math.max(...r.margins)));
  }
  return Object.fromEntries(Object.entries(scores).map(([k,a])=>[k,compare(a,scores.fixed)]));
}
function profile(pool,i){
  const split=key=>Object.fromEntries([...groups(pool,key)].map(([k,rr])=>[k,results(rr.map(r=>r.margins[i]))]));
  return {plan:label(i),...results(pool.map(r=>r.margins[i])),bySize:split(r=>r.headcount),
    byTerrain:split(terrain),byArmy:split(team),byAllocation:split(budget)};
}
function bestOf(pool) {
  return rank(pool).slice(0,8).map(({i,...score})=>({plan:label(i),...score}));
}
function coverage(pool,i) {
  const losses=pool.filter(r=>r.margins[i]<=0);
  const covered=options=>losses.filter(r=>options.some(j=>r.margins[j]>0)).length;
  return {notWon:losses.length,
    onlyPositions:covered(sameBuild(i)),
    onlyTroops:covered(ids.filter(j=>plans[j].army===plans[i].army&&plans[j].shape===plans[i].shape)),
    sameArmy:covered(ids.filter(j=>plans[j].army===plans[i].army)),
    any:covered(ids)};
}
const shapes=unique(plans.map(p=>p.shape));
const peerFolds=shapes.map(s=>[peer.filter(r=>plans[r.peer].shape!==s),peer.filter(r=>plans[r.peer].shape===s)]);
const fixedScores=menu.map(r=>r.margins[fixed]);
const paired=menu.flatMap((r,k)=>{
  assert.equal([r.field,r.opponent,r.layout,r.strength].join(),[shift[k].field,shift[k].opponent,shift[k].layout,shift[k].strength].join());
  return r.margins.map((v,i)=>[v,shift[k].margins[i]]);
});
// Greedy coverage is a hindsight diagnostic. It is not a playable policy.
function greedy(pool) {
  let uncovered=pool.slice();
  const out=[];
  while(uncovered.length) {
    const {i,wins}=rank(uncovered)[0];
    if(!wins) break;
    uncovered=uncovered.filter(r=>r.margins[i]<=0);
    out.push({plan:label(i),newWins:wins,left:uncovered.length});
  }
  return out;
}
// Each peer build faces every other one from both seats on the five maps.
// Require a majority of outright wins over both seats combined.
const peers=groups(peer,r=>r.peer);
const edges=ids.map(i=>ids.filter(j=>{
  if (i===j) return false;
  const asBlue=peers.get(j).filter(r=>r.margins[i]>0).length;
  const asRed=peers.get(i).filter(r=>r.margins[j]<0).length;
  return asBlue+asRed>peers.get(j).length;
}));
function cycles(options) {
  let count=0,example;
  for(const i of options)for(const j of edges[i])if(j>i&&options.includes(j))
    for(const k of edges[j])if(k>i&&options.includes(k)&&edges[k].includes(i)) {
      count++;
      example??=[i,j,k].map(label);
    }
  return {count,possible:options.length*(options.length-1)*(options.length-2)/6,example};
}
const top=rank(peer).slice(0,plans.length/4).map(v=>v.i);
const signature=r=>r.field+'|'+r.team.map(u=>[u.type,u.x,u.y,u.troops].join(',')).sort().join('|');
const known=new Set(menu.map(signature));
assert.ok(shift.every(r=>!known.has(signature(r))));
const pressure={};
for(const [count,g] of groups(menu,r=>r.team.length)) {
  const balanced=g.filter(r=>r.strength==='even');
  const base=balanced.map(r=>r.margins[fixed]);
  const reinforced=balanced.map(r=>g.find(j=>j.opponent===r.opponent && j.field===r.field &&
    j.layout===r.layout && j.strength==='reinforced').margins[fixed]);
  pressure[count]={base:results(base),reinforced:compare(reinforced,base)};
}
const build=rank(peer)[0].i;
const examples=Object.fromEntries(['wait','rescue','wing','centre'].map(shape=>[shape,
  plans.findIndex(p=>p.army==='bows' && p.budget==='heavy' && p.shape===shape)]));
const circle=['wait','rescue','wing'];
const duels=circle.map((shape,i)=>{
  const other=circle[(i+1)%circle.length];
  return {shape,other,byField:Object.fromEntries(peers.get(examples[other]).map(r=>[r.field,r.margins[examples[shape]]]))};
});
const six=menu.filter(r=>r.opponent==='column' && r.layout==='standard' && r.strength==='focused')
  .map(r=>({field:r.field,...Object.fromEntries(Object.entries(examples).map(([k,i])=>[k,r.margins[i]]))}));

// A separate test of the frozen menu policies, independent of the one-hex
// perturbations. Opponents keep each public roster and its exact allocation.
// Red chooses a compact line or a wide front. Only a unit's role, legality
// and prior use of a layout can affect the draw, never any battle result.
function external() {
  assert.equal(engine,createHash('sha256').update(readFileSync(new URL('../formation-trial.mjs',import.meta.url))).digest('hex'));
  const policies={fixed:select(menu,()=>0),terrain:select(menu,terrain),team:select(menu,team),
    byBoth:select(menu,byBoth),byThree:select(menu,byThree),shapeOnly:select(menu,byBoth,sameBuild(fixed))};
  const seed=6121507;
  let state=seed;
  const pick=a=>a[Math.floor(((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)*a.length)];
  const signature=us=>us.map(u=>[u.type,u.x,u.y].join(',')).sort().join('|');
  const cases=[];
  for (const [opponent,rr] of groups(menu,team)) {
    const used=new Set([...rr,...shift.filter(r=>r.opponent===opponent)].map(r=>signature(r.team)));
    for (let j=0;j<8;j++) {
      let positions;
      do {
        const slots=new Set();
        const start=j<4?j:0,span=j<4?5:8;
        positions=rr[0].team.map(u=>{
          let x,y;
          do {
            x=pick(u.type==='archer'?[0,1]:u.type==='spear'?[1,2,3]:[2,3]);
            y=start+pick(Array.from({length:span},(_,i)=>i));
          } while(slots.has(x+','+y));
          slots.add(x+','+y);
          return {...sideCell({x,y},1),type:u.type};
        });
      } while(used.has(signature(positions)));
      used.add(signature(positions));
      for(const row of rr.filter(r=>r.layout==='standard')){
        const red=row.team.map((u,i)=>({...u,...positions[i]}));
        cases.push({opponent,formation:j,field:row.field,strength:row.strength,headcount:row.headcount,team:red});
      }
    }
  }
  let runs=0;
  function check(blue,red,field,damage=null) {
    const roster=[...blue,...red];
    const result=swap=>{
      const us=swap?roster.map(u=>({...u,...sideCell(u,1),side:1-u.side})):roster;
      const b=createTrialBattle(us,field,swap);
      while(b.result===null)stepTrial(b);
      assert.ok(b.result!=='draw'||b.units.every(u=>!u.hp));
      if (!swap && damage) {
        const slots=new Map(blue.map((u,i)=>[u.id,i]));
        for (const e of b.events) if (e.amount && slots.has(e.actor)) damage[slots.get(e.actor)]+=e.amount;
      }
      return {time:b.timeMs,hp:b.units.map(u=>u.hp)};
    };
    const a=result(false);
    assert.deepEqual(result(true),a);
    runs++;
    return a.hp.reduce((s,h,i)=>s+(roster[i].side?-h:h),0);
  }
  const picks=[];
  for(const r of cases) {
    const chosen=Object.entries(policies).map(([k,get])=>[k,get(r)]);
    const outcomes=new Map(unique(chosen.map(([,i])=>i)).map(i=>[i,check(plans[i].team,r.team,r.field)]));
    picks.push(Object.fromEntries(chosen.map(([k,i])=>[k,outcomes.get(i)])));
  }
  const policyMatches=runs;
  const evaluateCases=sample=>Object.fromEntries(Object.keys(policies).map(k=>
    [k,compare(sample.map(r=>r[k]),sample.map(r=>r.fixed))]));
  const cohorts={};
  for(const [k,get] of Object.entries({size:r=>r.headcount,foe:team,layout:r=>r.formation<4?'compact':'spread'})){
    cohorts[k]=Object.fromEntries([...groups(cases.map((r,i)=>({...picks[i],group:get(r)})),r=>r.group)]
      .map(([id,sample])=>[id,evaluateCases(sample)]));
  }
  // Replace just the flexible slot. Match the other four positions, the
  // flexible slot itself, both troop vectors and the entire enemy deployment.
  const matched={};
  for(const p of plans.filter(p=>['wait','wing'].includes(p.shape)&&['even','heavy'].includes(p.budget))) {
    const blue=structuredClone(p.team);
    assert.ok(deployTrialUnit(blue,blue[1].id,1,4));
    const damage=blue.map(()=>0);
    const margins=menu.map(row=>check(blue,row.team,row.field,damage));
    if(p.army==='bows')assert.deepEqual(margins,menu.map(r=>r.margins[plans.indexOf(p)]));
    matched[label(plans.indexOf(p))]={...results(margins),damagePerSlot:damage.map(x=>x/menu.length),
      bowDamage:damage.reduce((sum,n,i)=>sum+(blue[i].type==='archer'?n:0),0)/menu.length};
  }
  return {seed,cases:cases.length,policyMatches,matchedMatches:runs-policyMatches,policies:evaluateCases(picks),cohorts,matched,
    newRows:cases.map((r,i)=>({...r,margins:picks[i]}))};
}
const report={
  design,engine,cases:rows.length,plans:plans.length,pairedMatches:paired.length,
  winnerChanges:paired.filter(([a,b])=>a*b<0).length,
  menu:profile(menu,fixed),shift:profile(shift,fixed),peer:profile(peer,fixed),
  newPeer:results(peer.filter(r=>!known.has(signature(r))).map(r=>r.margins[fixed])),
  pressure,duels,six,
  highestPeerArmy:plans[build].army,consecutiveLeaders:rank(peer).findIndex(p=>plans[p.i].army!==plans[build].army),
  byField:Object.fromEntries([...groups(menu,terrain)].map(([k,g])=>[k,label(rank(g)[0].i)])),
  menuRank:bestOf(menu),peerRank:bestOf(peer),
  fixedShift:compare(shift.map(r=>r.margins[fixed]),fixedScores),
  transfer:evaluate([[menu,shift]],{memorize:r=>[r.opponent,r.field,r.layout,r.strength].join('/')}),
  holdOutPlayerShape:evaluate(peerFolds),
  recovery:{menu:coverage(menu,fixed),shift:coverage(shift,fixed),peer:coverage(peer,fixed)},
  hindsight:{menu:greedy(menu),peer:greedy(peer)},
  cycles:cycles(ids),topQuarterCycles:cycles(top),
  external:process.argv.includes('--external')?external():undefined,
};
console.log(JSON.stringify(report,(_,v)=>typeof v==='number' && !Number.isInteger(v)?Number(v.toFixed(2)):v,2));
