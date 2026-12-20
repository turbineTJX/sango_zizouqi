// node scripts/check-late-reinforcement.mjs before-1.json after-1.json ... before-3.json after-3.json
// A fixed second-year observation, separate from the AI repair judge.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const files=process.argv.slice(2);
assert.equal(files.length,6,'Supply three pairs of 120-day reports, baseline first in each pair');
const scenarios=new Set(['guandu-200','red-cliffs-208','warlords-194']);
const percent=(n,d)=>d?Number((100*n/d).toFixed(2)):null;
const sum=(rows,k)=>rows.reduce((s,r)=>s+r[k],0);
const groups=[[],[]],table=[];
const violations=[];
for(let i=0;i<files.length;i+=2){
 const pair=files.slice(i,i+2).map(f=>JSON.parse(readFileSync(f,'utf8')));
 const [a,b]=pair;
 assert.ok(scenarios.delete(a.scenario),'Unexpected or duplicate scenario');
 assert.match(a.inputHash,/^[a-f0-9]{64}$/);
 assert.equal(a.scenario,b.scenario);
 assert.equal(a.inputHash,b.inputHash,'Need the identical starting save');
 assert.deepEqual(a.initial,b.initial);
 for(const [side,r] of pair.entries()){
  const s=r.summary;
  assert.deepEqual([r.checked,r.requestedDays,s.startDay,s.through,s.days],[true,120,601,720,120]);
  assert.deepEqual(r.turns.map(t=>t.day),Array.from({length:12},(_,i)=>610+i*10));
  assert.equal(s.drafted,sum(r.turns,'drafted'));
  assert.equal(s.cityTurns,sum(r.turns,'cities'));
  assert.equal(s.received,sum(r.turns,'received'));
  assert.equal(s.potential,sum(r.turns,'potential'));
  assert.equal(s.offensiveTroops,sum(r.departures.filter(d=>d.offensive),'troops'));
  groups[side].push(r);
  table.push({scenario:r.scenario,side:side?'after':'before',drafted:s.drafted,
   highPct:s.highReservePct,offensiveTroops:s.offensiveTroops,battles:s.battles,quietTurns:s.longestQuietTurns,
   hunger:s.cityHungerDays+s.armyHungerDays,arrears:s.arrearsDays});
 }
 const strength=r=>r.summary.troops+r.summary.wounded;
 if(strength(b)<.9*strength(a))violations.push(a.scenario+' force');
 const hunger=r=>r.summary.cityHungerDays+r.summary.armyHungerDays;
 if(hunger(b)>hunger(a)+1)violations.push(a.scenario+' hunger');
}
function summarize(reports){
 const list=reports.map(r=>r.summary),turns=reports.flatMap(r=>r.turns);
 const totals=Object.fromEntries(['drafted','troops','wounded','offensiveDepartures','offensiveUnits','offensiveTroops','battles','banditBattles','hostileCaptures','cityHungerDays','armyHungerDays','arrearsDays'].map(k=>[k,sum(list,k)]));
 return {...totals,meanReserves:Math.round(sum(turns,'men')/sum(turns,'cities')),highPct:percent(sum(turns,'high'),sum(turns,'cities')),
  reserveLossPct:percent(sum(turns,'potential')-sum(turns,'received'),sum(turns,'potential')),
  longestQuietTurns:Math.max(...list.map(x=>x.longestQuietTurns))};
}
const [before,after]=groups.map(summarize);
if(after.drafted<=before.drafted&&after.offensiveTroops<=before.offensiveTroops)violations.push('no increase in paid recruits or offensive troops');
if(after.battles<before.battles)violations.push('fewer settled battles');
console.table(table);
console.log(JSON.stringify({before,after,violations},null,2));
if(violations.length)process.exitCode=1;
