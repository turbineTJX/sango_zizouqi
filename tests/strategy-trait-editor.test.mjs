import test from 'node:test';
import assert from 'node:assert/strict';
import {OfficerEditor} from '../officer-editor.mjs';
import {OFFICER_BY_ID,OFFICER_CATALOG,withOfficerLibrary} from '../officer-catalog.mjs';
import {emptyOfficerLibrary,newOfficerDocument,officerEdit,validateOfficerDocument,validateOfficerSnapshot} from '../officer-library-data.mjs';
import {strategyTraits} from '../officer-strategy.mjs';
import {generateCandidates} from '../random-officers.mjs';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {factionStrategicProfile} from '../strategic-ai.mjs';

const manual={initiative:10,temperament:90,attachment:30};

test('曹操领兵时从本局武将库读取战略值，读档不受局外编辑影响',()=>{
 const pack={...emptyOfficerLibrary(),officers:[{...officerEdit(OFFICER_BY_ID.cao),strategyTraits:manual}]};
 const raw=withOfficerLibrary(pack,()=>{
  const s=newCampaign(417,'coalition-190','cao',{allAI:true});
  assert.ok(s.cities.find(c=>c.id==='chenliu').units.some(u=>u.id==='cao'&&u.troops));
  assert.deepEqual(factionStrategicProfile(s,'cao').traits,manual);
  return serializeCampaign(s);
 });
 const restored=validateCampaign(JSON.parse(raw));
 withOfficerLibrary(restored.officerLibrary,()=>assert.deepEqual(factionStrategicProfile(restored,'cao').traits,manual));
 assert.notDeepEqual(strategyTraits(OFFICER_BY_ID.cao),manual);
});
const update=(editor,key,value)=>editor.update({dataset:{officerEditField:'strategyTraits:'+key},value,removeAttribute(){}});

test('战略倾向可省略，手动值必须恰含三个 0～100 整数',()=>{
 const original=officerEdit(OFFICER_BY_ID.cao);
 assert(!Object.hasOwn(validateOfficerDocument(original),'strategyTraits'));
 for(const strategyTraits of [null,[],{},[0,100,38],{initiative:0,temperament:100},{...manual,other:5},
  {...manual,initiative:-1},{...manual,temperament:101},{...manual,attachment:1.5},{...manual,temperament:'0'}]){
  assert.throws(()=>validateOfficerDocument({...original,strategyTraits}),/性格|志向|性情|情义/);
 }
 const valid=validateOfficerDocument({...original,strategyTraits:manual});
 assert.deepEqual(valid.strategyTraits,manual);
 assert.notEqual(valid.strategyTraits,manual);
});

test('武将编辑器显示自动档位，首次输入锁定整组，导入和恢复自动保留其他修改',async()=>{
 let saved;
 const storage={async write(next){saved=JSON.stringify(next);}};
 const editor=new OfficerEditor({storage}),initial=strategyTraits(OFFICER_BY_ID.cao);
 assert.match(editor.markup(),/自动推算/);
 assert.equal(editor.dirty,false);
 update(editor,'initiative','淡泊');
 assert.deepEqual(editor.draft.strategyTraits,{...initial,initiative:10});
 update(editor,'temperament','莽撞');update(editor,'attachment','');
 await assert.rejects(()=>editor.save(),/情义/);
 assert.equal(saved,undefined);
 update(editor,'attachment','薄情');editor.draft.charm=11;
 await editor.save();
 const imported=new OfficerEditor({storage});
 await imported.importFile(new Blob([saved]));await imported.confirmImport();
 assert.deepEqual(imported.draft.strategyTraits,manual);
 assert.match(imported.markup(),/手动设定/);
 assert.match(imported.markup(),/strategyTraits:initiative"><option selected>淡泊/);
 await imported.action('auto-strategy');
 assert(imported.dirty);
 assert.deepEqual(strategyTraits(imported.draft),initial);
 await imported.save();
 assert.equal(imported.draft.charm,11);
 assert(!Object.hasOwn(JSON.parse(saved).officers[0],'strategyTraits'));
});

test('普通、自建和随机武将的手动战略随本局快照保存，改动不污染原目录',()=>{
 const rows=[officerEdit(OFFICER_BY_ID.cao),newOfficerDocument('custom-12345678123412341234123456789abc'),
  ...generateCandidates({count:1},OFFICER_CATALOG)];
 for(const row of rows){
  assert(!Object.hasOwn(row,'strategyTraits'));
  assert(Object.values(strategyTraits(row)).every(v=>Number.isInteger(v)&&v>=0&&v<=100));
 }
 const pack={...emptyOfficerLibrary(),officers:rows.map(o=>({...o,strategyTraits:{...manual}}))};
 const raw=withOfficerLibrary(pack,()=>serializeCampaign(newCampaign(417,'yellow-184',undefined,{allAI:true})));
 assert(!OFFICER_BY_ID.cao.strategyTraits);
 const restored=validateCampaign(JSON.parse(raw));
 assert.equal(serializeCampaign(restored),raw);
 withOfficerLibrary(restored.officerLibrary,()=>{
  for(const row of rows){
   assert.deepEqual(strategyTraits(OFFICER_BY_ID[row.id]),manual);
   assert.deepEqual(officerEdit(OFFICER_BY_ID[row.id]),{...row,strategyTraits:manual});
  }
 });
 const bad=JSON.parse(raw).officerLibrary;
 bad.officers.find(o=>o.id==='cao').strategyTraits.attachment=null;
 assert.throws(()=>validateOfficerSnapshot(bad),/情义/);
});
