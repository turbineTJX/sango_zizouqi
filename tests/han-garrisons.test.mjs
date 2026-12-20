import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NATIONAL_SCENARIOS,registerCustomScenario} from '../national-scenarios.mjs';
import {createScenarioDocument,validateScenarioDocument} from '../scenario-document.mjs';
import {nationalLobby,nationalDetail} from '../national-lobby.mjs';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {servingPeople} from '../talent-core.mjs';
import {isMainCity} from '../city-classification.mjs';
import {withOfficerLibrary} from '../officer-catalog.mjs';

const read=spec=>JSON.parse(readFileSync(new URL('../expansions/han-garrisons/剧本/'+spec.name+'.json',import.meta.url)));
const totals={
 'coalition-190':[210,220000],'warlords-194':[225,242500],'guandu-200':[226,140000],
 'red-cliffs-208':[250,162500],'hanzhong-219':[228,127500],'heroes-251':[543,380000],'all-heroes-251':[468,380000]
};
for(const spec of NATIONAL_SCENARIOS)test(spec.name+' 的选势力、编辑器、开局与读档使用相同驻军',()=>withOfficerLibrary(null,()=>{
 const source=read(spec),d=validateScenarioDocument(createScenarioDocument(spec.id));
 assert.deepEqual({...d,id:source.id,name:source.name,description:source.description},source);
 const expected=source.officers.filter(o=>o.state==='serving'&&o.debutDate.year<=spec.year);
 const preview=nationalDetail({scenarioId:spec.id,faction:'cao'},'officers');
 assert.equal(preview.officers.length,expected.filter(o=>o.faction==='cao').length);
 const game=newCampaign(217,spec.id);
 const restored=validateCampaign(JSON.parse(serializeCampaign(game))),actual=servingPeople(restored);
 assert.equal(restored.campaign.scenarioId,spec.id);
 assert.deepEqual([actual.size,[...actual.values()].reduce((n,o)=>n+o.unit.troops,0)],totals[spec.id]);
 for(const o of expected){
  const {unit,location,faction}=actual.get(o.id);
  assert.deepEqual([location,faction,unit.troops,unit.wounded,unit.level],[o.cityId,o.faction,o.troops,o.wounded,o.level??source.level],o.id);
 }
 for(const c of restored.cities.filter(c=>c.owner!=='neutral'&&isMainCity(c)))assert.ok(c.units.some(u=>u.troops>0),c.name);
 const imported=newCampaign(217,registerCustomScenario(source));
 const resources=s=>s.cities.map(c=>[c.id,c.gold,c.grain,c.manpower]);
 assert.deepEqual(resources(restored),resources(imported));
}));

test('历史剧本按当时主家分配，后登场者取首仕，缺席势力保留在野',()=>{
 const personnel=year=>new Map(read(NATIONAL_SCENARIOS.find(s=>s.year===year)).officers.map(o=>[o.id,o]));
 const early=personnel(190),divided=personnel(194),guandu=personnel(200),cliffs=personnel(208),late=personnel(219);
 const check=(map,faction,ids)=>{
  for(const id of ids){
   const o=map.get(id);
   assert.equal(o.state,faction?'serving':'free',id);
   assert.equal(o.faction,faction,id);
  }
 };
 check(early,'force-6',['liao']);
 check(divided,'force-11',['liao']);
 check(guandu,'cao',['liao']);
 check(guandu,'yuan',['he']);
 check(guandu,undefined,['person-290','person-137','person-482','person-264']);
 check(cliffs,'liuzhang',['person-557']);
 check(cliffs,'force-7',['person-547','person-186']);
 check(cliffs,'force-4',['person-559']);
 check(cliffs,'force-2',['person-294','person-290']);
 check(cliffs,'sunquan',['person-420','person-411','person-212']);
 check(late,'force-2',['person-557','person-186','person-263']);
 check(late,'cao',['person-547','person-559','person-294']);
 for(const map of [early,divided,cliffs,late]){
  check(map,'cao',['person-226','person-482','person-264','person-137']);
  assert.deepEqual(['person-226','person-482','person-264','person-137'].map(id=>map.get(id).debutDate.year),[198,216,241,225]);
 }
});

test('正式剧本只列一次，同名自建修改仍可选择',()=>{
 const spec=NATIONAL_SCENARIOS.find(s=>s.id==='guandu-200'),source=read(spec);
 const edited=structuredClone(source);
 edited.cities[0].gold=12000;
 const ribbonCount=docs=>nationalLobby(null,{},docs).split(spec.name+'</strong>').length-1;
 assert.equal(ribbonCount([source]),1);
 assert.equal(ribbonCount([edited]),2);
});
