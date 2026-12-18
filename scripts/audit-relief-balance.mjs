// node scripts/audit-relief-balance.mjs [--source=...] [--phase=troops|waves|council] [--out=...]
// Use the same driver against two checkouts. Only the game modules come from --source.
import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {writeFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

const args=Object.fromEntries(process.argv.slice(2).map(a=>a.replace(/^--/,'').split('=')));
const source=workerData?.source??resolve(args.source||'.');
const load=name=>import(pathToFileURL(resolve(source,name+'.mjs')));
const {generateBattle}=await load('battle-generator');
const {lockDeployment,stepBattle,validateSave,deployUnit,TROOPS,openReinforcementCouncil,confirmReinforcementCouncil}=await load('engine');
const {RULES_VERSION}=await load('combat-rules');
const formations=RULES_VERSION>=164?await load('battle-formations'):null;
const {BATTLE_MAPS}=await load('data/design/battle-maps');
const {sideCell}=await load('hex-grid');
const {OFFICER_CATALOG}=await load('officer-catalog');
const {trainingCost}=await load('troop-training');
const {configureReserveEntry}=await load('reserve-entry');
const officer=name=>OFFICER_CATALOG.find(u=>u.name===name);
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const types=['spear','halberd','cavalry','archer'];
const positions=[[4,3],[4,4],[4,6],[2,3],[2,4],[3,1]];
const weighted=[3200,3000,3000,2400,3200,2200,2800,4000,3200];

function cases(){
 const jobs=[];
 for(const [mapId,seed,focal,rotate] of [['plain-ridges',791267,'杨昂',true],['hill-plateau',793873,'彭越',false]]){
  assert.equal(new Set(types.map(t=>officer(focal).aptitudes[t])).size,1);
  for(const opponent of ['riders','bows','line'])for(const allocation of ['equal','weighted','gold'])
  for(const side of [0,1])for(const position of ['starter','relief'])for(const type of types)
   jobs.push({phase:'troops',side,rotate,seed,mapId,opponent,position,type,allocation,focal});
 }
 // Keep the difficult matchup. Also test the player's actual council on two
 // rosters, varying only Chen Wu's preferred cell on that screen.
 for(const phase of ['waves','council']){
  const council=phase==='council';
  const maps=council?[['plain-open',906733],['hill-plateau',910931]]:[['plain-crossroads',881621],['forest-belt',895117]];
  for(const [mapId,seed] of maps)for(const reinforcement of ['riders','bows'])for(const due of [24,120])
  for(const allocation of ['equal','weighted'])for(const side of council?[0]:[0,1])
  for(const swapFront of council?[false,true]:[false])
  for(const profile of council?['auto','upper','lower']:['front','guard','second'])
   jobs.push({phase,mapId,seed,side,allocation,reinforcement,due,profile,swapFront,focal:council?'陈武':'周仓'});
 }
 const selected=jobs.filter(j=>!args.phase||j.phase===args.phase);
 assert.ok(selected.length,'use --phase=troops, waves or council');
 return selected;
}

function makeDraft({side,seed,mapId,opponent,position,type,allocation,focal,rotate,reinforcement,due,phase,swapFront}){
 const forces=[
  [['文聘','halberd'],['李典','spear'],['徐盛','halberd'],['曹性','archer'],['王粲','archer'],['马岱','cavalry'],['周仓','spear'],['陈武','halberd'],['刘辟','archer']],
  [['张任','halberd'],['陈登','spear'],['张绣','cavalry'],['韩当','archer'],['蒋济','archer'],['臧霸','spear'],['宋谦','halberd'],['张济','cavalry'],['严颜','archer']]
 ];
 const focus=position==='starter'?5:7;
 if(phase==='troops')forces[0][focus]=[focal,type];
 if(opponent==='riders')forces[1][5]=['郭汜','cavalry'];
 if(opponent==='bows')forces[1][5]=['丁奉','archer'];
 if(opponent==='line')forces[1][2]=['霍峻','spear'];
 const swaps=rotate?[0,3,4,8]:swapFront?[0,3,4]:phase==='council'?[4]:[];
 for(const slot of swaps)
  [forces[0][slot],forces[1][slot]]=[forces[1][slot],forces[0][slot]];
 if(reinforcement==='riders')forces[1].splice(7,2,['张济','cavalry'],['郭汜','cavalry']);
 if(reinforcement==='bows')forces[1].splice(7,2,['严颜','archer'],['丁奉','archer']);
 const teams=forces.map((army,i)=>army.map(([name,kind],j)=>{
  let troops=allocation==='weighted'?weighted[j]:3000;
  if(i===0&&focus===j&&allocation==='gold'){
   troops=900000/TROOPS[kind].goldPerThousand;
   assert.equal(trainingCost(kind,troops),900);
  }
  return {id:officer(name).id,type:kind,troops,level:10,retreatAt:null,...(j<7?{first:j<6}:{})};
 }));
 if(side)teams.reverse();
 return {seed,mapId,terrain:BATTLE_MAPS[mapId].terrain,battleKind:'field',limit:600,events:[],shieldPercent:0,
  ownTeam:teams[0].slice(0,7),enemyTeam:teams[1].slice(0,7),
  reinforcements:teams.map((army,i)=>({side:i,tick:i===side?48:due??48,name:'后援军团',team:army.slice(7)}))};
}

function opening(spec){
 const draft=makeDraft(spec),state=generateBattle(draft),b=state.battle;
 // Fixed deployment control. Clear the standalone enemy's automatic plan too.
 if(b.sides[1].formations){
  const {chooseBattleFormation}=formations;
  for(const [side,army] of b.sides.entries())for(const id of Object.keys(army.formations))
   assert.equal(chooseBattleFormation(b,id,'line',side),null);
 }
 for(const i of [0,1]){
  const team=i?draft.enemyTeam:draft.ownTeam,own=b.sides[i].units;
  const reserve=own.find(u=>u.id===team[6].id);
  if(reserve.status==='active'){
   const off=team.slice(0,6).find(q=>own.find(u=>u.id===q.id).status==='reserve');
   assert.equal(deployUnit(b,off.id,reserve.x,reserve.y,i),null);
  }
  for(const [j,u] of team.slice(0,6).entries()){
   let [x,y]=positions[j];
   if(spec.profile&&i===spec.side&&j===1)[x,y]=spec.profile==='guard'?[2,2]:[4,2];
   if(spec.rotate&&j===5)[x,y]=[3,3];
   const p=sideCell({x,y},i);
   assert.equal(deployUnit(b,u.id,p.x,p.y,i),null);
  }
  // Clear any preference automatically set in the enemy's deployment preview
  // so both sides have identical instructions across rulesets.
  const second=spec.profile==='second'&&i===spec.side;
  assert.equal(configureReserveEntry(b,reserve.id,second?sideCell({x:2,y:2},i):null,i),null);
  for(const entry of [...team,...draft.reinforcements[i].team]){
   const u=own.find(v=>v.id===entry.id);
   assert.equal(u.initial,entry.troops);
   assert.equal(u.type,entry.type);
   assert.equal(u.status,entry.first?'active':'reserve');
  }
 }
 assert.equal(lockDeployment(b),null);
 validateSave(structuredClone(state));
 return state;
}

function play(spec){
 const state=opening(spec),b=state.battle;
 const units=b.sides.flatMap(s=>s.units);
 const stats=new Map(units.map(u=>[u.id,{side:u.side,id:u.id,type:u.type,initial:u.initial,
  due:u.arrivalTick??0,damage:0,first:null}]));
 // A starter can retain an unused preference from the initial AI preview.
 // Record its actual cell and only the reserves' effective preferences.
 const input=digest([b.seed,spec.mapId,units.map(u=>[u.id,u.side,u.type,u.initial,u.level,u.x,u.y,
  u.status==='reserve'?u.reserveEntry:null,u.arrivalTick])]);
 const snapshots=[],council=spec.phase==='council';
 const options={aiSides:council?[1]:spec.phase==='waves'?[0,1]:[],pauseForReinforcements:council};
 let beforeCouncil,copy;
 while(!b.result){
  const t=b.tick;
  stepBattle(b,options);
  if(b.reinforcementCouncil){
   assert.ok(council&&!beforeCouncil);
   assert.equal(b.tick,48);
   assert.equal(openReinforcementCouncil(b),null);
   beforeCouncil=digest(b);
   copy=validateSave(JSON.parse(JSON.stringify(state))).battle;
   for(const board of [b,copy]){
    const point=spec.profile==='auto'?null:{x:4,y:spec.profile==='upper'?1:6};
    assert.equal(configureReserveEntry(board,officer(spec.focal).id,point),null);
    assert.equal(confirmReinforcementCouncil(board),null);
   }
   continue;
  }
  if(copy)stepBattle(copy,options);
  assert.ok(b.tick>t||b.result);
  for(const e of b.effects){
   const r=stats.get(e.from),target=stats.get(e.to);
   if(!r||!target||r.side===target.side||e.phase!=='impact'||!(e.damage>0))continue;
   r.damage+=e.damage;
   r.first??=b.tick;
  }
  if([24,48,96,120].includes(b.tick))snapshots.push({tick:b.tick,
   active:b.sides.map(s=>s.units.reduce((n,u)=>n+(u.status==='active'?u.hp:0),0))});
 }
 if(copy)assert.deepEqual(copy,b);
 validateSave(state);
 for(const u of units){
  const r=stats.get(u.id),d=u.deploymentBehavior;
  const arrival=u.arrivalConfirmed===false?null:r.due;
  if(d){
   assert.ok(arrival!==null&&d.createdAt>=arrival);
   assert.ok(sideCell(d.origin,u.side).x<=4);
   assert.ok(r.first===null||r.first>=d.createdAt);
  }else assert.equal(r.first,null);
  Object.assign(r,{arrival,entry:d?.createdAt??null,cell:d?.origin,guard:d?.guardId,screen:d?.screenId,flank:d?.flank,
   hp:u.hp,status:u.status,casts:u.tacticCasts});
 }
 const remaining=b.sides.map(s=>s.units.reduce((n,u)=>n+(
  u.arrivalConfirmed!==false&&['active','reserve'].includes(u.status)?u.hp:0),0));
 const gap=remaining[spec.side]-remaining[1-spec.side];
 return {...spec,input,beforeCouncil,snapshots,ticks:b.tick,...b.result,remaining,gap,
  focus:stats.get(officer(spec.focal).id),units:[...stats.values()]};
}

function summarize(rows){
 const key=r=>r.phase==='troops'?[r.allocation,r.position,r.type].join('/'):[r.phase,r.reinforcement,r.due,r.profile].join('/');
 return Object.entries(Object.groupBy(rows,key)).map(([group,list])=>{
  const mean=(set,fn)=>set.length?Math.round(set.reduce((n,r)=>n+fn(r),0)/set.length):null;
  const entered=list.filter(r=>r.focus.entry!==null),hit=entered.filter(r=>r.focus.first!==null);
  return {group,battles:list.length,wins:list.filter(r=>r.winner===r.side).length,gap:mean(list,r=>r.gap),
   arrived:list.filter(r=>r.focus.arrival!==null).length,entered:entered.length,hits:hit.length,
   wait:mean(entered,r=>r.focus.entry-r.focus.arrival),toHit:mean(hit,r=>r.focus.first-r.focus.entry),
   damage:mean(list,r=>r.focus.damage)};
 });
}

if(!isMainThread)parentPort.postMessage(workerData.jobs.map(play));
else{
 const jobs=cases(),count=Number(args.jobs||6);
 assert.ok(Number.isInteger(count)&&count>0&&count<=jobs.length);
 const batches=await Promise.all(Array.from({length:count},(_,i)=>new Promise((ok,bad)=>{
  const worker=new Worker(new URL(import.meta.url),{workerData:{source,jobs:jobs.filter((_,k)=>k%count===i)}});
  worker.once('message',ok);
  worker.once('error',bad);
  worker.once('exit',code=>{if(code)bad(Error('worker exited '+code));});
 })));
 const rows=jobs.map((_,i)=>batches[i%count][Math.floor(i/count)]);
 const councils=rows.filter(r=>r.phase==='council');
 for(const group of Object.values(Object.groupBy(councils,r=>r.input))){
  assert.equal(group.length,3);
  assert.ok(group[0].beforeCouncil&&group.every(r=>r.beforeCouncil===group[0].beforeCouncil));
 }
 const summary=summarize(rows);
 if(args.out){
  mkdirSync(dirname(args.out),{recursive:true});
  writeFileSync(args.out,JSON.stringify({rules:RULES_VERSION,summary,rows}));
 }
 console.table(summary);
}
