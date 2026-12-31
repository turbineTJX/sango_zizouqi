import {foodConsumption,citySupplyCapacity,depotDeliveryRate} from './army-supply.mjs';
import {isJunction,junctionBlocked,edgeKey,mapNode as city} from './road-network.mjs';
import {withRoadMetricQueries,roadNeighborMap} from './road-metrics.mjs';
import {RouteQueue} from './route-queue.mjs';
import {readQueryCache} from './read-query-scope.mjs';
import {campaignRoads,roadCost} from './strategic-movement.mjs';
import {armyTroops} from './troop-capacity.mjs';
import {battleWounded} from './combat-rules.mjs';
import {factionsHostile,diplomaticPassage,passageDependsOnArmy} from './diplomacy-relations.mjs';
import {CAMPAIGN,roundCampaignValue,armyBattle,roadLength} from './campaign-state.mjs';
import {sameEdge} from './campaign-routes.mjs';
import {campaignBattleSide} from './campaign-battlefield.mjs';

// Supply queries read the supplied world, including its fog of war and current battle losses.
export function liveSoldiers(s,a){
  const r=armyBattle(s,a.id);
  return r?r.battle.sides.flatMap(x=>x.units).filter(u=>u.armyId===a.id&&!u.retreatDispatched).reduce((n,u)=>n+u.hp,0):armyTroops(a);
}
export function dailyConsumption(s,a){
  const r=armyBattle(s,a.id),units=r?r.battle.sides.flatMap(x=>x.units).filter(u=>u.armyId===a.id&&!u.retreatDispatched):null;
  const wounded=a.units.reduce((n,u)=>n+u.wounded,0)+(units?units.reduce((n,u)=>n+battleWounded(u),0):0);
  return foodConsumption(liveSoldiers(s,a),wounded);
}
function blocked(s,from,to,faction,road){return s.armies.some(a=>sameEdge(a.travel,from,to,road)&&factionsHostile(s,a.faction,faction)&&liveSoldiers(s,a)>0);}
export function supplyConnection(s,a,options={}){return withRoadMetricQueries(s,()=>readSupplyConnection(s,a,options));}
function readSupplyConnection(s,a,{siegeEndpoint:plannedEndpoint=null}={}){
  const encounter=armyBattle(s,a.id);
  const local=!a.travel&&city(s,a.location);
  if(local?.citySize==='small'&&local.owner===a.faction&&local.grain>0)
    return {source:local.id,path:[local.id],roads:[],distance:0,rate:citySupplyCapacity(local,s)};
  // Read-only planning may query a prospective attacking camp, never a depot.
  // Actual settlement always derives this endpoint from the actual encounter.
  const siegeEndpoint=plannedEndpoint||(!a.travel&&encounter?.kind==='siege'&&encounter.cityId===a.location&&campaignBattleSide(s,encounter,a)===encounter.attackSide?a.location:null);
  const network=supplyNetwork(s,a.faction);
  if(!network.capacities.size)return null;
  // Supply reaches a physical point on a road from either endpoint. Heading
  // changes neither the point nor which hostile columns lie between it and a depot.
  const approaches=a.travel?[a,{...a,location:a.travel.to,travel:{...a.travel,from:a.travel.to,to:a.travel.from,progress:Math.max(0,roadLength(s,a.travel.from,a.travel.to)-a.travel.progress)}}]:[a];
  let best=null;
  for(const approach of approaches){
    const t=approach.travel;
    if(t&&s.armies.some(e=>sameEdge(e.travel,t.from,t.to,t.road||'main')&&factionsHostile(s,e.faction,a.faction)&&liveSoldiers(s,e)>0&&((e.travel.from===t.from?e.travel.progress:roadLength(s,t.from,t.to)-e.travel.progress)<t.progress-.01)))continue;
    const progress=t?t.progress/roadLength(s,t.from,t.to)*roadCost(s,t.from,t.to,t.road||'main'):0;
    // Sight and blockades already belong to this exact view. Rosters matter
    // to a depot search only under an army-specific right of passage.
    const {depots,restricted}=network;
    const key=depots&&JSON.stringify([approach.location,siegeEndpoint,progress,
      restricted?[a.id,(a.units||[]).map(u=>[u.id,u.troops])]:null]);
    let source=depots?.get(key);
    if(source===undefined){
      source=readSupplyDepot(s,approach,siegeEndpoint,progress,network);
      depots?.set(key,source);
    }
    if(source){const distance=source.distance+progress,rate=depotDeliveryRate(source.dispatchCapacity,distance);if(!best||rate>best.rate||rate===best.rate&&(source.source<best.source||source.source===best.source&&(distance<best.distance||distance===best.distance&&source.path.join(':')<best.path.join(':'))))best={source:source.source,path:source.path,roads:source.roads,distance:roundCampaignValue(distance),rate};}
  }
  return best&&network.depots?{...best,path:[...best.path],roads:[...best.roads]}:best;
}
function supplyNetwork(s,faction){
  const cache=readQueryCache(s,'supply-network');
  if(cache?.has(faction))return cache.get(faction);
  const capacities=new Map();
  for(const c of s.cities)if(c.owner===faction&&c.grain>0)capacities.set(c.id,citySupplyCapacity(c,s));
  const neighbors=roadNeighborMap(s);
  // Stocks, dispatch capacity, visible blockades and roads all belong to this
  // exact world. A new read scope or a counterfactual sees a different network.
  const network={capacities,maximumCapacity:Math.max(...capacities.values()),firstSourceId:[...capacities.keys()].sort()[0],
    neighbors,variants:new Map(),blockedNodes:new Map(),
    depots:cache?new Map():null,restricted:!!cache&&passageDependsOnArmy(s,faction)};
  cache?.set(faction,network);return network;
}
function readSupplyDepot(s,a,siegeEndpoint,progress,network){
  const {capacities,maximumCapacity,firstSourceId,neighbors,variants,blockedNodes}=network;
  let bestSettled=null;
  const allowed=new Map();
  const nodeBlocked=id=>{if(!blockedNodes.has(id))blockedNodes.set(id,junctionBlocked(s,id,a.faction));return blockedNodes.get(id);};
  const canPass=id=>{if(!allowed.has(id))allowed.set(id,isJunction(s,id)||city(s,id).owner===a.faction||id===siegeEndpoint||!!diplomaticPassage(s,a.faction,id,'military',null,a));return allowed.get(id);};
  const roads=(from,to)=>{const key=edgeKey(from,to);if(!variants.has(key))variants.set(key,campaignRoads(s,from,to).filter(r=>!blocked(s,from,to,a.faction,r.id)));return variants.get(key);};
  if(nodeBlocked(a.location)||!canPass(a.location))return null;
  // One reverse distance query can compare every depot's delivery rate. Only
  // the winning depot needs a forward path; keep the original cost/id order
  // for that path so equal-cost roads retain their exact tie breaks.
  const remaining=new Map([[a.location,0]]),reverseQueue=new RouteQueue();reverseQueue.push({id:a.location,cost:0});
  for(let p;(p=reverseQueue.pop());){if(p.cost!==remaining.get(p.id))continue;
   const capacity=capacities.get(p.id);
   if(capacity!==undefined&&p.cost+progress<=CAMPAIGN.supplyRange){const rate=depotDeliveryRate(capacity,p.cost+progress);if(!bestSettled||rate>bestSettled.rate||rate===bestSettled.rate&&p.id<bestSettled.id)bestSettled={id:p.id,rate};}
   // All unsettled depots are at least this far away. Even the largest
   // warehouse cannot exceed this delivery rate; retain possible id ties.
   const upperRate=depotDeliveryRate(maximumCapacity,p.cost+progress);
   if(bestSettled&&(bestSettled.rate>upperRate||bestSettled.rate===upperRate&&bestSettled.id===firstSourceId))break;
   for(const next of neighbors.get(p.id)||[]){if(nodeBlocked(next)||!canPass(next))continue;for(const road of roads(p.id,next)){const distance=p.cost+road.cost;if(distance>CAMPAIGN.supplyRange||distance>=(remaining.get(next)??Infinity))continue;remaining.set(next,distance);reverseQueue.push({id:next,cost:distance});}}
  }
  let selected=null;
  for(const [source,capacity] of capacities){
    const optimal=remaining.get(source);if(optimal===undefined||optimal+progress>CAMPAIGN.supplyRange)continue;
    const rate=depotDeliveryRate(capacity,optimal+progress);
    if(!selected||rate>selected.rate||rate===selected.rate&&source<selected.source)selected={source,optimal,rate};
  }
  if(!selected)return null;
  const {source,optimal}=selected;
    // Dijkstra over controlled depots; hostile road occupation cuts the connection.
    const queue=new RouteQueue(),distances=new Map([[source,0]]),seen=new Set();queue.push({id:source,cost:0,distance:0,path:[source],roads:[]});
    for(let p;(p=queue.pop());){if(seen.has(p.id)||p.distance!==distances.get(p.id))continue;seen.add(p.id);
      if(p.distance>CAMPAIGN.supplyRange)continue;
      if(nodeBlocked(p.id))continue;
      if(p.id===a.location)return {source,path:p.path,roads:p.roads,distance:p.distance,dispatchCapacity:capacities.get(source)};
      // The attacking camp is a delivery endpoint outside the hostile city,
      // never a controlled depot through which other supply routes may pass.
      for(const next of neighbors.get(p.id)||[]){if(seen.has(next)||!canPass(next))continue;for(const road of roads(p.id,next)){const distance=p.distance+road.cost;if(distance+(remaining.get(next)??Infinity)>optimal||distance>=(distances.get(next)??Infinity))continue;distances.set(next,distance);queue.push({id:next,cost:distance,distance,path:[...p.path,next],roads:[...p.roads,road.id]});}}
    }
  return null;
}
