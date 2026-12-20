import {grainCapacity,addCityGold} from './city-resources.mjs';
import {appendActivityNode} from './activity-nodes.mjs';


export function deliverBanditLoot(s){
 for(const c of s.cities){
  const units=[...c.units,...s.campaign.idle.filter(o=>o.faction===c.owner&&o.location===c.id&&!o.destination&&!o.retreating).map(o=>o.unit)];
  for(const u of units){const gold=u.spoilsGold||0,grain=Math.min(u.spoilsGrain||0,Math.max(0,grainCapacity(c)-c.grain));if(!gold&&!grain)continue;
   addCityGold(s,c,gold);c.grain+=grain;u.spoilsGold=0;u.spoilsGrain=(u.spoilsGrain||0)-grain;
   appendActivityNode(s,{sourceId:`bandit-delivery:${u.id}:${s.campaign.day}:${s.campaign.activity.nextSequence}`,category:'battle',phase:'bandit-delivery',faction:c.owner,officerId:u.id,cityId:c.id,text:`${u.name}带回讨贼战利品，${c.name}入库${gold}金、${grain}粮。`,result:{gold,grain}});
  }
 }
}
