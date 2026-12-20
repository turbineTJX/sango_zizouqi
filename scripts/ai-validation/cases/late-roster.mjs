import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// One funded base and the same defended target. Eleven ordinary teams cannot
// form two complete columns, but can still send a single army and keep a guard.
export async function exercise({source}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {planningFront}=await load('tests/helpers/strategic-planning.mjs');
 const {planStrategicAI}=await load('strategic-ai.mjs');
 const {gateDurability}=await load('building-durability.mjs');
 const {makeOfficer}=await load('engine.mjs');
 const {OFFICER_BY_ID}=await load('officer-catalog.mjs');
 const {initializeVision}=await load('strategic-vision.mjs');

 function review(count,grain=45000){
  const {s,home,target}=planningFront();
  const ids=Object.keys(OFFICER_BY_ID).filter(id=>!target.units.some(u=>u.id===id)).slice(0,count);
  home.units=ids.map((id,i)=>({...makeOfficer(id,3000,i,5),homeCity:home.id}));
  Object.assign(home,{gold:20000,grain,granary:5,manpower:28000});
  gateDurability(home).hp=gateDurability(home).maxHp;
  initializeVision(s);
  planStrategicAI(s);
  const armies=s.armies.filter(a=>a.faction===home.owner&&!a.disbanded);
  const plan=s.campaign.ai.plans.find(p=>p.faction===home.owner&&p.target===target.id);
  const stationed=home.units,roster=[...stationed,...armies.flatMap(a=>a.units)];
  return {
   single:armies.length===1&&armies[0].target===target.id&&armies[0].units.length>=6&&armies[0].units.length<=10&&!plan?.columns,
   joint:plan?.columns?.length===2&&plan.columns.every(col=>col.officerIds.length===6)&&
    new Set(plan.columns.flatMap(col=>col.officerIds)).size===12&&armies.some(a=>a.target===target.id),
   stayed:stationed.length,
   accounted:roster.length===count&&ids.every(id=>roster.some(u=>u.id===id&&u.troops===3000))&&home.manpower===28000,
   paid:armies.every(a=>a.supply===a.units.length*900)&&grain-home.grain===armies.reduce((sum,a)=>sum+a.supply,0),
   held:!armies.some(a=>a.target===target.id)
  };
 }

 const ten=review(10),eleven=review(11),twelve=review(12);
 return {
  tenCanDepart:ten.single,
  eleventhOfficerDoesNotBlockDeparture:eleven.single&&eleven.stayed>0,
  twelveCanCoordinate:twelve.joint,
  realTroopsOnly:[ten,eleven,twelve].every(r=>r.accounted),
  provisionsDebitedOnce:[ten,eleven,twelve].every(r=>r.paid),
  insufficientFoodStopsDeparture:review(11,3000).held
 };
}
