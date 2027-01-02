import test from 'node:test';
import assert from 'node:assert/strict';
import {createPeachDrill} from '../peach-battle.mjs';
import {sideBondDetails,topBond} from '../bond-state.mjs';
import {hasStatus,unitTactics} from '../tactics.mjs';
import {contactProgress} from '../talent-core.mjs';
import {battleStratagems,commandUnavailableReason,deployUnit,issueCommand,lockDeployment,
 settleBattle,stepBattle,TROOPS,validateSave} from '../engine.mjs';

test('桃园识将的配兵、相克、战法和延揽效果来自正式规则',()=>{
 const {state,officers}=createPeachDrill(),b=state.battle;
 assert.match(b.logs[0].text,/桃园初战/);
 assert.deepEqual(officers.map(u=>[u.name,u.type,u.troopName,u.tactic,u.trait]),[
  ['刘备','archer','弓兵','振旅','延揽'],['关羽','cavalry','骑兵','掩杀',''],['张飞','spear','枪兵','怒喝','']
 ]);
 assert.deepEqual(b.sides[1].units.map(u=>u.name),['程远志','邓茂','裴元绍']);
 for(const card of officers){
  const u=b.sides[0].units.find(u=>u.id===card.id);
  assert.equal(card.type,u.type);
  assert.ok(card.troopHint.includes(TROOPS[TROOPS[u.type].beats].name));
  assert.ok(unitTactics(u).some(t=>t.name===card.tactic));
  for(const hint of [card.troopHint,card.tacticHint,card.traitHint].filter(Boolean)){
   assert.ok(hint.length>=8&&hint.length<=15);
  }
  const {base,extra}=contactProgress(u,1);
  assert.ok(base>0);
  assert.equal(extra,card.trait==='延揽'?base:0);
  assert.equal(contactProgress(u,0).extra,0);
 }
});

test('刘备可反复出入后备，跳过时原位上场，沿用同一战局和血路加点',()=>{
 const drill=createPeachDrill(),b=drill.state.battle;
 const [liu,guan,zhang]=drill.officers.map(card=>b.sides[0].units.find(u=>u.id===card.id));
 const initial=drill.escapeBond();
 assert.equal(liu.status,'reserve');
 assert.equal(initial.points,1);
 assert.equal(initial.max,5);
 assert.equal(initial.active,false);
 assert.equal(topBond(b,guan,'bondMight'),false);
 assert.equal(drill.toggleLiu(),true);
 const full=drill.escapeBond();
 assert.equal(full.points,4);
 assert.equal(full.active,true);
 assert.notEqual(full.effect,initial.effect);
 assert.deepEqual([liu.x,liu.y],[1,3]);
 assert.equal(drill.toggleLiu(),false);
 assert.deepEqual(drill.escapeBond(),initial);
 assert.equal(drill.prepare(),drill.state);
 assert.equal(drill.prepare().battle,b);
 assert.deepEqual(drill.escapeBond(),full);
 assert.deepEqual([liu.status,liu.x,liu.y],['active',1,3]);
 const might=sideBondDetails(b,0).bondMight;
 assert.equal(might.points,4);
 assert.equal(might.partnerPoints,1);
 assert.equal(topBond(b,guan,'bondMight'),false);
 assert.equal(topBond(b,zhang,'bondMight'),false);
});

function complete(state){
 const b=state.battle;
 while(!b.result&&b.tick<b.maxTicks)stepBattle(b);
 assert.equal(b.result?.winner,0);
 assert.ok(b.sides[1].units.every(u=>u.hp===0));
 const report=settleBattle(state);
 assert.equal(report.winner,0);
 validateSave(structuredClone(state));
}

test('桃园初战可保留原阵，跳过军略也能击溃黄巾军',()=>{
 const state=createPeachDrill().prepare();
 assert.equal(lockDeployment(state.battle),null);
 complete(state);
});

test('调整前后排和骑兵翼侧后，关羽自然蓄满军略，攻心乱敌命中后可读档打完',()=>{
 const drill=createPeachDrill();
 assert.equal(drill.toggleLiu(),true);
 const state=drill.prepare(),b=state.battle;
 assert.equal(deployUnit(b,'person-433',4,4),null);
 assert.equal(deployUnit(b,'person-636',0,3),null);
 assert.equal(deployUnit(b,'person-99',2,1),null);
 assert.equal(lockDeployment(b),null);
 assert.ok(battleStratagems(b).includes('disrupt'));
 assert.ok(commandUnavailableReason(b,'disrupt'));
 while(!b.result&&b.tick<b.maxTicks&&commandUnavailableReason(b,'disrupt'))stepBattle(b);
 assert.equal(commandUnavailableReason(b,'disrupt'),null);
 const deng=b.sides[1].units.find(u=>u.name==='邓茂');
 assert.equal(deng.status,'active');
 assert.equal(issueCommand(b,'disrupt',{x:deng.x,y:deng.y}),null);
 assert.equal(b.lastCommand.source.id,'person-99');
 assert.ok(hasStatus(b,deng,'stun'));
 const resumed=validateSave(structuredClone(state));
 assert.ok(resumed.battle.commandReady.disrupt>resumed.battle.tick);
 complete(resumed);
});

test('只移动张飞到教学亮格后，他与邓茂首先交手',()=>{
 const drill=createPeachDrill();
 drill.toggleLiu();
 const b=drill.prepare().battle;
 assert.equal(deployUnit(b,'person-433',4,6),null);
 assert.equal(lockDeployment(b),null);
 const first=new Map();
 for(let i=0;i<18&&!b.result;i++){
  stepBattle(b);
  for(const e of b.effects)if(e.damage>0&&!first.has(e.from))first.set(e.from,e.to);
 }
 assert.equal(first.get('person-433'),'person-500');
 assert.equal(first.get('person-500'),'person-433');
});
