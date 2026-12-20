import {cityFoodRequirement} from './city-logistics.mjs';
import {canEquip} from './troop-equipment.mjs';
import {cityTroopUnlocked} from './city-technology.mjs';
import {mapNode} from './road-network.mjs';
import {campaignTurn} from './campaign-calendar.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {playerFaction} from './player-faction.mjs';
import {missionOfficer,residentOfficer} from './city-personnel.mjs';
import {TROOPS} from './unit-stats.mjs';
import {cityMilitary} from './city-military.mjs';
import {BUILDINGS,ACTIONS} from './domestic-designs.mjs';

export const actionName=(c,key)=>ACTIONS[key].kind==='build'?(c.project?.key===ACTIONS[key].value&&c.project.mode==='repair'?'修复':c[ACTIONS[key].value]?'扩建':'新建')+BUILDINGS[ACTIONS[key].value].name:ACTIONS[key].name;
export const domesticPriority=(s,faction=playerFaction(s))=>s.campaign.domestic.priorities[faction]||[];
export const town=mapNode;
export const day=s=>s.campaign.day;
export const turn=s=>campaignTurn(day(s));
export const besieged=(s,id)=>s.campaign.battles.some(r=>!r.settled&&r.kind==='siege'&&r.cityId===id);
const engaged=(s,id)=>s.campaign.battles.some(r=>!r.settled&&r.armyIds.includes(id));
export const localArmies=(s,c)=>s.armies.filter(a=>a.location===c.id&&a.faction===c.owner&&!a.travel&&!a.route.length&&!engaged(s,a.id)&&!a.disbanded);
export const domesticOfficer=(s,id)=>residentOfficer(s,id)||missionOfficer(s,id);
export const assignmentFor=(s,id)=>s.campaign.domestic.assignments.find(a=>a.officerId===id);
// Recruiters reserve food for existing soldiers and the new recruits, on both sides.
export const cityFoodReserve=(s,c,days=ECONOMY_RULES.ai.recruitReserveDays)=>{
 const m=cityMilitary(s,c);return Math.max(Math.ceil((m.troops/100+m.wounded/200)*days),cityFoodRequirement(s,c,days));
};
export const reservedMen=c=>c.domestic.reserved;
export const effect=(c,key,t)=>c.domestic.effects.filter(e=>e.key===key&&e.untilTurn>=t).reduce((sum,e)=>sum+e.amount,0);
export const canRefill=(c,u)=>canTrain(c,u.type)&&['siege','ship'].every(slot=>!u.equipment?.[slot]||canEquip(c,u.equipment[slot]));
export const canTrain=(c,type)=>TROOPS[type]?.category==='troop'&&cityTroopUnlocked(c,type);
export const pendingDomesticOrder=(s,id)=>s.campaign.domestic.orders.find(q=>q.officerIds.includes(id));
