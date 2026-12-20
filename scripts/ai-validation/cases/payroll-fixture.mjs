// Test-only projection of the fixed, debt-free v74 AI decision checkpoints.
// Keep the original compressed evidence intact. This helper is never used by
// the save reader, user-supplied saves or the simulation.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';

export async function payrollFixture(source,name){
 const load=id=>import(pathToFileURL(join(source,id+'.mjs')));
 const {withOfficerLibrary}=await load('officer-catalog');
 const {initializeStipends}=await load('officer-salaries');
 const {expectedGrade}=await load('talent-core');
 const {validateCampaign,serializeCampaign}=await load('strategic-campaign');
 const data=gunzipSync(await readFile(join(source,'tests/fixtures',name+'.json.gz')));
 const state=JSON.parse(data),c=state.campaign;
 assert.equal(c.version,74);
 assert.equal(c.stipends,undefined);
 assert.ok(state.cities.every(t=>t.payroll.arrears===0));
 withOfficerLibrary(state.officerLibrary,()=>{
  initializeStipends(state);
  for(const p of Object.values(c.talent.projects)){
   assert.equal(p.mode,'hire');assert.equal(p.grade,undefined);
   p.grade=expectedGrade(state,p.personId,p.factionId,p.mode);
  }
 });
 c.version=75;
 const snapshot=serializeCampaign(state);
 // No treasury, person, order, RNG or date from the checkpoint may change.
 c.version=74;delete c.stipends;
 for(const p of Object.values(c.talent.projects))delete p.grade;
 assert.ok(JSON.stringify(state)===JSON.stringify(JSON.parse(data)),name);
 assert.ok(serializeCampaign(validateCampaign(JSON.parse(snapshot)))===snapshot,name);
 return snapshot;
}