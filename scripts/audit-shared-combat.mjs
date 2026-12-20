// Run the same inputs against different checkouts with --source=... --out=... [--validation] [--phase=base|formations|live|history|field].
import assert from 'node:assert/strict';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import {isMainThread,Worker,parentPort,workerData} from 'node:worker_threads';
const args=workerData?.args||Object.fromEntries(process.argv.slice(2).map(a=>a.slice(2).split('=')));
const load=name=>import(pathToFileURL(resolve(args.source||'.',name+'.mjs')));
const {generateBattle}=await load('battle-generator');
const {planBattleCouncilsAI,lockDeployment,stepBattle,battleWounded,validateSave,STRATAGEMS}=await load('engine');
const {RULES_VERSION}=await load('combat-rules');
const {OFFICER_CATALOG}=await load('officer-catalog');
const {officerTraits}=await load('officer-traits');
const {BATTLE_MAPS}=await load('data/design/battle-maps');
const {swapCustomBattle,validateCustomBattle}=await load('custom-battle');
const {HISTORICAL_BATTLES,historicalBattleDraft}=await load('historical-battle-library');
const {createMapDocument,MAP_CATEGORIES}=await load('battle-map-document');
const {applyMapToDraft}=await load('battle-map-library');
const {trainingCost}=await load('troop-training');
const {unitAttributes}=await load('unit-stats');
const {sideBonds}=await load('bonds');
const validation=Object.hasOwn(args,'validation');
const phase=args.phase||'base';
const plans=phase==='formations'?await load('battle-formations'):null;
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0);
const seeds=phase==='history'?Array.from({length:16},(_,i)=>1072139+i*223)
 :phase==='field'&&validation?[937181,953237,961721,973201,981437,997411]
 :validation?[937181,953237]:[617113,683021];
const types=['halberd','archer','spear','cavalry','archer','spear','halberd','cavalry','archer','spear'];
const ships=['mengchong','louShip','ship','fightingShip'];
// Separate armies have similar command and martial ability. The stronger
// comparison uses the same branches and levels, with real higher-rated officers.
const ordinary=OFFICER_CATALOG.filter(o=>o.leadership>=63&&o.leadership<=76&&o.force>=62&&o.force<=83&&!officerTraits(o).length);
const elite=OFFICER_CATALOG.filter(o=>o.leadership>=86&&o.force>=82&&!officerTraits(o).length);
const ordered=pool=>pool.slice().sort((a,b)=>a.leadership-b.leadership||a.id.localeCompare(b.id));
const people=ordered(ordinary),veterans=ordered(elite);
const cases=[];
for(const seed of seeds)for(const side of [0,1])for(const allocation of ['equal','weighted']){
 const options={seed,side,allocation};
 // Preset budgets and scripted events are for scenario diagnostics only.
 if(phase==='history'){
  if(allocation==='equal')for(const {id} of HISTORICAL_BATTLES)cases.push({...options,scene:id,comparison:'history'});
 }else if(phase==='live'){
  for(const scene of ['pair','siege','water','columns'])for(const comparison of ['numbers','quality'])cases.push({...options,scene,comparison});
 }else if(phase==='field'){
  // Full personal kits and commands at equal strength, then vary one side.
  for(const comparison of ['peer','plus5','plus10','numbers','quality','outnumbered'])
   cases.push({...options,scene:'field',comparison});
 }else if(phase==='formations'){
  for(const scene of ['field','siege','water','columns'])for(const formation of Object.keys(plans.BATTLE_FORMATIONS))
   cases.push({...options,scene,comparison:'placement',formation});
 }else{
  assert.equal(phase,'base');
  for(const scene of ['pair','field','siege','water','columns'])for(const comparison of ['peer','numbers','quality','outnumbered'])
   cases.push({...options,scene,comparison});
  if(allocation==='equal')for(const comparison of ['peer','numbers','quality'])cases.push({...options,scene:'duel',comparison});
 }
}
function opening(job){
 const {side,seed,scene,allocation,comparison}=job;
 if(comparison==='history'){
  const draft=historicalBattleDraft(scene);draft.seed=seed;
  return side?swapCustomBattle(draft):draft;
 }
 const strong=['quality','outnumbered'].includes(comparison);
 const count=({duel:1,pair:2,columns:10})[scene]||6;
 const mapId=(validation?['plain-crossroads','hill-plateau']:['plain-open','plain-ridges'])[seeds.indexOf(seed)%2];
 const start=(validation?20:0)+seeds.indexOf(seed)*5;
 const team=i=>types.slice(0,count).map((type,j)=>{
  const p=people[(start+j*5)%people.length],q=people[(start+j*5+1)%people.length];
  const u=strong&&!i?veterans[(start+j)%veterans.length]:((i+j)%2?p:q);
  const weighted=allocation==='weighted'?[1.2,.8,1.1,.9,1,1,1.2,.8,1,1][j]:1;
  const bonus=i===0?({plus5:1.05,plus10:1.10,numbers:1.25}[comparison]??1)
    :comparison==='outnumbered'?1.25:1;
  const troops=Math.round((count<=2?2000:3000)*weighted*bonus);
  const equipment={ship:scene==='water'?ships[j%4]:null,siege:scene==='siege'&&!i&&j===2?'ram':null};
  return {id:u.id,level:count<=2?1:5,type,troops,equipment,retreatAt:null};
 });
 const armies=[team(0),team(1)];
 let draft={seed,mapId,terrain:BATTLE_MAPS[mapId].terrain,limit:600,shieldPercent:scene==='siege'?15:0,
  battleKind:scene==='siege'?'siege':'field',gateHp:12000,ownTeam:armies[0].slice(0,7),enemyTeam:armies[1].slice(0,7)};
 if(scene==='columns')draft.reinforcements=armies.flatMap((a,i)=>[
  {side:i,name:'策应',team:a.slice(7,9),tick:36},{side:i,name:'后军',team:a.slice(9),tick:96}]);
 if(scene==='water'){
  const map=createMapDocument(null,MAP_CATEGORIES.naval);
  map.id='custom-map:016fa271-0312-4ce8-aa57-b21e4e7d82ff';
  map.deployment='naval';map.tiles=map.tiles.map(row=>row.map(()=>'water'));
  draft=applyMapToDraft(draft,map);
 }
 return side?swapCustomBattle(draft):validateCustomBattle(draft);
}
function play(job){
 const state=generateBattle(opening(job)),b=state.battle;
 const all=b.sides.flatMap(s=>s.units);
 const isolated=phase==='base'||phase==='formations';
 if(isolated){
  for(const u of all){
   assert.equal(officerTraits(u).length,0);
   u.bondGrowth.levels={};
   u.tacticRecoveryUntil=b.maxTicks+1;
  }
  for(const r of [b,b.enemyCommand])r.commandReady=Object.fromEntries(Object.keys(STRATAGEMS).map(id=>[id,b.maxTicks+1]));
 }
 planBattleCouncilsAI(b,[0,1]);
 if(plans)for(const side of [0,1]){
  const armyId=side?'a2':'a1';
  assert.equal(plans.chooseBattleFormation(b,armyId,side===job.side?job.formation:'line',side),null);
 }
 const layout=all.map(u=>[u.id,u.side,u.armyId,u.type,u.equipment,u.level,u.initial,u.x,u.y,u.reserveEntry,u.arrivalTick]);
 for(const u of all)if(job.scene==='water')assert.ok(u.formType);
 assert.equal(lockDeployment(b),null);
 const first=new Map(),hits=new Map();
 const openings=b.sides.map(s=>s.units.filter(u=>u.status==='active').map(u=>{
  const a=unitAttributes(u,b);return [u.id,u.leadership,u.force,u.intellect,u.politics,a.attack,a.defense];
 }));
 const options={aiSides:[0,1],pauseForReinforcements:false};
 let copy;
 while(!b.result){
  if(!isolated&&b.tick===12&&!job.side&&job.seed===seeds[0])copy=validateSave(JSON.parse(JSON.stringify(state))).battle;
  stepBattle(b,options);
  if(copy)stepBattle(copy,options);
  assert.ok(b.tick<=b.maxTicks);
  for(const e of b.effects)if(e.phase==='impact'&&e.damage>0){
   if(!first.has(e.from))first.set(e.from,b.tick);
   hits.set(e.from,(hits.get(e.from)||0)+e.damage);
  }
 }
 if(copy)assert.deepEqual(copy,b);
 if(!isolated)validateSave(state);
 else{
  assert.ok(all.every(u=>!u.skillCasts));
  assert.ok(!b.commandSerial&&!b.enemyCommand.commandSerial);
  for(const side of [0,1])assert.ok(!Object.values(sideBonds(b,side)).some(x=>x?.tier>0));
 }
 const results=b.sides.map(s=>{
  const units=s.units;
  const initial=sum(units,u=>u.initial),remaining=sum(units,u=>u.hp),wounded=sum(units,battleWounded);
  return {initial,remaining,wounded,killed:initial-remaining-wounded,refillGold:sum(units,u=>trainingCost(u,u.initial-u.hp)),
   formations:s.formations,entries:units.map(u=>({id:u.id,due:u.arrivalConfirmed===false?null:u.arrivalTick??0,
    cell:u.deploymentBehavior?.origin,entry:u.deploymentBehavior?.createdAt??null,firstHit:first.get(u.id)??null,damage:hits.get(u.id)||0,hp:u.hp}))};
 });
 return {...job,layout,openings,results,winner:b.result.winner,reason:b.result.reason,ticks:b.tick,gate:b.siege?.gate.hp,
  gap:results[job.side].remaining-results[1-job.side].remaining};
}
if(!isMainThread)parentPort.postMessage(workerData.jobs.map(play));
else{
 const n=Number(args.jobs||5);
 assert.ok(Number.isInteger(n)&&n>0&&n<=cases.length);
 const batches=await Promise.all(Array.from({length:n},(_,i)=>new Promise((ok,bad)=>{
  const worker=new Worker(new URL(import.meta.url),{workerData:{args,jobs:cases.filter((_,j)=>j%n===i)}});
  worker.once('message',ok);worker.once('error',bad);worker.once('exit',code=>{if(code)bad(Error('worker exited '+code));});
 })));
 const rows=cases.map((_,i)=>batches[i%n][Math.floor(i/n)]);
 const summary=Object.entries(Object.groupBy(rows,r=>r.scene+'/'+(r.formation||r.comparison))).map(([group,list])=>{
  const mean=fn=>Math.round(sum(list,fn)/list.length);
  return {group,count:list.length,wins:list.filter(r=>r.winner===r.side).length,draws:list.filter(r=>r.winner===null).length,
   gap:mean(r=>r.gap),ticks:mean(r=>r.ticks),dead:mean(r=>r.results[r.side].killed),gold:mean(r=>r.results[r.side].refillGold)};
 });
 if(args.out){mkdirSync(dirname(args.out),{recursive:true});writeFileSync(args.out,JSON.stringify({phase,validation,rules:RULES_VERSION,summary,rows}));}
 console.table(summary);
}
