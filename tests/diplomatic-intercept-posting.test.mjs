import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,holdCampaignArmy,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {advanceDiplomacy,assignDiplomat,diplomaticCandidates,diplomaticOfficerCandidates,prepareDiplomaticProposal,setDiplomaticGoal} from '../diplomacy.mjs';
import {diplomaticAssignment} from '../diplomacy-relations.mjs';
import {projectFactionTasks} from '../ai-policy/task-ledger.mjs';
import {roadDistance} from '../road-metrics.mjs';
import {diplomaticDay} from './helpers/diplomacy-campaign.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';

for(const allAI of [false,true])test((allAI?'纯 AI':'玩家')+'委任的使臣途中被截后脱身，返城时解除原外交委任',()=>{
 const s=newCampaign(281,'guandu-200','cao',{allAI}),options={faction:'cao',scheduled:allAI};
 assert.equal(setDiplomaticGoal(s,'peace','sunce',options),null);
 // 广陵已是府，无法支付行资。改用许昌的郭嘉，实际遇敌判定仍走脱身分支。
 const candidates=diplomaticOfficerCandidates(s,'cao','negotiation');
 assert.ok(s.cities.some(c=>c.owner==='cao'&&c.citySize==='small'&&c.units.length));
 assert.ok(candidates.every(o=>s.cities.find(c=>c.id===o.location).citySize==='large'));
 const envoy=candidates.find(o=>o.unit.id==='jia');
 assert.ok(envoy);
 const id=envoy.unit.id;
 assert.ok(assignDiplomat(s,id,'negotiation',{...options,choice:'now'}).applied);
 const post=diplomaticAssignment(s,id),terms=diplomaticCandidates(s,post).find(c=>c.goal==='peace'&&c.other==='sunce');
 assert.ok(terms);
 const proposal=prepareDiplomaticProposal(s,post,terms);
 assert.equal(proposal.status,'outbound');
 const {location:from,route:[to]}=envoy.unit.mission;
 const guardId=c=>c.units.find(u=>u.troops&&!u.mission&&u.id!==c.governor)?.id;
 const city=s.cities.find(c=>c.owner==='yuan'&&guardId(c));
 const guard=fieldFromCity(s,city.id,{ids:[guardId(city)]});
 guard.units[0].equipment.ship='ship';
 guard.location=from;guard.target=to;guard.route=[to];
 guard.travel={from,to,road:'main',progress:.2*roadDistance(s,from,to)};
 assert.equal(holdCampaignArmy(s,guard.id,{scheduled:true,faction:'yuan'}),null);

 diplomaticDay(s);
 assert.equal(diplomaticAssignment(s,id)?.projectId,proposal.id);
 advanceDiplomacy(s);
 assert.equal(proposal.status,'cancelled');
 assert.ok(s.campaign.personnelEvents.some(e=>e.officerId===id&&e.type==='ESCAPED'));
 const returning=s.campaign.idle.find(o=>o.unit.id===id);
 assert.ok(returning?.returningHome&&returning.journey?.progress>0);
 assert.equal(returning.destination,from);
 assert.ok(!returning.unit.mission);
 assert.ok(!diplomaticAssignment(s,id),'失去使臣任务后不能继续占用旧外交委任');
 const loaded=validateCampaign(JSON.parse(serializeCampaign(s)));
 assert.ok(!diplomaticAssignment(loaded,id));
 assert.ok(!projectFactionTasks(loaded).tasks.some(t=>t.id==='diplomat:'+post.id));
});
