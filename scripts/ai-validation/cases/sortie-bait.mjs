import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Isolate a visible road detachment. The same real home and rear roster
// supplies each branch, with no changes to combat or to the enemy's orders.
export async function exercise({source}){
 const load=file=>import(pathToFileURL(join(source,file)));
 const {macroDefenseScene}=await load('tests/helpers/macro-defense.mjs');
 const {planStrategicAI,validateStrategicAI}=await load('strategic-ai.mjs');
 const {updateVision}=await load('strategic-vision.mjs');
 const {strategicPower}=await load('ai-policy/force-assessment.mjs');
 const {occupationRoster}=await load('ai-policy/faction-assessment.mjs');
 const {siegeDefensePlan}=await load('siege-defense.mjs');

 function review({s},day){
  s.campaign.phase='planning';s.campaign.day=day;s.turn=Math.floor((day-1)/10)+1;
  updateVision(s);planStrategicAI(s);validateStrategicAI(s);
 }
 function scene({extra=0,reserves=0,enemyMen=1000}={}){
  const f=macroDefenseScene({junction:true,localMen:4500,enemyMen,reserves});
  for(const u of f.rear.units.splice(0,extra)){u.homeCity=f.home.id;f.home.units.push(u);}
  review(f,1);
  return f;
 }
 const guards=({s,home,node})=>s.armies.filter(a=>a.faction===home.owner&&!a.disbanded&&a.target===node.id);
 const missions=({s,home,node})=>s.campaign.ai.supports.filter(q=>q.faction===home.owner&&q.kind==='guard'&&q.target===node.id);
 const stationed=({s,home})=>occupationRoster(s,home).some(u=>!u.scouting&&u.troops>0);
 function proportionate(f,count){
  const armies=guards(f),[a]=armies;
  return armies.length===1&&a.homeCity===f.home.id&&a.units.length===count&&
   strategicPower(f.s,a)>=strategicPower(f.s,f.foe)*1.15;
 }
 const checks={};
 const bait=scene({extra:3});
 checks.oneUnitSufficesForBait=proportionate(bait,1);
 checks.homeRetainsActualDefenders=stationed(bait);
 const larger=scene({extra:3,enemyMen:6000});
 checks.strongerThreatDrawsTwoUnits=proportionate(larger,2)&&stationed(larger);

 const lone=scene();
 checks.noEmptyCityWithoutMuster=stationed(lone)&&guards(lone).length===0&&missions(lone).length===0;
 const reserve=scene({reserves:12000});
 checks.localMusterAllowsSortie=proportionate(reserve,1)&&siegeDefensePlan(reserve.s,reserve.home.id).men>0;
 const original=guards(reserve)[0],mission=missions(reserve)[0];
 const spare=reserve.rear.units.shift();spare.homeCity=reserve.home.id;reserve.home.units.push(spare);
 review(reserve,11);
 const remaining=missions(reserve);
 checks.noDuplicateGuard=!!original&&!!mission&&remaining.length===1&&remaining[0].id===mission.id&&
  remaining[0].officerIds.length===1&&remaining[0].officerIds[0]===original.units[0].id&&
  guards(reserve).length===1&&guards(reserve)[0].id===original.id;
 return checks;
}
