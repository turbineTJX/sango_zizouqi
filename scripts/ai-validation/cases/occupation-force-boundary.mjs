import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {exercise as checkOccupiedCity} from './captured-city-defense.mjs';

export async function exercise({source,save}) {
 const load=file=>import(pathToFileURL(join(source,file)));
 const {concentratedFront}=await load('tests/helpers/strategic-concentration.mjs');
 const {planStrategicAI,initializeStrategicAI,validateStrategicAI}=await load('strategic-ai.mjs');
 // The former repair's entire set of occupation checks must still pass.
 // Both cases load their game modules from the supplied frozen source.
 const checks=await checkOccupiedCity({source,save});
 for(const day of [601,201]){
  const {s,home,target}=concentratedFront({oneDepot:true});
  if(s.campaign.day!==day){
   s.campaign.day=day;s.turn=Math.floor((day-1)/10)+1;initializeStrategicAI(s);
  }
  const grain=home.grain;
  planStrategicAI(s);
  const plan=s.campaign.ai.plans.find(p=>p.faction===home.owner&&p.target===target.id);
  const armies=s.armies.filter(a=>a.faction===home.owner&&a.target===target.id);
  const columns=plan?.columns||[],assigned=columns.flatMap(c=>c.officerIds);
  const departed=armies.flatMap(a=>a.units.map(u=>u.id));
  checks['day'+day+'SixUnitJointColumns']=plan?.columnUnits===6&&columns.length>=2
   &&columns.every(c=>c.officerIds.length===6)&&armies.length>=2&&armies.every(a=>a.units.length===6);
  checks['day'+day+'SeparateRealForces']=!!plan&&['assemble','attack'].includes(plan.phase)
   &&plan.officerIds.length>10&&plan.origins.length===1&&plan.origins[0].cityId===home.id
   &&assigned.length===plan.officerIds.length&&new Set(assigned).size===assigned.length
   &&plan.officerIds.every(id=>assigned.includes(id))&&armies.length>=2&&departed.length===new Set(departed).size
   &&armies.every(a=>a.homeCity===home.id&&columns.some(c=>c.officerIds.length===a.units.length&&a.units.every(u=>c.officerIds.includes(u.id))));
  checks['day'+day+'RealDepartureGrain']=armies.length>0&&grain-home.grain===armies.reduce((n,a)=>n+a.supply,0);
  validateStrategicAI(s);
 }
 return checks;
}
