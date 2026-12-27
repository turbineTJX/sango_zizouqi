import test from 'node:test';
import assert from 'node:assert/strict';
import {STRATAGEM_DESIGNS} from '../data/design/stratagems.mjs';
import {STRATAGEMS} from '../active-stratagems.mjs';
import {createScenario} from './helpers/scenarios.mjs';
import {battleStratagems,COMMAND_RESOURCE,issueCommand,lockDeployment} from '../engine.mjs';
import {FACTION_STRATEGIES} from '../ai-policy/faction-methods.mjs';
import {evaluateOffensive,setFactionStrategies} from '../strategic-ai.mjs';
import {initializeVision} from '../strategic-vision.mjs';
import {serializeCampaign} from '../strategic-campaign.mjs';
import {planningFront} from './helpers/strategic-planning.mjs';
import {registerStrategicAlgorithm,setStrategicAlgorithms} from '../strategic-algorithms.mjs';

// Archived designs are not in the playable pool. Exercise the actual command
// handler with a full gauge, for a human and an AI on either side.
for(const [id,design] of Object.entries(STRATAGEM_DESIGNS))if(!Object.hasOwn(STRATAGEMS,id)){
 for(const side of [0,1])test(design.name+' unavailable to either controller, side '+side,()=>{
  const {battle}=createScenario('field',715123);
  lockDeployment(battle);
  const resource=side?battle.enemyCommand:battle;
  resource.commandProgress=COMMAND_RESOURCE.capacity;
  assert.ok(!battleStratagems(battle,side).includes(id));
  const before=structuredClone(battle);
  for(const ai of [false,true]){
   assert.equal(issueCommand(battle,id,null,side,{ai}),'未知军令');
   assert.deepEqual(battle,before);
  }
 });
}

test('all faction strategies respect staffing, local payment and grain even at maximum target score',()=>{
 const optimistic='test-legal-admission-v1';
 const cleanup=registerStrategicAlgorithm('offensiveEvaluator',{id:optimistic,run:()=>({score:100000,benefit:100000,cost:0,workCost:0})});
 try{
  for(const approach of Object.keys(FACTION_STRATEGIES)){
   const {s,home,target}=planningFront();
   setFactionStrategies(s,{yuan:approach});
   setStrategicAlgorithms(s,{offensiveEvaluator:optimistic});
   target.gold=0;target.manpower=0;initializeVision(s);
   const units=home.units.slice(0,-1);
   const proposal={faction:'yuan',staging:home,target,groups:[{c:home,units,days:0}],assaultDays:1,siegeDays:0};
   assert.equal(evaluateOffensive(s,proposal).accepted,true,approach);
   const refused=reason=>{
    const before=serializeCampaign(s),result=evaluateOffensive(s,proposal);
    assert.equal(result.accepted,false,approach);assert.match(result.reason,reason);
    assert.equal(serializeCampaign(s)===before,true);
   };
   const gold=home.gold;home.gold=0;refused(/金|军费/);home.gold=gold;
   home.grain=0;refused(/粮/);
   home.grain=5000;
   s.campaign.domestic.assignments.push({officerId:units[0].id,cityId:home.id,direction:'agriculture'});
   refused(/经济负责人/);
  }
 }finally{cleanup();}
});
