import './helpers/library-orders.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {CommandCue} from '../command-cue.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {historicalBattleDraft} from '../historical-battle-library.mjs';
import {battleStratagems,commandUnavailableReason,issueCommand,lockDeployment,stepBattle,COMMAND_RESOURCE} from '../engine.mjs';

test('full gauge announces once, stays quiet while held, and re-arms after spending',()=>{
  const cue=new CommandCue(),battle={};
  assert.equal(cue.update(battle,false),false);
  assert.equal(cue.update(battle,true),true);
  for(let i=0;i<10;i++)assert.equal(cue.update(battle,true),false);
  assert.equal(cue.update(battle,false),false);
  assert.equal(cue.update(battle,true),true);
});

test('restored ready battle and a new battle each get their own announcement',()=>{
  const cue=new CommandCue(),first={id:'same-id'},retry={id:'same-id'};
  assert.equal(cue.update(first,true),true);
  assert.equal(cue.update(retry,true),true);
  assert.equal(cue.update(retry,true),false);
});

test('Guandu holds a full gauge through cooldown and reopens selection when a real reinforcement arrives',()=>{
  const b=generateBattle(historicalBattleDraft('guandu')).battle;
  assert.equal(lockDeployment(b),null);
  const advanceTo=tick=>{while(b.tick<tick&&!b.result)stepBattle(b,{pauseForReinforcements:false});assert.equal(b.tick,tick);};
  const fill=()=>{while(!b.result&&b.commandProgress<COMMAND_RESOURCE.capacity)advanceTo(b.tick+1);assert.equal(b.commandProgress,COMMAND_RESOURCE.capacity);};
  fill();assert.equal(issueCommand(b,'cao-wuchao'),null);
  fill();assert.equal(issueCommand(b,'refresh'),null);
  fill();assert.equal(b.commandProgress,COMMAND_RESOURCE.capacity);
  const snapshot=structuredClone(b),cue=new CommandCue();
  const ready=()=>battleStratagems(b).some(key=>!commandUnavailableReason(b,key));
  assert.equal(ready(),false);assert.deepEqual(b,snapshot);assert.equal(cue.update(b,ready()),false);
  const deadline=b.commandReady['cao-wuchao'];
  while(b.tick<deadline&&!ready()&&!b.result)stepBattle(b,{pauseForReinforcements:false});
  assert.ok(ready());assert.equal(cue.update(b,ready()),true);
  advanceTo(deadline);assert.equal(commandUnavailableReason(b,'cao-wuchao'),null);assert.equal(cue.update(b,ready()),false);
  assert.equal(issueCommand(b,'cao-wuchao'),null);
});
