import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../scenarios.mjs';
import {deployUnit,lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {unitTactics} from '../tactics.mjs';
import {setStatus} from '../battle-status-effects.mjs';
import {battleUnitSummary} from '../battle-info.mjs';
import {battleInspectionBriefMarkup} from '../battle-inspection-view.mjs';
import {rank} from '../field-rules.mjs';
import {beforeBasic,afterBasic} from '../field-actions.mjs';
import {createDecoy,decoyTargets} from '../battle-status-rules.mjs';
import {sideCell} from '../hex-grid.mjs';
import {TROOP_INTENT} from '../combat-rules.mjs';

const sima='person-226',tick=b=>stepBattle(b,{aiSides:[]});
function scene({side=0,id=sima,type='crossbow',allies=['liao']}={}){
 const troop=(id,type)=>({id,type,troops:3000,level:1,retreatAt:null});
 const own=[troop(id,type),...allies.map(k=>troop(k,'spear'))],foes=[troop('wen','spear')];
 const state=createScenario('custom-battle',321,null,null,{seed:321,terrain:'land',
  ownTeam:side?foes:own,enemyTeam:side?own:foes});
 const b=state.battle,army=b.sides[side],u=army.units.find(t=>t.id===id),target=b.sides[1-side].units[0];
 const p=sideCell({x:3,y:3},side);
 assert.equal(deployUnit(b,id,p.x,p.y,side),null);
 assert.equal(lockDeployment(b),null);
 // Isolate two ordinary attacks. Leave the real field, combat and save handlers in charge.
 for(const t of b.sides.flatMap(s=>s.units)){
  t.intent=0;t.cooldown=999;
  t.skillReady=Object.fromEntries(unitTactics(t).map(s=>[s.id,999]));
 }
 Object.assign(u,sideCell({x:5,y:3},side),{cooldown:0});
 Object.assign(target,sideCell({x:type==='spear'?6:7,y:3},side));
 return {state,b,u,target,army};
}

for(const [side,type,allies] of [[0,'crossbow',['liao']],[1,'longbow',['liao','yu']]]){
 test('奇兵弓弩首次普攻额外获得28战意，读档后再次普攻不重复，阵营 '+side,()=>{
  const {state,b,u,target,army}=scene({side,type,allies});
  assert.equal(rank(b,side,'bondAmbush'),3+side);
  const gain=TROOP_INTENT[type].attack;
  tick(b);
  assert.ok(u.field.basic&&target.hp<target.initial);
  assert.equal(u.intent,gain+28);
  assert.equal(army.field.receipts.bondAmbush.amount,28);
  const hp=target.hp,copy=validateSave(JSON.parse(JSON.stringify(state)));
  for(let i=0;i<8&&target.hp===hp;i++){tick(b);tick(copy.battle);}
  assert.ok(target.hp<hp);
  assert.equal(u.intent,2*gain+28);
  assert.equal(army.field.receipts.bondAmbush.count,1);
  assert.deepEqual(copy.battle,b);
 });
}

for(const side of [0,1])test('奇兵追射需要命中前已有控制和有效的近战牵制，不能自己起手再追射 '+side,()=>{
 const {b,army,u,target}=scene({side});
 const ally=army.units.find(t=>t!==u);
 Object.assign(ally,sideCell({x:6,y:3},side));
 const snap=beforeBasic(b,u,target),shots=[];
 const api={hit(_a,t,k){shots.push([t.id,k]);return 50;}};
 assert.equal(snap.pursuit,undefined);
 setStatus(b,target,'seal',4);
 afterBasic(b,u,target,snap,api);assert.deepEqual(shots,[]);
 const follow=beforeBasic(b,u,target);
 assert.equal(follow.pursuit,'bondAmbush');
 if(!side){
   assert.match(Object.fromEntries(battleUnitSummary(b,u))['普攻配合'],/150%/);
   assert.match(battleInspectionBriefMarkup(b,u),/普攻配合.*150%/);
  }
 afterBasic(b,u,target,follow,api);
 assert.deepEqual(shots,[[target.id,1.5]]);assert.equal(u.intent,28);
 assert.match(army.field.receipts.bondAmbush.text,/追射/);
 for(const prop of ['disengage','withdrawing']){
  ally[prop]=true;assert.equal(beforeBasic(b,u,target).pursuit,undefined);ally[prop]=false;
 }
 setStatus(b,ally,'stun',3);
 assert.equal(beforeBasic(b,u,target).pursuit,undefined);
});

test('奇兵不足三点、非持有者或非弓弩保留普通攻击战意',()=>{
 for(const [options,expected] of [[{allies:['yu']},2],[{id:'person-170'},3],[{type:'spear'},3]]){
  const {b,u,target,army}=scene(options);
  assert.equal(rank(b,0,'bondAmbush'),expected);
  tick(b);
  assert.ok(u.field.basic&&target.hp<target.initial);
  assert.equal(u.intent,TROOP_INTENT[u.type].attack);
  assert.equal(army.field.receipts.bondAmbush,undefined);
 }
});

test('奇兵首击的战意奖励只记录实际补入量，最高100',()=>{
 const {b,u,army}=scene({type:'archer'});
 u.intent=90;
 tick(b);
 assert.equal(u.intent,100);
 assert.equal(army.field.receipts.bondAmbush.amount,10-TROOP_INTENT.archer.attack);
});

test('奇兵首击打到疑兵不补战意，随后攻击真身也不补发',()=>{
 const {b,u,target,army}=scene();
 assert.equal(createDecoy(b,target),true);
 const [decoy]=decoyTargets(b,1);
 for(const t of [decoy,target])afterBasic(b,u,t,beforeBasic(b,u,t),{});
 assert.ok(u.field.basic);
 assert.equal(u.intent,0);
 assert.equal(army.field.receipts.bondAmbush,undefined);
});
