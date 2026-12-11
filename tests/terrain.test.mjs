import {generateBattle} from '../battle-generator.mjs';
import {previewBattlePlacement} from '../battle-deployment.mjs';
import {deploymentSupportModel} from '../deployment-support.mjs';
import {deploymentBehaviorFor} from '../formation-behavior.mjs';
import {learnedTacticIds} from '../tactic-learning.mjs';
import {tacticHolder,equipmentEntry} from './helpers/current-battle.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from './helpers/scenarios.mjs';
import {stepBattle,deployUnit,configureBattleTerrain,lockDeployment,validateSave,unitAttributes,syncCombatForm} from '../engine.mjs';
import {BATTLE_TERRAINS,terrainAt,canOccupy,unitTerrain} from '../battlefield.mjs';
import {TACTICS_BOOK,unitTactics,setStatus} from '../tactics.mjs';
import {hexDistance,sideCell} from '../hex-grid.mjs';
import {tacticTerrainEffect} from '../terrain-rules.mjs';
import {primeTactic} from './helpers/prime-tactic.mjs';

function scene(terrain='land',type='archer',positions=[[4,2],[6,2]],skill=({archer:'fire',crossbow:'repeat',cavalry:'rush',spear:'phalanx',ship:'broadside',siege:'bombard'}[type])){
 const id=tacticHolder(skill,type,[],!TACTICS_BOOK[skill].special);
 const enemyTeam=['person-342','person-1','jin'].filter(key=>key!==id).slice(0,positions.length-1)
  .map(key=>equipmentEntry(key,terrain==='river'?'ship':'archer'));
 const state=createScenario('custom-battle',1729,20,null,{seed:1729,terrain,ownTeam:[equipmentEntry(id,type)],enemyTeam}),b=state.battle;
 lockDeployment(b);const u=b.sides[0].units[0],t=b.sides[1].units[0];
 for(const [i,v]of [u,...b.sides[1].units].entries()){Object.assign(v,{x:positions[i][0],y:positions[i][1],intent:0,cooldown:999});syncCombatForm(b,v);v.skillReady=Object.fromEntries(unitTactics(v).map(s=>[s.id,999]));}
 return {state,b,u,t};
}

function cast(terrain,id,type='archer',positions){
  const result=scene(terrain,type,positions,id),{u,b}=result;
  const point=()=>({x:u.x,y:u.y});
  result.path=[point()];
  if(TACTICS_BOOK[id].geometry||id==='rush')for(const enemy of b.sides[1].units)setStatus(b,enemy,'root',30);
  primeTactic(u,id);stepBattle(b);
  assert.equal(u.tacticCasts[id],1);
  if(TACTICS_BOOK[id].geometry){
   assert.equal(u.tacticAim.resolveAt,b.tick+TACTICS_BOOK[id].geometry.delay);
   assert.ok(!b.effects.some(e=>e.from===u.id&&e.damage>0));
  }
  while(!b.result&&(u.tacticAim||u.movementAim)){
   const previous=point();stepBattle(b);
   assert.ok(hexDistance(previous,u)<=1);
   if(hexDistance(previous,u))result.path.push(point());
  }
  if(TACTICS_BOOK[id].attackOrb){result.u.cooldown=0;stepBattle(result.b);}
  result.hits=result.b.effects.filter(e=>e.from===result.u.id&&e.damage>0);
  return result;
}

test('all presets have symmetric cells and boat carriers can use both land and water',()=>{
  for(const terrain of Object.keys(BATTLE_TERRAINS)){
    const b={terrain};
    for(let x=0;x<14;x++)for(let y=0;y<8;y++)assert.equal(terrainAt(b,x,y),terrainAt(b,13-x,7-y));
    if(terrain!=='river')assert.equal(canOccupy(b,{type:'archer',equipment:{ship:'ship',siege:null}},4,2),true);
  }
  const b={terrain:'river'};
  assert.equal(unitTerrain(b,{type:'archer',formType:null,equipment:{ship:'ship',siege:null},x:6,y:3}),'bridge');
  assert.equal(canOccupy(b,{type:'archer',equipment:{ship:null,siege:null}},4,3),false);
  assert.equal(unitTerrain(b,{type:'spear',x:6,y:3}),'bridge');
});

test('terrain changes only during deployment, resets both sides legally and preserves intent and seed',()=>{
  const state=createScenario('field'),b=state.battle,seed=b.seed;
  for(const terrain of Object.keys(BATTLE_TERRAINS)){
    assert.equal(configureBattleTerrain(b,terrain),null);
    const active=b.sides.flatMap(s=>s.units).filter(u=>u.status==='active');
    assert.equal(new Set(active.map(u=>u.x+','+u.y)).size,active.length);
    assert.ok(active.every(u=>canOccupy(b,u,u.x,u.y)&&u.intent===0));
    assert.equal(b.seed,seed);validateSave(structuredClone(state));
  }
  const before=structuredClone(b);assert.ok(configureBattleTerrain(b,'lava'));assert.deepEqual(b,before);
  lockDeployment(b);assert.ok(configureBattleTerrain(b,'forest'));
  const river=createScenario('river').battle,original=structuredClone(river);
  assert.equal(configureBattleTerrain(river,'forest'),null);assert.ok(river.sides.flatMap(s=>s.units).filter(u=>u.status==='active').every(u=>canOccupy(river,u,u.x,u.y)));
});

test('fire hits gain in forests, weaken in marshes, and do not alter intent or cooldown costs',()=>{
  const plain=cast('land','fire'),forest=cast('forest','fire'),marsh=cast('marsh','fire');
  assert.ok(Math.abs(forest.hits[0].damage-plain.hits[0].damage*(unitAttributes(plain.u,plain.b).attack+unitAttributes(plain.u,plain.b).martialPower*.35*1.3)/(unitAttributes(plain.u,plain.b).attack+unitAttributes(plain.u,plain.b).martialPower*.35))<=1);
  assert.ok(Math.abs(marsh.hits[0].damage-plain.hits[0].damage*(unitAttributes(plain.u,plain.b).attack+unitAttributes(plain.u,plain.b).martialPower*.35*.8)/(unitAttributes(plain.u,plain.b).attack+unitAttributes(plain.u,plain.b).martialPower*.35))<=1);
  assert.equal(forest.u.intent,plain.u.intent);assert.equal(forest.u.skillReady.fire,plain.u.skillReady.fire);
  assert.equal(forest.t.statuses.burn.baseAmount,plain.t.statuses.burn.baseAmount);
  assert.match(forest.hits[0].terrain,/林地：伤害 \+30%（仅附加威力）/);
});

test('area fire resolves each target terrain separately',()=>{
  const skill='unique-person-246',positions=[[4,2],[6,2],[6,3]];
  const plain=cast('land',skill,'archer',positions),forest=cast('forest',skill,'archer',positions);
  assert.equal(forest.hits.length,2);assert.equal(plain.hits.length,2);
  for(const [i,enemy] of forest.b.sides[1].units.entries()){
   const hit=forest.hits.find(e=>e.to===enemy.id),baseline=plain.hits.find(e=>e.to===enemy.id);
   const factor=i===0?1.3:1;
   assert.equal(hit.terrainFactor??1,factor);
   assert.ok(Math.abs(hit.damage-baseline.damage*factor)<=1);
  }
});

test('burn recalculates terrain after moving, without compounding its stored stack strength',()=>{
  const {b,u,t}=cast('forest','fire');
  u.cooldown=999;const base=t.statuses.burn.amount;
  t.y=3;stepBattle(b);
  assert.equal(b.effects.find(e=>e.to===t.id&&e.damageKind==='dot').damage,Math.round(base));
  t.y=2;stepBattle(b);
  assert.equal(b.effects.find(e=>e.to===t.id&&e.damageKind==='dot').damage,Math.round(base*1.3));
  assert.equal(t.statuses.burn.amount,base);
});

test('high ground boosts shooting, woodland shields ranged targets and neutral skills remain neutral',()=>{
  const plain=cast('land','repeat','crossbow'),hill=cast('hill','repeat','crossbow'),forest=cast('forest','repeat','crossbow');
  assert.equal(hill.hits.length,2);
  for(let i=0;i<2;i++){
    assert.ok(Math.abs(hill.hits[i].damage-plain.hits[i].damage*1.2)<=1);
    assert.ok(Math.abs(forest.hits[i].damage-plain.hits[i].damage*.8)<=1);
  }
  assert.equal(tacticTerrainEffect(hill.b,hill.u,TACTICS_BOOK.seal,hill.t).factor,1);
});

test('charge damage remembers the starting high ground and the worst traversed wetland',()=>{
  const positions=[[4,3],[7,3]],plain=cast('land','rush','cavalry',positions),hill=cast('hill','rush','cavalry',positions);
  assert.equal(terrainAt(hill.b,hill.path[0].x,hill.path[0].y),'hill');
  assert.ok(hill.path.length>1);
  assert.equal(terrainAt(hill.b,hill.u.x,hill.u.y),'land');
  assert.equal(hill.hits[0].terrainFactor,.85);
  assert.ok(Math.abs(hill.hits[0].damage-plain.hits[0].damage*.85)<=1);
  const wet=cast('marsh','rush','cavalry',[[3,3],[7,3]]);
  assert.equal(wet.hits[0].terrainFactor,.6);
});

test('fortifications change duration, while terrain slow is visible in derived movement',()=>{

  const positions=[[4,2],[5,2]],plain=cast('land','phalanx','spear',positions),hill=cast('hill','phalanx','spear',positions),marsh=cast('marsh','phalanx','spear',positions);
  for(const [x,steps] of [[plain,8],[hill,10],[marsh,6]])assert.equal(x.u.statuses.phalanx.until-x.b.tick-1,steps);
  const cavalry=scene('forest','cavalry'),open=scene('land','cavalry');
  assert.equal(unitAttributes(cavalry.u,cavalry.b).move,unitAttributes(open.u,open.b).move*.65);
  assert.ok(unitAttributes(cavalry.u,cavalry.b).breakdown.move.modifiers.some(m=>m.label==='林地行军'));
});

test('current fire treats an actual boat on water as water',()=>{const x=scene('river','archer',[[4,2],[4,3]]);primeTactic(x.u,'fire');stepBattle(x.b);x.u.cooldown=0;stepBattle(x.b);assert.equal(unitTerrain(x.b,x.t),'water');assert.equal(x.b.effects.find(e=>e.from===x.u.id&&e.damage>0).terrainFactor,.6);});

test('famous fire tactics share terrain effects and all tactics explain their terrain rules',()=>{
  const skill=Object.values(TACTICS_BOOK).find(s=>s.special&&s.burn);
  const x=cast('forest',skill.id);
  assert.equal(x.u.tacticCasts[skill.id],1);
  assert.equal(x.b.effects.find(e=>e.from===x.u.id&&e.damage>0).terrainFactor,1.3);
  assert.ok(Object.values(TACTICS_BOOK).every(s=>s.terrainDescription?.length));
});

test('all terrain saves resume deterministically to real battle completion and old rules are rejected',()=>{
  for(const terrain of Object.keys(BATTLE_TERRAINS)){
    const state=createScenario(terrain==='river'?'river':'terrain');
    assert.equal(configureBattleTerrain(state.battle,terrain),null);
    for(let i=0;i<25;i++)stepBattle(state.battle);
    const resumed=validateSave(JSON.parse(JSON.stringify(state)));
    while(!state.battle.result){stepBattle(state.battle);stepBattle(resumed.battle);}
    assert.deepEqual(state.battle,resumed.battle);validateSave(state);
    const invalid=structuredClone(resumed);invalid.battle.terrain='lava';assert.throws(()=>validateSave(invalid),/地形/);
  }
  const old=createScenario('field');old.rulesVersion=16;assert.throws(()=>validateSave(old),/重新开始/);
});

function riverDeployment(){
 const entry=(id,type)=>({id,type,troops:3000,level:5,equipment:{ship:'ship',siege:null}});
 return generateBattle({terrain:'river',seed:1526,ownTeam:[entry('dun','spear'),entry('shao','archer')],enemyTeam:[entry('yan','spear'),entry('ju','archer')]});
}

test('river swaps switch both fixed repertoires before the preview and formation lock on either side',()=>{
 for(const side of [0,1]){
  const state=riverDeployment(),b=state.battle,[guard,archer]=b.sides[side].units;
  const shore=sideCell({x:1,y:2},side),water=sideCell({x:1,y:3},side);
  assert.equal(deployUnit(b,archer.id,shore.x,shore.y,side),null);
  assert.equal(deployUnit(b,guard.id,water.x,water.y,side),null);
  assert.equal(guard.formType,'ship');assert.equal(archer.formType,null);
  const before=structuredClone(b);
  if(side===0){
   const draft=previewBattlePlacement(b,guard.id,shore.x,shore.y);
   assert.equal(draft.swapId,archer.id);
   const guardModel=deploymentSupportModel(b,guard.id,null,draft),archerModel=deploymentSupportModel(b,archer.id,null,draft);
   const view=guardModel.view,[previewGuard,previewArcher]=view.sides[side].units;
   assert.deepEqual(guardModel.rows.map(r=>r.skill.id),['cleanse']);
   assert.deepEqual(guardModel.row.preferred.map(u=>u.id),[archer.id]);
   assert.deepEqual(archerModel.rows.map(r=>r.skill.id),['quench','refit']);
   assert.deepEqual(deploymentSupportModel(b,archer.id).rows.map(r=>r.skill.id),['rally','regrowth']);
   assert.equal(previewGuard.formType,null);assert.equal(previewArcher.formType,'ship');
   assert.deepEqual(previewGuard.tactics,learnedTacticIds(previewGuard));assert.deepEqual(previewArcher.tactics,learnedTacticIds(previewArcher));
   assert.equal(deploymentBehaviorFor(view,previewGuard).guardId,archer.id);
   assert.deepEqual(b,before);
  }
  assert.equal(deployUnit(b,guard.id,shore.x,shore.y,side),null);
  assert.equal(guard.formType,null);assert.equal(archer.formType,'ship');
  for(const [i,u] of [guard,archer].entries()){
   assert.deepEqual(u.tactics,learnedTacticIds(u));
   for(const key of ['intent','tacticCasts','skillReady','tacticLearning'])assert.deepEqual(u[key],before.sides[side].units[i][key]);
  }
  assert.equal(b.seed,before.seed);
  assert.equal(lockDeployment(b),null);
  assert.equal(guard.deploymentBehavior.troop,'spear');assert.equal(guard.deploymentBehavior.guardId,archer.id);
  assert.equal(archer.deploymentBehavior.troop,'ship');validateSave(state);
 }
});

test('locking an older prebattle river placement restores the shore repertoire before roles are recorded',()=>{
 const state=riverDeployment(),b=state.battle,[guard,archer]=b.sides[0].units;
 assert.equal(deployUnit(b,guard.id,1,3),null);
 assert.equal(deployUnit(b,archer.id,1,2),null);
 // A previously saved swap moved the two positions while keeping their former kits.
 [guard.y,archer.y]=[archer.y,guard.y];
 const resumed=validateSave(JSON.parse(JSON.stringify(state)));
 for(const battle of [b,resumed.battle]){
  assert.equal(lockDeployment(battle),null);
  const [land,ship]=battle.sides[0].units;
  assert.equal(land.deploymentBehavior.guardId,ship.id);
  assert.equal(land.formType,null);assert.equal(ship.formType,'ship');
  assert.deepEqual(land.tactics,learnedTacticIds(land));assert.deepEqual(ship.tactics,learnedTacticIds(ship));
  stepBattle(battle);
 }
 assert.deepEqual(b,resumed.battle);
});
