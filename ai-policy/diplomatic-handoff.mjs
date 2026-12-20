import {servingPeople} from '../serving-people.mjs';
import {dismissDiplomat} from '../diplomatic-operations.mjs';
import {isAIControlled} from '../player-faction.mjs';
import {staffingOfficer} from '../strategic-staffing.mjs';
import {defendingDiplomaticPost} from './task-ledger.mjs';

export function availableForDiplomaticMission(s,unit){
 // Arrival starts the promised domestic work. Only its owning task can release the officer.
 return !unit.mission&&!unit.scouting&&!staffingOfficer(s,unit.id);
}

// A defender may return to another surviving city after losing its old home.
// An idle embassy is then a stale appointment, not permission to depart from
// the lost location. Close it through the shared command; ordinary diplomacy
// may choose a new real resident during this same planning boundary.
export function reconcileDiplomaticOrigins(s){
 const people=servingPeople(s);
 for(const a of [...s.campaign.diplomacy.assignments]){
  const o=people.get(a.officerId);
  if(!o||o.unit.mission)continue;
  // A retreat keeps its origin as the army's location until the first road
  // segment ends. Both sides lose the idle posting once home defense ends.
  if(!a.projectId&&o.army){
   if(!defendingDiplomaticPost(s,o.army,a.homeCity))dismissDiplomat(s,a.officerId,{faction:a.faction,scheduled:true});
   continue;
  }
  if(!isAIControlled(s,a.faction))continue;
  const project=a.projectId&&[...s.campaign.diplomacy.proposals,...s.campaign.diplomacy.contracts].find(p=>p.id===a.projectId);
  const endedProject=a.projectId&&(!project||!['outbound','negotiating','pending','approved','signed'].includes(project.status));
  if(endedProject||!a.projectId&&(o.destination||o.location!==a.homeCity))dismissDiplomat(s,a.officerId,{faction:a.faction,scheduled:true});
 }
}
