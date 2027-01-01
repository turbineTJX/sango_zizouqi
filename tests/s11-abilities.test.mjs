import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILTIN_SCENARIOS,nationalScenario} from '../national-scenarios.mjs';
import {S11_THREE_KINGDOMS} from '../data/design/s11-three-kingdoms.mjs';
import {s11Identity} from '../data/design/s11-abilities.mjs';
import {SP11_PEOPLE} from '../data/design/s11-openings.mjs';
import {BRANCHES,FORM_BRANCH,MOVES} from '../data/design/battle-branches.mjs';
import {FIELD_BONDS,CORE_BOND_OFFICERS} from '../data/design/field-bonds.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {emptyRelations,withOfficerLibrary,officerTemplate,officerUpgradeId,bondCores} from '../officer-catalog.mjs';
import {lockDeployment,makeOfficer,newGame,stepBattle,validateSave} from '../engine.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {branchIds} from '../tactic-learning.mjs';
import {unitTactics} from '../unit-tactics.mjs';
import {officerTraits} from '../officer-traits.mjs';
import {STRATAGEMS,commanderStratagems,officerStratagems} from '../stratagems.mjs';
import {bondCaps,bondList,sideBondDetails} from '../bonds.mjs';
import {partnerIds,rank} from '../field-rules.mjs';
import {bondOverview,bondHolders} from '../bond-reference.mjs';
import {abilityOverview,branchMarkup} from '../ability-reference.mjs';

const scenarios=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠');
const actor=name=>SP11_PEOPLE.find(o=>o.name===name);
const library=(...names)=>({...emptyOfficerLibrary(),officers:names.map(n=>({...actor(n),relations:emptyRelations()}))});
const unit=name=>makeOfficer(actor(name).id,3000,0,5);

test('each SP11 identity has legal personal branches, attainable upgrades and fixed assignments in every opening',()=>{
 const seen=new Set(),moves=new Set(),orders=new Set(),peers=new Set();
 for(const scenario of scenarios){
  const doc=nationalScenario(scenario.id).customDocument;
  withOfficerLibrary(doc.officerLibrary,()=>{
   const serving=doc.officers.filter(o=>o.state==='serving');
   const canLead=o=>commanderStratagems({id:o.id,role:'leader'}).length>0;
   for(const force of doc.forces){
    const team=serving.filter(o=>o.faction===force.id);
    if(!team.some(canLead)){
     assert.equal(doc.name,'血色衣冠·帝星联盟',force.name);
     assert.equal(team.length,1,force.name);
    }
   }
   if(doc.name==='血色衣冠'){
    assert.equal(doc.forces.length,42);
    assert.equal(new Set(serving.map(o=>o.cityId)).size,70);
    assert.deepEqual(new Set(serving.filter(canLead).map(o=>o.cityId)),new Set(serving.map(o=>o.cityId)));
   }
   for(const o of doc.officerLibrary.officers){
    const {id,name}=o,profile=officerTemplate(id),u=makeOfficer(id,3000,0,1);
    assert.equal(profile?.name,name);
    assert.equal(u.personality,o.personality);
    assert.deepEqual(officerTraits(u),profile.traits);
    assert.deepEqual(officerStratagems(id),profile.stratagems);
    assert.ok(profile.traits.length<=1&&profile.stratagems.length<=1);
    for(const key of profile.stratagems){assert.ok(STRATAGEMS[key]);orders.add(key);}
    assert.deepEqual(u.bondGrowth.levels,profile.bonds);
    assert.ok(Object.keys(profile.bonds).length<=4);
    for(const [key,n] of Object.entries(profile.bonds)){
     assert.ok(FIELD_BONDS[key]&&[1,2,3].includes(n),name);
     if(CORE_BOND_OFFICERS[key]&&n===2)assert.equal(bondCores[key],name);
    }
    const local=S11_THREE_KINGDOMS.get(s11Identity(o));
    assert.equal(profile.counterpart,local?.counterpart,name);
    if(local){
     peers.add(profile.counterpart);
     assert.deepEqual(Object.fromEntries(Object.keys(local.ratings).map(k=>[k,u[k]])),local.ratings,name);
     assert.deepEqual(bondCaps(u),local.bonds,name);
     assert.ok(Object.values(profile.bonds).every(n=>n<3),name);
     assert.ok(!profile.traits.includes('hero-cao')&&!profile.traits.includes('zhugeCoordination'),name);
    }
    const upgraded=new Set();
    for(const [type,index] of Object.entries(FORM_BRANCH)){
     const ids=branchIds(id,type),kit=unitTactics({...u,formType:type});
     assert.ok(ids.length>=1&&ids.length<=4&&new Set(ids).size===ids.length&&ids.every(key=>BRANCHES[index].includes(key)),name+' '+type);
     assert.deepEqual(kit.map(t=>t.id),profile.specialTactic?[profile.specialTactic,...ids]:ids);
     for(const t of kit){
      if(t.special){assert.equal(t.id,profile.specialTactic);continue;}
      moves.add(t.id);
      if(t.upgrade)upgraded.add(t.id);
      assert.equal(t.name,t.id===profile.upgrade?MOVES[t.id].advanced:MOVES[t.id].name);
     }
    }
    assert.deepEqual([...upgraded],profile.upgrade?[profile.upgrade]:[],name);
    seen.add(id+name);
   }
  });
 }
 assert.equal(seen.size,753);
 assert.equal(peers.size,57);
 assert.equal(S11_THREE_KINGDOMS.size,peers.size);
 assert.deepEqual(orders,new Set(Object.keys(STRATAGEMS)));
 assert.deepEqual(moves,new Set(Object.keys(MOVES)));
});

test('SP11 specialists keep a narrow role and base-game heroes keep their own abilities',()=>{
 const names=['马超','黄忠','吕布','庞统','孙膑','曹操','诸葛亮'];
 const original=()=>names.slice(0,4).map(n=>bondCaps({id:S11_THREE_KINGDOMS.get(s11Identity(actor(n))).counterpart}));
 const initial=original();
 assert.deepEqual([initial[0].bondRider,initial[1].bondArcher,initial[2].bondMight],[3,3,3]);
 assert.deepEqual(officerTraits({id:'cao'}),['hero-cao']);
 withOfficerLibrary(library(...names),()=>{
  assert.deepEqual(bondCaps(unit('马超')),{bondRider:1});
  assert.deepEqual(bondCaps(unit('黄忠')),{bondArcher:1});
  assert.deepEqual(bondCaps(unit('吕布')),{bondRider:1,bondMight:2});
  assert.equal(bondCores.bondScheme,'孙膑');
  assert.equal(bondCaps(unit('庞统')).bondScheme,1);
  assert.equal(officerUpgradeId(actor('黄忠').id),'snipe');
  assert.equal(officerUpgradeId(actor('庞统').id),undefined);
  assert.deepEqual(officerTraits(unit('诸葛亮')),['steadyResearch']);
 });
 assert.equal(bondCores.bondScheme,'庞统');
 assert.deepEqual(original(),initial);
});

test('switching editions, renaming or replacing a companion never leaks a branch or a paired bonus',()=>{
 for(const [a,b] of [['冒顿单于','秦驷'],['蒯彻','秦荡'],['李左车','秦稷']]){
  const id=actor(a).id;
  assert.equal(actor(b).id,id);
  withOfficerLibrary(library(a),()=>{
   const first=branchIds(id,'spear');
   withOfficerLibrary(library(b),()=>assert.notDeepEqual(branchIds(id,'spear'),first));
   assert.deepEqual(branchIds(id,'spear'),first);
   const renamed=library(a);renamed.officers[0].name='另一个人';
   withOfficerLibrary(renamed,()=>{
    assert.equal(officerTemplate(id),undefined);
    assert.equal(officerUpgradeId(id),undefined);
    assert.deepEqual(branchIds(id,'spear'),[BRANCHES[0][0]]);
   });
  });
 }
 const pair=library('韩信','灌婴'),points=()=>partnerIds([unit('韩信'),unit('灌婴')],'bondAmbush').size;
 withOfficerLibrary(pair,()=>assert.equal(points(),1));
 pair.officers[1].name='另一谋士';
 withOfficerLibrary(pair,()=>assert.equal(points(),0));
});

test('Hanzhong companions support surprise and infantry separately before reinforcements arrive',()=>{
 const local=['韩信','周亚夫','曹参','灌婴'];
 withOfficerLibrary(library(...local,'樊哙','张良'),()=>{
  const units=local.map(n=>({...unit(n),hp:3000,status:'active'}));
  const details=()=>sideBondDetails({sides:[{units}]},0);
  assert.equal(details().bondHalberd.points,4);
  assert.equal(details().bondAmbush.points,3);
  for(const name of ['张良','樊哙'])units.push({...unit(name),hp:3000,status:'active'});
  assert.equal(details().bondAmbush.points,3);
  assert.equal(details().bondHalberd.points,5);
  assert.equal(details().bondRelief.points,1);
 });
});

test('historical roles and visible references follow the selected scenario and actual form',()=>{
 const names=['韩信','灌婴','张良','李牧','廉颇','霍去病','萧何','秦良玉'];
 withOfficerLibrary(library(...names),()=>{
  for(const [name,type,move,command] of [
   ['韩信','spear','advanceOrder','reinforce'],['李牧','archer','horseShot','holdFirm'],
   ['廉颇','halberd','raiseShield','fortify'],['霍去病','cavalry','rush','swift'],['萧何','halberd','rampart','heal']
  ]){
   const u={...unit(name),type};
   assert.equal(unitTactics(u).find(t=>t.upgrade)?.id,move);
   assert.deepEqual(commanderStratagems({...u,role:'advisor'}),[command]);
   assert.deepEqual(commanderStratagems({...u,role:'deputy'}),[]);
   assert.ok(branchMarkup(u).includes(MOVES[move].advanced));
  }
  assert.ok(!unitTactics({...unit('韩信'),type:'archer'}).some(t=>t.upgrade));
  assert.match(JSON.stringify(abilityOverview('stratagem')),/韩信/);
  assert.ok(bondHolders('bondAmbush').some(o=>o.name==='韩信'));
  assert.ok(bondHolders('bondVanguard').some(o=>o.name==='灌婴'));
  assert.match(JSON.stringify(bondOverview()),/灌婴/);
  assert.deepEqual(bondHolders('bondHeroine').map(o=>o.name),['秦良玉']);
  assert.match(bondList(unit('秦良玉')).find(d=>d.id==='bondHeroine').description,/秦良玉/);
 });
 assert.equal(bondCores.bondHeroine,'吕玲绮');
 assert.doesNotMatch(JSON.stringify(bondOverview()),/韩信/);
});

test('live partners, upgraded combat and mid-battle saves use the same scenario snapshot',()=>{
 assert.equal(newGame(11).officerDataVersion,5);
 const own=['卫青','霍去病','赵充国','灌婴'],rival=['项籍','英布','范增'];
 withOfficerLibrary(library(...own,...rival),()=>{
  const entries=names=>names.map(n=>({id:actor(n).id,type:actor(n).type,troops:3000,level:5,retreatAt:null}));
  const state=generateBattle({terrain:'land',seed:1227,ownTeam:entries(own),enemyTeam:entries(rival)});
  assert.equal(state.officerDataVersion,13);
  const b=state.battle;
  assert.equal(lockDeployment(b),null);
  assert.equal(sideBondDetails(b,0).bondRider.partnerPoints,1);
  assert.equal(rank(b,0,'bondRider'),6);
  assert.equal(sideBondDetails(b,1).bondMight.points,5);
  const second=b.sides[0].units[1],status=second.status;
  second.status='reserve';
  assert.equal(sideBondDetails(b,0).bondRider.points,3);
  assert.equal(rank(b,0,'bondRider'),3);
  second.status=status;
  const step=b=>stepBattle(b,{aiSides:[0,1]});
  for(let n=0;n<40&&!b.result;n++)step(b);
  const old=structuredClone(state);old.officerDataVersion=12;
  const original=structuredClone(old);
  assert.throws(()=>validateSave(old),/武将数据版本/);
  assert.deepEqual(old,original);
  const resumed=validateSave(structuredClone(state)).battle;
  while(!b.result){step(b);step(resumed);}
  assert.deepEqual(resumed,b);
  validateSave(structuredClone(state));
 });
});
