import {supplyRoutingWorld,observedArmies} from '../strategic-vision.mjs';
import {factionsHostile} from '../diplomacy-relations.mjs';
import {cityRoads,isJunction} from '../road-network.mjs';
import {findCampaignRoute} from '../campaign-routes.mjs';
import {strategicPower,strategicArrivalDays as arrivalDays} from './force-assessment.mjs';
import {gateDurability} from '../building-durability.mjs';
import {ECONOMY_RULES} from '../data/design/economy-rules.mjs';
import {cityForce,cityForces} from '../city-units.mjs';
import {STRATEGIC_PLANNING_RULES as PLANNING} from '../data/design/strategic-planning-rules.mjs';
import {armyBattle as fighting} from '../campaign-state.mjs';

const OFFENSIVE=ECONOMY_RULES.ai.offensive;

export const requiredMacroDefensePower=enemyPower=>enemyPower*1.1;
// Even an intact gate needs someone to defend it.
export const requiredGarrisonPower=(c,enemyPower)=>Math.max(1,requiredMacroDefensePower(enemyPower)-gateDurability(c).hp/6);
// Public roads and the visible current leg only. Never inspect a hostile target
// or its remaining route, and never forecast a battle or a city's fall date.
export function macroDefenseThreats(s,c,{prospectiveFaction=null}={}){
 const rows=[];
 let view;
 for(const a of observedArmies(s,c.owner)){
  if(a.disbanded||!a.units.some(u=>u.troops>0)||!factionsHostile(s,a.faction,c.owner)&&a.faction!==prospectiveFaction)continue;
  view??=supplyRoutingWorld(s,c.owner);
  const battle=view.campaign.battles.find(b=>!b.settled&&b.armyIds.includes(a.id));
  if(battle){if(battle.cityId===c.id)rows.push({army:a,power:strategicPower(view,a),point:null});continue;}
  if(a.travel?.to===c.id){rows.push({army:a,power:strategicPower(view,a),point:isJunction(view,a.travel.from)?a.travel.from:null});continue;}
  if(!a.travel&&a.location===c.id){rows.push({army:a,power:strategicPower(view,a),point:null});continue;}
  const point=a.travel?.to||a.location;if(!isJunction(view,point))continue;
  const path=findCampaignRoute(view,c.id,point,c.owner);
  if(!path?.length||!path.every(id=>isJunction(view,id)))continue;
  if(a.travel&&(a.travel.from===c.id||path.includes(a.travel.from)))continue;
  rows.push({army:a,power:strategicPower(view,a),point});
 }
 return rows;
}
// An outgoing guard may meet a visible threat at a road node. The remaining
// home roster must still cover every other approaching force.
export function interceptedPower(s,c,target){
 return isJunction(s,target)?macroDefenseThreats(s,c).filter(r=>r.point===target).reduce((n,r)=>n+r.power,0):0;
}

export const STYLES=OFFENSIVE.styles;
const minimumEnemyReserve=Math.min(...Object.values(STYLES).map(p=>p.reserve));
export const style=(s,f)=>STYLES[s.campaign.ai?.factions[f]?.style||'balanced'];
export const neighbors=(s,id)=>cityRoads(s).flatMap(([a,b])=>a===id?[b]:b===id?[a]:[]);
export const forces=s=>[...s.armies.filter(a=>!a.disbanded),...cityForces(s)];
// Military assessments use observed positions; enemy orders remain private.
export function observeStrategicThreat(s,c,{prospectiveFaction=null}={}){
 // Threats need full observed units and ongoing battles, never the
 // personnel directory, contracts with officers or activity history.
 const view=supplyRoutingWorld(s,c.owner);
 const hostile=f=>factionsHostile(s,f,c.owner)||f===prospectiveFaction;
 const rows=macroDefenseThreats(view,c,{prospectiveFaction}).map(r=>({power:r.power,eta:arrivalDays(view,r.army,c.id)}));
 const adjacent=new Set(neighbors(s,c.id));
 // Only neighboring garrisons can contribute. Preserve field-before-city
 // order while avoiding construction of every garrison in the country.
 const local=view.armies.filter(a=>!a.disbanded&&!a.travel&&adjacent.has(a.location)&&hostile(a.faction));
 for(const town of view.cities)if(town.units.length&&adjacent.has(town.id)&&hostile(town.owner))local.push(cityForce(town));
 const nearby={};for(const a of local){
  // A road-network neighbor may be many weeks away through shared junctions.
  // Potential departures belong to the next review window. Actual incoming
  // armies above remain full threats regardless of their arrival date.
  if(arrivalDays(view,a,c.id)>PLANNING.assemblyDays)continue;
  // A city's entire garrison is not an expedition. Estimate the share which
  // could leave after keeping a reserve; observed field armies count in full.
  const power=strategicPower(view,a)*(a.cityForce?1-minimumEnemyReserve:1);nearby[a.faction]=(nearby[a.faction]||0)+power;
 }
 return {power:rows.reduce((n,x)=>n+x.power,0),eta:Math.min(Infinity,...rows.map(x=>x.eta)),nearby:Math.max(0,...Object.values(nearby))};
}
export function defenseObjective(s,c,t,defenseTarget=null){
 return Math.max(0,Math.max(0,t.power-interceptedPower(s,c,defenseTarget))*1.1,t.nearby*style(s,c.owner).reserve);
}
export function stationedArmies(s,c){
 return s.armies.filter(a=>a.faction===c.owner&&!a.disbanded&&!a.travel&&!a.route.length&&a.location===c.id&&!fighting(s,a.id));
}
export function reserveNeed(s,c,t=observeStrategicThreat(s,c),defenseTarget=null){
 const stationed=stationedArmies(s,c).reduce((n,a)=>n+strategicPower(s,a),0);
 const objective=defenseObjective(s,c,t,defenseTarget),afterWalls=objective-gateDurability(c).hp/6;
 if(t.power>interceptedPower(s,c,defenseTarget))return Math.max(1,afterWalls)-(c.garrison||0)-stationed;
 return afterWalls-stationed;
}
