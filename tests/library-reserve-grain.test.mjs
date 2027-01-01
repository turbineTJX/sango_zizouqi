import './helpers/library-traits.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,settleCityEconomy} from './helpers/auto-domestic-campaign.mjs';
import {ACTIONS,actionCandidates,assignDomestic,assignmentFor,beginDomesticTurn,finishDomesticDay} from '../domestic.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {syncResourceTotals} from '../city-resources.mjs';
test('one timely reserve-grain specialist can cover two small risks and claims both once paid',()=>{
 const s=newCampaign(417,'all-heroes-251','force-17'),specialist='person-35',other='person-390';
 // Wang Xiu starts at Linzi, a field post without domestic work. Seat him
 // with the other officer in the same faction's main city, Beihai.
 const c=s.cities.find(t=>t.id==='town-8'),worker=s.campaign.idle.find(o=>o.unit.id===specialist);
 assert.equal(worker.faction,c.owner);
 worker.location=c.id;
 assert.ok(cityPersonnel(s,c.id).some(o=>o.unit.id===other));
 // Reserve the incoming crop too. Mold settles after daily work, while a
 // field loss can only reduce grain actually collected at the turn end.
 c.gold=10000;c.grain=8000;c.budget.grainReserve=15000;syncResourceTotals(s);
 const risks=[{kind:'disaster',amount:200,saved:0,expires:10},{kind:'mold',amount:200,saved:0,expires:5}];
 const options=id=>actionCandidates(s,{cityId:c.id,direction:'agriculture',officerId:id,lastKey:null,failures:0}).filter(x=>ACTIONS[x.key].kind==='rescue').map(x=>x.key);
 for(const risk of risks){
  c.domestic.opportunities=[risk];
  assert.deepEqual(options(specialist),[],'neither small risk alone justifies an intervention');
 }
 c.domestic.opportunities=risks;
 assert.deepEqual(options(other),[]);assert.deepEqual(options(specialist).sort(),['harvest','store']);
 s.campaign.day=2;
 assert.deepEqual(options(specialist),[],'starting tomorrow misses the warehouse deadline');
 s.campaign.day=1;
 for(const e of risks)e.amount=600;
 assert.ok(options(other).includes('harvest'));
 for(const [key,def] of Object.entries(ACTIONS))if(def.direction==='agriculture'&&key!=='store')c.domestic.cooldowns[key]=1000;
 assert.equal(assignDomestic(s,c.id,'agriculture',specialist),null);
 beginDomesticTurn(s);assert.equal(assignmentFor(s,specialist).action.key,'store');
 assert.equal(c.gold,10000-ACTIONS.store.cost);
 delete c.domestic.cooldowns.harvest;assert.deepEqual(options(other),[]);
 for(let day=1;day<=10;day++){s.campaign.day=day;finishDomesticDay(s);}
 assert.equal(c.grain,8000,'protection does not credit additional stock');
 const harvest=settleCityEconomy(s,c);
 assert.equal(c.grain,8000+harvest.income.grain);
 const receipts=s.campaign.activity.nodes.filter(e=>e.cityId===c.id&&e.result?.hazard);
 assert.deepEqual(receipts.map(e=>[e.day,e.result.hazard,e.result.loss,e.result.prevented]),[[5,'mold',0,600],[10,'disaster',0,600]]);
 assert.ok(!c.domestic.opportunities.some(e=>e.kind==='disaster'||e.kind==='mold'));
});
