import assert from 'node:assert/strict';
import test from 'node:test';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {startTalentProject,resolveTalentOffers} from '../talent-lifecycle.mjs';
import {talentKey,projectNeed,servingPeople} from '../talent-core.mjs';
import {cancelDomestic} from '../domestic.mjs';
import {peacefulCities} from './helpers/field-campaign.mjs';
import {readyTalent} from './helpers/talent.mjs';
import {fundCities} from './resource-fixtures.mjs';

test('signing elsewhere retires a former referral without corrupting a long campaign save',()=>{
 const s=newCampaign(15);
 peacefulCities(s);fundCities(s,100000);
 const {id}=readyTalent(s);
 const contact=(faction,cityId)=>{
  const officerId=s.campaign.idle.find(o=>o.faction===faction).unit.id;
  startTalentProject(s,{officerId,action:{key:'hire',targetId:id,cost:180}},s.cities.find(c=>c.id===cityId));
  const project=s.campaign.talent.projects[talentKey(id,faction)];
  project.progress=projectNeed(id);
  return project;
 };
 // A prior signed project remains in the ledger after the officer leaves.
 const former=contact('yuan','guandu');
 Object.assign(former,{state:'CLOSED',reason:'signed',referredBy:former.executorId});
 contact('cao','xuchang');
 validateCampaign(JSON.parse(serializeCampaign(s)));
 resolveTalentOffers(s,cancelDomestic);
 assert.equal(servingPeople(s).get(id)?.faction,'cao');
 assert.equal(former.reason,'other-faction');
 assert.equal(former.referredBy,undefined);
 const save=serializeCampaign(s);
 assert.equal(serializeCampaign(validateCampaign(JSON.parse(save))),save);
});
