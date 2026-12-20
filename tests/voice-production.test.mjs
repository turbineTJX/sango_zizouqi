import test from 'node:test';
import assert from 'node:assert/strict';
import {cast,events,packPlan} from '../scripts/voice-studio/engine.mjs';
import {productionPlans} from '../scripts/voice-studio/local-plans.mjs';
import {sunCePlan} from '../scripts/voice-studio/lead-roles.mjs';
import {auditionRecord} from '../scripts/voice-studio/produce.mjs';

const sun=sunCePlan();
const plans=productionPlans(sun);
test('production uses the corrected pilot and each new officer exactly once',()=>{
 assert.equal(sun.key,'d6a96785f85f45be08507e57');
 assert.equal(plans.length,88);
 assert.deepEqual(new Set(plans.map(p=>p.config.id)),new Set(cast.map(o=>o.id)));
 assert.equal(new Set(plans.map(p=>p.voice)).size,88);
 const presets=plans.map(p=>p.config.source).filter(s=>s!=='design');
 assert.equal(new Set(presets).size,presets.length);
 assert.equal(new Set(plans.flatMap(p=>p.clips.map(c=>c.id))).size,2552);
 assert.equal(new Set(plans.flatMap(p=>p.clips.map(c=>c.ref))).size,2552);
 assert.throws(()=>productionPlans({...sun,key:'changed'}));
});
test('complete production scripts preserve roles and re-use each character’s two auditions',()=>{
 for(const p of plans){
  assert.equal(packPlan(p.config,p.lines,p.directions).key,p.key);
  assert.equal(p.clips.length,29);
  assert.deepEqual(p.clips.map(c=>c.eventKey),events.map(e=>e.key));
  for(const c of p.clips){
   assert.ok(c.id.startsWith('character-'+p.config.id+'-'));
   if(c.eventKey.startsWith('ruler-'))assert.doesNotMatch(c.text,/主公|末将|老臣|微臣/);
  }
  const a=auditionRecord(p);
  assert.deepEqual(a.clips.map(c=>c.text),[p.lines.acknowledge,p.lines.start]);
  assert.deepEqual(a.clips.map(c=>c.ref),[p.clips[9].ref,p.clips[0].ref]);
 }
 assert.throws(()=>auditionRecord({...sun,clips:sun.clips.slice(1)}));
 for(const key of ['acknowledge','tactic','start-rare','acknowledge-rare','tactic-rare']){
  assert.equal(new Set(plans.map(p=>p.lines[key])).size,88);
 }
});
