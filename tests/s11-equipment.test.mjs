import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILTIN_SCENARIOS,nationalScenario} from '../national-scenarios.mjs';
import {OFFICER_EDIT_FIELDS,officerYear,validateOfficerSnapshot} from '../officer-library-data.mjs';
import {withOfficerLibrary} from '../officer-catalog.mjs';
import {makeOfficer,lockDeployment,validateSave,syncCombatForm} from '../engine.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {troopAptitude,tacticLearningLimits,learnedTacticIds,branchIds} from '../tactic-learning.mjs';
import {equipmentTypes} from '../troop-equipment.mjs';
import {TACTICS_BOOK,unitTactics} from '../tactics.mjs';
import {tacticSlot,tacticUsesLeft,tacticReadyAt} from '../tactic-tempo.mjs';
import {equipmentMarkup} from '../army-setup-view.mjs';
import {aptitudeColumns} from '../aptitude-display.mjs';

const opening=name=>nationalScenario(BUILTIN_SCENARIOS.find(s=>s.name===name).id).customDocument;
const library=opening('血色衣冠').officerLibrary;
const find=name=>library.officers.find(o=>o.name===name);

test('SP11 editor profiles distinguish historical dates, uncertain dates and editorial estimates',()=>{
 for(const o of library.officers){
  for(const k of OFFICER_EDIT_FIELDS)assert.ok(Object.hasOwn(o,k)&&o[k]!=null,o.name+' '+k);
  if(o.s11Dates.includes('推定'))assert.match(o.biography,/年代推定依据/);
 }
 assert.equal(officerYear(find('韩信'),'birthYear'),'约前228');
 assert.equal(officerYear(find('韩信'),'deathYear'),'前196');
 assert.equal(officerYear(find('岳飞'),'birthYear'),'1103');
 assert.equal(find('白起').s11Dates[0],'推定');
 assert.equal(find('房玄龄').courtesy,'玄龄');
 assert.equal(find('韩信').courtesy,'');
 const invalid=structuredClone(library);
 invalid.officers[0].aptitudes.ship=4;
 assert.throws(()=>validateOfficerSnapshot(invalid));
 delete invalid.officers[0].aptitudes.ship;
 assert.throws(()=>validateOfficerSnapshot(invalid));
});

test('六世遗烈 keeps 12 factions and staffed capitals without NPCs or dangling links',()=>{
 const doc=opening('血色衣冠·六世遗烈');
 assert.equal(doc.forces.length,12);
 assert.equal(doc.officerLibrary.officers.length,750);
 for(const [name,id] of [['苻坚','s11-304'],['孟知祥','s11-612'],['刘备','s11-140']]){
  const f=doc.forces.find(o=>o.leaderId===id),u=doc.officers.find(o=>o.id===id);
  assert.equal(f.name,name);
  assert.equal(u.cityId,f.capitalId);assert.equal(u.faction,f.id);
  assert.equal(u.state,'serving');assert.ok(u.troops>0);
 }
 assert.doesNotMatch(JSON.stringify(doc),/s11-70[456]/);
});

test('four-grade legacy snapshots continue to inherit land proficiency for both slots',()=>{
 const old=structuredClone(library);
 for(const o of old.officers){
  delete o.aptitudes.siege;delete o.aptitudes.ship;
  delete o.s11Dates;o.birthYear=null;o.deathYear=null;
 }
 withOfficerLibrary(old,()=>{
  const u=makeOfficer('s11-245',3000,0,3,0,'spear');
  assert.equal(aptitudeColumns(u).length,4);
  for(const id of ['tower','ship'])assert.equal(troopAptitude(u,id),troopAptitude(u,'spear'));
 });
});

test('all eight equipment forms use their own grades, even for zero and when switching land troops',()=>{
 withOfficerLibrary(library,()=>{
  for(const name of ['白起','周瑜','戚继光','岳飞','韩信']){
   const o=find(name),u=makeOfficer(o.id,3000,0,3);
   assert.equal(aptitudeColumns(u).length,6);
   assert.ok(equipmentMarkup(u,'data-command-type').includes('舰船 '+'CBAS'[o.aptitudes.ship]));
   for(const slot of ['ship','siege'])for(const formType of equipmentTypes(slot)){
    const grade=o.aptitudes[slot];
    const forms=['spear','longbow','tigerCavalry'].map(type=>({...u,type,formType}));
    for(const v of forms){
     assert.equal(troopAptitude(v),grade);
     const ids=branchIds(v.id,formType);
     assert.deepEqual(learnedTacticIds(v),name==='周瑜'?ids:['sp11-art-'+Number(o.id.slice(4)),...ids]);
     assert.deepEqual(tacticLearningLimits(v),Object.fromEntries(['low','high'].map(tier=>[tier,ids.filter(id=>TACTICS_BOOK[id].learningTier===tier).length])));
     if(slot==='siege')assert.equal(ids.length,1);
     assert.deepEqual(learnedTacticIds(v),learnedTacticIds(forms[0]));
    }
   }
  }
 });
});

test('water replaces the land branch, while siege adds a distinct shot without replacing the original troop',()=>{
 withOfficerLibrary(library,()=>{
  const s=generateBattle({...defaultCustomBattle(),terrain:'river',battleKind:'siege',gateHp:50000,
   ownTeam:[{id:'s11-245',troops:3000,level:3,type:'spear',equipment:{ship:'louShip',siege:'siege'}}],
   enemyTeam:[{id:'s11-071',troops:3000,level:3,type:'spear'}]});
  const b=s.battle;assert.equal(lockDeployment(b),null);
  const u=b.sides[0].units[0],target=b.sides[1].units[0];
  const ordinary=()=>unitTactics(u).filter(t=>!t.special);
  Object.assign(u,{x:1,y:0});syncCombatForm(b,u,target);
  const land=['advanceOrder','discern','bombard'];
  assert.deepEqual(ordinary().map(t=>t.id),land);
  const water=()=>{Object.assign(u,{x:3,y:3});syncCombatForm(b,u);assert.equal(u.formType,'louShip');};
  water();assert.deepEqual(ordinary().map(t=>t.id),['broadside','wildfire','rally','silencePlan','discern']);
  assert.equal(ordinary()[1].name,'燎原');
  const [shot]=ordinary(),left=tacticUsesLeft(u,shot);u.skillReady[shot.id]=40;
  Object.assign(u,{x:8,y:1});syncCombatForm(b,u,b.siege.gate);
  assert.equal(u.formType,null);assert.deepEqual(ordinary().map(t=>t.id),land);
  assert.equal(tacticReadyAt(u,ordinary().find(t=>t.id==='bombard')),0);
  assert.equal(tacticReadyAt(u,ordinary()[0]),0);
  Object.assign(u,{x:1,y:0});syncCombatForm(b,u,target);assert.equal(u.formType,null);
  water();assert.equal(tacticReadyAt(u,shot),40);assert.equal(tacticUsesLeft(u,shot),left);
  validateSave(structuredClone(s));
 });
});
