import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {OfficerEditor} from '../officer-editor.mjs';
import {OFFICER_CATALOG,withOfficerLibrary} from '../officer-catalog.mjs';
import {emptyOfficerLibrary,regionalOfficerPack,validateOfficerLibrary,mergeOfficerLibrary,newOfficerDocument} from '../officer-library-data.mjs';
import {REGIONAL_BY_ID} from '../data/design/han-regional.mjs';
import {TRAIT_DESIGNS} from '../data/design/traits.mjs';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {makeOfficer} from '../engine.mjs';
import {bondLevels} from '../bonds.mjs';
import {officerTraits} from '../officer-traits.mjs';
import {workTraitIds} from '../work-traits.mjs';
import {registerCustomScenario} from '../national-scenarios.mjs';
import {createScenarioDocument,validateScenarioDocument} from '../scenario-document.mjs';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {servingPeople} from '../talent-core.mjs';
const read=file=>JSON.parse(readFileSync(new URL('../expansions/han-regional/'+file,import.meta.url),'utf8'));
const pack=regionalOfficerPack();

test('optional pack has unique historical identities, art keys and no private skills',()=>{
 assert.equal(OFFICER_CATALOG.length,832);
 assert.equal(pack.officers.length,128);
 assert.deepEqual(validateOfficerLibrary(read('汉末地方人物-武将包.json')),pack);
 const queue=read('portrait-briefs.json').officers;
 assert.equal(queue.length,pack.officers.length);
 withOfficerLibrary(pack,()=>{
  assert.equal(OFFICER_CATALOG.length,960);
  assert.equal(new Set(OFFICER_CATALOG.map(o=>o.sourceId)).size,960);
  for(const row of pack.officers){
   const profile=REGIONAL_BY_ID[row.id];
   const art=queue.find(a=>a.id===row.id);
   for(const key of ['name','courtesy','sex','biography'])assert.equal(art[key],row[key]);
   assert.equal(OFFICER_CATALOG.filter(o=>[o.name,...o.aliases].includes(row.name)&&o.courtesy===row.courtesy).length,1);
   const unit=makeOfficer(row.id,1000,0,10);
   assert.deepEqual(bondLevels(unit),profile.bonds);
   for(const key of Object.keys(profile.bonds))assert.ok(BOND_DESIGNS[key]);
   assert.ok(unit.tactics.length>0);
   assert.deepEqual(officerTraits(unit),profile.traits);
   assert.deepEqual(workTraitIds(unit),profile.traits);
   for(const id of profile.traits)assert.equal(TRAIT_DESIGNS[id].tier,'普通');
  }
  assert.deepEqual(OFFICER_CATALOG.filter(o=>o.name==='张承').map(o=>o.courtesy).sort(),['仲嗣','公先'].sort());
 });
 assert.equal(OFFICER_CATALOG.length,832);
});

test('regional import requires confirmation, preserves edits, can be canceled and respects the shared cap',async()=>{
 const original=structuredClone(pack.officers[0]);original.charm=13;
 let stored={...emptyOfficerLibrary(),officers:[original]},writes=0;
 const e=new OfficerEditor({library:stored,storage:{async write(next){stored=next;writes++;}}});
 await e.action('regional');assert.equal(e.importPreview.officers.length,127);
 await e.action('cancel-confirm');assert.equal(writes,0);
 await e.action('regional');await e.confirmImport();
 assert.equal(writes,1);assert.equal(stored.officers.length,128);
 assert.equal(stored.officers[0].charm,13);
 await e.action('regional');assert.match(e.warning,/全部收录/);
 const extra={...emptyOfficerLibrary(),officers:Array.from({length:129},(_,i)=>newOfficerDocument('custom-'+String(i).padStart(32,'0')))};
 assert.throws(()=>mergeOfficerLibrary(extra,pack),/256/);
 assert.equal(writes,1);
});

test('local edits override regional defaults without using up ordinary custom slots',()=>{
 const extra=Array.from({length:256},(_,i)=>newOfficerDocument('custom-'+String(i).padStart(32,'0')));
 withOfficerLibrary({...emptyOfficerLibrary(),officers:extra},()=>{
  const d=validateScenarioDocument(createScenarioDocument('guandu-200'));
  assert.equal(d.officers.length,960+256);
  assert.equal(OFFICER_CATALOG.length,832+256);
 });
 const edited={...pack.officers[0],charm:7};
 withOfficerLibrary({...emptyOfficerLibrary(),officers:[edited]},()=>{
  const d=createScenarioDocument('guandu-200');
  assert.deepEqual(d.officerLibrary.officers.filter(o=>o.id===edited.id),[edited]);
  assert.equal(d.officers.length,960);
 });
});

test('new scenario restores from its snapshot after removing the local pack',()=>{
 const d=createScenarioDocument('hanzhong-219');
 const original=withOfficerLibrary(pack,()=>newCampaign(210,registerCustomScenario(d)));
 const serving=servingPeople(original),saved=serializeCampaign(original);
 const s=validateCampaign(JSON.parse(saved));
 assert.ok(serving.size>0);
 assert.deepEqual(servingPeople(s),serving);
 assert.equal(serializeCampaign(s),saved);
 assert.equal(OFFICER_CATALOG.length,832);
});
