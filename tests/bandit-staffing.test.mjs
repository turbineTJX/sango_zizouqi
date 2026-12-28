import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign} from './helpers/auto-domestic-campaign.mjs';
import {observeBanditCamps} from '../bandit-state.mjs';
import {planBanditExpedition} from '../bandits.mjs';

test('已到岗等候开工的军务调任不能又被派去讨贼',()=>{
 const s=newCampaign(521200,'guandu-200');
 observeBanditCamps(s,'cao',p=>p.id==='junction:chenliu:xuchang');
 const free=structuredClone(s);
 const job=planBanditExpedition(free,'cao');
 assert.ok(job);
 const army=free.armies.find(a=>a.id===job.armyId);
 const officerId=army.units[0].id,cityId=army.homeCity;
 s.campaign.ai.staffing.push({faction:'cao',officerId,cityId,direction:'military',phase:'work',createdDay:1,arrivedDay:1});
 planBanditExpedition(s,'cao');
 assert.ok(s.cities.find(c=>c.id===cityId).units.some(u=>u.id===officerId));
 assert.ok(!s.armies.some(a=>a.units.some(u=>u.id===officerId)));
 assert.ok(s.campaign.ai.staffing.some(p=>p.officerId===officerId));
});
