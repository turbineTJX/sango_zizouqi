import test from 'node:test';
import assert from 'node:assert/strict';
import {BOND_ASSIGNMENTS} from '../data/design/bond-assignments.mjs';
import {advanceBonds,bondLevels,bondCaps,sideBonds,activeBonds,validBondGrowth,grantBondEntries} from '../bonds.mjs';
import {gainMerit} from '../progression.mjs';
import {makeOfficer,validateSave,lockDeployment,stepBattle} from '../engine.mjs';
import {createScenario} from './helpers/scenarios.mjs';
import {hasPassive,passiveList} from '../passives.mjs';
test('all 832 personal growth ceilings complete at ten without exceeding caps',()=>{
 assert.equal(Object.keys(BOND_ASSIGNMENTS).length,832);
 for(const id of Object.keys(BOND_ASSIGNMENTS))for(const seed of [1,79,521]){
  const u={id,level:1};advanceBonds(u,seed);
  for(let level=2;level<=10;level++){u.level=level;advanceBonds(u);assert.ok(validBondGrowth(u));}
  assert.deepEqual(bondLevels(u),bondCaps(u));
 }
});
test('a level can grant no point before an officer reaches the personal cap',()=>{
 const id=Object.keys(BOND_ASSIGNMENTS).find(id=>Object.values(BOND_ASSIGNMENTS[id]).reduce((a,b)=>a+b,0)===1);
 assert.ok(id);
 const u={id,level:1};advanceBonds(u,91);
 let empty=0;
 for(let level=2;level<=10;level++){u.level=level;if(!advanceBonds(u).length)empty++;}
 assert.ok(empty>0);assert.deepEqual(bondLevels(u),BOND_ASSIGNMENTS[id]);
 u.bondGrowth.levels.invalid=1;assert.equal(validBondGrowth(u),false);
});
test('random progression survives save, bulk upgrades and changes of troop',()=>{
 const a=makeOfficer('cao',3000,0,1,14),b=structuredClone(a);
 gainMerit(a,400);const copy=JSON.parse(JSON.stringify(a));a.type='cavalry';
 gainMerit(a,2000);gainMerit(copy,2000);gainMerit(b,2400);
 assert.deepEqual(a.bondGrowth,copy.bondGrowth);assert.deepEqual(a.bondGrowth,b.bondGrowth);
 const outcomes=new Set(Array.from({length:25},(_,seed)=>JSON.stringify(makeOfficer('cao',3000,0,5,seed).bondGrowth.levels)));
 assert.ok(outcomes.size>1);
});
test('only live field units sum levels; reserve arrival and retreat immediately update tiers',()=>{
 const unit=(id,n,status='active')=>({id,side:0,type:'cavalry',status,hp:1000,level:10,bondGrowth:{levels:{bondArmor:n}}});
 const a=unit('a',3),b=unit('b',2),c=unit('c',2,'reserve');const battle={sides:[{units:[a,b,c]},{units:[]}]};
 assert.equal(sideBonds(battle,0).bondArmor.points,5);
 c.status='active';assert.equal(sideBonds(battle,0).bondArmor.points,7);
 c.status='retreated';assert.equal(sideBonds(battle,0).bondArmor.points,5);
 b.hp=0;assert.equal(sideBonds(battle,0).bondArmor.points,3);
 assert.deepEqual(activeBonds(battle,c),[]);
});
test('commander traits and capped bonds coexist in the passive list',()=>{
 assert.equal(hasPassive(makeOfficer('cao',3000,0,1),'hero-cao'),true);
 assert.ok(passiveList(makeOfficer('cao',3000,0,10)).some(t=>t.cap&&t.level===t.cap));
});
test('entry is recorded once and combat saves validate both entry and growth',()=>{
 const s=createScenario('field',817),b=s.battle,u=b.sides[0].units[0];
 grantBondEntries(b);assert.equal(u.bondEntry,undefined);
 assert.equal(lockDeployment(b),null);
 const entry={tick:b.tick};assert.deepEqual(u.bondEntry,entry);
 for(let i=0;i<10;i++)stepBattle(b);
 grantBondEntries(b);assert.deepEqual(u.bondEntry,entry);
 const forged=structuredClone(s);forged.battle.sides[0].units[0].bondEntry.power=.4;
 assert.throws(()=>validateSave(forged));
 const copy=validateSave(JSON.parse(JSON.stringify(s)));
 for(let i=0;i<10;i++){stepBattle(s.battle);stepBattle(copy.battle);}assert.deepEqual(s,copy);
 const bad=structuredClone(s);bad.armies.flatMap(a=>a.units)[0].bondGrowth.levels.invalid=3;assert.throws(()=>validateSave(bad));
});
