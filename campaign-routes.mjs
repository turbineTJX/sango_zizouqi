import {mapNodes,isJunction,roadSegment,mapNode as city} from './road-network.mjs';
import {withRoadMetricQueries,roadNeighborMap} from './road-metrics.mjs';
import {RouteQueue} from './route-queue.mjs';
import {readQueryCache} from './read-query-scope.mjs';
import {roadCost} from './strategic-movement.mjs';
import {diplomaticPassage} from './diplomacy-relations.mjs';

// Shared path selection. Only cache inside the caller’s read-only query scope.
export const sameEdge=(t,a,b,road='main')=>t&&(t.road||'main')===road&&(t.from===a&&t.to===b||t.from===b&&t.to===a);
export function findCampaignRoute(s,from,to,faction=null,policy='auto'){
 const cache=readQueryCache(s,'campaign-route');
 if(!cache)return withRoadMetricQueries(s,()=>readCampaignRoute(s,from,to,faction,policy));
 const key=JSON.stringify([from,to,faction,policy]);
 if(!cache.has(key))cache.set(key,withRoadMetricQueries(s,()=>readCampaignRoute(s,from,to,faction,policy)));
 const path=cache.get(key);
 return path?[...path]:null;
}
function readCampaignRoute(s,from,to,faction,policy){
  // Selecting an adjacent field junction means taking its connecting trail.
  if(roadSegment(s,from,to)?.trail)return [to];
  const dist=new Map([[from,0]]),previous=new Map(),todo=new Set(mapNodes(s).map(c=>c.id)),queue=new RouteQueue();
  if(!todo.has(from))return null;queue.push({id:from,cost:0});
  const neighbors=roadNeighborMap(s);
  for(let entry;(entry=queue.pop());){const current=entry.id;if(!todo.has(current)||entry.cost!==dist.get(current))continue;
    todo.delete(current);
    if(current===to){
      const path=[];for(let id=to;id!==from;id=previous.get(id))path.push(id);
      return path.reverse();
    }
    if(current!==from&&faction&&!isJunction(s,current)&&city(s,current).owner!==faction&&!diplomaticPassage(s,faction,current))continue;
    for(const next of neighbors.get(current)||[]){if(!todo.has(next))continue;
      const d=entry.cost+roadCost(s,current,next,policy);if(d<(dist.get(next)??Infinity)){dist.set(next,d);previous.set(next,current);queue.push({id:next,cost:d});}}
  }return null;
}
