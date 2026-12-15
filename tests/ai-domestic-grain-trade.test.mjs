import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign,advanceCampaignDay,recruitCityUnits,launchExpedition} from '../strategic-campaign.mjs';
import {ACTIONS,grainCapacity,assignDomestic,assignmentFor,actionCandidates,beginDomesticTurn,canRefill,cityFoodReserve} from '../domestic.mjs';

function fixture(allAI){
 const s=newCampaign(20261009,'guandu-200','cao',{allAI}),c=s.cities.find(c=>c.id==='xuchang');
 s.campaign.domestic.incidents.enabled=false;c.gold=5000;c.grain=grainCapacity(c)-431.4;c.budget.grainReserve=grainCapacity(c)*2;
 for(const [key,def]of Object.entries(ACTIONS))if(def.direction===ACTIONS.buy.direction&&key!=='buy')c.domestic.cooldowns[key]=10000;
 const id=c.units[0].id;assert.equal(assignDomestic(s,c.id,ACTIONS.buy.direction,id,{faction:'cao',scheduled:allAI}),null);
 return {s,c,a:assignmentFor(s,id)};
}
for(const allAI of [false,true])test((allAI?'AI':'player')+' grain purchase floors fractional warehouse space before approval and save',()=>{
 const {s,c,a}=fixture(allAI),before=serializeCampaign(s),pick=actionCandidates(s,a).find(x=>x.key==='buy');
 assert.ok(pick);assert.equal(pick.amount,431);assert.equal(serializeCampaign(s),before);
 // The malformed fractional fixture probes quote rounding only. Actual orders
 // start from whole stock, and save validation rejects fractional inventories.
 assert.throws(()=>validateCampaign(JSON.parse(before)),/资源须为非负整数/);c.grain=Math.ceil(c.grain);
 const gold=c.gold;beginDomesticTurn(s);
 assert.equal(a.proposal,null); // A safe fee no longer needs player approval.
 assert.equal(a.action.key,'buy');assert.equal(a.action.amount,431);
 const paid=s.campaign.domestic.assignments.filter(x=>x.cityId===c.id&&x.action).reduce((n,x)=>n+x.action.cost,0);
 assert.equal(c.gold,gold-paid);
 assert.equal(serializeCampaign(validateCampaign(JSON.parse(serializeCampaign(s)))),serializeCampaign(s));
});
test('AI grain purchase with fractional stock remains saveable through actual daily execution',()=>{
 const {s,c,a}=fixture(true);c.grain=Math.ceil(c.grain);beginDomesticTurn(s);assert.equal(a.action.key,'buy');
 for(let i=0;i<10;i++){const day=s.campaign.day;advanceCampaignDay(s);assert.equal(s.campaign.day,day+1);validateCampaign(JSON.parse(serializeCampaign(s)));}
});

test('distant recruitment leaves local trade unchanged while actual depot draws and queued exports protect local grain',()=>{
 const s=newCampaign(417,'guandu-200'),c=s.cities.find(t=>t.id==='luoyang');
 c.grain=5500;
 const unit=c.units[0],rations=Math.ceil(c.units.reduce((n,u)=>n+u.troops,0)*20/100);
 assert.ok(rations>0);
 const trade=(direction,key)=>actionCandidates(s,{cityId:c.id,direction,officerId:unit.id,lastKey:null,failures:0}).find(a=>a.key===key);
 const check=()=>{assert.equal(cityFoodReserve(s,c,20),rations);assert.equal(trade('commerce','sell')?.amount,1200);assert.equal(trade('agriculture','buy'),undefined);};
 check();
 const other=s.cities.find(t=>t.owner===c.owner&&t!==c&&t.units.some(u=>canRefill(t,u)));
 const recruits=other.units.filter(u=>canRefill(other,u));
 const before=other.manpower;
 assert.equal(recruitCityUnits(s,other.id,recruits.map(u=>u.id)),null);
 assert.ok(other.manpower<before);
 check();
 c.budget.grainReserve=c.grain-rations-300;
 assert.equal(trade('commerce','sell')?.amount,300,'protect both the configured stock and local rations');
 c.budget.grainReserve++;
 assert.equal(trade('commerce','sell'),undefined);
 c.budget.grainReserve=0;
 s.campaign.domestic.orders.push({id:81,kind:'transfer',cityId:c.id,faction:c.owner,officerIds:[unit.id],cargo:{gold:0,grain:4300,manpower:0}});
 assert.equal(trade('commerce','sell'),undefined);assert.equal(trade('agriculture','buy')?.amount,1200);
 s.campaign.domestic.orders.pop();
 assert.equal(recruitCityUnits(s,c.id,[unit.id]),null);
 assert.equal(launchExpedition(s,{cityId:c.id,officerIds:[unit.id],leader:unit.id,advisor:unit.id,target:'chenliu',policy:'auto'}),null);
 const army=s.armies.at(-1);army.supply=0;c.grain=2000;
 assert.ok(cityFoodReserve(s,c,20)>c.grain);
 assert.equal(trade('commerce','sell'),undefined);
});
