import {playerFaction,playerHome} from './player-faction.mjs';
import {cityIntelligence,withIntelligenceQueries} from './strategic-vision.mjs';
import {scoutCandidates,scoutTargets,scoutJourney,scoutRoute,scoutAssignments} from './scouting.mjs';
import {scoutMethod} from './appointment-methods.mjs';
import {freshScoutSite,scoutVisits} from './city-opportunities.mjs';
import {besieged} from './domestic-state.mjs';
import {nextCampaignPlanningDay} from './campaign-calendar.mjs';

// Keep a frontier, a short trip and another alternative in view. Only public
// geography and our observations can affect the shortlist, even its ordering.
export function scoutDestinations(s,city,targets=scoutTargets(s,city.id)){
 const faction=playerFaction(s);
 const assigned=new Set(scoutAssignments(s).filter(t=>t.faction===faction).map(t=>t.targetCity));
 const options=withIntelligenceQueries(s,()=>targets.flatMap(target=>{
  if(assigned.has(target.id))return [];
  const trip=scoutJourney(s,city.id,scoutRoute(s,city.id,target.id));
  if(!trip||trip.gold>city.gold)return [];
  const unknown=!!target.units&&cityIntelligence(s,target.id).day===null;
  const arrival=s.campaign.day+trip.days-1;
  const fresh=freshScoutSite(s,faction,target.id,arrival);
  const thisTurn=arrival<nextCampaignPlanningDay(s.campaign.day);
  return [{city,target,unknown,fresh,thisTurn,...trip}];
 }));
 options.sort((a,b)=>Number(b.fresh)-Number(a.fresh)||a.days-b.days||a.target.id.localeCompare(b.target.id));
 const frontier=options.find(o=>o.unknown);
 const short=options.find(o=>o.fresh&&o.thisTurn);
 const first=frontier?.thisTurn?frontier:short||frontier||options[0];
 const second=frontier&&frontier!==first?frontier:options.find(o=>o!==first);
 const rest=options.filter(o=>o!==first&&o!==second);
 return [first,second,rest.find(o=>o.unknown)||rest.find(o=>o.target.units)||rest[0]].filter(Boolean);
}

export function scoutOrigins(s){
 const own=playerFaction(s),home=playerHome(s);
 return withIntelligenceQueries(s,()=>s.cities.flatMap(city=>{
  if(city.owner!==own||besieged(s,city.id))return [];
  const idle=scoutCandidates(s,city.id).length;
  if(!idle&&!scoutCandidates(s,city.id,own,{reassign:true}).length)return [];
  const best=scoutDestinations(s,city)[0];
  return best?[{...best,idle}]:[];
 }).sort((a,b)=>Number(!a.idle)-Number(!b.idle)||Number(b.thisTurn&&b.fresh)-Number(a.thisTurn&&a.fresh)||
  Number(b.city.id===home)-Number(a.city.id===home)||a.days-b.days||b.idle-a.idle).slice(0,3));
}

// Never offer a shortcut that would silently end a post. The full table
// remains available for comparing duties and explicitly changing assignments.
export function scoutOfficers(s,city){
 const officers=scoutCandidates(s,city.id).map(o=>o.unit);
 const best=method=>officers.filter(u=>scoutMethod(u)===method)
  .sort((a,b)=>scoutVisits(b)-scoutVisits(a)||b.intellect-a.intellect)[0];
 const choices=['both','site','road'].map(best).filter(Boolean);
 return [...new Set([...choices,...officers])].slice(0,3);
}
