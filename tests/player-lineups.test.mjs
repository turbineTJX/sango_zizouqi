import test from 'node:test';
import assert from 'node:assert/strict';
import {lineups,plans,prepareLineup,counterPlan,lineupDraft,arrangeLineup} from '../scripts/player-lineups.mjs';
import {audit,duels,switches,validation,playOrder,faceOff} from '../scripts/audit-player-lineups.mjs';
import {flank,swapOfficer,swapCases} from '../scripts/audit-officer-swaps.mjs';
import {sideCell} from '../hex-grid.mjs';
import {lockDeployment,stepBattle,validateSave,battleStratagems} from '../engine.mjs';
import {unitTactics} from '../tactics.mjs';
import {rank} from '../field-rules.mjs';
test('倒戈期间的奋进在归队后可以读档，倒戈前的跨阵营施法无效',()=>{
 const plan=key=>plans.find(p=>p.key===key);
 let checked=false;
 audit(plan('family'),92077,false,{auto:(s,phase)=>{
  if(checked||phase!=='step')return;
  const b=s.battle,source=b.sides[0].units.find(u=>u.name==='姜维');
  const target=b.sides[1].units.find(u=>u.name==='大乔'),status=target.statuses.rapidAdvance;
  if(status?.sourceId!==source.id||b.tick<source.field.turnedUntil)return;
  validateSave(structuredClone(s));
  const bad=structuredClone(s),fake=bad.battle.sides[1].units.find(u=>u.id===target.id).statuses.rapidAdvance;
  fake.castTick=source.field.turnedAt-1;fake.until=fake.castTick+25;
  assert.throws(()=>validateSave(bad),/突进/);
  checked=true;
 }},plan('charm'));
 assert.ok(checked);
});
const budget=a=>a.units.reduce((n,u)=>n+u.initial,0);
test('同一位置可自由换将，兵种、分兵、队友、任职和军略方案都保留',()=>{
 const cases=swapCases();
 assert.equal(cases.length,3*7*validation.length);
 const strip=({id,name,...seat})=>seat;
 for(const name of ['吕布','马超','张飞','许褚']){
  const p=swapOfficer(flank,'吕布',name);
  assert.equal(p.focus,name);
  assert.equal(p.roster[0].name,name);
  assert.deepEqual(p.roster.slice(1),flank.roster.slice(1));
  assert.deepEqual(strip(p.roster[0]),strip(flank.roster[0]));
  for(const k of ['form','roles','orders'])assert.deepEqual(p[k],flank[k]);
 }
 assert.equal(flank.roster[0].name,'吕布');
 assert.throws(()=>swapOfficer(flank,'吕布','典韦'),/重名/);
 assert.throws(()=>swapOfficer(flank,'马超','张飞'),/不存在/);
 assert.throws(()=>swapCases(flank,'吕布',['关羽'],['tao']),/重名/);
 for(const [p,rival,seed] of cases.filter(([,,n])=>n===validation[0])){
  const {auto,player}=prepareLineup(p,seed,false,rival);
  assert.deepEqual(player.battle.sides[1],auto.battle.sides[1]);
  assert.deepEqual(roster(player.battle.sides[0]),roster(auto.battle.sides[0]));
  assert.equal(lockDeployment(player.battle),null);
 }
});
const roster=a=>a.units.map(u=>[u.id,u.initial,u.level,u.type]).sort(([a],[b])=>a.localeCompare(b));
test('每条变式均能在军议中实现，双方三万，对手、逐队配兵及兵种固定',()=>{
 assert.equal(new Set(plans.map(p=>p.key)).size,plans.length);
 for(const g of lineups){
  assert.equal(g.variants[0].key,g.id);
  assert.ok(g.variants.length>1);
  for(const p of g.variants)for(const reverse of p.key===g.id?[false,true]:[false]){
   const {auto,player}=prepareLineup(p,198198,reverse);
   for(const key of (reverse?counterPlan:p).orders.split(' ')){
    assert.ok(battleStratagems(player.battle).includes(key),p.key+' '+key);
   }
   assert.deepEqual(player.battle.sides[1],auto.battle.sides[1]);
   assert.deepEqual(player.battle.enemyCommand,auto.battle.enemyCommand);
   assert.deepEqual(roster(auto.battle.sides[0]),roster(player.battle.sides[0]));
   assert.equal(player.battle.seed,auto.battle.seed);
   for(const a of player.battle.sides)assert.equal(budget(a),30000);
   for(const t of (reverse?counterPlan:p).roster.slice(0,6)){
    const u=player.battle.sides[0].units.find(u=>u.id===t.id);
    assert.deepEqual([u.status,u.x,u.y],['active',t.x,t.y],p.key+' '+t.name);
   }
   const {battle}=validateSave(JSON.parse(JSON.stringify(player)));
   assert.equal(lockDeployment(battle),null);
  }
 }
});
test('枭雄夺势与魏武宿卫只换站位，双枪换边后仍迎向关羽和马超',()=>{
 const rival=plans.find(p=>p.key==='tigers');
 const expected={
  caoDual:['曹操','孙权','董卓','贾诩','郭嘉','程昱'],
  wei:['许褚','夏侯惇','典韦','曹操','荀攸','荀彧']
 };
 for(const [id,names] of Object.entries(expected)){
  const main=plans.find(p=>p.key===id),variant=plans.find(p=>p.key===id+'-intercept');
  const seats=p=>p.roster.map(({x,y,...seat})=>seat);
  assert.deepEqual(seats(variant),seats(main));
  for(const key of ['form','roles','orders','focus'])assert.deepEqual(variant[key],main[key]);
  for(const side of [0,1]){
   const [left,right]=side?[rival,variant]:[variant,rival];
   const {player}=prepareLineup(left,validation[0],false,right),b=player.battle;
   arrangeLineup(b,right,1);
   const army=b.sides[side].units;
   for(const [i,cell] of ['46','47','45','36','37','35'].entries()){
    const u=army.find(t=>t.name===names[i]);
    assert.deepEqual({x:u.x,y:u.y},sideCell({x:+cell[0],y:+cell[1]},side),u.name);
    if(i<2){
     assert.equal(u.type,'baier');
     const rider=b.sides[1-side].units.find(t=>t.name===['关羽','马超'][i]);
     assert.equal(rider.y,u.y);
    }
   }
   assert.equal(lockDeployment(b),null);
  }
 }
});
test('关兴与张苞补点、关羽转骑、庞统转前排使用现有兵种资格',()=>{
 function lineup(key){
  const b=prepareLineup(plans.find(p=>p.key===key)).player.battle;
  assert.equal(lockDeployment(b),null);
  return {tier:id=>rank(b,0,id),skills:name=>unitTactics(b.sides[0].units.find(u=>u.name===name)).map(s=>s.id)};
 }
 assert.equal(lineup('family').tier('bondSpear'),6);
 assert.equal(lineup('family-broken').tier('bondSpear'),5);
 assert.equal(lineup('family-restore').tier('bondSpear'),6);
 assert.ok(lineup('tao').skills('关羽').includes('pursuitCut'));
 assert.ok(!lineup('family').skills('关羽').includes('pursuitCut'));
 assert.ok(lineup('phoenix').skills('庞统').includes('wildfire'));
 assert.ok(!lineup('fire').skills('庞统').includes('wildfire'));
});
test('互战不重名，保留全部验证种子和交换方向',()=>{
 const mains=duels(),changes=switches(),all=[...mains,...changes];
 for(const plan of plans)assert.ok(all.some(([p])=>p===plan),plan.key);
 const keys=new Set(all.map(([a,n,,,z])=>[a.key,n,z.key].join('/')));
 assert.equal(keys.size,all.length);
 for(const [a,n,,,z] of changes)assert.ok(keys.has([a.id,n,z.id].join('/')));
 for(const [p,seed,,,rival] of all){
  const {ownTeam,enemyTeam}=lineupDraft(p,seed,rival);
  const ids=[...ownTeam,...enemyTeam].map(u=>u.id);
  assert.equal(new Set(ids).size,ids.length);
  assert.deepEqual(all.filter(([a,,,,z])=>z===p&&a===rival).map(([,n])=>n),validation);
 }
});
test('双方布阵回放包含对手单独下令后的当回合状态',()=>{
 const turns=new Map(),rival=swapOfficer(plans.find(t=>t.key==='charm'),'庞统','小乔');
 const match=faceOff(flank,rival,validation[0],({battle:b},phase)=>{
  if(phase==='step'||phase==='order')turns.set(b.tick,b.enemyCommand.commandSerial);
 });
 assert.ok(match.enemies.some(([tick])=>!match.orders.some(([t])=>t===tick)));
 for(const [i,[tick]] of match.enemies.entries())assert.equal(turns.get(tick),i+1);
});
test('双向布阵按本方视角落点，两方都保留任职、兵种、军略和后备',()=>{
 const p=plans.find(t=>t.key==='family'),pairs=duels();
 for(const g of lineups){
  const q=g.variants[0],r=pairs.find(([a,,,,z])=>z===q)[0];
  const {player}=prepareLineup(r,88103,false,q),b=player.battle;
  const before=structuredClone(b.sides[0]);
  arrangeLineup(b,q,1);
  assert.deepEqual(b.sides[0],before);
  for(const key of q.orders.split(' '))assert.ok(battleStratagems(b,1).includes(key));
  for(const [i,u] of q.roster.entries()){
   const t=b.sides[1].units.find(z=>z.id===u.id);
   assert.equal(t.type,u.type);
   if(i<6)assert.deepEqual({x:t.x,y:t.y},sideCell(u,1));
   assert.equal(t.status==='active',i<6);
  }
  validateSave(structuredClone(player));
  assert.equal(lockDeployment(b),null);
 }
 const dual=plans.find(t=>t.key==='caoDual');
 const right=faceOff(p,dual,88103),left=faceOff(dual,p,88103);
 for(const orders of [right.enemies,left.orders]){
  assert.deepEqual(orders.slice(0,2).map(([t,key])=>[t,key]),[[1,'reinforce'],[2,'fortify']]);
 }
});
test('名将可在不同主阵首发，关羽同班人马转兵后保留仁心并切换职责',()=>{
 for(const name of ['关羽','曹操','司马懿','诸葛亮']){
  const groups=lineups.filter(g=>g.variants[0].roster.slice(0,6).some(t=>t.name===name));
  assert.ok(groups.length>=5,name);
 }
 const [wall,wing]=lineups.find(g=>g.id==='relief').variants;
 assert.deepEqual(wall.roster.map(u=>u.id),wing.roster.map(u=>u.id));
 assert.notEqual(wall.roster[0].type,wing.roster[0].type);
 assert.notEqual(wall.focus,wing.focus);
 for(const plan of [wall,wing]){
  const b=prepareLineup(plan,88103).player.battle;
  assert.equal(lockDeployment(b),null);
  assert.equal(rank(b,0,'bondMercy'),4);
 }
});
test('接管从实际军议开始，存读档后仍能重放同一段操作',()=>{
 const plan=plans.find(p=>p.key==='fire');
 const s=prepareLineup(plan,88103).player;
 assert.equal(lockDeployment(s.battle),null);
 const step=b=>{stepBattle(b,{aiSides:[1],pauseForReinforcements:false});playOrder(b,plan);};
 for(let i=0;i<12&&!s.battle.result;i++)step(s.battle);
 const saved=validateSave(JSON.parse(JSON.stringify(s)));
 for(let i=0;i<18&&!s.battle.result;i++){step(s.battle);step(saved.battle);}
 assert.deepEqual(saved.battle,s.battle);
});
