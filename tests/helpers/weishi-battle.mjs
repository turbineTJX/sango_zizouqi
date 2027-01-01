import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,isPlanning,activeBattles,chooseEncounter,launchExpedition} from './auto-domestic-campaign.mjs';
import {dispatchScout} from '../../scouting.mjs';
import {knownBanditCamps} from '../../bandit-state.mjs';

// The real 190 campaign, from Li Dian's scouting order to the initial council.
export function weishiBattle(){
  const state=newCampaign(521200,'coalition-190','cao'),target='junction:chenliu:xuchang',id='yuanxia';
  assert.equal(dispatchScout(state,'chenliu','person-610',target),null);
  let camp;
  for(let day=1;day<=30;day++){
    if(day===11){
      camp=knownBanditCamps(state).find(c=>c.nodeId===target);
      assert.ok(camp);
      assert.equal(launchExpedition(state,{cityId:'chenliu',officerIds:[id],leader:id,advisor:id,target,banditTarget:camp.id,policy:'auto'}),null);
    }
    if(isPlanning(state))assert.equal(beginExecution(state),null);
    const result=advanceCampaignDay(state);
    if(result.encounter)break;
    assert.ok(result.dayEnded);
  }
  const encounter=activeBattles(state).find(b=>b.awaiting&&b.banditCampId===camp.id);
  assert.ok(encounter);assert.equal(chooseEncounter(state,encounter.id,true),null);
  return state;
}
