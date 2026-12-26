import './helpers/library-bonds.mjs';
import './helpers/library-traits.mjs';
import {initializeBuildingDurability} from '../building-durability.mjs';
import {fundCities} from './resource-fixtures.mjs';
import {grainCapacity,syncResourceTotals} from '../city-resources.mjs';
import {requestStrategicOrder} from '../strategic-orders.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,activeBattles,chooseEncounter,beginExecution,advanceCampaignStep,advanceCampaignDay,serializeCampaign,validateCampaign,setArmyMarchMode,transferOfficer,orderCampaignArmy} from './helpers/auto-domestic-campaign.mjs';
import {TECHS,ACTIONS,assignDomestic,assignmentFor,beginDomesticTurn,cancelDomestic,actionCandidates} from '../domestic.mjs';
import {admitCityWounded} from '../city-wounded.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';
import {economicWorkScale} from '../economy.mjs';
import {workDuration,workProfile,workQuantity,workTraitIds} from '../work-traits.mjs';
import {makeOfficer,lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {createScenario} from '../scenarios.mjs';
import {BOND_ASSIGNMENTS} from '../data/design/bond-assignments.mjs';
import {sideBonds} from '../bonds.mjs';
import {fieldFromCity,peacefulCities} from './helpers/field-campaign.mjs';
import {movementPoints} from '../strategic-movement.mjs';
import {remainingPersonnelDays} from '../personnel-movement.mjs';
import {setRelationshipType} from '../relationships.mjs';
const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function setup(ids,seed=71){
 const s=peacefulCities(newCampaign(seed)),c=s.cities.find(c=>c.id==='xuchang');fundCities(s,100000);c.governor=null;c.granary=5;c.grain=50000;c.clinic=1;c.workshop=1;c.farm=1;c.commerce=1;initializeBuildingDurability(c);
 for(const id of ids){
  // Keep real local loadouts in sync with the campaign treasure registry.
  const resident=c.units.find(u=>u.id===id);
  if(resident){resident.troops=2000;continue;}
  for(const t of s.cities)t.units=t.units.filter(u=>u.id!==id);
  for(const a of s.armies)a.units=a.units.filter(u=>u.id!==id);
  s.campaign.idle=s.campaign.idle.filter(o=>o.unit.id!==id);
  s.campaign.domestic.people=s.campaign.domestic.people.filter(p=>p.id!==id);
  c.units.push({...makeOfficer(id,2000),homeCity:c.id});
 }
 s.grain=Math.floor(s.cities.filter(c=>c.owner==='cao').reduce((n,c)=>n+c.grain,0));return {s,c,units:ids.map(id=>c.units.find(u=>u.id===id))};
}
function only(c,direction,keys){for(const [key,d]of Object.entries(ACTIONS))if(d.direction===direction&&!keys.includes(key))c.domestic.cooldowns[key]=1000;}
function days(s,n){const target=s.campaign.day+n;for(let i=0;i<500&&s.campaign.day<target;i++){if(s.campaign.phase==='planning')beginExecution(s);for(const r of activeBattles(s).filter(r=>r.awaiting))chooseEncounter(s,r.id,false);advanceCampaignDay(s);}assert.equal(s.campaign.day,target);}
test('Diao Chan alone starts Qingguo and cap budget is preserved; real hits and saves use common statuses',()=>{
 assert.equal(BOND_ASSIGNMENTS['person-425'].bondBeauty,2);for(const id of ['person-301','person-388','person-267'])assert.equal(BOND_ASSIGNMENTS[id].bondBeauty,1);
 const u=id=>({id,type:'archer',troops:5000,level:10});const s=createScenario('custom-battle',811,20,null,{seed:811,terrain:'land',ownTeam:['person-425','person-301','person-388','person-267'].map(u),enemyTeam:['cao','dun','chu','liao'].map(u)}),b=s.battle;lockDeployment(b);assert.equal(sideBonds(b,0).bondBeauty.points,5);
 let seen=false;for(let i=0;i<120&&!b.result;i++){stepBattle(b);if(b.sides[1].units.some(u=>Object.values(u.statuses).some(s=>s.sourceSkillName==='倾国'))){seen=true;break;}}assert.ok(seen);
 const copy=validateSave(structuredClone(s));for(let i=0;i<8;i++){stepBattle(b);stepBattle(copy.battle);}assert.deepEqual(s,copy);
});
test('changing an appointment does not transfer a paid action through a trait',()=>{
 const {s,c}=setup(['person-263','person-533']);only(c,'commerce',['fair']);assignDomestic(s,c.id,'commerce','person-533');beginDomesticTurn(s);const old=assignmentFor(s,'person-533').action;
 assignDomestic(s,c.id,'commerce','person-263');const gold=s.gold;cancelDomestic(s,'person-533');const next=assignmentFor(s,'person-263');assert.equal(next.action,null);assert.equal(s.gold,gold);assert.equal(assignmentFor(s,'person-533'),undefined);assert.ok(s.campaign.domestic.workHistory['person-533'].some(x=>x.actionId===old.id&&x.status==='interrupted'));
 const copy=restore(s);days(s,9);days(copy,9);assert.equal(serializeCampaign(s),serializeCampaign(copy));
});
test('military farming counts only actual available troops and produces bounded progress',()=>{
 const {s,c,units}=setup(['person-482']);c.grain=10000;syncResourceTotals(s);
 only(c,'agriculture',['cultivate']);assignDomestic(s,c.id,'agriculture','person-482');beginDomesticTurn(s);const a=assignmentFor(s,'person-482');assert.equal(a.action.key,'cultivate');days(s,1);assert.equal(a.action.farmDays,1);assert.ok(a.action.farmContribution>0);restore(s);
 const bad=structuredClone(s);bad.campaign.domestic.assignments.find(a=>a.officerId===units[0].id).action.farmContribution=99;assert.throws(()=>restore(bad));
});
test('cross-direction cooperation uses actual resident Zhang Zhao and common daily settlement',()=>{
 const {s,c}=setup(['person-420','person-263']);only(c,'commerce',['build_commerce']);only(c,'agriculture',['build_farm']);assignDomestic(s,c.id,'commerce','person-420');assignDomestic(s,c.id,'agriculture','person-263');days(s,1);
 const records=Object.values(s.campaign.domestic.cooperation);assert.ok(records.some(r=>[r.helperId,r.officerId].includes('person-420')&&[r.helperId,r.officerId].includes('person-263')));assert.equal(records.length,1);restore(s);
});
test('march choices exchange actual grain and pay morale on real movement; save and cancel are safe',()=>{
 const {s,c}=setup(['person-482']);const a=fieldFromCity(s,c.id,{ids:['person-482']});const total=c.grain+a.supply,base=movementPoints(a);
 assert.equal(setArmyMarchMode(s,a.id,'light'),null);assert.equal(a.supplyCapacity,675);assert.equal(c.grain+a.supply,total);assert.ok(movementPoints(a)>=base*1.49);restore(s);
 assert.equal(setArmyMarchMode(s,a.id,'normal'),null);assert.equal(a.supplyCapacity,900);assert.equal(c.grain+a.supply,total);assert.equal(setArmyMarchMode(s,a.id,'forced'),null);orderCampaignArmy(s,a.id,'chenliu');const morale=a.morale;days(s,1);assert.equal(a.morale,morale-4);assert.ok(a.travel||a.location!==c.id);restore(s);
});
test('relay cargo retains real stocks at the waypoint and moves to final destination after a stop',()=>{
 const {s,c}=setup(['person-533']);const mid=s.cities.find(c=>c.id==='chenliu'),dest=s.cities.find(c=>c.id==='wan');mid.owner=c.owner;dest.owner=c.owner;mid.domestic.owner=c.owner;dest.domestic.owner=c.owner;
 const before=c.grain;assert.equal(transferOfficer(s,'person-533',dest.id,{cargo:{grain:500,manpower:0},relay:mid.id}),null);const o=s.campaign.idle.find(o=>o.unit.id==='person-533');assert.equal(c.grain,before-500);assert.equal(o.destination,mid.id);assert.equal(o.relayDestination,dest.id);restore(s);
 const copy=restore(s);days(s,4);days(copy,4);assert.equal(serializeCampaign(s),serializeCampaign(copy));
 const bad=structuredClone(copy),moving=bad.campaign.idle.find(o=>o.unit.id==='person-533');if(moving?.destination){moving.relayDestination=moving.destination;assert.throws(()=>restore(bad));}
});
test('referral finds a real relationship candidate without recruiting or relocating the person',()=>{
 let found=false;for(let seed=1;seed<=12&&!found;seed++){
  const {s,c}=setup(['person-255'],seed),p=s.campaign.domestic.people.find(p=>p.status==='FREE'&&!p.travel&&p.cityId===c.id);assert.ok(p);setRelationshipType(s,'person-255',p.id,'liked',75);only(c,'technology',['explore']);assignDomestic(s,c.id,'technology','person-255');days(s,10);
  found=!!s.campaign.talent.knowledge[c.owner]?.[p.id]?.locationConfirmed;if(found){assert.equal(p.status,'FREE');assert.equal(p.cityId,c.id);restore(s);}
 }assert.ok(found);
});
test('continuous convoys reload each batch from real source stock and cannot duplicate troops',()=>{
 const {s,c,units}=setup(['person-195']);units[0].troops=0;const destination=s.cities.find(v=>v.id==='chenliu');destination.granary=5;initializeBuildingDurability(destination);destination.grain=0;
 const stock=c.grain;assert.equal(transferOfficer(s,units[0].id,destination.id,{cargo:{grain:500,manpower:0},cycles:2}),null);let o=s.campaign.idle.find(o=>o.unit.id===units[0].id);assert.equal(c.grain,stock-500);assert.equal(o.convoyCycle.remaining,2);const copy=restore(s);
 // Complete the actual outward, return and second outward legs, rather than
 // assuming the expanded national road network fits inside ten days.
 for(const expectedLeg of ['return','out',null]){
  const travel=remainingPersonnelDays(s,o);days(s,travel);days(copy,travel);assert.equal(serializeCampaign(s),serializeCampaign(copy));
  o=s.campaign.idle.find(o=>o.unit.id===units[0].id);assert.equal(o.convoyCycle?.leg??null,expectedLeg);
  if(expectedLeg==='out'){assert.equal(o.convoyCycle.remaining,1);assert.equal(o.cargo.grain,500);}
  assert.equal(s.cities.flatMap(c=>c.units).filter(u=>u.id===units[0].id).length,0);restore(s);
 }
 assert.equal(o.location,destination.id);assert.equal(o.destination,null);
});
for(const [limit,officerId,newWounded,reserveRoom] of [
 ['opening pool without the trait','jia',2600,4000],
 ['treatment amount','person-529',2600,4000],
 ['reserve space','person-529',2600,800],
 ['actual new wounded','person-529',600,4000],
])test(`healing remainder respects the ${limit} when new wounded enter the city`,()=>{
 const {s,c,units:[healer]}=setup([officerId]);
 const first=c.units.find(u=>u.id==='cao'),later=c.units.find(u=>u.id==='dun');
 // A recent food shortage leaves two funded natural treatment days before
 // completion. One clinic cannot clear this pool in those two days.
 c.hunger=workDuration(ACTIONS.heal.days,workProfile(workTraitIds(healer),ACTIONS.heal))-1.5;
 const firstTroops=first.troops,laterTroops=later.troops,openingWounded=500;
 c.manpower=ECONOMY_RULES.capacity.manpowerMax-reserveRoom-openingWounded;
 first.troops-=openingWounded;
 first.wounded+=openingWounded;
 assert.equal(admitCityWounded(c,[first]),openingWounded);
 only(c,'technology',['heal']);
 assert.equal(assignDomestic(s,c.id,'technology',officerId),null);
 const openingGold=c.gold,openingGrain=c.grain;
 beginDomesticTurn(s);
 const {action}=assignmentFor(s,officerId);
 assert.equal(action.key,'heal');
 assert.equal(action.poolWounded,openingWounded);
 assert.equal(c.gold,openingGold-ACTIONS.heal.cost);
 assert.equal(c.grain,openingGrain);
 // A newly finished clinic changes the recovery forecast after work starts.
 c.clinic++;initializeBuildingDurability(c);

 // Admit the second unit's wounded after daily supply on the final workday.
 // Natural recovery has already transferred the entire opening pool to reserves.
 days(s,action.remaining-1);
 advanceCampaignStep(s);
 assert.equal(action.remaining,1);
 assert.equal(c.wounded,0);
 assert.equal(ECONOMY_RULES.capacity.manpowerMax-c.manpower,reserveRoom);
 const reserve=c.manpower,grain=c.grain;
 later.troops-=newWounded;
 later.wounded+=newWounded;
 assert.equal(admitCityWounded(c,[later]),newWounded);
 assert.equal(c.wounded,newWounded);
 const copy=restore(s);
 days(s,1);
 days(copy,1);

 const receipt=s.campaign.domestic.events.find(e=>e.actionId===action.id&&e.phase==='complete').result;
 assert.equal(receipt.factor,1);
 const quantity=workQuantity(receipt.factor,workProfile(action.traitIds,ACTIONS.heal));
 const treatment=Math.floor(ACTIONS.heal.value*economicWorkScale(healer.intellect)*quantity);
 const actual=c.manpower-reserve;
 if(officerId==='jia')assert.equal(actual,openingWounded);
 else {
  assert.ok(treatment>800&&treatment<2600,'the fixture exercises each treatment limit separately');
  assert.equal(actual,Math.min(treatment,reserveRoom,newWounded));
  assert.ok(actual>openingWounded);
 }
 assert.equal(receipt.actual,actual);
 assert.equal(c.wounded,newWounded-actual);
 assert.deepEqual([first.troops,later.troops],[firstTroops-openingWounded,laterTroops-newWounded]);
 assert.deepEqual([first.wounded,later.wounded],[0,0]);
 assert.equal(receipt.spent,ACTIONS.heal.cost);
 assert.equal(c.gold,openingGold-ACTIONS.heal.cost);
 assert.equal(c.grain,grain-200);
 assert.equal(serializeCampaign(s),serializeCampaign(copy));
});
test('research continuation starts the next paid timed project and waiting orders suppress chains',()=>{
 let verified=false;for(let seed=1;seed<12&&!verified;seed++){
  const {s,c}=setup(['person-509'],seed);only(c,'technology',['research']);assignDomestic(s,c.id,'technology','person-509');beginDomesticTurn(s);const a=assignmentFor(s,'person-509'),first=a.action.targetId;
  const waiting=structuredClone(s);assert.ok(requestStrategicOrder(waiting,{kind:'dismiss',cityId:c.id,officerIds:['person-509']},'after').queued);days(s,10);days(waiting,10);assert.equal(assignmentFor(waiting,'person-509'),undefined);
  if(c.domestic.techs.includes(first)&&a.action?.key==='research'&&a.action.targetId!==first){verified=true;assert.equal(a.action.cost,TECHS[a.action.targetId].cost);assert.ok(a.action.remaining>0);assert.ok(c.domestic.research.progress<100);restore(s);}
 }assert.ok(verified);
});

test('shared task ranking values farming only while the required troops are actually present',()=>{
 const {s,c,units}=setup(['person-482']);only(c,'agriculture',['cultivate']);assignDomestic(s,c.id,'agriculture','person-482');const a=assignmentFor(s,'person-482');
 c.grain=grainCapacity(c)-ECONOMY_RULES.capacity.grainHeadroom;syncResourceTotals(s);
 assert.ok(!actionCandidates(s,a).some(x=>x.key==='cultivate'),'a stocked city can leave room for deliveries');
 c.grain=10000;syncResourceTotals(s);
 const armed=actionCandidates(s,a).find(x=>ACTIONS[x.key].kind==='grain');assert.ok(armed);for(const u of c.units)u.troops=0;const unarmed=actionCandidates(s,a).find(x=>x.key===armed.key);assert.ok(unarmed);assert.ok(armed.score>unarmed.score);assert.equal(armed.chance,unarmed.chance);
});

