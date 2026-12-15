import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {ACTIONS,actionCandidates,assignDomestic,assignmentFor,beginDomesticTurn,cancelDomestic,cityFoodReserve,finishDomesticDay} from '../domestic.mjs';
import {advanceDiplomacy,validateDiplomacy,diplomaticAIPlan,diplomaticOfficerCandidates} from '../diplomacy.mjs';
import {prepareEnemyDomestic} from '../talent-lifecycle.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {cityNeedsAgriculture,cityRecurringIncome} from '../economy.mjs';
import {localBuildingLimit,productiveBuildingLevel} from '../metropolitan-areas.mjs';
import {campaignBattleBuildings,writeBattleBuildingDamage} from '../building-durability.mjs';

test('a small AI roster assigns a farmer before filling optional departments',()=>{
 const s=newCampaign(417,'all-heroes-251'),c=s.cities.find(c=>c.id==='wan'),other=s.cities.find(x=>x.owner==='cao');
 const retained=new Set(['person-61','person-204','person-416']);
 for(const o of s.campaign.idle.filter(o=>o.location===c.id&&!retained.has(o.unit.id))){o.location=other.id;o.faction=other.owner;}
 c.units.forEach(u=>u.troops=4500);c.governor='person-416';c.farm=0;assert.ok(cityNeedsAgriculture(s,c));
 assert.equal(cityPersonnel(s,c.id).length,3);prepareEnemyDomestic(s);
 assert.ok(s.campaign.domestic.assignments.some(a=>a.cityId===c.id&&a.direction==='agriculture'));
});
test('AI diplomacy leaves the last necessary resident farmer at work while explicit player choices remain available',()=>{
 const s=newCampaign(417,'guandu-200'),q=diplomaticAIPlan(s,'yuan')[0];assert.ok(q);
 const c=s.cities.find(c=>cityPersonnel(s,c.id).some(o=>o.unit.id===q.officerId));c.farm=0;
 assert.equal(assignDomestic(s,c.id,'agriculture',q.officerId,{scheduled:true,faction:'yuan'}),null);
 assert.ok(diplomaticOfficerCandidates(s,'yuan',q.direction).some(o=>o.unit.id===q.officerId));
 assert.ok(!diplomaticAIPlan(s,'yuan').some(p=>p.officerId===q.officerId));
 // Vary farm capacity while keeping the city's available defenders in place.
 c.farm=localBuildingLimit(s,c,'farm');assert.ok(!cityNeedsAgriculture(s,c));assert.ok(diplomaticAIPlan(s,'yuan').some(p=>p.officerId===q.officerId));
});
test('food staffing forecasts domestic full-capacity replenishment beyond the strategic 4500 target',()=>{
 const s=newCampaign(417,'coalition-190'),c=s.cities.find(c=>c.id==='chenliu');c.farm=2;
 assert.equal(c.units.length,6);
 // Six ordinary 4500-person units fit these fields, but the actual officers'
 // legal full-capacity units do not. Existing money and grain remain plentiful.
 assert.ok(c.grain>10000);assert.ok(cityRecurringIncome(s,c).grain>=6*4500/100*10);assert.ok(cityNeedsAgriculture(s,c));
 c.farm=3;assert.ok(!cityNeedsAgriculture(s,c),'the current stronger fields can sustain full-capacity replenishment');
});

function agricultureFixture(){
 const s=newCampaign(417,'warlords-194'),c=s.cities.find(c=>c.id==='town-2'),o=s.campaign.idle.find(o=>o.faction==='force-12'&&o.location===c.id&&!c.governor?.includes(o.unit.id));
 assert.ok(o);c.gold=10000;
 return {s,c,a:{cityId:c.id,direction:'agriculture',officerId:o.unit.id,lastKey:null,failures:0}};
}
test('a resolved disaster does not occupy the sole farmer again',()=>{
 const {s,c,a}=agricultureFixture();c.domestic.opportunities=[{kind:'disaster',expires:20,amount:600,saved:1},{kind:'mold',expires:20,amount:600,saved:1}];
 assert.ok(!actionCandidates(s,a).some(x=>['harvest','store'].includes(x.key)));
});
test('food below the work buffer makes cashless food production precede expansion and minor rescues',()=>{
 const {s,c,a}=agricultureFixture();c.grain=cityFoodReserve(s,c,10);c.domestic.opportunities=[{kind:'disaster',expires:20,amount:100,saved:0}];
 const choices=actionCandidates(s,a),good=choices.filter(x=>x.score>=choices[0].score-14);
 assert.equal(choices[0].key,'cultivate');assert.ok(good.every(x=>['cultivate','buy'].includes(x.key)),JSON.stringify(good));
});
test('natural field and warehouse losses justify paid work only when the city needs the saved grain',()=>{
 const cases=[
  [2,'surplus',null,600],[16,'surplus',null,600],
  [2,'damaged','irrigate',600],[5,'damaged','harvest',600],
  [16,'damaged','irrigate',600],[50,'damaged','store',330],
  [90,'damaged','store',0],[121,'damaged','harvest',0],
  [90,'untreated','store',600],[121,'untreated','harvest',600]
 ];
 for(const [seed,mode,firstAction,expectedLoss] of cases){
  const s=newCampaign(seed),c=s.cities.find(t=>t.id==='xuchang');
  if(mode!=='surplus'){
   c.grain=8000;
   const field=campaignBattleBuildings(s,c.id,1).find(b=>b.kind==='farm'&&b.source.cityId===c.id);
   assert.equal(c.farm,1);assert.equal(field.hp,field.maxHp);field.hp=0;
   assert.equal(writeBattleBuildingDamage(s,{buildings:[field]}).length,1);
   assert.equal(productiveBuildingLevel(s,c,'farm'),0);
  }
  assert.equal(assignDomestic(s,c.id,'commerce','dun'),null);
  assert.equal(assignDomestic(s,c.id,'agriculture','liao'),null);beginExecution(s);
  const a=assignmentFor(s,'liao'),event=c.domestic.opportunities.find(e=>['disaster','mold'].includes(e.kind));
  assert.equal(event.amount,600);assert.equal(event.expires,20);
  const key=event.kind==='disaster'?'harvest':'store',cost=key==='harvest'?40:30;
  assert.equal(a.action?.key??null,firstAction);
  if(mode==='surplus')assert.ok(!actionCandidates(s,a).some(x=>x.key===key));
  if(firstAction===key){assert.equal(a.action.cost,cost);assert.equal(a.action.remaining,5);}
  if(mode==='untreated')cancelDomestic(s,'liao','灾损对照');
  validateCampaign(JSON.parse(serializeCampaign(s)));
  for(let i=0;i<20;i++){
   if(s.campaign.phase==='planning')beginExecution(s);
   advanceCampaignDay(s);
   if([6,11,21].includes(s.campaign.day))validateCampaign(JSON.parse(serializeCampaign(s)));
   if(s.campaign.day===6&&mode==='damaged'&&firstAction===key){
    const work=s.campaign.activity.nodes.find(n=>n.officerId==='liao'&&n.key===key&&['complete','failure'].includes(n.phase));
    assert.equal(work.result.spent,cost);assert.equal(work.result.actual,0);
   }
  }
  const loss=s.campaign.activity.nodes.find(n=>n.cityId===c.id&&n.day===event.expires&&n.phase==='event'&&n.result.loss!==undefined);
  assert.equal(loss.result.loss,expectedLoss);
 }
});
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
test('reused couriers credit only their current contract and cargo resource',()=>{
 const s=newCampaign(417,'guandu-200'),d=s.campaign.diplomacy,from=s.cities.find(c=>c.owner==='yuan'),to=s.cities.find(c=>c.owner==='sunce'),o=s.campaign.idle.find(o=>o.faction==='yuan'&&!o.unit.troops&&!o.unit.wounded);
 assert.ok(o);d.lastAIReview=1;d.nextId=3;d.assignments=[];
 const clause=(id,kind,fromFaction,toFaction,extra={})=>({id,kind,from:fromFaction,to:toFaction,status:'active',effectiveDay:1,untilDay:91,delivered:0,remaining:0,...extra});
 const contract=(id,clauses)=>{const sites={yuan:from.id,sunce:to.id},approved=clauses.map(({status,effectiveDay,untilDay,delivered,remaining,carrierId,...terms})=>terms),signedTerms=JSON.stringify({version:1,sites,clauses:approved});return {id,version:1,factions:['yuan','sunce'],officerId:o.unit.id,direction:'commerce',goal:'sellGrain',sites,status:'signed',clauses,createdDay:1,expiresDay:21,signedDay:1,meritAwards:{effective:null,fulfilled:null},deadline:91,signedTerms,approvals:{yuan:{version:1,day:1,controller:'ai',terms:signedTerms},sunce:{version:1,day:1,controller:'ai',terms:signedTerms}},progress:5,workDays:5,escrow:[],receivers:{}};};
 const oldCargo=clause(1,'grain','yuan','sunce',{status:'done',untilDay:null,amount:700,delivered:700,carrierId:o.unit.id});
 const old=contract(1,[oldCargo,clause(2,'tradePass','sunce','yuan')]);
 const newCargo=clause(1,'grain','yuan','sunce',{status:'waiting',untilDay:null,amount:3000,remaining:3000,carrierId:o.unit.id});
 const current=contract(2,[newCargo,clause(2,'tradePass','sunce','yuan')]);d.contracts=[old,current];
 from.grain-=3000;to.grain=1000;
 o.unit.mission={type:'diplomacy',projectId:2,clauseId:1,faction:'yuan',homeCity:from.id,targetCity:to.id,location:to.id,route:[],progress:0,lastDay:0,phase:'work',purpose:'cargo',cancelled:false,workDone:false,cargo:{kind:'grain',amount:3000}};
 validateDiplomacy(s);advanceDiplomacy(s);
 assert.equal(to.grain,4000);assert.equal(oldCargo.delivered,700);assert.equal(newCargo.delivered,3000);assert.equal(newCargo.remaining,0);validateDiplomacy(s);
});
