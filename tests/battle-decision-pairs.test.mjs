import test from 'node:test';
import assert from 'node:assert/strict';
import {compareDecisions,pairedCases,preparePair} from '../scripts/audit-battle-decisions.mjs';
import {matchAIOpponent} from '../scripts/audit-officer-counterplay.mjs';
import {historicalBattleDraft,HISTORICAL_BATTLES} from '../historical-battle-library.mjs';
import {swapCustomBattle} from '../custom-battle.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {battleStratagems,lockDeployment,stepBattle} from '../engine.mjs';

const options={aiSides:[0,1],pauseForReinforcements:false};
const allocation=a=>new Map(a.units.map(u=>[u.id,u.initial]));
const stock=({key,swapped,seed})=>{
 const draft=historicalBattleDraft(key);
 if(seed!==undefined)draft.seed=seed;
 return generateBattle(swapped?swapCustomBattle(draft):draft).battle;
};

test('每场战役双向各一组，原剧本双 AI 开战与引擎直接接管两侧一致',()=>{
 const cases=pairedCases();
 assert.equal(cases.length,HISTORICAL_BATTLES.length*2);
 for(const {id} of HISTORICAL_BATTLES)assert.deepEqual(cases.filter(p=>p.key===id).map(p=>p.swapped),[false,true]);
 for(const p of cases){
  const {auto,player,fixed}=preparePair(p),b=auto.battle,reference=stock(p);
  assert.equal(Boolean(fixed),p.swapped&&['hefei','chibi'].includes(p.key));
  for(const other of [player,fixed].filter(Boolean)){
   assert.equal(other.battle.seed,b.seed);
   assert.deepEqual(other.battle.sides[1],b.sides[1]);
   assert.notEqual(other.battle.sides[1].units,b.sides[1].units);
   assert.deepEqual(other.battle.enemyCommand,b.enemyCommand);
  }
  assert.deepEqual(allocation((fixed??player).battle.sides[0]),allocation(b.sides[0]));
  if(fixed)assert.notDeepEqual(allocation(player.battle.sides[0]),allocation(b.sides[0]));
  assert.equal(lockDeployment(b),null);
  stepBattle(b,options);
  stepBattle(reference,options);
  assert.deepEqual(b,reference);
 }
});

test('从战前军议到结算，双 AI 的后备、双方用令和战果与独立运行逐回合一致',()=>{
 const p={key:'xiapi',swapped:false,seed:617113},reference=stock(p);
 let providerLost=false;
 const r=compareDecisions(p,{auto(s,phase){
  if(phase!=='step')return;
  stepBattle(reference,options);
  assert.deepEqual(s.battle,reference);
 },player(s,phase){
  if(phase==='step'&&s.battle.tick===126)providerLost=!battleStratagems(s.battle).includes('disrupt');
 }});
 assert.equal(r.seed,p.seed);
 assert.equal(r.auto.winner,reference.result.winner);
 assert.equal(r.auto.orders.length,reference.commandSerial);
 assert.equal(r.auto.enemyOrders.length,reference.enemyCommand.commandSerial);
 assert.ok(r.auto.orders.length&&r.auto.enemyOrders.length&&r.player.orders.length&&r.player.enemyOrders.length);
 assert.notDeepEqual(r.player.orders,r.auto.orders);
 assert.ok(providerLost);
 assert.ok(!r.player.orders.some(([tick])=>tick===126));
});

test('对照拒绝混用不同种子',()=>{
 const p={key:'xiapi',swapped:false},b=preparePair(p).player.battle;
 assert.throws(()=>matchAIOpponent(b,stock({...p,seed:617113})),assert.AssertionError);
});
