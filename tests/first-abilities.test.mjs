import {traitChips} from '../trait-display.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {TRAIT_IDS,TACTIC_IDS,STRATAGEM_IDS,OFFICER_ASSIGNMENTS,FIXED_ACTIONS} from '../data/design/assignments.mjs';
import {BOND_IDS,BOND_ASSIGNMENTS} from '../data/design/bond-assignments.mjs';
import {OFFICER_DESIGNS} from '../data/design/officers.mjs';
import {HAN_REGIONAL,regionalOfficerId} from '../data/design/han-regional.mjs';
import {RANDOM_OFFICER_TEMPLATES} from '../data/design/random-officers.mjs';
import {SP11_PEOPLE} from '../data/design/s11-openings.mjs';
import {S11_AVAILABLE_TRAITS} from '../data/design/traits.mjs';
import {S11_ELITE,s11Identity,s11Template} from '../data/design/s11-abilities.mjs';
import {TREASURE_DESIGNS} from '../data/design/treasures.mjs';
import {TROOP_DESIGNS} from '../data/design/troops.mjs';
import {rosterMarkup,officerDetailMarkup} from '../officer-roster.mjs';
import {abilityOverview,abilityReference} from '../ability-reference.mjs';
import {bondOverview} from '../bond-reference.mjs';
import {advanceBonds,bondCaps,sideBonds,validBondGrowth} from '../bonds.mjs';
import {officerTraits} from '../officer-traits.mjs';
import {officerStratagems,STRATAGEMS,stratagemProfile,stratagemEffectText,stratagemEffectSummary} from '../stratagems.mjs';
import {workTraitIds} from '../work-traits.mjs';
import {makeOfficer,lockDeployment,stepBattle,validateSave,issueCommand} from '../engine.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {selectedTactics} from '../tactic-learning.mjs';
import {unitTactics,TACTICS_BOOK} from '../tactics.mjs';
import {validateDesignTables,DESIGN_TABLES} from '../design-catalog.mjs';

// Only shipping data here. Validate actual units and instructions in addition to catalogue sizes.
const only=(ids,allowed)=>assert.ok(ids.length<=1&&ids.every(id=>allowed.includes(id)),JSON.stringify(ids));
function checkProfile({traits=[],stratagems=[],bonds={},specialTactic},o=null){
 only(traits,o?[...TRAIT_IDS,...S11_AVAILABLE_TRAITS]:TRAIT_IDS);
 only(stratagems,STRATAGEM_IDS);
 assert.ok(Object.keys(bonds).length<=4&&Object.keys(bonds).every(id=>BOND_IDS.includes(id)));
 if(o)assert.equal(specialTactic??null,S11_ELITE.includes(s11Identity(o))?'sp11-art-'+Number(o.id.slice(4)):null);
 else if(specialTactic)assert.ok(TACTIC_IDS.includes(specialTactic)&&TACTICS_BOOK[specialTactic].special);
}
function checkUnit(u){
 const actions=unitTactics(u);
 assert.ok(actions.length>=1&&actions.every(t=>!t.special)&&actions.filter(t=>t.upgrade).length<=1,u.name);
 assert.ok(actions.length<=4&&actions.every(t=>TACTIC_IDS.includes(t.id)));
 assert.deepEqual(officerTraits(u),workTraitIds(u));
 checkProfile({traits:officerTraits(u),stratagems:officerStratagems(u.id),bonds:bondCaps(u)});
 assert.ok(validBondGrowth(u));
}
test('all playable sources use the same small catalogue, including regional, random and imported officers',()=>{
 assert.equal(BOND_IDS.length,30);
 assert.equal(TRAIT_IDS.length,26);
 assert.deepEqual(Object.keys(STRATAGEMS),STRATAGEM_IDS);
 assert.equal(STRATAGEM_IDS.length,10);
 assert.deepEqual(Object.keys(FIXED_ACTIONS).sort(),Object.keys(TROOP_DESIGNS).sort());
 const actions=new Set(),traits=new Set(),bonds=new Set(),orders=new Set();
 for(const id of Object.keys(OFFICER_DESIGNS)){
  const u=makeOfficer(id,3000,0,1);
  checkUnit(u);
  for(const [bond,n] of Object.entries(BOND_ASSIGNMENTS[id])){
   assert.equal(u.bondGrowth.levels[bond],n);
   u.level=10;advanceBonds(u);assert.equal(u.bondGrowth.levels[bond],n);
   u.level=1;advanceBonds(u);assert.equal(u.bondGrowth.levels[bond],n);
   assert.ok(validBondGrowth(u));bonds.add(bond);
  }
  for(const type of Object.keys(TROOP_DESIGNS)){
   const action=TROOP_DESIGNS[type].equipmentSlot?selectedTactics(u,type):u.tacticLearning.byTroop[type];
   const ids=[...action.low,...action.high];assert.ok(ids.length>=1&&ids.length<=4);for(const key of ids)actions.add(key);
  }
  const profile=OFFICER_ASSIGNMENTS[id];
  if(profile.specialTactic)actions.add(profile.specialTactic);
  for(const key of profile.traits)traits.add(key);
  for(const key of profile.stratagems)orders.add(key);
 }
 for(const [seen,allowed] of [[actions,TACTIC_IDS],[traits,TRAIT_IDS],[bonds,BOND_IDS],[orders,STRATAGEM_IDS]])assert.deepEqual(seen,new Set(allowed));
 for(const d of HAN_REGIONAL){checkProfile(d);assert.deepEqual(bondCaps({id:regionalOfficerId(d.serial)}),d.bonds);}
 for(const d of Object.values(RANDOM_OFFICER_TEMPLATES))checkProfile(d);
 for(const o of SP11_PEOPLE)for(const s11Edition of [1,2])checkProfile(s11Template({...o,s11Edition})??{},o);
 for(const d of Object.values(TREASURE_DESIGNS))if(d.kind==='bond')assert.ok(bonds.has(d.bondId));
});
test('战法简述用文字交代强弱，展开与军略详情保留精确数值',()=>{
 const rows=abilityOverview('tactic').groups.flatMap(g=>g.rows);
 for(const [name,,summary,detail] of rows){
  assert.doesNotMatch(summary,/\d+[%倍]|\d+\.\d+/,name);
  assert.doesNotMatch(detail,/\d+\.\d+/,name);
 }
 assert.match(rows.find(r=>r[0]==='突刺')[2],/大量伤害/);
 assert.match(rows.find(r=>r[0]==='震喝')[2],/少量伤害/);
 for(const key of ['fortify','heal']){
  const profile=stratagemProfile(key,{name:'主将',leadership:100,intellect:100});
  assert.match(stratagemEffectSummary(profile),/大量/);
  assert.match(stratagemEffectSummary({...profile,power:.5}),/少量/);
  assert.match(stratagemEffectText(profile),/\d+%/);
 }
});

test('the reference shows the six spear actions first, with no repeated bond rows or dormant skills',()=>{
 const rows=k=>abilityOverview(k).groups.flatMap(g=>g.rows);
 const field=abilityOverview('tactic').groups[0];
 assert.deepEqual(field.rows.map(r=>r[0]),['列阵','突刺','震喝','整队','进军','识破']);
 assert.equal(rows('tactic').length,29);


 const groups=abilityOverview('trait').groups;
 assert.equal(groups.slice(0,-1).flatMap(g=>g.rows).length,TRAIT_IDS.length);
 assert.equal(groups.at(-1).name,'战法进阶');
 assert.equal(groups.at(-1).rows.length,38);
 assert.ok(groups.at(-1).rows.some(([name,,text,detail])=>name==='燕威'&&text==='将「震喝」进阶为「长坂断喝」。'&&detail.includes('张飞')));
 assert.equal(rows('stratagem').length,10);assert.equal(bondOverview().groups.flatMap(g=>g.rows).length,30);
 for(const [kind,id] of [['tactic','ward'],['tactic','unique-cao'],['bond','bondPower'],['trait','marketYield'],['stratagem','storm']])assert.equal(abilityReference(kind,id),null);
});
test('historical roster cards and profile links use the default personal branch',()=>{
 for(const id of ['person-246','person-267','cao','liao','person-290']){
  const u=makeOfficer(id,3000,0,1),card=rosterMarkup({query:u.name}),profile=officerDetailMarkup(id);
  const skills=unitTactics(u);
  assert.equal([...profile.matchAll(/data-kind="tactic"/g)].length,skills.length);
  for(const skill of skills){
   assert.ok(card.includes(skill.name),u.name);
   assert.ok(profile.includes('data-kind="tactic" data-id="'+skill.id+'"'),u.name);
  }
 }
});

test('national opening and restored campaign use the same first set and reject injected effects',()=>{
 const s=newCampaign(203,'guandu-200');
 const units=world=>[...world.cities,...world.armies].flatMap(c=>c.units);
 const resumed=validateCampaign(JSON.parse(serializeCampaign(s)));
 assert.ok(units(s).length>0);
 for(const u of units(resumed))checkUnit(u);
 const invalid=structuredClone(resumed);
 units(invalid)[0].tactics.push('ward');assert.throws(()=>validateCampaign(invalid));
 const bad=structuredClone(DESIGN_TABLES);
 bad.assignments.cao.traits.push('marketYield');bad.bondAssignments.cao.bondPower=1;
 bad.assignments.cao.stratagems.push('storm');bad.assignments.cao.specialTactic='unique-cao';
 const errors=validateDesignTables(bad);
 for(const path of ['assignments.cao.traits','bondAssignments.cao','assignments.cao.stratagems','assignments.cao.specialTactic'])assert.ok(errors.some(e=>e.includes(path)),path);
});
test('both armies can use fallback actions against a vulnerable enemy and resume actual battle events',()=>{
 const line=(ids,counts)=>ids.map((id,i)=>({id,type:['spear','halberd','cavalry','archer'][i],troops:counts[i],level:1}));
 for(const side of [0,1])for(const counts of [[3000,3000,3000,3000],[2500,2000,4500,3000]]){
  const army=line(['person-651','person-196','liao','person-246'],counts);
  const opponent=line(['jin','dun','wen','yuanxia'],[3000,3000,3000,3000]);
  const state=generateBattle({seed:521203,terrain:'land',mapId:'plain-open',ownTeam:side?opponent:army,enemyTeam:side?army:opponent});
  const b=state.battle;
  for(const u of b.sides.flatMap(a=>a.units))checkUnit(u);
  assert.equal(lockDeployment(b),null);
  assert.ok(sideBonds(b,side).bondRider.points>=2);
  assert.equal(sideBonds(b,side).bondCrusher,undefined);
  assert.ok(issueCommand(b,'storm',null,side));
  let copy;
  while(!b.result){
   stepBattle(b,{aiSides:[],pauseForReinforcements:false});
   if(copy)stepBattle(copy.battle,{aiSides:[],pauseForReinforcements:false});
   if(b.tick===16)copy=validateSave(structuredClone(state));
  }
  assert.deepEqual(b,copy.battle);
  const casts=b.sides[side].units.flatMap(u=>Object.keys(u.tacticCasts));
  assert.ok(casts.includes('raid')&&casts.includes(counts[0]===3000?'cutRoute':'pursuitCut'));assert.ok(!casts.includes('terror'));
  for(const u of b.sides.flatMap(a=>a.units))for(const id of Object.keys(u.tacticCasts))assert.ok(TACTIC_IDS.includes(id));
  validateSave(structuredClone(state));
 }
});

test('战法进阶与独立特性同栏，切换兵种保留进阶并标明是否生效',()=>{
 const u=makeOfficer('person-433',3000);
 assert.match(officerDetailMarkup(u.id),/trait-active" aria-label="燕威，生效"/);
 assert.match(traitChips(u,null,true),/data-effect="已生效".*>燕威</);
 const inactive=traitChips({...u,type:'cavalry'});
 assert.match(inactive,/未生效，当前部队未携带「震喝」。.*>燕威</);
 assert.doesNotMatch(inactive,/trait-active/);
 const details=html=>abilityReference('trait',html.match(/data-id="(upgrade:[^"]+)"/)[1]).groups[0].rows[0][2];
 assert.match(details(inactive),/^将「震喝」进阶为「长坂断喝」。保留怒喝的全部效果。每队改扣9战意/);
 for(const id of ['person-425','person-26']){
  const officer=makeOfficer(id,3000);
  assert.match(traitChips({...officer,type:'archer'}),/aria-label="离间，生效"/);
  assert.match(traitChips({...officer,type:'spear'}),/未生效，当前部队未携带「封谋」。.*>离间</);
 }
 assert.match(details(traitChips(makeOfficer('person-425',3000))),/^将「振旅」进阶为「振军」/);
 assert.equal(traitChips(makeOfficer('cao',3000)).match(/data-kind="trait"/g).length,2);
 assert.equal(traitChips(makeOfficer('person-1',3000)),'<span>无</span>');
});
