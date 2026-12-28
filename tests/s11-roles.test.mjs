import test from 'node:test';
import assert from 'node:assert/strict';
import {SP11_PEOPLE} from '../data/design/s11-openings.mjs';
import {S11_ROLES} from '../data/design/s11-roles.mjs';
import {s11Identity,s11Template} from '../data/design/s11-abilities.mjs';
import {BUILTIN_SCENARIOS,nationalScenario} from '../national-scenarios.mjs';
import {withOfficerLibrary,officerTemplate} from '../officer-catalog.mjs';
import {ACTIONS} from '../domestic-designs.mjs';
import {taskTraits} from '../officer-traits.mjs';
import {workProfile} from '../work-traits.mjs';
import {lineupRole,lineupGroup} from '../s11-lineup-reference.mjs';
import {abilityReference} from '../ability-reference.mjs';
import {personalBondsMarkup} from '../bond-display.mjs';
import {makeOfficer} from '../engine.mjs';
import {unitTactics} from '../unit-tactics.mjs';
import {scenarioReport} from '../scripts/s11-report.mjs';

const documents=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠').map(s=>nationalScenario(s.id).customDocument);
const main=documents.find(d=>d.name==='血色衣冠');
const holder=name=>main.officerLibrary.officers.find(o=>o.name===name);
const troopBonds={bondSpear:'spear',bondHalberd:'halberd',bondRider:'cavalry',bondArcher:'archer',bondFleet:'ship'};
const suggestions={枪兵:'spear',戟兵:'halberd',骑兵:'cavalry',白马骑:'cavalry',弓弩:'archer',器械:'siege',水战:'ship',舰船:'ship',艨艟:'ship'};

test('each person has a distinct deed, a usable job and an actual effect in every roster',()=>{
 assert.deepEqual(new Set(S11_ROLES.keys()),new Set(SP11_PEOPLE.map(s11Identity)));
 assert.equal(new Set([...S11_ROLES.values()].map(v=>v.deed)).size,753);
 const seen=new Set();
 for(const d of documents)withOfficerLibrary(d.officerLibrary,()=>{
  for(const o of d.officerLibrary.officers){
   const p=officerTemplate(o.id),entry=S11_ROLES.get(s11Identity(o)),job=lineupRole(o.id);
   assert.equal(p.deed,entry.deed);
   assert.equal(job.history,p.deed);
   assert.ok(p.role&&p.advice&&p.posting&&job.note,o.name);
   assert.ok(p.traits.length||p.stratagems.length||p.upgrade||Object.keys(p.bonds).length,o.name);
   if(p.posting==='军师')assert.ok(p.stratagems.length,o.name);
   for(const [label,key] of Object.entries(suggestions)){
    if(p.posting.includes(label))assert.ok(o.aptitudes[key]>0,o.name+label);
   }
   for(const [bond,key] of Object.entries(troopBonds)){
    if(p.bonds[bond])assert.ok(o.aptitudes[key]>0,o.name+bond);
   }
   seen.add(s11Identity(o));
  }
 });
 assert.equal(seen.size,753);
 const a=SP11_PEOPLE.find(o=>o.name==='冒顿单于'),b=SP11_PEOPLE.find(o=>o.name==='秦驷');
 assert.equal(a.id,b.id);
 assert.notEqual(s11Template(a).deed,s11Template(b).deed);
 assert.equal(s11Template({...a,name:'新人物'}),undefined);
});

test('non-starters, including free civilians, expose their own history without inventing a starting role',()=>{
 withOfficerLibrary(main.officerLibrary,()=>{
  for(const [name,fact,role] of [['梁平老','朔方','镇守边地'],['范长生','供粮','筹措军粮'],['苏轼','西湖','营建水利'],['李存进','浮桥','营建水利']]){
   const o=holder(name),p=officerTemplate(o.id);
   assert.ok(p.deed.includes(fact));
   assert.equal(p.role,role);
   assert.ok(lineupGroup(o.id).rows[0][3].includes(fact));
   assert.ok(personalBondsMarkup(makeOfficer(o.id,3000)).includes(fact));
  }
  const free=holder('范长生');
  assert.equal(lineupRole(free.id).total,0);
  assert.match(personalBondsMarkup(makeOfficer(free.id,3000)),/用人定位/);
  assert.equal(officerTemplate(holder('岑彭').id).bonds.bondMusic,undefined);
 });
 const report=scenarioReport(main);
 const su=report.rows.find(o=>o.name==='苏轼');
 assert.equal(su.traits,'营造');
 assert.match(su.deed,/疏浚西湖/);
 assert.equal(su.starts,0);
 assert.equal(report.rows.find(o=>o.name==='刘秀').routes.some(r=>r.startsWith('随船登陆')),true);
});

test('restored domestic assignments affect only their own order in SP11',()=>{
 const cases=[
  ['杨炎','taxOrder','tax','effect',.75],['李庠','talentCalm','reassure','quantity',1],
  ['韩厥','defenseDrill','exercise','effect',.5],['曹植','steadyResearch','research','quantity',1],
  ['熊廷弼','wallRepair','repair','quantity',.75],['西门豹','irrigationYield','irrigate','effect',.75]
 ];
 withOfficerLibrary(main.officerLibrary,()=>{
  for(const [name,key,action,field,n] of cases){
   const o=holder(name),def=ACTIONS[action],traits=taskTraits(o,def);
   assert.deepEqual(traits,[key]);
   assert.equal(workProfile(traits,def)[field],n);
   assert.deepEqual(taskTraits(o,ACTIONS.recruit),[]);
   assert.ok(abilityReference('trait',key));
  }
 });
 for(const [,key] of cases)assert.equal(abilityReference('trait',key),null);
});

test('specific assignments in the biography have a matching usable trait, even without a formation',()=>{
 const requirements={
  招徕商旅:['merchantReach'],访贤:['headhunter'],交涉:['mediator'],安抚人才:['talentCalm'],
  征兵:['recruitFill','s11Wuzu'],登用:['recruiter'],城防巡查:['patrolReadiness','s11Coast'],
  常规研制:['steadyResearch'],营建:['architect'],整顿税务:['taxOrder'],购粮:['provision'],
  修整灌溉:['irrigationYield'],屯田:['armyFarm'],侦察:['trailblazer'],运输:['relayCargo'],
  修缮:['wallRepair'],军粮接济:['receiveGrain'],守城操演:['defenseDrill']
 };
 for(const o of SP11_PEOPLE){
  const {posting,traits}=s11Template(o);
  if(requirements[posting])assert.ok(traits.some(key=>requirements[posting].includes(key)),o.name+posting);
 }
 withOfficerLibrary(main.officerLibrary,()=>{
  for(const [name,action,trait] of [['文天祥','recruit','recruitFill'],['王安石','tax','taxOrder'],['陆贽','reassure','talentCalm'],['司马迁','research','steadyResearch']]){
   assert.deepEqual(taskTraits(holder(name),ACTIONS[action]),[trait],name);
  }
 });
});

test('ordinary commanders only receive the advanced form on a branch that knows the move',()=>{
 withOfficerLibrary(main.officerLibrary,()=>{
  for(const [name,type,id,other] of [['黑齿常之','cavalry','raid','spear'],['来歙','halberd','raiseShield','archer'],['耶律斜轸','spear','phalanx','cavalry'],['秦彦晖','ship','broadside','archer']]){
   const unit=makeOfficer(holder(name).id,3000,0,5);
   const check=t=>unitTactics({...unit,formType:t}).some(v=>v.id===id&&v.upgrade);
   assert.equal(check(type),true,name);
   assert.equal(check(other),false,name);
  }
 });
});
