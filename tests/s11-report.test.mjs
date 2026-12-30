import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BUILTIN_SCENARIOS,nationalScenario} from '../national-scenarios.mjs';
import {activateOfficerLibrary} from '../officer-catalog.mjs';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {newCommand,changeCommandUnit,prepareCommandFormation} from '../strategic-command.mjs';
import {troopTypes,equipmentTypes,BASE_TROOPS} from '../troop-equipment.mjs';
import {scenarioReport,reportPage} from '../scripts/s11-report.mjs';
import {unitTactics} from '../unit-tactics.mjs';

const scenarios=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠');
test('each SP11 opening reserves S for eight officers per family while preserving dual specialists',()=>{
 assert.equal(scenarios.length,6);
 for(const s of scenarios){
  const officers=nationalScenario(s.id).customDocument.officerLibrary.officers;
  for(const type of [...BASE_TROOPS,'siege','ship']){
   const levels=officers.map(o=>o.aptitudes[type]);
   assert.deepEqual([...new Set(levels)].sort(),[0,1,2,3]);
   assert.equal(levels.filter(v=>v===3).length,8,s.name+' '+type);
  }
  const count=o=>Object.values(o.aptitudes).filter(v=>v===3).length;
  assert.equal(officers.filter(o=>count(o)>0).length,40);
  assert.deepEqual(officers.filter(o=>count(o)===2).map(o=>o.name).sort(),['韩信','卫青','李世民','霍去病','戚继光','白起','李靖','岳飞'].sort());
  for(const o of officers)assert.equal(o.aptitudes[o.type],Math.max(...BASE_TROOPS.map(t=>o.aptitudes[t])));
 }
});

test('SP11 report shows six independent aptitudes, source grades and the actual loadout after changing troops',()=>{
 const {id}=scenarios.find(s=>s.name==='血色衣冠'),doc=nationalScenario(id).customDocument;
 const source={武将:[{编号:132,姓名:'韩信',枪:'绝',戟:'绝',弩:'极',骑:'精',器:'精',水:'精'},{编号:71,姓名:'其他人'}]};
 const report=scenarioReport(doc,source);
 const han=report.rows.find(r=>r.name==='韩信');
 assert.deepEqual([han.spear,han.halberd,han.cavalry,han.archer,han.siege,han.ship],['卓绝','卓绝','熟练','精通','熟练','熟练']);
 assert.deepEqual(han.raw,[...'绝绝极精精精']);
 assert.equal(report.rows.find(r=>r.name==='白起').raw,null);
 assert.equal(han.upgrade,'激励 · 奋进');
 assert.ok(han.details.some(([name,description])=>name.includes('奋进')&&description.includes('枪兵')&&!description.includes('骑兵')));
 assert.ok(han.partners.some(v=>v.includes('灌婴（奇兵 +1）')));
 assert.equal(han.orders,'奇兵突入');
 assert.equal(han.initial,'spear');
 assert.equal(han.formed,true);
 assert.deepEqual(Object.keys(han.kits).sort(),[...troopTypes(),...equipmentTypes('siege'),...equipmentTypes('ship')].sort());
 assert.equal(han.kits.spear,'背水一战、列阵、奋进、识破、突刺');
 assert.equal(han.kits.whiteHorse,'背水一战、伏射、截道、扰后');
 assert.equal(han.kits.cavalry,'背水一战、冲阵、截道、扰后');
 assert.equal(han.kits.archer,'背水一战、伏射、封谋、乱射');
 assert.equal(han.kits.ship,'舷射、背水一战、封谋、识破');
 assert.equal((reportPage([{name:'</script>',rows:[han]}]).match(/<\/script>/g)||[]).length,1);
 const post=doc.officers.find(o=>o.id==='s11-132');
 const unit=state=>state.cities.find(c=>c.id===post.cityId).units.find(u=>u.id===post.id);
 try{
  const state=newCampaign(2026,id,post.faction);
  for(const type of ['halberd','cavalry','archer']){
   const draft=newCommand(state,'draft',post.cityId);
   changeCommandUnit(state,draft,post.id,'type',type);
   const changed=prepareCommandFormation(state,draft);
   assert.ok(!changed.error,changed.error);
   const u=unit(changed.state);
   assert.equal(u.type,type);
   assert.equal(u.tactics[0],'sp11-art-132');
   assert.equal(unitTactics(u).map(t=>t.name).join('、'),han.kits[type]);
   assert.equal(unit(state).type,'spear');
   if(type==='cavalry'){
    const loaded=unit(validateCampaign(JSON.parse(serializeCampaign(changed.state))));
    assert.equal(loaded.type,type);
    assert.deepEqual(loaded.tactics,u.tactics);
   }
  }
 }finally{activateOfficerLibrary();}
});
