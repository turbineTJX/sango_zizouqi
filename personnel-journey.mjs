import {MOVEMENT_RULES} from './data/design/movement-rules.mjs';
import {findCampaignRoute} from './campaign-routes.mjs';
import {roadCost,chosenRoad,movementPoints} from './strategic-movement.mjs';

export const PERSONNEL_SPEED=MOVEMENT_RULES.personnel.light;
// A common infantry formation is the reference for every convoy, regardless
// of its cargo, carried troop type, officer traits or empty cycle return.

export function transportSpeed(terrain='land'){
 const r=MOVEMENT_RULES.personnel.transport;
 return movementPoints({units:[{id:'transport-reference',type:r.troop,troops:1,leadership:r.leadership,equipment:{ship:r.ship}}],leader:'transport-reference',morale:r.morale,hunger:0,travel:{terrain}})*r.armySpeedFactor;
}
export const TRANSPORT_SPEED=transportSpeed();
export const isTransport=o=>!o.returningHome&&(!!o.destination||o.retreating)&&(o.journey?.transport||o.unit.troops>0||o.unit.wounded>0||o.cargo?.gold>0||o.cargo?.grain>0||o.cargo?.manpower>0||!!o.convoyCycle);
export const lightPersonnelSpeed=u=>PERSONNEL_SPEED;
export const personnelSpeed=(o,terrain='land')=>isTransport(o)?transportSpeed(terrain):lightPersonnelSpeed(o.unit);

export function currentPersonnelSpeed(s,o){const to=o.journey?.route[0];return personnelSpeed(o,to?chosenRoad(s,o.location,to)?.terrain:'land');}

export function startPersonnelJourney(s,o,path=null){
 if(isTransport(o)&&!o.retreating&&!o.returningHome&&o.convoyCycle?.leg!=='return'&&!o.meritTransport)o.meritTransport={id:`transport:${o.unit.id}:${s.campaign.day}:${s.campaign.activity?.nextSequence||0}`,source:o.location,target:o.relayDestination||o.destination,troopsCredited:false};
 const route=path||findCampaignRoute(s,o.location,o.destination,isTransport(o)?o.faction:null);
 o.journey={route:route||[],progress:0,blocked:route?'':'道路不通',...(isTransport(o)?{transport:true}:{})};
 updatePersonnelETA(s,o);
}
// Convoys use the army's one-leg-per-day rule and each road's actual terrain.
// Light personnel retain their continuous fast travel across road nodes.

export function personnelRouteDays(s,o,route,{progress=0,relay=null}={}){
 let from=o.location,cost=-progress,days=0;
 if(isTransport(o)){
  for(const to of route){const road=chosenRoad(s,from,to);if(!road)return Infinity;days+=Math.ceil(Math.max(0,road.cost-progress)/personnelSpeed(o,road.terrain));progress=0;from=to;}
  return days;
 }
 const speed=personnelSpeed(o);
 for(const to of route){cost+=roadCost(s,from,to);from=to;if(to===relay){days+=Math.ceil(cost/speed);cost=0;}}
 return days+Math.ceil(cost/speed);
}

export function remainingPersonnelDays(s,o){
 if(!o.journey||o.journey.blocked)return o.remainingDays;
 return Math.max(1,personnelRouteDays(s,o,o.journey.route,{progress:o.journey.progress}));
}

export function updatePersonnelETA(s,o){o.remainingDays=Math.max(1,personnelRouteDays(s,o,o.journey.route,{progress:o.journey.progress}));}

export function recallOfficerMission(s,unit){
 const m=unit.mission;if(!m)return;m.cancelled=true;if(m.phase==='return')return;
 const first=m.route[0],p=m.progress;
 m.phase='return';
 if(first&&p>0){const from=m.location;m.location=first;m.route=[from,...(findCampaignRoute(s,from,m.homeCity)||[])];m.progress=roadCost(s,first,from)-p;}
 else {m.route=findCampaignRoute(s,m.location,m.homeCity)||[];m.progress=0;}
}

export function returnOfficerMission(s,unit){const m=unit.mission;if(!m)return;m.workDone=true;m.phase='return';m.route=findCampaignRoute(s,m.location,m.homeCity)||[];m.progress=0;}
