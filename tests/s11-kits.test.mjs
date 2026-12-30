import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILTIN_SCENARIOS,nationalScenario} from '../national-scenarios.mjs';
import {activateOfficerLibrary,withOfficerLibrary} from '../officer-catalog.mjs';
import {makeOfficer} from '../engine.mjs';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {S11_OWNERS,S11_RELICS,s11TreasureCatalog} from '../data/design/s11-treasures.mjs';
import {TREASURE_DESIGNS,treasureDesign,attributeWeapon} from '../data/design/treasures.mjs';
import {validateTreasureCatalog} from '../treasure-catalog.mjs';
import {treasureOfficer,treasureRecord,storeTreasure,grantTreasure} from '../treasures.mjs';
import {sideBondDetails} from '../bond-state.mjs';
import {abilityReference,abilityOverview,branchMarkup} from '../ability-reference.mjs';
import {ACTIONS} from '../domestic-designs.mjs';
import {taskTraits} from '../officer-traits.mjs';
import {workProfile,workQuantity,workFactor} from '../work-traits.mjs';
import {marchFactor,marchModes} from '../strategic-traits.mjs';

const openings=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠');
const main=nationalScenario(openings[0].id).customDocument;
const han=main.officers.find(o=>o.id==='s11-132');
test('SP11 named tactics and four stronger traits are accessible only in a matching roster',()=>{
 const special='sp11-art-132';
 assert.equal(abilityReference('tactic',special),null);
 withOfficerLibrary(main.officerLibrary,()=>{
  const tactics=abilityOverview('tactic').groups.flatMap(g=>g.rows);
  assert.equal(tactics.length,29+44);
  assert.equal(abilityOverview('trait').groups.filter(g=>g.name!=='战法进阶').flatMap(g=>g.rows).length,18+4+6);
  assert.ok(abilityOverview('trait').groups.find(g=>g.name==='战法进阶').rows.some(r=>r[2].includes('奋进')));
  assert.match(branchMarkup(makeOfficer(han.id,2500)),/背水一战/);
  assert.match(abilityReference('tactic',special).groups[0].rows[0][2],/兵力不高于上限六成/);
  const work=(id,def)=>workProfile(taskTraits({id},def),def);
  const recruit=work('s11-050',ACTIONS.recruit),patrol=work('s11-681',ACTIONS.patrol);
  assert.deepEqual([workQuantity(1,recruit),workFactor(0,recruit),recruit.capacityMultiplier],[2.5,.8,2]);
  assert.deepEqual([workQuantity(1,patrol),patrol.durationDays],[2,75]);
  assert.deepEqual(taskTraits({id:'s11-681'},ACTIONS.recruit),[]);
  for(const [id,mode,rate] of [['s11-164','light',1.8],['s11-660','forced',2]]){
   const a={leader:id,units:[{id,troops:1000}],marchMode:mode,hunger:0,morale:40};
   assert.deepEqual(marchModes(a).map(m=>m.id),['normal',mode]);
   assert.equal(marchFactor(a),rate);
   if(mode==='forced')assert.equal(marchFactor({...a,morale:39}),1);
   assert.equal(marchFactor({...a,leader:han.id}),1);
  }
 });
 assert.equal(abilityReference('trait','s11Wuzu'),null);
 assert.equal(abilityOverview('trait').groups.filter(g=>g.name!=='战法进阶').flatMap(g=>g.rows).length,18);
 assert.equal(abilityReference('tactic',special),null);
});

test('the sixteen same-slot SP11 items preserve private designs and the public catalogue',()=>{
 const catalog=validateTreasureCatalog(s11TreasureCatalog());
 assert.equal(Object.keys(S11_RELICS).length,16);
 for(const [id,d] of Object.entries(S11_RELICS)){
  assert.deepEqual(catalog[id],d);
  assert.equal(TREASURE_DESIGNS[id].category,d.category);
  assert.notEqual(treasureDesign(id).name,d.name);
 }
 const custom={...TREASURE_DESIGNS,ironSerpent:attributeWeapon('专用枪','attack',5),greenDragon:attributeWeapon('武安君剑','attack',7)};
 const result=validateTreasureCatalog(s11TreasureCatalog(custom));
 assert.deepEqual(result.ironSerpent,custom.ironSerpent);
 assert.deepEqual(result.anguo,TREASURE_DESIGNS.anguo);
 assert.deepEqual(result.shadow,S11_RELICS.shadow);
});

test('six openings equip only present owners, respect three slots, and round-trip the same items',()=>{
 try{
  for(const {id,name} of openings){
   const s=newCampaign(2026,id,nationalScenario(id).factions[0]);
   const items=s.campaign.treasures.items;
   assert.equal(items.length,160);
   const held=items.filter(t=>t.state==='person');
   assert.equal(held.length,name.endsWith('六世遗烈')?14:name.endsWith('五胡乱华')?41:44);
   assert.ok(items.every(t=>['person','hidden'].includes(t.state)));
   for(const t of held){
    const {unit}=treasureOfficer(s,t.holderId);
    assert.equal(Number(unit.id.slice(4))+unit.name,S11_OWNERS[t.id]);
    assert.ok(unit.treasureIds.includes(t.id));
    assert.deepEqual(treasureDesign(t.id,unit),treasureDesign(t.id,s));
   }
   for(const id of ['writing','threePointBlade','institutions','guling','liGuangBow','legendaryBow','liaoBlade','pacifier','whiteCloak',
    'blueSteel','eightMap','tigerSpear','shortHalberd','crimsonBlade','summons','windBow','wuRainbow','tenWins','brocadeBell'])assert.equal(treasureRecord(s,id).state,'hidden',id);
   assert.deepEqual(validateCampaign(JSON.parse(serializeCampaign(s))).campaign.treasures.items,items);
  }
 }finally{activateOfficerLibrary();}
});

test('Hanzhong gains reserve intent with a book or a companion, but needs a recruit for immediate relief',()=>{
 try{
  const s=newCampaign(521,openings[0].id,han.faction);
  const points=(extra=[])=>{
   const units=[132,145,147,151,...extra].map(id=>({...treasureOfficer(s,'s11-'+id).unit,hp:2500,status:'active',side:0}));
   return sideBondDetails({sides:[{units}]},0).bondRelief.points;
  };
  assert.equal(points(),2);
  assert.equal(points([148]),3);
  assert.equal(storeTreasure(s,'divination'),null);
  assert.equal(points(),1);
  assert.equal(points([148]),2);
  assert.equal(grantTreasure(s,'divination','s11-145'),null);
  assert.equal(points(),2);
  assert.equal(points([148]),3);
  const copy=validateCampaign(JSON.parse(serializeCampaign(s)));
  assert.equal(treasureRecord(copy,'divination').holderId,'s11-145');
  assert.equal(treasureDesign('divination',treasureOfficer(copy,'s11-145').unit).name,'淮阴兵法');
  treasureOfficer(copy,'s11-145').unit.treasureDesigns.divination.bonus=3;
  assert.throws(()=>validateCampaign(copy),/武将宝物配置与存档不一致/);
 }finally{activateOfficerLibrary();}
});
