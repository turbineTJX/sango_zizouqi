import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Three branches share the same real waiting offensive. Move an actual enemy
// detachment from its city and let the normal turn boundary decide its effect.
export async function exercise({source}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {planningFront}=await load('tests/helpers/strategic-planning.mjs');
 const {fieldFromCity}=await load('tests/helpers/field-campaign.mjs');
 const {makeOfficer}=await load('engine.mjs');
 const {requestFactionOrder}=await load('strategic-orders.mjs');
 const {planStrategicAI}=await load('strategic-ai.mjs');
 const {updateVision}=await load('strategic-vision.mjs');
 const {advancePersonnel}=await load('personnel-movement.mjs');
 const {s,home,rear,target}=planningFront();
 home.grain=2500;
 const courier={...makeOfficer('gao',0,0,3),homeCity:rear.id};
 s.campaign.domestic.people=s.campaign.domestic.people.filter(p=>p.id!==courier.id);
 s.campaign.idle.push({unit:courier,faction:'yuan',location:rear.id,destination:null,remainingDays:0});
 const shipment=requestFactionOrder(s,'yuan',{kind:'transfer',cityId:rear.id,officerIds:[courier.id],target:home.id,cargo:{gold:0,grain:6000,manpower:0},route:[home.id],safeOnly:true},'now');
 planStrategicAI(s);
 const plan=s.campaign.ai.plans.find(p=>p.faction==='yuan');
 const checks={preparing:!!shipment.applied&&plan?.phase==='prepare'&&plan.officerIds.length===5};
 if(!checks.preparing)throw Error('Expected five units waiting for a real grain delivery');
 function review(world,day){
  world.campaign.phase='planning';world.campaign.day=day;world.turn=Math.floor((day-1)/10)+1;
  updateVision(world);planStrategicAI(world);
 }
 function branch(men,{aidDistance=null}={}){
  const world=structuredClone(s),p=world.campaign.ai.plans.find(p=>p.id===plan.id);
  if(men){
   const count=men===18000?3:men===6000?2:1;
   const ids=target.units.slice(-count).map(u=>u.id);
   const foe=fieldFromCity(world,target.id,{ids,target:home.id});
   foe.units.forEach(u=>u.troops=men/ids.length);
   foe.travel={from:target.id,to:home.id,road:'main',progress:0};
  }
  if(aidDistance!==null){
   const depot=world.cities.find(c=>c.id===rear.id);
   const ids=['person-637','person-72'];
   for(const id of ids)depot.units.push({...makeOfficer(id,4500,0,3),homeCity:rear.id});
   world.campaign.domestic.people=world.campaign.domestic.people.filter(p=>!ids.includes(p.id));
   const aid=fieldFromCity(world,rear.id,{ids,target:home.id});
   world.roadSegments[[rear.id,home.id].sort().join(':')].distance=aidDistance;
   world.roadSegments[[target.id,home.id].sort().join(':')].distance=50;
   aid.travel={from:rear.id,to:home.id,road:'main',progress:0};
  }
  review(world,2);
  if(p.phase!=='prepare')throw Error('A mid-turn observation changed the plan');
  review(world,11);
  return {world,p};
 }
 checks.quietPreparation=branch(0).p.phase==='prepare';
 const small=branch(1000);
 checks.smallThreatKeepsRoster=small.p.phase==='prepare'&&JSON.stringify(small.p.officerIds)===JSON.stringify(plan.officerIds);
 // Repeat the same observation after the reserved grain genuinely arrives.
 const transport=small.world.campaign.idle.find(o=>o.unit.id===courier.id);
 for(let day=0;day<10&&transport.destination;day++)advancePersonnel(small.world,transport);
 review(small.world,21);
 checks.smallThreatAllowsDeparture=small.p.phase==='attack'&&small.world.armies.some(a=>a.faction==='yuan'&&a.target===target.id&&a.units.some(u=>plan.officerIds.includes(u.id)));
 checks.largeThreatReleasesPlan=branch(18000).p.phase==='cancelled';
 const timely=branch(6000,{aidDistance:1});
 checks.timelyAidPreservesPlan=timely.p.phase==='prepare'&&timely.world.armies.some(a=>a.faction==='yuan'&&a.homeCity===rear.id&&a.target===home.id);
 checks.lateAidCannotReplaceDefenders=branch(6000,{aidDistance:400}).p.phase==='cancelled';
 return checks;
}
