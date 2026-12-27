import {addCityGold} from './city-resources.mjs';
import {canRefill} from './domestic-state.mjs';
import {trainingCost,affordableTraining} from './troop-training.mjs';
import {playerFaction} from './player-faction.mjs';
import {troopCapacity,MIN_UNIT_TROOPS} from './troop-capacity.mjs';

export {MIN_UNIT_TROOPS};
export function troopAllocationLimit(s,c,u,targets={},units=[]){
 const capacity=Math.max(0,troopCapacity(u)-(u.wounded||0));
 if(!canRefill(c,u))return Math.min(capacity,u.troops);
 const others=units.filter(x=>x.id!==u.id&&targets[x.id]!==undefined),added=others.reduce((n,x)=>n+Math.max(0,targets[x.id]-x.troops),0),returned=others.reduce((n,x)=>n+Math.max(0,x.troops-targets[x.id]),0),reserved=c.domestic?.reserved||0;
 const available=Math.max(0,Math.floor(Math.min(c.manpower-reserved+returned-added,affordableTraining(u,c.gold-others.reduce((n,x)=>n+trainingCost(x,Math.max(0,targets[x.id]-x.troops),c),0),c))));
 return Math.min(capacity,u.troops+available);
}
export function allocateUnitTroops(s,c,ids,targets={}){
 const units=ids.map(id=>c.units.find(u=>u.id===id)).filter(Boolean),chosen=units.filter(u=>targets[u.id]!==undefined);
 for(const u of chosen){const n=targets[u.id];if(n>u.troops&&!canRefill(c,u))return '本城未掌握该兵种或携带装备技术';if(!Number.isInteger(n)||n<MIN_UNIT_TROOPS||n>troopCapacity(u)-(u.wounded||0))return '部队兵力须为1000至当前带兵上限（扣除伤兵）';if(n>troopAllocationLimit(s,c,u,targets,units))return '据点可用预备兵或金不足，请调整兵力';}
 const cost=chosen.reduce((n,u)=>n+trainingCost(u,Math.max(0,targets[u.id]-u.troops),c),0);if(cost>c.gold)return '编制费用不足';
 const added=chosen.reduce((n,u)=>n+Math.max(0,targets[u.id]-u.troops),0),returned=chosen.reduce((n,u)=>n+Math.max(0,u.troops-targets[u.id]),0);
 for(const u of chosen)u.troops=targets[u.id];
 c.manpower+=returned-added;c.drafted+=added;addCityGold(s,c,-cost);if(s.cities)s.grain=Math.floor(s.cities.filter(x=>x.owner===playerFaction(s)).reduce((n,x)=>n+x.grain,0));return null;
}
