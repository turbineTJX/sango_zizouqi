import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultCustomBattle,validateCustomBattle} from '../custom-battle.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {createScenario} from '../scenarios.mjs';
import {lockDeployment,validateSave,stepBattle,deployUnit,reserveDeploymentUnit} from '../engine.mjs';
import {changeBattleCouncil,syncCouncilDeployment} from '../battle-council.mjs';
import {appointBattleRoles} from '../battle-appointments.mjs';
import {previewBattlePlacement} from '../battle-deployment.mjs';
function draft(){const d=defaultCustomBattle(),ids=Object.keys(OFFICER_BY_ID).filter(id=>id!=='shao');d.ownTeam=ids.slice(0,10).map(id=>({id,type:'spear',troops:3000,level:5}));return d;}
test('custom armies allow ten with six active, reject eleven, and configure either defending side',()=>{
 const d=draft();validateCustomBattle(d);
 for(const [battleKind,side] of [['field',null],['defense',0],['siege',1]]){
 const s=createScenario('custom-battle',3,20,null,{...d,battleKind,gateHp:18000});
 assert.equal(s.armies[0].units.length,10);assert.equal(s.battle.sides[0].units.filter(u=>u.status==='active').length,6);
 if(side===null)assert.ok(!s.battle.siege);else{assert.equal(s.battle.siege.gate.side,side);assert.equal(s.battle.siege.gate.hp,18000);}
 validateSave(s);
 }
 d.ownTeam.push({...d.ownTeam[0]});assert.throws(()=>validateCustomBattle(d),/10/);
});
test('council rejects posture changes, changes starters, respects arrivals and resumes deterministically',()=>{
 const s=createScenario('custom-battle',3,20,null,draft()),b=s.battle,learning=b.sides[0].units.map(u=>[u.id,JSON.stringify(u.tacticLearning)]);
 assert.match(changeBattleCouncil(b,{tactic:'defensive'}),/不支持/);
 const reserve=b.sides[0].units[6].id;assert.equal(changeBattleCouncil(b,{id:reserve,offset:-1}),null);
 assert.equal(b.sides[0].units[5].id,reserve);assert.equal(b.sides[0].units.filter(u=>u.status==='active').length,6);
 for(const [id,record] of learning)assert.equal(JSON.stringify(b.sides[0].units.find(u=>u.id===id).tacticLearning),record);
 validateSave(s);lockDeployment(b);assert.match(changeBattleCouncil(b,{tactic:'balanced'}),/战前/);
 const copy=JSON.parse(JSON.stringify(s));for(let i=0;i<12;i++){stepBattle(s.battle);stepBattle(copy.battle);}assert.deepEqual(s,copy);
});

test('full deployment rejects an empty cell, permits a confirmed swap and rechecks a preview after a vacancy fills',()=>{
 const s=createScenario('custom-battle',3,20,null,draft()),b=s.battle,units=b.sides[0].units;
 const active=units.find(u=>u.status==='active'),reserve=units.find(u=>u.status==='reserve'),x=active.x,y=active.y;
 const cells=[];
 for(let y=0;y<8;y++)for(let x=0;x<5;x++){
  if(!units.some(u=>u.status==='active'&&u.x===x&&u.y===y))cells.push([x,y]);
 }
 const before=structuredClone(b),rejected=previewBattlePlacement(b,reserve.id,...cells[0]);
 assert.match(rejected.error,/名额已满.*换下/);
 assert.equal(deployUnit(b,reserve.id,...cells[0]),rejected.error);
 assert.deepEqual(b,before);
 assert.equal(previewBattlePlacement(b,reserve.id,x,y).swapId,active.id);
 assert.deepEqual(b,before);
 assert.equal(deployUnit(b,reserve.id,x,y),null);
 assert.equal(active.status,'reserve');
 assert.equal(reserve.status,'active');
 assert.deepEqual([active.x,active.y],[-1,-1]);
 assert.equal(reserveDeploymentUnit(b,reserve.id,active.id),null);
 assert.ok(units.indexOf(reserve)<units.indexOf(active));
 const preview=previewBattlePlacement(b,active.id,...cells[1]);
 assert.equal(preview.error,undefined);
 assert.equal(deployUnit(b,reserve.id,...cells[0]),null);
 const full=structuredClone(b);
 assert.equal(deployUnit(b,preview.unitId,preview.x,preview.y),rejected.error);
 assert.deepEqual(b,full);
 assert.deepEqual(validateSave(JSON.parse(JSON.stringify(s))).battle,b);
 assert.equal(lockDeployment(structuredClone(b)),null);
 for(const u of [...units].filter(u=>u.status==='active'))assert.equal(reserveDeploymentUnit(b,u.id),null);
 assert.match(lockDeployment(b),/0/);assert.equal(deployUnit(b,reserve.id,1,1),null);assert.equal(lockDeployment(b),null);assert.match(reserveDeploymentUnit(b,reserve.id),/开战前/);
});

test('manual placement reserves the seventh slot for Jianxiong’s own army, including occupied-cell swaps',()=>{
 const d=draft(),team=d.ownTeam.filter(u=>u.id!=='cao').slice(0,7);
 d.ownTeam=team;d.ownTeamRoles={leader:team[0].id,advisor:team[0].id};
 d.reinforcements=[{side:0,name:'曹军',tick:0,team:[{...team[0],id:'cao'}],roles:{leader:'cao',advisor:'cao'}}];
 const s=createScenario('custom-battle',3,20,null,d),b=s.battle,units=b.sides[0].units;
 const cao=units.find(u=>u.id==='cao'),reserve=units.find(u=>u.status==='reserve'),active=units.find(u=>u.status==='active'&&u!==cao);
 const {x,y}=cao;
 assert.equal(units.filter(u=>u.status==='active').length,7);
 const before=structuredClone(b);
 assert.match(previewBattlePlacement(b,reserve.id,x,y).error,/仅限奸雄所属军团/);
 assert.match(deployUnit(b,reserve.id,x,y),/仅限奸雄所属军团/);
 assert.deepEqual(b,before);
 assert.equal(deployUnit(b,reserve.id,active.x,active.y),null);
 assert.equal(reserveDeploymentUnit(b,cao.id),null);
 assert.match(deployUnit(b,active.id,x,y),/仅限奸雄所属军团/);
 assert.equal(deployUnit(b,cao.id,x,y),null);
 assert.equal(lockDeployment(b),null);validateSave(s);
});

test('reloading a custom deployment keeps a vacancy, a replacement and a temporarily empty main army',()=>{
 const d=draft(),later=d.ownTeam.pop();
 d.reinforcements=[{side:0,name:'援军',tick:12,team:[{...later,first:true}]}];
 const s=createScenario('custom-battle',3,20,null,d),b=s.battle,units=b.sides[0].units;
 const departing=units.find(u=>u.status==='active'),incoming=units.find(u=>u.status==='reserve');
 const {x,y}=departing;
 assert.equal(reserveDeploymentUnit(b,departing.id),null);
 syncCouncilDeployment(s);
 const load=()=>validateSave(JSON.parse(JSON.stringify(s)));
 assert.equal(load().battle.sides[0].units.filter(u=>u.status==='active').length,5);
 assert.equal(deployUnit(b,incoming.id,x,y),null);
 syncCouncilDeployment(s);
 const swapped=load();
 assert.equal(swapped.testScenario.customBattle.reinforcements[0].team[0].first,true);
 assert.equal(swapped.armies.find(a=>a.id==='a3').units[0].first,true);
 for(const team of [swapped.armies[0].units,swapped.testScenario.customBattle.ownTeam]){
  assert.equal(team.find(u=>u.id===departing.id).first,false);
  assert.equal(team.find(u=>u.id===incoming.id).first,true);
 }
 for(const u of [...units].filter(u=>u.status==='active')){
  assert.equal(reserveDeploymentUnit(b,u.id),null);
  syncCouncilDeployment(s);
 }
 const empty=load();
 assert.equal(empty.battle.sides[0].units.filter(u=>u.status==='active').length,0);
 assert.match(lockDeployment(empty.battle),/0/);
 assert.equal(deployUnit(empty.battle,incoming.id,x,y),null);
 assert.equal(lockDeployment(empty.battle),null);
});

test('a battle appointment can deploy seven without exceeding the standing army roster',()=>{
 const d=draft();
 const ids=['liao','jia','dun','chu','yu','cao','he'];
 d.ownTeam=ids.map((id,i)=>({...d.ownTeam[0],id,first:i<6}));
 d.ownTeamRoles={leader:'liao',advisor:'jia'};
 const s=createScenario('custom-battle',3,20,null,d),b=s.battle,army=s.armies[0];
 const originalFlags=army.units.map(u=>[u.id,u.first]);
 assert.equal(appointBattleRoles(b,army.id,{leader:'cao',advisor:'jia'}),null);
 assert.equal(deployUnit(b,'he',0,0),null);
 syncCouncilDeployment(s);
 const restored=validateSave(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(restored.armies[0].units.map(u=>[u.id,u.first]),originalFlags);
 assert.deepEqual(restored.testScenario.customBattle.ownTeam.map(u=>[u.id,u.first]),originalFlags);
 assert.equal(restored.battle.sides[0].units.filter(u=>u.status==='active').length,7);
 assert.equal(lockDeployment(restored.battle),null);
});

 test('removed postures do not change attributes or field intent',async()=>{
 const {unitAttributes}=await import('../unit-stats.mjs');const {battleIntent}=await import('../engine.mjs');const {battleCouncilMarkup}=await import('../battle-council.mjs');
 const state=createScenario('custom-battle',3,20,null,draft()),b=state.battle,u=b.sides[0].units[0];
 delete b.sides[0].battleIntent;
 const values=['balanced','aggressive','defensive'].map(tactic=>{b.sides[0].tactic=tactic;return {attributes:unitAttributes(u,b),intent:battleIntent(b,0)};});
 assert.deepEqual(values[0],values[1]);assert.deepEqual(values[0],values[2]);assert.equal(values[0].intent,'annihilate');assert.doesNotMatch(battleCouncilMarkup(b),/council-tactic|全军策略/);
 });
