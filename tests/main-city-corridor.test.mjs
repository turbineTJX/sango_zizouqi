import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {exercise} from '../scripts/ai-validation/cases/main-city-corridor.mjs';
import {planningFront} from './helpers/strategic-planning.mjs';
import {strategicContext} from '../strategic-context.mjs';
import {chooseFactionStrategy,newFactionStrategy} from '../strategic-policy.mjs';
import {planVictoryStrategy} from '../strategic-victory.mjs';

test('a funded main city can besiege a defended seat beyond its own posts',async t=>{
 const checks=await exercise({source:fileURLToPath(new URL('..',import.meta.url))});
 for(const [name,passed] of Object.entries(checks))await t.test(name,()=>assert.equal(passed,true));
});

test('a comparable funded siege advances victory, an unfunded or losing one does not displace a ready post',()=>{
 const {s,home,target}=planningFront(),context=strategicContext(s,'yuan');
 const post=context.territory.cities.find(c=>c.citySize==='small');
 const {territory}=planVictoryStrategy(context).targets[target.id];
 const offer=(c,score)=>({kind:'capture',targetCity:c.id,staging:home.id,ready:true,score,victoryValue:{territory}});
 const pick=siege=>chooseFactionStrategy(context,{},newFactionStrategy(),[offer(post,50),siege],{algorithms:s.campaign.ai.algorithms}).goal.targetCity;
 assert.equal(pick(offer(target,49)),target.id);
 assert.equal(pick({...offer(target,90),ready:false}),post.id);
 assert.equal(pick(offer(target,-1)),post.id);
 assert.equal(pick(offer(target,50-territory-1)),post.id);
});

test('a siege muster may continue alongside remote aid, never at the expense of a threatened depot',()=>{
 const {s,home,target,rear}=planningFront(),context=strategicContext(s,'yuan');
 const goal={kind:'capture',targetCity:target.id,staging:home.id,ready:false,score:80,concentration:{full:true}};
 const pick=(shortfall,independentMuster)=>chooseFactionStrategy({...context,defenseShortfalls:[shortfall]},{},
  newFactionStrategy(),[{...goal,independentMuster}],{algorithms:s.campaign.ai.algorithms}).goal.kind;
 assert.equal(pick(rear.id,true),'capture');
 assert.equal(pick(home.id,true),'defend');
 assert.equal(pick(rear.id,false),'defend');
});
