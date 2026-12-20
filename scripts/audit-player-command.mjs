// node scripts/audit-player-command.mjs [--validation] [--source=...] [--out=...]
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isMainThread,Worker,workerData,parentPort} from 'node:worker_threads';

const args=workerData?.args??Object.fromEntries(process.argv.slice(2).map(s=>s.slice(2).split('=')));
const load=name=>import(pathToFileURL(resolve(args.source||'.',name+'.mjs')));
const {generateBattle}=await load('battle-generator');
const {stepBattle,lockDeployment,deployUnit,planBattleCouncilsAI,issueCommand,commandUnavailableReason,
 COMMAND_RESOURCE,battleWounded,validateSave,STRATAGEMS}=await load('engine');
const {chooseBattleFormation}=await load('battle-formations');
const {appointBattleRoles}=await load('battle-appointments');
const {stratagemAreaTargets}=await load('stratagem-area');
const {sideCell}=await load('hex-grid');
const {OFFICER_CATALOG}=await load('officer-catalog');
const {RULES_VERSION}=await load('combat-rules');
const {trainingCost}=await load('troop-training');
const {sideBondDetails}=await load('bonds');
const {BATTLE_MAPS}=await load('data/design/battle-maps');
const validation=Object.hasOwn(args,'validation');
const seeds=validation?[841931,851203,868181,877403]:[631133,662147];
const sum=(items,f)=>items.reduce((n,item)=>n+f(item),0);

const own=[['曹洪','spear'],['李典','archer'],['郭淮','halberd'],['张任','archer'],['周瑜','archer'],['鲁肃','archer']];
const enemies={
 line:[['徐盛','halberd'],['潘璋','halberd'],['丁奉','spear'],['韩当','spear'],['严颜','archer'],['陈登','archer']],
 riders:[['徐盛','halberd'],['丁奉','spear'],['张绣','cavalry'],['马岱','cavalry'],['严颜','archer'],['陈登','archer']],
 veterans:[['曹仁','halberd'],['徐盛','halberd'],['关羽','spear'],['张辽','cavalry'],['黄忠','archer'],['严颜','archer']]
};
const layouts={
 screen:[[4,3],[2,4],[4,4],[3,3],[3,4],[2,3]],
 upper:[[3,1],[1,2],[3,2],[2,1],[2,2],[1,1]],
 lower:[[3,6],[1,5],[3,5],[2,6],[2,5],[1,6]]
};
const weights=[2200,1100,2500,3900,3800,1500];
const id=name=>OFFICER_CATALOG.find(o=>o.name===name).id;
function draft({allocation,enemy,side,seed,mapId}){
 const team=(list,home)=>list.map(([name,type],i)=>({
  id:id(name),type,level:10,troops:home?(allocation==='equal'?2500:weights[i]):3000,retreatAt:null
 }));
 const teams=[team(own,true),team(enemies[enemy],false)];
 assert.equal(sum(teams[0],u=>u.troops),15000);
 assert.equal(sum(teams[1],u=>u.troops),18000);
 return {seed,mapId,terrain:BATTLE_MAPS[mapId].terrain,limit:600,battleKind:'field',
  ownTeam:teams[side],enemyTeam:teams[1-side],shieldPercent:0};
}

// Pause after a step. Shield the most damaged friendly group first.
// When that order is unavailable, prioritize the most wounded.
function command(b,side){
 const gauge=side?b.enemyCommand:b;
 if(b.result||gauge.commandProgress<COMMAND_RESOURCE.capacity)return;
 const active=b.sides[side].units.filter(u=>u.status==='active'&&u.hp>0);
 for(const key of ['fortify','heal']){
  if(commandUnavailableReason(b,key,side))continue;
  const value=u=>key==='heal'?battleWounded(u):u.initial-u.hp;
  const options=active.map(({x,y})=>{
   const point={x,y};
   const targets=stratagemAreaTargets(b,STRATAGEMS[key],point,side);
   return {point,score:sum(targets,value)};
  }).sort((a,c)=>c.score-a.score);
  const best=options[0];
  if(!best||best.score<=0)continue;
  assert.equal(issueCommand(b,key,best.point,side,{ai:false}),null);
  return {tick:b.tick,key,point:best.point};
 }
}
function play(job){
 const {side,profile}=job;
 const state=generateBattle(draft(job)),b=state.battle;
 // Start from the identical pair of legal AI proposals, so the opponent
 // never gets a second deployment in response to a change of formation.
 planBattleCouncilsAI(b,[0,1]);
 const army=b.sides[side],armyId=army.units[0].armyId;
 const manual=profile!=='auto'&&profile!=='layout';
 if(profile!=='auto'&&profile!=='orders'){
  const cells=layouts[profile==='layout'?'lower':profile];
  assert.equal(chooseBattleFormation(b,armyId,'circle',side),null);
  for(const [i,[x,y]] of cells.entries()){
   const p=sideCell({x,y},side);
   assert.equal(deployUnit(b,id(own[i][0]),p.x,p.y,side),null);
  }
 }
 if(manual)assert.equal(appointBattleRoles(b,armyId,{leader:id('张任'),advisor:id('鲁肃')},side),null);
 const setup=b.sides.map(s=>({formations:s.formations,leaders:s.commanders.map(c=>c.id),
  units:s.units.map(u=>[u.id,u.type,u.level,u.initial,u.x,u.y]),gold:sum(s.units,u=>trainingCost(u,u.initial))}));
 assert.ok(setup[side].gold<setup[1-side].gold);
 assert.equal(lockDeployment(b),null);
 const bonds=sideBondDetails(b,side),orders=[];
 const step=board=>{
  stepBattle(board,{aiSides:manual?[1-side]:[0,1],pauseForReinforcements:false});
  if(manual)return command(board,side);
 };
 let copy;
 while(!b.result){
  const order=step(b);
  if(order)orders.push(order);
  if(copy)step(copy);
  if(job.seed===seeds[0]&&b.tick===30&&manual)copy=validateSave(JSON.parse(JSON.stringify(state))).battle;
  assert.ok(b.tick<=b.maxTicks);
 }
 if(copy)assert.deepEqual(copy,b);
 validateSave(state);
 const loss=sum(army.units,u=>u.initial-u.hp),wounded=sum(army.units,battleWounded);
 return {...job,setup,bonds,orders,loss,wounded,dead:loss-wounded,ticks:b.tick,...b.result,
  troops:army.units.map(u=>({id:u.id,remaining:u.hp,healed:u.healed,casts:u.tacticCasts,damage:u.contribution.damage}))};
}
if(!isMainThread)parentPort.postMessage(workerData.jobs.map(play));
else{
 const cases=[];
 for(const seed of seeds)for(const side of [0,1])for(const allocation of ['equal','weighted'])
 for(const enemy of Object.keys(enemies))for(const profile of ['auto','layout','orders',...Object.keys(layouts)]){
  const mapId=validation?['plain-open','plain-crossroads'][seeds.indexOf(seed)%2]:'plain-open';
  cases.push({seed,mapId,side,allocation,enemy,profile});
 }
 const count=Number(args.jobs||5);
 assert.ok(Number.isInteger(count)&&count>0&&count<=cases.length);
 const batches=await Promise.all(Array.from({length:count},(_,i)=>new Promise((ok,bad)=>{
  const worker=new Worker(new URL(import.meta.url),{workerData:{args,jobs:cases.filter((_,j)=>j%count===i)}});
  worker.once('message',ok);worker.once('error',bad);
  worker.once('exit',code=>{if(code)bad(Error('worker exited '+code));});
 })));
 const rows=cases.map((_,i)=>batches[i%count][Math.floor(i/count)]);
 const groupBy=f=>Object.groupBy(rows,f);
 for(const group of Object.values(groupBy(r=>[r.seed,r.side,r.enemy,r.allocation].join('/')))){
  const [base]=group;
  for(const r of group){
   assert.deepEqual(r.setup[1-r.side],base.setup[1-r.side]);
   const roster=row=>row.setup[row.side].units.map(u=>u.slice(0,4));
   assert.deepEqual(roster(r),roster(base));
  }
 }
 const summary=Object.entries(groupBy(r=>[r.enemy,r.allocation,r.profile].join('/'))).map(([group,list])=>{
  const wins=list.filter(r=>r.winner===r.side);
  const rate=rows=>rows.length?Math.round(100*sum(rows,r=>r.loss)/sum(rows,r=>sum(r.setup[r.side].units,u=>u[3]))):null;
  return {group,games:list.length,wins:wins.length,draws:list.filter(r=>r.winner===null).length,
   lossPct:rate(list),winningLossPct:rate(wins),under25:wins.filter(r=>r.loss<3750).length};
 });
 if(args.out){mkdirSync(dirname(args.out),{recursive:true});writeFileSync(args.out,JSON.stringify({rules:RULES_VERSION,validation,summary,rows}));}
 console.table(summary);
}
