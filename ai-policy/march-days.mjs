import {chosenRoad,movementPoints,roadDistance} from '../strategic-movement.mjs';
import {armyStrategicTrait} from '../strategic-traits.mjs';
import {diplomaticPassage,diplomaticProtection,factionsHostile} from '../diplomacy-relations.mjs';
import {mapNode,isJunction} from '../road-network.mjs';
import {STRATEGIC_PLANNING_RULES as RULES} from '../data/design/strategic-planning-rules.mjs';

const limit=RULES.recovery.maximumForecastDays;

// Supply is settled before movement. Each sample is the day-opening position,
// including the actual road and progress on an unfinished first leg.
export function marchDays(view,army,day,objective=null,{prospective=false}={}){
 let current={...army},positions=[];
 while(current.route.length&&positions.length<limit){
  const next=current.route[0],node=mapNode(view,next),last=next===objective&&current.route.length===1;
  // Before choosing a war we can cost its final approach. This exception
  // never opens a transit city and never applies to an army on the move.
  if(last&&prospective&&node&&(diplomaticProtection(view,current.faction,node.owner)
   ||diplomaticProtection(view,node.owner,current.faction)))break;
  if(!node||!isJunction(view,next)&&node.owner!==current.faction&&
   !(last&&(prospective||node.owner==='neutral'||factionsHostile(view,current.faction,node.owner)))&&
   !diplomaticPassage(view,current.faction,next,'military',null,current))break;
  const travel=current.travel,road=chosenRoad(view,current.location,next,travel?(travel.road||'main'):current.roadPolicy);
  if(!road||travel&&travel.to!==next)break;
  positions.push(current);
  const moving={...current,hunger:Math.max(0,current.hunger-1)};
  if(current.cooldownDay>day+positions.length-1){current=moving;continue;}
  const length=roadDistance(view,current.location,next),before=travel?.progress||0;
  moving.travel={from:current.location,to:next,road:road.id,terrain:road.terrain,progress:before};
  const speed=movementPoints(moving);
  if(!(speed>0))break;
  const progress=Math.min(length,Math.round((before+speed*length/road.cost)*1000)/1000);
  if(progress<=before&&before<length)break;
  if(moving.marchMode==='forced'&&progress>before){
   const rule=armyStrategicTrait(moving,'forcedMarch')?.strategic;
   if(rule&&moving.morale>=rule.minimum&&!moving.hunger)moving.morale=Math.max(0,moving.morale-rule.morale);
   if(!rule||moving.morale<rule.minimum||moving.hunger>0)moving.marchMode='normal';
  }
  if(progress>=length){
   moving.location=next;moving.travel=null;moving.route=current.route.slice(1);
  }else moving.travel.progress=progress;
  current=moving;
 }
 return {positions,end:current,arrived:!current.route.length};
}
