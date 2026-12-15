import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOfficer,stepBattle,validateSave,lockDeployment} from '../engine.mjs';
import {createScenario} from '../scenarios.mjs';
import {OFFICER_CATALOG,OFFICER_BY_ID,withOfficerLibrary} from '../officer-catalog.mjs';
import {officerEdit,emptyOfficerLibrary} from '../officer-library-data.mjs';
import {TROOP_DESIGNS} from '../data/design/troops.mjs';
import {TROOP_TACTIC_REPERTOIRES} from '../data/design/assignments.mjs';
import {emptyEquipment} from '../troop-equipment.mjs';
import {selectedTactics,learnedTacticIds,createTacticLearning,validTacticLearning} from '../tactic-learning.mjs';
import {TACTICS_BOOK,hasStatus,setStatus,statusPower,validLoadout,tacticTarget,supportPositionPreview,unitTactics} from '../tactics.mjs';
import {powerDuration,effectChance} from '../tactic-power.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {currentBattle,readyCurrent,resumeCurrent,tacticHolder} from './helpers/current-battle.mjs';

test('each of the twenty forms has actual holders and no one receives a second ordinary action',()=>{
 const obtained=Object.fromEntries(Object.keys(TROOP_TACTIC_REPERTOIRES).map(type=>[type,new Set()]));
 for(const officer of OFFICER_CATALOG){
  const original=makeOfficer(officer.id,3000);
  for(const [type,pool] of Object.entries(TROOP_TACTIC_REPERTOIRES)){
   const slot=TROOP_DESIGNS[type].equipmentSlot;
   assert.equal(pool.small.length+pool.large.length,['archer','longbow'].includes(type)?3:1);
   const u={...original,type:slot==='ship'?'archer':slot?'halberd':type,...(slot?{formType:type,equipment:{...emptyEquipment(),[slot]:type}}:{})};
   const ids=learnedTacticIds(u),ordinary=ids.filter(id=>!TACTICS_BOOK[id].special);
   assert.ok(ordinary.length===1&&ids.length<=2,officer.name+'/'+type);
   assert.ok(ordinary.filter(id=>TACTICS_BOOK[id].learningTier==='low').length<=2);
   assert.ok(ordinary.filter(id=>TACTICS_BOOK[id].learningTier==='high').length<=1);
   ordinary.forEach(id=>obtained[type].add(id));
   const unearned=Object.keys(TACTICS_BOOK).find(id=>!TACTICS_BOOK[id].special&&!ids.includes(id));
   assert.ok(unearned);assert.equal(validLoadout(u,[...ids,unearned]),false);
  }
 }
 for(const [type,pool] of Object.entries(TROOP_TACTIC_REPERTOIRES))assert.deepEqual(obtained[type],new Set([...pool.small,...pool.large]),type);
});

test('ordinary archer tactics match a control scholar and a support scholar at their actual aptitude',()=>{
 for(const [name,skill] of [['荀攸','wildfire'],['戏志才','wildfire'],['王粲','rally']]){
  const officer=OFFICER_CATALOG.find(o=>o.name===name);
  const unit={...makeOfficer(officer.id,3000),type:'archer'};
  assert.deepEqual(learnedTacticIds(unit),[skill],name);
 }
});

test('the three bow actions follow base stats, and a spear always braces',()=>{
 const u={type:'archer',aptitudes:{spear:3},force:95,intellect:25,leadership:80,politics:30,charm:40,personality:4};
 assert.equal(selectedTactics(u).high[0],'scatter');
 const scholar={...u,force:25,intellect:95,leadership:65,politics:60};
 assert.equal(selectedTactics(scholar).high[0],'wildfire');
 const supporter={...scholar,politics:100,charm:99};
 assert.deepEqual(selectedTactics(supporter),{low:['rally'],high:[]});
 for(const o of [u,scholar,supporter])assert.deepEqual(selectedTactics(o,'spear'),{low:['phalanx'],high:[]});
 const original=makeOfficer('cao',3000),before=selectedTactics(original,'spear');
 Object.assign(original,{hp:1,force:0,intellect:0,leadership:0,politics:0,charm:0,personality:4,level:10});
 assert.deepEqual(selectedTactics(original,'spear'),before,'battle changes cannot redraw the base repertoire');
});

test('fixed assignments are detached per unit and follow the active officer library',()=>{
 const a=makeOfficer('cao'),b=makeOfficer('cao'),original=structuredClone(b.tacticLearning);
 a.tacticLearning.byTroop.spear.low.length=0;
 assert.equal(validTacticLearning(a),false);assert.deepEqual(b.tacticLearning,original);assert.ok(validTacticLearning(b));
 const edit=officerEdit(OFFICER_BY_ID.cao);edit.aptitudes.spear=0;edit.force=100;
 withOfficerLibrary({...emptyOfficerLibrary(),officers:[edit]},()=>{
  assert.equal(validTacticLearning(b),false);assert.deepEqual(createTacticLearning(b).byTroop.spear.high,[]);
 });
 assert.ok(validTacticLearning(b));
 const generated={id:'bandit-fixture',force:99,intellect:20,politics:10,aptitudes:{spear:3}};
 const second={...generated,force:10,intellect:99};assert.notDeepEqual(createTacticLearning(generated),createTacticLearning(second));
});
