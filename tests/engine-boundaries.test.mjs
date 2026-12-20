import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

// Use the bundler's resolved graph so re-exports, aliases and indirect imports
// cannot hide a dependency. Report the shortest offending path on failure.
const root=fileURLToPath(new URL('../',import.meta.url));
const {metafile:{inputs}}=await build({
 absWorkingDir:root,entryPoints:['strategic-campaign.mjs','battle-generator.mjs'],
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

test('campaign scheduling, AI planning and battle execution have no reverse imports',()=>{
 const campaign='strategic-campaign.mjs',ai='strategic-ai.mjs',engine='engine.mjs';
 forbidImports(campaign,new Set([campaign]));
 forbidImports(ai,new Set([campaign,ai]));
 forbidImports(engine,new Set([campaign,ai,engine]));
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
  'battle-roster','custom-battle-rules',
 ])forbidImports(module+'.mjs',handlers);
});

test('simulating a campaign or generating a battle never loads the editor or its rendering code',()=>{
 const editor=new Set(['custom-battle.mjs','battle-briefing.mjs','battle-map-view.mjs',
  'battle-map-editor.mjs','battle-map-library.mjs','app.js','art-models.mjs','ui-icons.mjs']);
 for(const start of ['strategic-campaign.mjs','battle-generator.mjs'])forbidImports(start,editor);
});
