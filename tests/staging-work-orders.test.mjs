import assert from 'node:assert/strict';
import test from 'node:test';
import {busyFixture} from './helpers/domestic-orders.mjs';
import {assignmentFor} from '../domestic.mjs';
import {requestFactionOrder} from '../strategic-orders.mjs';
import {beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';

test('a transfer waits for the paid project once and preserves the reservation on reload',()=>{
 const {s,c,id}=busyFixture(),work=assignmentFor(s,id).action;
 const command={kind:'transfer',cityId:c.id,officerIds:[id],target:'chenliu'};
 assert.ok(requestFactionOrder(s,c.owner,command,'after').queued);
 const orders=s.campaign.domestic.orders.filter(q=>q.officerIds.includes(id));
 assert.equal(orders.length,1);
 assert.ok(orders[0].waits.some(w=>w.officerId===id&&w.actionId===work.id));
 const receipts=s.campaign.activity.nodes.filter(n=>n.phase==='order-wait'&&n.officerIds.includes(id));
 assert.deepEqual(receipts.map(n=>n.result.orderId),[orders[0].id]);
 const copy=validateCampaign(JSON.parse(serializeCampaign(s)));
 for(const world of [s,copy]){
  assert.equal(beginExecution(world),null);advanceCampaignDay(world);
  assert.equal(assignmentFor(world,id).action.id,work.id);
  assert.ok(world.cities.find(t=>t.id===c.id).units.some(u=>u.id===id&&u.troops>0));
 }
 assert.equal(serializeCampaign(s),serializeCampaign(copy));
});
