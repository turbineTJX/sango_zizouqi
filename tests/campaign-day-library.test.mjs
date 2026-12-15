import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {withOfficerLibrary,currentOfficerLibrary} from '../officer-catalog.mjs';

test('a resumed AI day uses the save’s officer library and restores the caller’s library',()=>{
 const s=newCampaign(417,'guandu-200','cao',{allAI:true});
 assert.ok(s.officerLibrary.officers.length);
 const save=serializeCampaign(s);
 advanceCampaignDay(s);
 withOfficerLibrary(null,()=>{
  const resumed=validateCampaign(JSON.parse(save));
  assert.equal(currentOfficerLibrary().officers.length,0);
  advanceCampaignDay(resumed);
  assert.equal(currentOfficerLibrary().officers.length,0);
  assert.ok(serializeCampaign(resumed)===serializeCampaign(s),'reloaded day diverged from uninterrupted play');
  validateCampaign(JSON.parse(serializeCampaign(resumed)));
 });
});
