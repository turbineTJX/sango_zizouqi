import {watchOfficers} from './war-recovery.mjs';
import {scoutAssignment} from './scouting-state.mjs';
import {cityPersonnel} from './city-personnel.mjs';
import {plannedOfficer} from './strategic-intent.mjs';
import {diplomaticAssignment} from './diplomacy-relations.mjs';
import {DIRECTIONS} from './domestic-designs.mjs';
import {playerFaction} from './player-faction.mjs';

export function cityStaffStatus(s,c){
 const people=cityPersonnel(s,c.id).filter(o=>o.faction===c.owner&&!o.unit.mission),ids=new Set(people.map(o=>o.unit.id));
 const assignments=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id&&ids.has(a.officerId));
 const assigned=new Set(assignments.map(a=>a.officerId)),directions=new Set(assignments.map(a=>a.direction));
 const watch=new Set(c.owner===playerFaction(s)?watchOfficers(c,s).map(u=>u.id):[]);
 const idle=people.filter(o=>!watch.has(o.unit.id)&&!o.unit.scouting&&!assigned.has(o.unit.id)&&!diplomaticAssignment(s,o.unit.id)&&o.unit.id!==c.governor&&!o.army&&!plannedOfficer(s,o.unit.id)
  &&!s.campaign.domestic.orders.some(q=>q.officerIds.includes(o.unit.id))&&!s.campaign.diplomacy.orders.some(q=>q.officerIds.includes(o.unit.id)));
 return {filled:directions.size,total:Object.keys(DIRECTIONS).length,missing:Object.keys(DIRECTIONS).filter(k=>!directions.has(k)).map(k=>DIRECTIONS[k]),idle,governor:people.find(o=>o.unit.id===c.governor)?.unit,working:assignments.filter(a=>a.action&&!a.action.paused).length+people.filter(o=>{const t=scoutAssignment(s,o.unit.id);return t&&!t.paused;}).length};
}
