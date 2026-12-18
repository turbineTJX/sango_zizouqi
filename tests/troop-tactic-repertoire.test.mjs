import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOfficer,stepBattle,validateSave,lockDeployment} from '../engine.mjs';
import {createScenario} from '../scenarios.mjs';
import {OFFICER_CATALOG,OFFICER_BY_ID,withOfficerLibrary} from '../officer-catalog.mjs';
import {officerEdit,emptyOfficerLibrary} from '../officer-library-data.mjs';
import {TROOP_DESIGNS} from '../data/design/troops.mjs';
import {TROOP_TACTIC_REPERTOIRES} from '../data/design/assignments.mjs';
import {emptyEquipment,carriedWeaponTactic} from '../troop-equipment.mjs';
import {selectedTactics,learnedTacticIds,createTacticLearning,validTacticLearning} from '../tactic-learning.mjs';
import {TACTICS_BOOK,hasStatus,setStatus,statusPower,validLoadout,tacticTarget,supportPositionPreview,unitTactics} from '../tactics.mjs';
import {powerDuration,effectChance} from '../tactic-power.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {currentBattle,readyCurrent,resumeCurrent,tacticHolder} from './helpers/current-battle.mjs';

test('six-slot branches have actual holders and carried siege weapons each add only their own action',()=>{
 const obtained=Object.fromEntries(Object.keys(TROOP_TACTIC_REPERTOIRES).map(type=>[type,new Set()]));
 for(const officer of OFFICER_CATALOG){
  const original=makeOfficer(officer.id,3000);
  for(const [type,pool] of Object.entries(TROOP_TACTIC_REPERTOIRES)){
   const slot=TROOP_DESIGNS[type].equipmentSlot;
   if(slot==='siege'){
    const u={...original,type:'halberd',equipment:{...emptyEquipment(),siege:type}};
    const weapon=carriedWeaponTactic(u);
    assert.deepEqual([...pool.small,...pool.large],[weapon]);
    assert.deepEqual(unitTactics(u).map(t=>t.id),[...learnedTacticIds(u),weapon]);
    assert.equal(carriedWeaponTactic({...u,formType:'ship'}),null);
    obtained[type].add(weapon);continue;
   }
   assert.equal(pool.small.length+pool.large.length,6);
   const u={...original,type:slot==='ship'?'archer':slot?'halberd':type,...(slot?{formType:type,equipment:{...emptyEquipment(),[slot]:type}}:{})};
   const ids=learnedTacticIds(u),ordinary=ids.filter(id=>!TACTICS_BOOK[id].special);
   assert.ok(ordinary.length===ids.length&&ids.length>=1&&ids.length<=4,officer.name+'/'+type);
   assert.ok(ordinary.filter(id=>TACTICS_BOOK[id].learningTier==='low').length<=2);
   assert.ok(ordinary.filter(id=>TACTICS_BOOK[id].learningTier==='high').length<=4);
   ordinary.forEach(id=>obtained[type].add(id));
   const unearned=Object.keys(TACTICS_BOOK).find(id=>!TACTICS_BOOK[id].special&&!ids.includes(id));
   assert.ok(unearned);assert.equal(validLoadout(u,[...ids,unearned]),false);
  }
 }
 for(const [type,pool] of Object.entries(TROOP_TACTIC_REPERTOIRES))assert.deepEqual(obtained[type],new Set([...pool.small,...pool.large]),type);
});

test('archers have personal priorities regardless of base stats',()=>{
 for(const [name,order] of [['荀攸',['rally','wildfire','silencePlan']],['戏志才',['silencePlan','rally']],['王粲',['rally','silencePlan','scatter']]]){
  const officer=OFFICER_CATALOG.find(o=>o.name===name);
  const unit={...makeOfficer(officer.id,3000),type:'archer'};
  assert.deepEqual(learnedTacticIds(unit),order,name);
  assert.deepEqual(selectedTactics({...unit,force:100,politics:1,intellect:0}).order,order);
 }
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
  assert.equal(validTacticLearning(b),true);assert.deepEqual(createTacticLearning(b),original);
 });
 assert.ok(validTacticLearning(b));
 const generated={id:'bandit-fixture',force:99,intellect:20,politics:10,aptitudes:{spear:3}};
 const second={...generated,force:10,intellect:99};assert.deepEqual(createTacticLearning(generated),createTacticLearning(second));
});
