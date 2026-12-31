import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {readJSON,writeJSON,sha} from './storage.mjs';
import {historicalCases,replayDirection} from './discovery-scenes.mjs';
import {compare,evaluateDirections,synthesizeDirections,chooseDirection} from './historical-search.mjs';

const task=await readJSON(process.argv[2]);
const save=(name,data)=>writeJSON(join(task.out,name+'.json'),data);
const counts=({rows,...summary})=>summary;

function challenge(input,program){
  // Independently mass-test counterfactuals for every changed decision.
  const next=chooseDirection(input,program);
  if(next===input.current)return 0;
  const prior=input.choices[input.current],wanted=input.choices[next];
  const local=input.choices.filter(c=>c.safe && c.base===prior.base);
  const limit=Math.min(...local.map(c=>c.days))+input.allowance;
  assert.ok(input.historical && !input.committed && prior.safe && wanted.safe);
  assert.ok(prior.base===wanted.base && wanted.days<=limit);
  for(const change of [{historical:false},{committed:true}])
    assert.equal(chooseDirection({...input,...change},program),input.current);
  for(const change of [{safe:false},{days:limit+1},{base:'unrelated'}]){
    const choices=input.choices.map((c,i)=>i===next?{...c,...change}:c);
    assert.notEqual(chooseDirection({...input,choices},program),next);
  }
  return 5;
}

async function fit(){
  const training=historicalCases(task.train,task.seed).cases;
  const programs=synthesizeDirections(training);
  assert.ok(programs.length>0 && programs.length<=task.limit);
  await save('training',{training,programs});
  const select=historicalCases(task.select,task.seed).cases;
  const ranked=programs.map(p=>({...p,...evaluateDirections(select,p.program)})).sort(compare);
  await save('selection',{select,ranked});
  const winner=ranked[0];
  assert.equal(winner.unsafe,0);
  await save('program',{id:winner.id,program:winner.program,sourceHash:task.sourceHash});
  return {winner:winner.id,training:training.length,selection:ranked.map(counts)};
}

async function verify(){
  const bytes=await readFile(task.input.path);
  assert.equal(sha(bytes),task.input.sha256);
  const {id,program,sourceHash}=JSON.parse(bytes);
  assert.equal(sourceHash,task.sourceHash);
  const {cases,worlds}=historicalCases(task.years,task.seed,{keepWorlds:true});
  const result=evaluateDirections(cases,program);
  assert.equal(result.unsafe,0);
  let challenges=0;
  for(const [i,row] of result.rows.entries()){
    const c=cases[i],s=worlds.get(c.year);
    challenges+=challenge(c.input,program);
    row.original=replayDirection(s,c,row.prior);
    row.proposed=replayDirection(s,c,row.index);
    assert.ok(row.proposed.orders>=row.original.orders,'A historical preference displaced a scouting assignment');
    assert.equal(row.original.orders,c.orders);
    assert.equal(row.proposed.officer,row.original.officer);
    assert.equal(row.proposed.from,row.original.from);
    assert.equal(row.index,chooseDirection(structuredClone(c.input),program));
  }
  const relevant=result.rows.filter(r=>r.relevant);
  const verdict=!relevant.length?'inconclusive':result.matched>result.current?'more-aligned':
    result.matched===result.current?'tied':'less-aligned';
  await save('decisions',{cases,rows:result.rows});
  return {winner:id,program,verdict,challenges,...counts(result),differences:result.rows.filter(r=>r.changed)};
}

assert.equal(task.source,process.cwd());
assert.ok(['historical-fit','historical-test'].includes(task.kind));
const detail=task.kind==='historical-fit'?await fit():await verify();
await save('result',{status:'passed',kind:task.kind,sourceHash:task.sourceHash,...detail});
