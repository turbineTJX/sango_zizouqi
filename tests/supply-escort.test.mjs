import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,advanceCampaignDay,beginExecution,serializeCampaign} from './helpers/auto-domestic-campaign.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {allocateSupply,armySupplyCapacity,supplyRoadCapacity} from '../army-supply.mjs';
import {cityForce} from '../city-units.mjs';
import {forecastArmySupply,localFoodUse} from '../city-logistics.mjs';
import {forecastRouteSupply,forecastDepartureSupply,forecastCoordinatedSupply} from '../strategic-route-supply.mjs';

test('only deployed troops with provision, relay or grain reception can use extra road capacity',()=>{
 const ordinary={id:'cao',troops:1000},specialists=['person-255','person-13','person-533'].map(id=>({id,troops:1000}));
 const cap=(...others)=>supplyRoadCapacity({leader:ordinary.id,units:[ordinary,...others]});
 assert.equal(cap(),360);
 assert.equal(cap({id:'person-195',troops:1000}),360,'cycle cargo alone does not qualify');
 for(const unit of specialists){
  assert.equal(cap({...unit,troops:0,wounded:1000}),360);
  assert.equal(cap(unit),420);
 }
 assert.equal(cap(...specialists),420);
});

test('every segment shares one daily limit across directions, depots and escorts',()=>{
 const edges=new Map(),budgets=new Map([['a',900],['c',900]]);
 const draw=(id,path,grain=900)=>allocateSupply({units:[{id,troops:1000}],supplyCapacity:900,supply:0},
  {source:path[0],path,roads:path.slice(1).map(()=>'main'),rate:900},grain,budgets,edges);
 assert.equal(draw('cao',['a','b']),360);
 assert.equal(draw('person-13',['c','b','a']),60);
 assert.equal(draw('person-533',['a','b']),0);
 assert.equal(draw('person-255',['c','b']),360);
 assert.equal(draw('cao',['c','b']),0);
 assert.equal(draw('person-533',['a','d'],12),12,'the extra road space cannot create grain');
 assert.deepEqual([...budgets.values()],[528,480]);
});

function suppliedCity(){
 const s=newCampaign(281),c=s.cities.find(c=>c.id==='xuchang');c.granary=3;
 const index=s.campaign.idle.findIndex(o=>o.unit.id==='person-255'&&o.location===c.id);
 assert.ok(index>=0);
 const [officer]=s.campaign.idle.splice(index,1);
 c.units.find(u=>u.id==='cao').troops-=1000;officer.unit.troops=1000;c.units.push(officer.unit);
 return {s,c};
}
function column(s,ids){
 const a=fieldFromCity(s,'xuchang',{ids,target:'chenliu'});a.supplyCapacity=armySupplyCapacity(a.units);a.supply=0;return a;
}

test('stationary budget predicts actual shared withdrawals at the depot and on the road',()=>{
 const {s,c}=suppliedCity(),first=column(s,['dun']),second=column(s,['cao','person-255']);
 assert.equal(beginExecution(s),null);
 for(const expected of [[600,0],[360,60]]){
  first.supply=second.supply=0;
  const before=serializeCampaign(s),stock=c.grain,local=localFoodUse(c);
  const forecast=forecastArmySupply(s,{days:1,funded:true});
  assert.deepEqual([first,second].map(a=>forecast.armies.find(x=>x.army.id===a.id).daily[0]),expected);
  assert.equal(serializeCampaign(s),before);
  advanceCampaignDay(s);
  assert.deepEqual([first.supplyIn,second.supplyIn],expected);
  assert.equal(stock-c.grain,local+expected[0]+expected[1]);
  assert.ok(first.travel&&second.travel);
 }
});

test('outward and return previews allow a qualified column to use the last 60 grain on a busy road',()=>{
 const {s,c}=suppliedCity();
 Object.assign(s.cities.find(t=>t.id==='chenliu'),{x:c.x+15,y:c.y});
 const existing=column(s,['dun']);
 existing.travel={from:c.id,to:'chenliu',progress:1,road:'main',terrain:'land'};
 const estimate=ids=>{
  const army=cityForce(c,{units:c.units.filter(u=>ids.includes(u.id))});
  army.supply=0;
  return forecastDepartureSupply(s,army,['chenliu'],30,60);
 };
 const before=serializeCampaign(s);
 assert.deepEqual(estimate(['chu']),{outward:false,roundTrip:false});
 assert.deepEqual(estimate(['cao','person-255']),{outward:true,roundTrip:true});
 assert.equal(serializeCampaign(s),before);
});

test('two planned 200-grain columns can share one escorted corridor without double-booking it',()=>{
 const {s,c}=suppliedCity();c.grain=42000;
 Object.assign(s.cities.find(t=>t.id==='chenliu'),{x:c.x+15,y:c.y});
 for(const u of c.units)u.troops=5000;
 const group=ids=>({
  army:cityForce(c,{units:ids.map(id=>c.units.find(u=>u.id===id)),leader:ids[0]}),
  path:['chenliu'],days:60
 });
 const first=group(['dun','liao','jia','yu']),second=id=>group(['cao','person-10','person-11',id]);
 const before=serializeCampaign(s);
 const full=forecastCoordinatedSupply(s,[first]).delivered+forecastCoordinatedSupply(s,[second('chu')]).delivered;
 const ordinary=forecastCoordinatedSupply(s,[first,second('chu')]);
 const escorted=forecastCoordinatedSupply(s,[first,second('person-255')]);
 assert.ok(ordinary.feasible&&escorted.feasible);
 assert.ok(ordinary.delivered<full);
 assert.equal(escorted.delivered,full);
 assert.deepEqual(escorted.sourceRequirements,[{cityId:c.id,grain:full}]);
 assert.equal(serializeCampaign(s),before);
});

test('a route forecast at the supplying depot uses no road capacity',()=>{
 const {s,c}=suppliedCity();c.grain=42000;
 for(const u of c.units)u.troops=5000;
 const army=cityForce(c),plan=forecastRouteSupply(s,army,[],31);
 assert.ok(plan.feasible);
 assert.equal(plan.delivered,armySupplyCapacity(army.units),'thirty local refills after leaving with full baggage');
});
