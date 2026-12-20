import {intelligenceWorld} from '../strategic-vision.mjs';
import {roadCost,threatenedTransportRoute} from '../strategic-movement.mjs';

export function safeStrategicTransportRoute(s,from,to,faction){
 const view=intelligenceWorld(s,faction),queue=[{id:from,path:[],cost:0}],seen=new Set();
 const neighbors=new Map();for(const [a,b]of view.roads){if(!neighbors.has(a))neighbors.set(a,[]);if(!neighbors.has(b))neighbors.set(b,[]);neighbors.get(a).push(b);neighbors.get(b).push(a);}
 while(queue.length){let best=0;for(let i=1;i<queue.length;i++)if(queue[i].cost<queue[best].cost||queue[i].cost===queue[best].cost&&queue[i].id.localeCompare(queue[best].id)<0)best=i;
  const [at]=queue.splice(best,1);if(seen.has(at.id))continue;seen.add(at.id);if(at.id===to)return at.path;
  for(const next of neighbors.get(at.id)||[]){if(seen.has(next)||threatenedTransportRoute(view,at.id,[next],faction))continue;queue.push({id:next,path:[...at.path,next],cost:at.cost+roadCost(view,at.id,next)});}
 }
 return null;
}
