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
 const {advanceBonds,validBondGrowth}=await load('bonds');
 const {advanceTacticLearning,validTacticLearning}=await load('tactic-learning');
 const {RULES_VERSION}=await load('combat-rules');
 const {newRevolts}=await load('revolt-state');
 const {initializeStipends}=await load('officer-salaries');
 const {expectedGrade}=await load('talent-core');
 const {newWarDamage}=await load('war-recovery');
 const {CAMPAIGN,validateCampaign,serializeCampaign}=await load('strategic-campaign');
 const data=gunzipSync(await readFile(join(source,'tests/fixtures',name+'.json.gz')));
 const state=JSON.parse(data),c=state.campaign;
 assert.equal(c.version,74);
 assert.equal(state.rulesVersion,171);
 assert.throws(()=>validateCampaign(state),/存档不是当前规则版本/);
 assert.ok(c.battles.every(b=>b.settled));
 assert.equal(c.stipends,undefined);
 assert.equal(c.court,undefined);
 assert.equal(c.districts,undefined);
 assert.ok(state.cities.every(t=>t.payroll.arrears===0));
 // Fixed bonds and tactics are copied into troops, observations and battle
 // templates. Refresh only those copies, retaining the original evidence.
 const previous=[];
 // Rule 171 measured progress on each road before the port discounts.
 // Preserve the exact fraction travelled on the same leg of each journey.
 const {chosenRoad,roadDistance}=await load('road-metrics');
 const {MOVEMENT_RULES}=await load('data/design/movement-rules');
 for(const {location,journey} of c.idle){
  if(!journey?.progress)continue;
  const to=journey.route[0],key=[location,to].sort().join(':');
  if(!MOVEMENT_RULES.portCostFactors[key])continue;
  const {id,terrain,cost}=chosenRoad(state,location,to);
  const factor=MOVEMENT_RULES.roadVariants[id].costFactors[terrain];
  const old=Math.ceil(roadDistance(state,location,to)*factor*(state.roadSegments[key]?.costFactor||1));
  assert.ok(journey.progress<old);
  previous.push([journey,{progress:journey.progress}]);
  journey.progress=journey.progress/old*cost;
 }
 function refreshAssignments(node){
  if(!node||typeof node!=='object')return;
  if(node.bondGrowth&&!validBondGrowth(node)){
   previous.push([node,{bondGrowth:node.bondGrowth}]);
   node.bondGrowth=null;advanceBonds(node);
  }
  if(node.tacticLearning&&!validTacticLearning(node)){
   previous.push([node,{tacticLearning:node.tacticLearning,tactics:node.tactics}]);
   advanceTacticLearning(node);
  }
  for(const child of Object.values(node))refreshAssignments(child);
 }
 withOfficerLibrary(state.officerLibrary,()=>{
  refreshAssignments(state);
  initializeStipends(state);
  for(const p of Object.values(c.talent.projects)){
   assert.equal(p.mode,'hire');assert.equal(p.grade,undefined);
   p.grade=expectedGrade(state,p.personId,p.factionId,p.mode);
  }
 });
 // No exchange, watch duty or economic war damage occurred under these
 // checkpoints' rules. Do not replay completed battles, assign new guards
 // or refresh intelligence from the current (partly hidden) world.
 for(const view of Object.values(c.vision.factions))view.dispatches={};
 for(const town of state.cities)Object.assign(town.domestic,{war:newWarDamage(),watch:[]});
 for(const battle of c.battles)battle.cityWatch=0;
 state.rulesVersion=RULES_VERSION;c.version=CAMPAIGN.version;c.revolts=newRevolts(state.seed);
 c.court={rulers:{},losses:{}};
 const snapshot=serializeCampaign(state);
 // No treasury, person, order, RNG or date from the checkpoint may change.
 state.rulesVersion=171;c.version=74;delete c.revolts;delete c.stipends;delete c.districts;
 delete c.court;
 for(const view of Object.values(c.vision.factions))delete view.dispatches;
 for(const town of state.cities){delete town.domestic.war;delete town.domestic.watch;}
 for(const battle of c.battles)delete battle.cityWatch;
 for(const [unit,assignments] of previous)Object.assign(unit,assignments);
 for(const p of Object.values(c.talent.projects))delete p.grade;
 assert.ok(JSON.stringify(state)===JSON.stringify(JSON.parse(data)),name);
 assert.ok(serializeCampaign(validateCampaign(JSON.parse(snapshot)))===snapshot,name);
 return snapshot;
}
