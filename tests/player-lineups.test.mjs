import test from 'node:test';
import assert from 'node:assert/strict';
import {lineups,plans,prepareLineup,counterPlan,lineupDraft} from '../scripts/player-lineups.mjs';
import {duels,validation,playOrder} from '../scripts/audit-player-lineups.mjs';
import {lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {unitTactics} from '../tactics.mjs';
import {rank} from '../field-rules.mjs';
const budget=a=>a.units.reduce((n,u)=>n+u.initial,0);
const roster=a=>a.units.map(u=>[u.id,u.initial,u.level,u.type]).sort(([a],[b])=>a.localeCompare(b));
test('每条变式均能在军议中实现，双方三万，对手、逐队配兵及兵种固定',()=>{
 assert.equal(new Set(plans.map(p=>p.key)).size,plans.length);
 for(const g of lineups){
  assert.equal(g.variants[0].key,g.id);
  assert.ok(g.variants.length>1);
  for(const p of g.variants)for(const reverse of p.key===g.id?[false,true]:[false]){
   const {auto,player}=prepareLineup(p,198198,reverse);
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
 const all=duels();
 for(const [p,seed,,,rival] of all){
  const {ownTeam,enemyTeam}=lineupDraft(p,seed,rival);
  const ids=[...ownTeam,...enemyTeam].map(u=>u.id);
  assert.equal(new Set(ids).size,ids.length);
  assert.deepEqual(all.filter(([a,,,,z])=>z===p&&a===rival).map(([,n])=>n),validation);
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
