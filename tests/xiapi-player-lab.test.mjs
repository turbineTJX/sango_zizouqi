import test from 'node:test';import assert from 'node:assert/strict';
import {xiapiState,xiapiCompany,plans,adaptedPlans,fixedOwnAI,playerCommand,simulateXiapi,DEV_SEEDS,XIAPI_IDS} from '../scripts/xiapi-player-lab.mjs';
import {sideBonds} from '../bonds.mjs';import {generateBattle} from '../battle-generator.mjs';import {historicalBattleDraft} from '../historical-battle-library.mjs';
import {validateSave,COMMAND_RESOURCE,fillSlots,reserveDeploymentUnit,stepBattle,issueCommand,lockDeployment} from '../engine.mjs';
import {rank} from '../field-rules.mjs';
import {rankEnemyReserves} from '../battle-ai.mjs';

test('下邳同阵开局保留原军力和援军，成功军略可重新策反，读档不重置已倒戈者',()=>{
 const s=xiapiCompany(undefined,{sixth:'zang'}),b=s.battle,stock=generateBattle(historicalBattleDraft('xiapi')).battle;
 const roster=a=>a.units.map(u=>[u.id,u.initial,u.level,u.treasureIds,u.arrivalTick]).sort();
 for(const side of [0,1])assert.deepEqual(roster(b.sides[side]),roster(stock.sides[side]));
 assert.deepEqual(b.sides[1],stock.sides[1]);
 assert.equal(b.seed,stock.seed);
 const ranked=x=>rankEnemyReserves(x,x.sides[0].units,0).map(u=>u.id);
 const diagnostic=structuredClone(b);
 for(const u of diagnostic.sides[0].units)u.bondGrowth.levels={};
 assert.deepEqual(ranked(b),ranked(diagnostic));
 assert.equal(lockDeployment(b),null);
 const record=()=>b.sides[0].field.receipts.bondCharm;
 while(!b.result&&b.commandProgress<COMMAND_RESOURCE.capacity)stepBattle(b);
 assert.equal(rank(b,0,'bondCharm'),4);
 assert.equal(record().count,1);
 const previous=record().targets;
 const active=b.sides[1].units.filter(t=>t.field?.turnedUntil>b.tick);
 assert.equal(active.length,1);
 for(const corrupt of [v=>v[0].field.turnedUntil=b.tick+25,v=>v[1].field.turnedUntil=b.tick+1]){
  const bad=structuredClone(s),units=bad.battle.sides[1].units;
  corrupt([units.find(t=>t.id===active[0].id),units.find(t=>t.status==='active'&&t.id!==active[0].id)]);
  assert.throws(()=>validateSave(bad),/在场羁绊/);
 }
 assert.ok(issueCommand(b,'disrupt',{x:-1,y:-1}));
 assert.equal(record().count,1);
 assert.equal(previous.length,1);
 const victim=b.sides[1].units.find(t=>t.id===previous[0]);
 while(!b.result&&victim.field.turnedUntil>b.tick)stepBattle(b);
 const saved=validateSave(JSON.parse(JSON.stringify(s)));
 const point={x:7,y:5,rotation:0};
 for(const board of [b,saved.battle])assert.equal(issueCommand(board,'disrupt',point),null);
 assert.equal(record().count,2);assert.equal(record().targets.length,1);
 assert.ok(record().targets.every(id=>!previous.includes(id)));
 for(const id of record().targets){
  const u=b.sides[1].units.find(u=>u.id===id);
  assert.equal(u.field.turnedUntil,b.tick+24);
  assert.ok(!(u.statuses.stun?.until>b.tick));
 }
 for(let n=0;n<10;n++){stepBattle(b);stepBattle(saved.battle);}
 assert.deepEqual(saved.battle,b);validateSave(structuredClone(s));
});

test('下邳首轮军略重整只恢复用尽的个人进阶，续战后不会重复补发',()=>{
 const s=xiapiCompany(undefined,{sixth:'zang'}),b=s.battle;
 assert.equal(lockDeployment(b),null);
 const unit=k=>b.sides[0].units.find(u=>u.id===XIAPI_IDS[k]);
 assert.equal(unit('zang').status,'active');
 const used=()=>b.sides[0].units.flatMap(u=>Object.entries(u.tacticRestored).map(([id,n])=>[u.id,id,n]));
 const order=(id,x,y,wait=0)=>{
  while(!b.result&&(b.commandProgress<COMMAND_RESOURCE.capacity||b.tick<wait||b.tick<b.commandReady[id]))stepBattle(b);
  assert.equal(b.result,null);
  const before=used();
  assert.ok(issueCommand(b,id,{x:-1,y:-1}));
  assert.deepEqual(used(),before);
  assert.equal(issueCommand(b,id,{x,y,rotation:0}),null);
  validateSave(structuredClone(s));
 };
 // 高顺已用过贯甲，趁貂蝉还未出手先用攻心覆盖曹操、许褚和曹仁，留待第二道军略重整连环计。
 order('disrupt',4,5,30);
 assert.equal(unit('gao').tacticRestored.spearThrust,1);
 assert.equal(unit('gao').skillReady.spearThrust,undefined);
 assert.equal(unit('diao').tacticCasts.silencePlan,undefined);
 assert.equal(unit('diao').tacticRestored.silencePlan,undefined);
 while(!b.result&&unit('gao').tacticCasts.spearThrust<2)stepBattle(b);
 const ready=unit('gao').skillReady.spearThrust;
 assert.equal(unit('gao').tacticCasts.spearThrust,2);
 assert.ok(ready>b.tick);
 // 等连环计的首轮倒戈结束，再用疾风迅雷策反新目标。
 order('swift',6,0,66);
 const rallyTick=b.tick;
 assert.equal(unit('liao').statuses.rapidAdvance?.sourceCommand,'swift');
 assert.equal(unit('gao').skillReady.spearThrust,ready);
 assert.equal(unit('diao').tacticRestored.silencePlan,1);
 assert.equal(unit('diao').tacticCasts.wildfire,undefined);
 const copy=validateSave(JSON.parse(JSON.stringify(s)));
 for(const [uid,id,n] of used()){
  const u=b.sides[0].units.find(t=>t.id===uid);
  assert.equal(n,1);
  if(u===unit('gao'))continue;
  assert.equal(u.tacticCasts[id],1);assert.equal(u.skillReady[id],undefined);
 }
 for(let i=0;i<8;i++){stepBattle(b);stepBattle(copy.battle);}
 assert.deepEqual(b,copy.battle);
 assert.equal(unit('diao').tacticCasts.silencePlan,2);
 assert.ok(b.logs.some(l=>l.tick>rallyTick&&l.text.includes('连环计')&&l.text.includes('倒戈续至')));
 // 两名施令者在本招冷却结束前离场，重新蓄满也不能越权重整。
 while(!b.result&&b.tick<b.commandReady.disrupt){stepBattle(b);stepBattle(copy.battle);}
 assert.deepEqual(copy.battle,b);assert.equal(b.result,null);
 const before=used();
 for(const cmd of ['disrupt','swift'])assert.match(issueCommand(b,cmd,{x:6,y:5,rotation:0}),/未掌握/);
 assert.deepEqual(used(),before);
 assert.ok(used().every(([,id,n])=>['breakout','rush','spearThrust','silencePlan'].includes(id)&&n===1));
 assert.ok(b.sides[0].units.some(u=>Object.values(u.tacticCasts).includes(2)));
});

test('human starter swaps use six real historical units and preserve the fixed enemy plan, kits and budget',()=>{
 const before=xiapiState(plans.find(p=>p.id==='default'),DEV_SEEDS[0]),after=xiapiState(plans.find(p=>p.id==='beauty-north'),DEV_SEEDS[0]);
 assert.deepEqual(after.battle.sides[1],before.battle.sides[1]);assert.equal(after.battle.sides[0].units.reduce((n,u)=>n+u.initial,0),38000);
 const bonds=sideBonds(after.battle,0);
 assert.equal(sideBonds(before.battle,0).bondCharm,undefined);
 assert.deepEqual(bonds.bondCharm,{points:4,tier:3});
 assert.deepEqual(bonds.bondMight,{points:5,tier:4});
 assert.equal(after.battle.sides[0].units.filter(u=>u.status==='active').length,6);assert.equal(after.battle.sides[0].units.find(u=>u.id===XIAPI_IDS.diao).status,'active');
 assert.doesNotThrow(()=>validateSave(structuredClone(after)));
});
test('concentration and pressure cases obey actual capacity, minimum unit sizes and total troop budgets',()=>{
 const plan=adaptedPlans.find(p=>p.id==='concentrated-center');
 for(const ratio of [1,.9,.8]){const state=xiapiState(plan,DEV_SEEDS[0],{ratio,lock:false}),us=state.battle.sides[0].units;assert.equal(us.reduce((n,u)=>n+u.initial,0),38000*ratio);assert.ok(us.every(u=>u.initial>=1000));assert.equal(state.battle.deploymentLocked,false);assert.doesNotThrow(()=>validateSave(structuredClone(state)));}
});
test('fixed own AI projects only legal positions, changes neither enemy state nor RNG, and yields valid saves',()=>{
 const state=generateBattle(historicalBattleDraft('xiapi')),b=state.battle,enemy=structuredClone(b.sides[1]),seed=b.seed;fixedOwnAI(b);
 assert.equal(b.seed,seed);assert.deepEqual(b.sides[1],enemy);assert.ok(b.sides[0].units.filter(u=>u.status==='active').every(u=>u.x>=0&&u.x<=4&&u.y>=0&&u.y<=7));assert.doesNotThrow(()=>validateSave(structuredClone(state)));
});
test('player command decisions read current public state without spending gauge or advancing RNG',()=>{
 const b=xiapiState(adaptedPlans.find(p=>p.id==='concentrated-center'),DEV_SEEDS[0]).battle;b.commandProgress=COMMAND_RESOURCE.capacity;
 const before=structuredClone(b),order=playerCommand(b);assert.deepEqual(b,before);
 assert.equal(issueCommand(b,order.key,order.point),null);
 assert.equal(b.lastCommand.key,order.key);
});
test('a legal tactical battle records actual hits and orders and resumes identically at the saved boundary',()=>{
 const row=simulateXiapi(adaptedPlans.find(p=>p.id==='concentrated-center'),DEV_SEEDS[0],{replay:true});
 assert.ok(row.metrics.damage.every(n=>n>0));assert.ok(row.metrics.diaoAttacks>0);assert.ok(row.metrics.orders.length>0);assert.equal(row.diagnostic,false);assert.equal(row.opening.units[0].filter(u=>u.status==='active').length,6);
});

test('both AI sides use existing reserve ranking while normal player games retain their queue',()=>{
 const state=generateBattle(historicalBattleDraft('xiapi'));assert.equal(reserveDeploymentUnit(state.battle,XIAPI_IDS.lu),null);
 const player=structuredClone(state),ai=structuredClone(state),order=state.battle.sides[0].units.map(u=>u.id);
 fillSlots(player.battle,0);fillSlots(ai.battle,0,{ai:true});
 assert.equal(player.battle.sides[0].units.find(u=>u.id===XIAPI_IDS.wei).status,'active');assert.equal(player.battle.sides[0].units.find(u=>u.id===XIAPI_IDS.lu).status,'reserve');
 assert.equal(ai.battle.sides[0].units.find(u=>u.id===XIAPI_IDS.lu).status,'active');assert.deepEqual(ai.battle.sides[0].units.map(u=>u.id),order);assert.deepEqual(player.battle.sides[0].units.map(u=>u.id),order);
 assert.doesNotThrow(()=>validateSave(ai));assert.doesNotThrow(()=>validateSave(player));
});
test('AI audit controls spend completed-step command gauge on either side while the player stays manual by default',()=>{
 const state=xiapiState(plans.find(p=>p.id==='default'),DEV_SEEDS[0]),manual=structuredClone(state.battle),ai=structuredClone(state.battle);manual.commandProgress=ai.commandProgress=COMMAND_RESOURCE.capacity;
 stepBattle(manual);stepBattle(ai,{aiSides:[0,1]});assert.equal(manual.commandSerial,0);assert.equal(ai.commandSerial,1);assert.equal(ai.lastCommand.tick,1);assert.equal(ai.commandProgress,0);
 const copy=structuredClone(ai);for(let i=0;i<8;i++){stepBattle(ai,{aiSides:[0,1]});stepBattle(copy,{aiSides:[0,1]});}assert.deepEqual(ai,copy);
});
