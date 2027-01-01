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
 const {withOfficerLibrary,OFFICER_BY_ID}=await load('officer-catalog');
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
 // Retain the decision's actual five attributes via a normal officer library.
 // Replacing them on the troops would change their capacity and invalidate
 // mobilised rosters. Require every snapshot of a person to agree.
 const {officerEdit,emptyOfficerLibrary,OFFICER_STATS}=await load('officer-library-data');
 const library=state.officerLibrary,edits=new Map();
 withOfficerLibrary(library,()=>{
  function collect(node){
   if(!node||typeof node!=='object')return;
   if(node.bondGrowth&&Object.hasOwn(OFFICER_BY_ID,node.id)){
    const officer=OFFICER_BY_ID[node.id];
    if(OFFICER_STATS.some(([key])=>node[key]!==officer[key])){
     const edit=officerEdit(officer);
     for(const [key] of OFFICER_STATS)edit[key]=node[key];
     if(edits.has(node.id))assert.deepEqual(edits.get(node.id),edit);
     edits.set(node.id,edit);
    }
   }
   for(const child of Object.values(node))collect(child);
  }
  collect(state);
 });
 state.officerLibrary={...emptyOfficerLibrary(),officers:[...(library?.officers||[]).filter(o=>!edits.has(o.id)),...edits.values()]};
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
 // Project historical incident receipts and their matching report copies
 // with today's rule, without replaying effects into the live relationships.
 const {DOMESTIC_INCIDENTS}=await load('data/design/domestic-incidents');
 const {relationshipDelta}=await load('officer-reactions');
 const {relationshipInfo,changeRelationshipScore}=await load('relationships');
 const {appointmentResult}=await load('activity-nodes');
 const {domesticIncidentText}=await load('domestic-incidents');
 withOfficerLibrary(state.officerLibrary,()=>{
  for(const event of c.domestic.incidents.events){
   const node=c.activity.nodes.find(n=>n.phase==='incident'&&n.result.incident?.id===event.id);
   assert.deepEqual(node.result.incident,event);
   const {sourceOfficerId:a,otherOfficerId:b,relationship:r}=event;
   const world={relationshipScores:{[r.key]:r.before},relationshipTypes:{[r.key]:r.beforeType}};
   const delta=relationshipDelta(state,a,b,'incident',DOMESTIC_INCIDENTS[event.code].relationDelta,event.code+':'+event.day);
   assert.equal(changeRelationshipScore(world,a,b,delta),null);
   const {score,type}=relationshipInfo(a,b,world.relationshipScores,world.relationshipTypes);
   if(score===r.after&&type===r.afterType)continue;
   previous.push([event,{relationship:r}],[node.result,{incident:node.result.incident}],[node,{text:node.text}]);
   event.relationship={...r,after:score,afterType:type,delta:score-r.before};
   node.result.incident=structuredClone(event);
   node.text=domesticIncidentText(state,event);
  }
  // A positive relationship gain also counts as an appointment result.
  for(const n of c.activity.nodes)if(n.phase==='harvest'&&n.result.appointmentIds){
   const {appointmentIds}=n.result;
   const start=c.activity.nodes.find(x=>x.sourceId==='harvest-start:'+n.result.turn+':'+n.faction);
   const receipts=c.activity.nodes.filter(x=>x.faction===n.faction&&x.day>=n.day-9&&x.sequence<n.sequence&&(!start||x.sequence>start.sequence)&&appointmentResult(x));
   previous.push([n.result,{appointmentIds}]);
   n.result.appointmentIds=receipts.map(x=>x.id);
  }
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
 c.court={rulers:{},losses:{},accessions:{}};
 // The v74 decision positions used static camps with no growth or observed
 // stocks. Keep those rosters frozen and never infer inventory from hidden data.
 const {DIPLOMACY_RULES}=await load('data/design/diplomacy-rules');
 assert.equal(c.diplomacy.version,2);
 c.diplomacy.version=DIPLOMACY_RULES.version;
 const originalBandits=c.bandits;
 const {BANDIT_RULES}=await load('data/design/bandits');
 c.bandits={...structuredClone(originalBandits),version:BANDIT_RULES.version,lastDay:c.day};
 for(const camp of c.bandits.camps)Object.assign(camp,{engaged:true,gain:0});
 for(const records of Object.values(c.bandits.observations))for(const {data} of Object.values(records))
  Object.assign(data,{engaged:true,reserves:0,gold:0,grain:0});
 const snapshot=serializeCampaign(state);
 // No treasury, person, order, RNG or date from the checkpoint may change.
 state.rulesVersion=171;c.version=74;delete c.revolts;delete c.stipends;delete c.districts;
 if(library)state.officerLibrary=library;else delete state.officerLibrary;
 delete c.court;c.bandits=originalBandits;c.diplomacy.version=2;
 for(const view of Object.values(c.vision.factions))delete view.dispatches;
 for(const town of state.cities){delete town.domestic.war;delete town.domestic.watch;}
 for(const battle of c.battles)delete battle.cityWatch;
 for(const [unit,assignments] of previous)Object.assign(unit,assignments);
 for(const p of Object.values(c.talent.projects))delete p.grade;
 assert.ok(JSON.stringify(state)===JSON.stringify(JSON.parse(data)),name);
 assert.ok(serializeCampaign(validateCampaign(JSON.parse(snapshot)))===snapshot,name);
 return snapshot;
}
