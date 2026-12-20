import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

// Use the bundler's resolved graph so re-exports, aliases and indirect imports
// cannot hide a dependency. Report the shortest offending path on failure.
const root=fileURLToPath(new URL('../',import.meta.url));
const {metafile:{inputs}}=await build({
 absWorkingDir:root,entryPoints:['app.js','campaign-worker.mjs','map-texture-worker.mjs','strategic-campaign.mjs','battle-generator.mjs'],
 external:['three','@capacitor/*'],
 platform:'browser',format:'esm',bundle:true,write:false,metafile:true,outdir:'dist',
});
function forbidImports(start,forbidden){
 assert.ok(inputs[start],start+' is missing from the simulation graph');
 const queue=[[start]],seen=new Set([start]);
 for(const path of queue){
  for(const edge of inputs[path.at(-1)].imports){
   const next=edge.path;
   if(forbidden.has(next))assert.fail([...path,next].join(' -> '));
   if(edge.external||seen.has(next))continue;
   seen.add(next);
   queue.push([...path,next]);
  }
 }
}

test('the game and background workers have no static module cycles',()=>{
 const complete=new Set(),stack=[],active=new Set();
 function visit(path){
  if(complete.has(path)||path.startsWith('vendor/'))return;
  if(active.has(path))assert.fail(stack.slice(stack.indexOf(path)).concat(path).join(' -> '));
  active.add(path);
  stack.push(path);
  for(const edge of inputs[path].imports){
   if(!edge.external&&edge.kind!=='dynamic-import')visit(edge.path);
  }
  stack.pop();
  active.delete(path);
  complete.add(path);
 }
 // Check each lazy-loaded module as an entry, even if it has no static callers.
 for(const path of Object.keys(inputs))visit(path);
});

test('orders, field operations and appointments execute without loading either simulation loop',()=>{
 const loops=new Set(['strategic-campaign.mjs','strategic-ai.mjs','engine.mjs','domestic.mjs','diplomacy.mjs']);
 for(const module of ['strategic-orders','campaign-armies','campaign-personnel','campaign-muster',
  'domestic-appointments','diplomatic-operations','diplomatic-proposals','scouting','ai-policy/action-runtime'])forbidImports(module+'.mjs',loops);
});

test('strategic planning cannot load the battle simulator or daily settlement',()=>{
 forbidImports('strategic-combat-assessment.mjs',new Set(['engine.mjs','battle-generator.mjs','battle-ai.mjs']));
 forbidImports('strategic-ai.mjs',new Set(['engine.mjs','battle-generator.mjs','strategic-campaign.mjs',
  'campaign-settlement.mjs','domestic.mjs','diplomacy.mjs','talent-lifecycle.mjs']));
});

test('campaign queries and tactical estimates load without command handlers or world simulation',()=>{
 const handlers=new Set([
  'strategic-campaign.mjs','strategic-ai.mjs','strategic-orders.mjs','engine.mjs',
  'campaign-personnel.mjs','campaign-muster.mjs','campaign-armies.mjs','campaign-settlement.mjs',
  'domestic.mjs','diplomacy.mjs','ai-policy/action-runtime.mjs',
 ]);
 for(const module of [
  'campaign-calendar','campaign-state','campaign-routes','campaign-battlefield','campaign-supply',
  'city-income','city-logistics','ai-policy/chronicle','ai-policy/task-ledger',
  'ai-policy/force-assessment','ai-policy/defense-threats','ai-policy/transport-route',
  'battle-roster','custom-battle-rules','tactic-catalog','bond-state','battle-status-effects',
  'city-commitments','city-budget','planning-queries','domestic-state','domestic-candidates',
  'talent-search','serving-people','personnel-journey','diplomatic-travel','strategic-threats',
  'building-condition','scenario-rules',
 ])forbidImports(module+'.mjs',handlers);
});

test('simulating a campaign or generating a battle never loads the editor or its rendering code',()=>{
 const editor=new Set(['custom-battle.mjs','battle-briefing.mjs','battle-map-view.mjs',
  'battle-map-editor.mjs','battle-map-library.mjs','app.js','art-models.mjs','ui-icons.mjs']);
 for(const start of ['strategic-campaign.mjs','battle-generator.mjs'])forbidImports(start,editor);
});
