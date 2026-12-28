import {supplyRoutingWorld} from '../strategic-vision.mjs';
import {roadCost,threatenedTransportRoute} from '../strategic-movement.mjs';
import {withRoadQueries} from '../road-network.mjs';
import {roadNeighborMap} from '../road-metrics.mjs';
import {RouteQueue} from '../route-queue.mjs';
import {readQueryCache} from '../read-query-scope.mjs';

export function safeStrategicTransportRoute(s,from,to,faction){
 if(from===to)return [];
 const view=supplyRoutingWorld(s,faction,{blockadesOnly:true});
 // A donor can be considered for several destinations during one read-only
 // review. Resume the shortest-path search only in the same faction's view.
 const cache=readQueryCache(view,'safe-transport'),key=JSON.stringify([faction,from]);
 let search=cache?.get(key);
 if(!search){
  search={queue:new RouteQueue(),settled:new Set(),costs:new Map([[from,0]]),previous:new Map()};
  search.queue.push({id:from,cost:0});
  cache?.set(key,search);
 }
 const {queue,settled,costs,previous}=search;
 if(!settled.has(to))withRoadQueries(view,()=>{
  const neighbors=roadNeighborMap(view);
  for(let at;(at=queue.pop());){
   if(settled.has(at.id))continue;
   settled.add(at.id);
   if(!cache&&at.id===to)break;
   for(const next of neighbors.get(at.id)||[]){
    if(settled.has(next)||threatenedTransportRoute(view,at.id,[next],faction))continue;
    const cost=at.cost+roadCost(view,at.id,next);
    if(costs.has(next)&&cost>=costs.get(next))continue;
    costs.set(next,cost);previous.set(next,at.id);queue.push({id:next,cost});
   }
   if(at.id===to)break;
  }
 });
 if(!settled.has(to))return null;
 const path=[];
 for(let id=to;id!==from;id=previous.get(id))path.push(id);
 return path.reverse();
}
