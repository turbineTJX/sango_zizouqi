import {canRallyAt} from './army-rally.mjs';
import {roadDistance,movementPoints} from './strategic-movement.mjs';
import {MAX_ARMY_UNITS} from './troop-capacity.mjs';
import {CAMPAIGN_TIME,campaignTurn} from './campaign-calendar.mjs';
import {syncResourceTotals} from './city-resources.mjs';

// A day consists of a fixed number of real combat steps, never wall-clock time.
export const CAMPAIGN = Object.freeze({version:75, ...CAMPAIGN_TIME, maxUnits:MAX_ARMY_UNITS, maxArmies:200, supplyRange:180});
export const campaignArmy=(s,id)=>s.armies.find(a=>a.id===id);
export const roundCampaignValue=n=>Math.round(n*1000)/1000;
export const battleRecord=(s,id)=>s.campaign.battles.find(r=>r.id===id);
export const activeBattles=s=>s.campaign.battles.filter(r=>!r.settled);
export const isPlanning=s=>s.campaign.phase==='planning'&&!s.finished;
export const armyBattle=(s,id)=>s.campaign.battles.find(r=>!r.settled&&r.armyIds.includes(id));
// Initial campaign army splitting runs before domestic orders are initialized.
export const armyWaitingOrder=(s,id)=>s.campaign.domestic?.orders.find(q=>q.kind==='march'&&q.armyId===id);
export function canEditArmy(s,a,{scheduled=false}={}){
 return !!a&&!s.finished&&!a.disbanded&&!a.diplomaticTask&&!armyWaitingOrder(s,a.id)
  &&(scheduled||!s.campaign.allAI&&isPlanning(s))
  &&!a.travel&&!a.route.length&&!armyBattle(s,a.id)
  &&!activeBattles(s).some(r=>r.kind==='siege'&&r.cityId===a.location)
  &&canRallyAt(s,a.location,a.faction);
}
export const roadLength=roadDistance;
export const armyActionPoints=movementPoints;

export function syncResources(s){syncResourceTotals(s);s.turn=campaignTurn(s.campaign.day);}
