import {generateBattle} from '../battle-generator.mjs';
import {previewBattlePlacement} from '../battle-deployment.mjs';
import {battleInspectionTacticsMarkup} from '../battle-inspection-view.mjs';
import {deploymentSupportModel} from '../deployment-support.mjs';
import {deploymentBehaviorFor} from '../formation-behavior.mjs';
import {learnedTacticIds,allLearnedTacticIds,branchIds} from '../tactic-learning.mjs';
import {TACTICS_BOOK,unitTactics,tacticGrid,routeTo,setStatus} from '../tactics.mjs';
import {tacticUsesLeft,tacticReadyAt} from '../tactic-tempo.mjs';
import {combatType,equipmentTypes,troopTypes} from '../troop-equipment.mjs';
import {terrainAt} from '../battlefield.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {readyCurrent,resumeCurrent} from './helpers/current-battle.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {stepBattle,deployUnit,lockDeployment,validateSave,makeOfficer,syncCombatForm,reserveDeploymentUnit,battleReadyTactic} from '../engine.mjs';
import {sideCell} from '../hex-grid.mjs';

function riverDeployment(){
 const entry=(id,type)=>({id,type,troops:3000,level:5,equipment:{ship:'ship',siege:null}});
 return generateBattle({terrain:'river',seed:1526,ownTeam:[entry('dun','spear'),entry('person-267','archer')],enemyTeam:[entry('yan','spear'),entry('ju','archer')]});
}

const ids=u=>unitTactics(u).map(t=>t.id);
const shared=['wildfire','rally','silencePlan','discern','disorder','raid'];
test('every hull adds exactly one move and only shares orders learned by the mustered land branch',()=>{
 for(const {id} of OFFICER_CATALOG){
  const u=makeOfficer(id,3000);
  for(const type of troopTypes()){
   u.type=type;
   const land=branchIds(id,type);
   for(const ship of equipmentTypes('ship')){
    u.equipment={ship,siege:'tower'};u.formType=null;
    assert.deepEqual(ids(u),[...land,'siegeVolley']);
    u.formType=ship;
    const innate=ship==='mengchong'?'navalRam':'broadside';
    const expected=new Set([innate,...branchIds(id,ship),...land.filter(t=>shared.includes(t))]);
    const actual=ids(u);
    assert.equal(actual.length,expected.size);
    assert.deepEqual(new Set(actual),expected);
    assert.deepEqual(new Set(tacticGrid(u).filter(r=>r.known).map(r=>r.skill.id)),expected);
   }
  }
 }
});

function mixedBattle(id,type,ship='ship',side=0){
 const entry=(id,type,ship,siege=null)=>({id,type,troops:3000,level:5,equipment:{ship,siege}});
 const own=[entry(id,type,ship,'siege'),entry('dun','spear','ship')],foes=[entry('yan','spear','ship')];
 const state=generateBattle({terrain:'river',seed:1547,ownTeam:side?foes:own,enemyTeam:side?own:foes});
 const b=state.battle,[u,ally]=b.sides[side].units,[target]=b.sides[1-side].units;
 const place=(v,x,y)=>{Object.assign(v,sideCell({x,y},side));syncCombatForm(b,v);};
 const deploy=(v,x,y)=>{
  const p=sideCell({x,y},side);
  assert.equal(deployUnit(b,v.id,p.x,p.y,side),null);
 };
 deploy(ally,0,3);deploy(u,2,3);
 assert.equal(lockDeployment(b),null);
 place(target,4,3);
 for(const v of [u,ally,target]){
  v.cooldown=999;v.intent=0;
  v.skillReady=Object.fromEntries(allLearnedTacticIds(v).map(t=>[t,999]));
  if(v!==u)setStatus(b,v,'root',40);
 }
 validateSave(structuredClone(state));
 return {state,b,u,ally,target,place};
}

for(const [order,type,id] of [
 ['wildfire','archer','person-9'],['rally','archer','person-2'],['silencePlan','archer','person-5'],
 ['discern','spear','person-2'],['disorder','halberd','person-5'],['raid','cavalry','person-5'],
])test(order+' can be cast afloat from the active land branch and carries its own cooldown ashore',()=>{
 const x=mixedBattle(id,type),{u,b,place}=x;
 assert.ok(!branchIds(id,'ship').includes(order));
 const skill=TACTICS_BOOK[order];
 readyCurrent(x,order);stepBattle(b,{aiSides:[]});
 assert.equal(u.tacticCasts[order],1);
 const copy=validateSave(structuredClone(x.state));
 for(let i=0;i<4&&u.tacticAim;i++){stepBattle(b,{aiSides:[]});stepBattle(copy.battle,{aiSides:[]});}
 assert.deepEqual(copy.battle,b);
 assert.ok(b.effects.some(e=>e.from===id&&e.troop==='ship'&&e.phase==='impact'&&!e.missed&&(e.baseName||e.label)===skill.name));
 place(u,6,3);assert.equal(combatType(u),type);
 assert.equal(tacticUsesLeft(u,skill),skill.maxUses-1);assert.equal(tacticReadyAt(u,skill),1+skill.cooldown);
 assert.ok(ids(u).includes('bombard'));assert.ok(!ids(u).includes('broadside'));
 place(u,2,3);assert.equal(tacticUsesLeft(u,skill),skill.maxUses-1);
 if(order==='discern'){
  assert.ok(ids(u).includes('silencePlan'));
  assert.equal(tacticUsesLeft(u,TACTICS_BOOK.silencePlan),1);
 }
 validateSave(x.state);
});

for(const side of [0,1])test('a real crossing interrupts the cavalry route, switches automatically and fires aboard on side '+side,()=>{
 const x=mixedBattle('person-15','cavalry','fightingShip',side),{b,u,place,target}=x;
 place(u,2,2);place(target,2,5);
 readyCurrent(x,'rush');delete u.skillReady.broadside;u.moveProgress=.99;
 assert.equal(routeTo(b,u,target,3),null);
 stepBattle(b,{aiSides:[]});
 assert.equal(combatType(u),'fightingShip');assert.equal(u.tacticCasts.rush,undefined);
 assert.equal(u.type,'cavalry');assert.ok(!ids(u).includes('bombard'));
 stepBattle(b,{aiSides:[]});assert.equal(u.tacticAim?.skillId,'broadside');
 resumeCurrent(x,3);
 assert.equal(u.tacticCasts.broadside,1);assert.ok(target.hp<target.initial);
 place(u,2,2);assert.equal(tacticUsesLeft(u,TACTICS_BOOK.rush),1);
 assert.equal(tacticReadyAt(u,TACTICS_BOOK.rush),0);assert.ok(ids(u).includes('bombard'));
 place(u,2,3);assert.equal(tacticUsesLeft(u,TACTICS_BOOK.broadside),0);
 validateSave(x.state);
});

test('Xu You can fire his tower ship after a spent charge, keep wildfire at sea and take raid back ashore',()=>{
 const x=mixedBattle('person-146','cavalry','louShip'),{b,u,place}=x;
 place(u,2,2);
 assert.deepEqual(new Set(ids(u)),new Set(['rush','raid','bombard']));
 u.tacticCasts.rush=1;u.skillReady.rush=40;
 assert.deepEqual(branchIds(u.id,'louShip'),['wildfire']);
 place(u,2,3);
 assert.deepEqual(new Set(ids(u)),new Set(['broadside','wildfire','raid']));
 const buttons=()=>Array.from(battleInspectionTacticsMarkup(b,u).matchAll(/data-skill="([^"]+)"/g),m=>m[1]);
 assert.deepEqual(buttons(),ids(u));
 u.intent=100;delete u.skillReady.broadside;
 assert.equal(tacticUsesLeft(u,TACTICS_BOOK.broadside),1);
 stepBattle(b,{aiSides:[]});assert.equal(u.tacticAim?.skillId,'broadside');
 resumeCurrent(x,3);
 assert.equal(u.tacticCasts.broadside,1);
 place(u,2,2);assert.deepEqual(new Set(buttons()),new Set(['rush','raid','bombard']));
 assert.equal(tacticReadyAt(u,TACTICS_BOOK.rush),40);
 assert.equal(tacticUsesLeft(u,TACTICS_BOOK.rush),0);
 place(u,2,3);assert.equal(tacticUsesLeft(u,TACTICS_BOOK.broadside),0);
 validateSave(x.state);
});

test('ramming needs an unbroken water route, spends once and only hits after closing two cells',()=>{
 const x=mixedBattle('person-26','spear','mengchong'),{b,u,target,place}=x;
 assert.ok(!branchIds(u.id,'mengchong').includes('navalRam'));
 readyCurrent(x,'navalRam');
 place(u,5,3);place(target,8,3); // two bridge tiles separate the ships
 assert.equal(battleReadyTactic(b,u),null);
 assert.equal(u.tacticCasts.navalRam,undefined);
 place(u,2,3);place(target,5,3);
 stepBattle(b,{aiSides:[]});
 assert.equal(u.movementAim.path.length,2);
 const bad=structuredClone(x.state);
 bad.battle.sides[0].units[0].movementAim.path[0]={x:3,y:2};
 assert.throws(()=>validateSave(bad),/突进路线/);
 stepBattle(b,{aiSides:[]});
 assert.equal(target.hp,target.initial);assert.ok(u.movementAim);
 resumeCurrent(x,5);
 assert.equal(u.x,4);assert.ok(target.hp<target.initial);assert.equal(u.tacticCasts.navalRam,1);
 assert.equal(terrainAt(b,u.x,u.y),'water');
});

test('benching and redeploying a ship uses the actual new tile and never grants ship attacks ashore',()=>{
 const state=riverDeployment(),b=state.battle,[u,swap]=b.sides[0].units;
 assert.equal(deployUnit(b,u.id,1,3),null);assert.equal(combatType(u),'ship');
 assert.equal(reserveDeploymentUnit(b,u.id),null);assert.equal(combatType(u),'spear');
 assert.equal(deployUnit(b,swap.id,1,3),null);assert.ok(ids(swap).includes('broadside'));
 assert.equal(deployUnit(b,u.id,1,3),null);assert.equal(combatType(u),'ship');
 assert.equal(swap.status,'reserve');assert.equal(combatType(swap),'archer');
 assert.ok(!ids(swap).includes('broadside'));
 validateSave(state);
});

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
   assert.deepEqual(guardModel.rows,[]);assert.deepEqual(previewGuard.tactics,['spearThrust','warCry','phalanx']);
   assert.deepEqual(archerModel.rows.map(r=>r.skill.id),['rally']);assert.deepEqual(previewArcher.tactics,['rally','wildfire']);
   assert.deepEqual(deploymentSupportModel(b,archer.id).rows.map(r=>r.skill.id),['rally']);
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
