import test from 'node:test';
import assert from 'node:assert/strict';
import {readArchive,writeArchive} from '../save-archives.mjs';
import {newCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {lockDeployment,stepBattle} from '../engine.mjs';
import {createScenario} from './helpers/scenarios.mjs';
import {memory,validate} from './helpers/archive-storage.mjs';

test('storage quota failure and invalid input preserve an existing slot',async()=>{
 const storage=memory(),data=serializeCampaign(newCampaign(4,'guandu-200')),key=await writeArchive(storage,{name:'保留',data},validate),before=storage.getItem(key);
 await assert.rejects(async()=>await writeArchive(storage,{key,name:'',data},validate));await assert.rejects(async()=>await writeArchive(storage,{key,name:'损坏',data:'{}'},validate));
 storage.setItem=()=>{throw new DOMException('full','QuotaExceededError');};await assert.rejects(async()=>await writeArchive(storage,{key,name:'新名称',data},validate),/full/);assert.equal(storage.getItem(key),before);
});

test('a manual battle snapshot resumes the current real engine deterministically',async()=>{
 const storage=memory(),state=createScenario('field',917);lockDeployment(state.battle);for(let i=0;i<18;i++)stepBattle(state.battle);
 const key=await writeArchive(storage,{name:'战中',data:JSON.stringify(state)},validate),loaded=await readArchive(storage,key,validate);
 for(let i=0;i<20;i++){stepBattle(state.battle);stepBattle(loaded.battle);}assert.deepEqual(loaded.battle,state.battle);
});
