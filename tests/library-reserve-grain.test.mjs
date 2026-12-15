import './helpers/library-traits.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {ACTIONS,actionCandidates,assignDomestic,assignmentFor,beginDomesticTurn,cancelDomestic,cityFoodReserve,finishDomesticDay} from '../domestic.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
test('one timely reserve-grain specialist can cover two small risks and claims both once paid',()=>{
 const s=newCampaign(417,'all-heroes-251'),specialist='person-35',other='person-389';
 const c=s.cities.find(t=>cityPersonnel(s,t.id).some(o=>o.unit.id===specialist));
 c.gold=10000;c.grain=2500;c.budget.grainReserve=2200;
 c.domestic.opportunities=['disaster','mold'].map(kind=>({kind,amount:240,saved:0,expires:5}));
 const options=id=>actionCandidates(s,{cityId:c.id,direction:'agriculture',officerId:id,lastKey:null,failures:0}).filter(x=>ACTIONS[x.key].kind==='rescue').map(x=>x.key);
 assert.deepEqual(options(other),[]);assert.deepEqual(options(specialist).sort(),['harvest','store']);
 for(const e of c.domestic.opportunities)e.expires=4;
 assert.deepEqual(options(specialist),[]);
 for(const e of c.domestic.opportunities){e.expires=5;e.amount=600;}
 assert.ok(options(other).includes('harvest'));
 for(const [key,def] of Object.entries(ACTIONS))if(def.direction==='agriculture'&&key!=='store')c.domestic.cooldowns[key]=1000;
 assert.equal(assignDomestic(s,c.id,'agriculture',specialist,{scheduled:true,faction:c.owner}),null);
 beginDomesticTurn(s);assert.equal(assignmentFor(s,specialist).action.key,'store');
 delete c.domestic.cooldowns.harvest;assert.deepEqual(options(other),[]);
 for(let day=1;day<=5;day++){s.campaign.day=day;finishDomesticDay(s);}
 const losses=s.campaign.domestic.events.filter(e=>e.cityId===c.id&&e.day===5&&e.result.loss!==undefined);
 assert.deepEqual(losses.map(e=>e.result.loss),[0,0]);
});
